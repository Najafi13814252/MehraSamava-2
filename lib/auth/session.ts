import "server-only";

import {
    createHash,
    randomBytes,
} from "node:crypto";

import { cookies } from "next/headers";

import { prisma } from "@/lib/prisma";
import { adminAuthVersion } from "@/lib/auth/admin-security";

const SESSION_COOKIE = "auth_session";

export function generateSessionToken() {
    return randomBytes(32).toString("hex");
}

export function hashSessionToken(token: string) {
    return createHash("sha256")
        .update(token)
        .digest("hex");
}

export async function createSession(userId: string) {
    const token = generateSessionToken();

    const expiresAt = new Date(
        Date.now() +
        Number(process.env.SESSION_EXPIRES_IN || 604800) *
        1000
    );

    await prisma.session.create({
        data: {
            userId,
            tokenHash: hashSessionToken(token),
            expiresAt,
        },
    });

    const cookieStore = await cookies();

    cookieStore.set(SESSION_COOKIE, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        expires: expiresAt,
    });
}

export async function getCurrentUser() {
    "use cache: private"
    const cookieStore = await cookies();

    const token = cookieStore.get(SESSION_COOKIE)?.value;

    if (!token) return null;

    return getUserForSessionToken(token);
}

export async function getUserForSessionToken(token: string) {
    if (!/^[a-f0-9]{64}$/.test(token)) return null;
    const session = await prisma.session.findUnique({
        where: {
            tokenHash: hashSessionToken(token),
        },

        include: {
            user: true,
        },
    });

    if (!session || session.expiresAt <= new Date()) {
        return null;
    }

    if (session.user.role === "ADMIN") {
        const version = adminAuthVersion(session.user.mobile);
        if (version && session.adminAuthVersion !== version) return null;
    }

    // Never serialize internal authentication fields into a Client Component.
    const { id, name, mobile, role, createdAt, updatedAt } = session.user;
    return { id, name, mobile, role, createdAt, updatedAt };
}

export async function deleteSession() {
    const cookieStore = await cookies();

    const token = cookieStore.get(SESSION_COOKIE)?.value;

    if (token) {
        await prisma.session.deleteMany({
            where: {
                tokenHash: hashSessionToken(token),
            },
        });
    }

    cookieStore.delete(SESSION_COOKIE);
}
