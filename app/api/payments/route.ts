
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/session";
import { getCartItems } from "@/data/cart";
import { createPaymentSchema } from "@/schemas/payment";
import { readJson, requestError } from "@/lib/security/request";
import { limitRequest, rateLimit } from "@/lib/security/rate-limit";
import { tomanToRial } from "@/lib/payment/pricing";

import {
    createMehraPayment,
    getMehraPaymentUrl,
} from "@/lib/payment/mehra";

import {
    createSepToken,
    getSepPaymentUrl,
} from "@/lib/payment/sep";

export async function POST(request: NextRequest) {
    try {
        const user = await getCurrentUser();

        if (!user) {
            return NextResponse.json(
                { message: "ابتدا وارد حساب کاربری شوید." },
                { status: 401 }
            );
        }

        const validation = createPaymentSchema.safeParse(
            await readJson(request)
        );

        if (!validation.success) {
            return NextResponse.json(
                { message: "اطلاعات ارسال‌شده معتبر نیست." },
                { status: 400 }
            );
        }

        await limitRequest(request, "payment-create", user.id, 10);
        await rateLimit([{ key: `payment-day:${user.id}`, limit: 60, windowMs: 86_400_000 }]);
        if (await prisma.order.count({ where: { userId: user.id, status: "PENDING", createdAt: { gte: new Date(Date.now() - 86_400_000) } } }) >= 10) {
            return NextResponse.json({ message: "ابتدا سفارش‌های در انتظار را تعیین تکلیف کنید." }, { status: 429 });
        }
        const method = validation.data.method;

        const { items, total } = await getCartItems(user.id);

        if (!items.length) {
            return NextResponse.json(
                { message: "سبد خرید شما خالی است." },
                { status: 400 }
            );
        }

        const amountRial = tomanToRial(total);

        if (
            !Number.isSafeInteger(amountRial) ||
            amountRial < 1000 ||
            amountRial > 2147483647
        ) {
            return NextResponse.json(
                { message: "مبلغ سفارش معتبر نیست." },
                { status: 400 }
            );
        }

        const appUrl = process.env.APP_URL?.replace(/\/$/, "");

        if (!appUrl) {
            throw new Error("APP_URL is not configured");
        }

        const description =
            items.length === 1
                ? `خرید کتاب ${items[0].title}`
                : `خرید ${items.length} کتاب صوتی`;

        const provider = method === "online" ? "ONLINE" : "MEHRA";

        const order = await prisma.order.create({
            data: {
                userId: user.id,
                amount: total,
                items: {
                    create: items.map((item) => ({
                        bookId: item.bookId,
                        title: item.title,
                        unitPrice: item.unitPrice,
                        quantity: 1,
                    })),
                },
                payments: {
                    create: {
                        amount: amountRial,
                        description,
                        provider,
                    },
                },
            },
            include: {
                payments: true,
            },
        });

        const payment = order.payments[0];

        try {
            let authority: string;
            let paymentUrl: string;

            if (method === "online") {
                const gateway = await createSepToken({
                    amount: amountRial,
                    orderId: order.id,
                    mobile: user.mobile,
                });

                authority = gateway.token;
                paymentUrl = getSepPaymentUrl(payment.id);
            } else {
                const gateway = await createMehraPayment({
                    amount: amountRial,
                    description,
                    orderId: order.id,
                    callbackUrl:
                        `${appUrl}/api/payments/callback`,
                    mobile: user.mobile,
                });

                authority = gateway.authority;
                paymentUrl = getMehraPaymentUrl(
                    gateway.authority
                );
            }

            await prisma.payment.update({
                where: { id: payment.id },
                data: { authority },
            });

            return NextResponse.json({
                success: true,
                paymentUrl,
            });
        } catch (error) {
            console.error(
                `${provider} payment creation error:`,
                error
            );

            await prisma.$transaction([
                prisma.payment.update({
                    where: { id: payment.id },
                    data: {
                        status: "FAILED",
                        gatewayMessage:
                            error instanceof Error
                                ? error.message.slice(0, 2000)
                                : "Gateway request failed",
                    },
                }),
                prisma.order.update({
                    where: { id: order.id },
                    data: { status: "CANCELLED" },
                }),
            ]);

            return NextResponse.json(
                {
                    message:
                        "اتصال به درگاه پرداخت ناموفق بود. دوباره تلاش کنید.",
                },
                { status: 502 }
            );
        }
    } catch (error) {
        const response = requestError(error);
        if (response) return response;
        console.error("Payment creation error:", error);

        return NextResponse.json(
            { message: "خطا در ایجاد درخواست پرداخت." },
            { status: 500 }
        );
    }
}
