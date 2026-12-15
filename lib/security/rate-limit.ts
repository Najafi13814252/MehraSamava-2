import "server-only"
import { createHash } from "node:crypto"
import { isIP } from "node:net"
import { prisma } from "@/lib/prisma"
import { RequestError } from "./request"

type Limit = { key: string; limit: number; windowMs: number }
export function clientAddress(request: Request) {
    // Only trust a header that the deployment proxy OVERWRITES, never appends.
    const header = process.env.CLIENT_IP_HEADER
    const value = header ? request.headers.get(header)?.trim() : null
    return value && isIP(value) ? value : "shared"
}

export async function rateLimit(limits: Limit[]) {
    await prisma.$transaction(async tx => {
        for (const rule of limits) {
            const key = createHash("sha256").update(rule.key).digest("hex")
            // A single PostgreSQL upsert serializes concurrent increments, across instances.
            const [row] = await tx.$queryRaw<{ count: number; retryAfter: number }[]>`
                INSERT INTO "SecurityRateLimit" ("key", "count", "expiresAt")
                VALUES (${key}, 1, NOW() + ${rule.windowMs} * INTERVAL '1 millisecond')
                ON CONFLICT ("key") DO UPDATE SET
                  "count" = CASE WHEN "SecurityRateLimit"."expiresAt" <= NOW() THEN 1 ELSE "SecurityRateLimit"."count" + 1 END,
                  "expiresAt" = CASE WHEN "SecurityRateLimit"."expiresAt" <= NOW() THEN NOW() + ${rule.windowMs} * INTERVAL '1 millisecond' ELSE "SecurityRateLimit"."expiresAt" END
                RETURNING "count", GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("expiresAt" - NOW()))))::int AS "retryAfter"
            `
            if (row.count > rule.limit) throw new RequestError(429, "تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد تلاش کنید.", row.retryAfter)
        }
    })
}

export async function limitOtpSend(request: Request, mobile: string) {
    const daily = Number(process.env.SMS_DAILY_LIMIT ?? 1000)
    if (!Number.isSafeInteger(daily) || daily < 1) throw new Error("Invalid SMS_DAILY_LIMIT")
    await rateLimit([
        { key: `sms:ip:${clientAddress(request)}`, limit: 60, windowMs: 600_000 },
        { key: `sms:minute:${mobile}`, limit: 2, windowMs: 60_000 },
        { key: `sms:hour:${mobile}`, limit: 10, windowMs: 3_600_000 },
        { key: `sms:day:${mobile}`, limit: 30, windowMs: 86_400_000 },
        { key: "sms:global", limit: daily, windowMs: 86_400_000 },
    ])
}

export async function limitRequest(request: Request, scope: string, subject: string, limit: number, windowMs = 60_000) {
    await rateLimit([
        { key: `${scope}:ip:${clientAddress(request)}`, limit: limit * 5, windowMs },
        { key: `${scope}:subject:${subject}`, limit, windowMs },
    ])
}
