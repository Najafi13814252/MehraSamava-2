import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

import { prisma } from "@/lib/prisma";
import {
    verifyOtpHash,
} from "@/lib/auth/otp";

import {
    generateSessionToken,
    hashSessionToken,
} from "@/lib/auth/session";

import { verifyOtpSchema } from "@/schemas/auth";
import { readJson, requestError } from "@/lib/security/request";
import { limitRequest } from "@/lib/security/rate-limit";
import { adminAuthVersion, isAdminMobile } from "@/lib/auth/admin-security";

export async function POST(request: NextRequest) {
    try {
        const body = await readJson(request);

        const validation = verifyOtpSchema.safeParse(body);

        if (!validation.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "اطلاعات وارد شده معتبر نیست",
                    errors: validation.error.flatten(),
                },
                { status: 400 }
            );
        }

        const { mobile, code } = validation.data;
        const isAdmin = isAdminMobile(mobile);
        await limitRequest(request, "otp-verify", mobile, 20);

        const otp = await prisma.otp.findUnique({
            where: { mobile },
        });

        if (!otp) {
            return NextResponse.json(
                {
                    success: false,
                    message: "کد تایید یافت نشد",
                },
                { status: 404 }
            );
        }

        if (otp.expiresAt <= new Date()) {
            await prisma.otp.deleteMany({
                where: { id: otp.id, codeHash: otp.codeHash, expiresAt: { lte: new Date() } },
            });

            return NextResponse.json(
                {
                    success: false,
                    message: "کد تایید منقضی شده است",
                },
                { status: 400 }
            );
        }

        if (otp.attempts >= 5) {
            return NextResponse.json(
                {
                    success: false,
                    message: "تعداد تلاش‌های شما بیش از حد مجاز است",
                },
                { status: 429 }
            );
        }

        const isValid = verifyOtpHash(
            mobile,
            code,
            otp.codeHash
        );

        if (!isValid) {
            await prisma.otp.updateMany({
                where: {
                    id: otp.id,
                    codeHash: otp.codeHash,
                    attempts: { lt: 5 },
                },
                data: {
                    attempts: { increment: 1 },
                },
            });

            return NextResponse.json(
                {
                    success: false,
                    message: "کد تایید اشتباه است",
                },
                { status: 400 }
            );
        }

        const sessionToken = generateSessionToken();

        const expiresAt = new Date(
            Date.now() +
            Number(process.env.SESSION_EXPIRES_IN || 604800) *
            1000
        );

        // مصرف OTP و ایجاد کاربر و Session در یک تراکنش
        const result = await prisma.$transaction(async (tx) => {
            const consumed = await tx.otp.deleteMany({
                where: {
                    id: otp.id,
                    codeHash: otp.codeHash,
                    attempts: { lt: 5 },
                    expiresAt: { gt: new Date() },
                },
            });

            if (consumed.count !== 1) {
                throw new Error("OTP_ALREADY_USED");
            }

            const user = await tx.user.upsert({
                where: { mobile },

                create: {
                    name: otp.name,
                    mobile,
                    role: isAdmin ? "ADMIN" : "USER",
                },
                update: isAdmin ? { role: "ADMIN" } : {},
            });

            // The phone number in ADMIN_PHONE_NUMBERS gets admin access on login.
            const version = user.role === "ADMIN" ? adminAuthVersion(mobile) : null;

            const session = await tx.session.create({
                data: {
                    userId: user.id,
                    tokenHash: hashSessionToken(sessionToken),
                    expiresAt,
                    adminAuthVersion: version,
                },
            });

            return { user, session };
        });

        // تنظیم Cookie پس از موفقیت تراکنش
        const cookieStore = await cookies();

        cookieStore.set("auth_session", sessionToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            expires: result.session.expiresAt,
        });

        return NextResponse.json({
            success: true,
            message: "با موفقیت وارد شدید",

            user: {
                id: result.user.id,
                name: result.user.name,
                mobile: result.user.mobile,
            },
        });
    } catch (error) {
        const response = requestError(error);
        if (response) return response;
        if (
            error instanceof Error &&
            error.message === "OTP_ALREADY_USED"
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "کد تایید نامعتبر یا قبلاً استفاده شده است",
                },
                { status: 400 }
            );
        }

        console.error("Verify OTP Error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "خطای داخلی سرور",
            },
            { status: 500 }
        );
    }
}
