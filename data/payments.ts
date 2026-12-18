import "server-only"

import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/admin"

export const PAGE_SIZE = 20
const STATUSES = ["PENDING", "PAID", "FAILED", "CANCELLED", "UNKNOWN"] as const
type Status = (typeof STATUSES)[number]

export function parseStatus(v: string | undefined): Status | undefined {
    return STATUSES.find((s) => s === v)
}

export async function getPayments({ q, page, status }: { q: string; page: number; status?: Status }) {
    "use cache: private"
    await requireAdmin()

    const where: Prisma.PaymentWhereInput = {
        ...(status ? { status } : {}),
        ...(q
            ? {
                OR: [
                    { authority: { contains: q } },
                    { orderId: q },
                    ...(/^\d{1,18}$/.test(q) ? [{ refId: BigInt(q) }] : []),
                    {
                        order: {
                            user: {
                                OR: [
                                    { name: { contains: q, mode: "insensitive" as const } },
                                    { mobile: { contains: q } },
                                ],
                            },
                        },
                    },
                ],
            }
            : {}),
    }

    const [total, payments] = await Promise.all([
        prisma.payment.count({ where }),
        prisma.payment.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * PAGE_SIZE,
            take: PAGE_SIZE,
            include: {
                order: {
                    select: {
                        id: true,
                        user: { select: { id: true, name: true, mobile: true } },
                        items: { select: { title: true } },
                    },
                },
            },
        }),
    ])

    return { total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)), payments }
}