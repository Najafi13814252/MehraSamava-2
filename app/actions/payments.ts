
"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/admin"
import { verifyMehraPayment } from "@/lib/payment/mehra"
import { handleSepCallback } from "@/lib/payment/sep-callback"

export async function reverifyPayment(paymentId: string) {
    await requireAdmin()

    const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
    })

    if (!payment) {
        return { ok: false as const, message: "پرداخت یافت نشد." }
    }

    if (payment.status === "PAID") {
        return {
            ok: true as const,
            message: "این پرداخت قبلاً تأیید شده است.",
        }
    }

    const reference =
        payment.candidateRef ??
        payment.gatewayRef ??
        payment.refId?.toString()

    if (!payment.authority || !reference) {
        return {
            ok: false as const,
            message: "شناسه مرجع ثبت نشده؛ وضعیت را در پنل درگاه بررسی کنید.",
        }
    }

    if (payment.provider === "ONLINE") {
        const result = await handleSepCallback({
            Token: payment.authority,
            ResNum: payment.orderId,
            RefNum: reference,
            TerminalId: process.env.SEP_TERMINAL_ID,
            State: "OK",
            Status: "2",
        })

        revalidatePath("/admin-panel/payments")

        return {
            ok: result.status === "success",
            message:
                result.status === "success"
                    ? "پرداخت تأیید شد."
                    : "پرداخت هنوز تأیید نشده است.",
        }
    }

    const refId = Number(reference)

    if (!Number.isSafeInteger(refId) || refId <= 0) {
        return {
            ok: false as const,
            message: "شناسه مرجع معتبر نیست.",
        }
    }

    let verification

    try {
        verification = await verifyMehraPayment({
            authority: payment.authority,
            refId,
        })
    } catch {
        return {
            ok: false as const,
            message: "استعلام درگاه انجام نشد؛ دوباره تلاش کنید.",
        }
    }

    if (!verification.success) {
        const reason = JSON.stringify(
            verification.raw?.errors?.length
                ? verification.raw.errors
                : verification.message ?? "Verification rejected"
        )

        await prisma.payment.updateMany({
            where: {
                id: payment.id,
                status: { not: "PAID" },
            },
            data: {
                status: "UNKNOWN",
                gatewayCode: verification.code ?? null,
                gatewayMessage: reason.slice(0, 2000),
            },
        })

        revalidatePath("/admin-panel/payments")

        return {
            ok: false as const,
            message: "درگاه پرداخت را تأیید نکرد.",
        }
    }

    // ثبت پرداخت موفق
    await prisma.$transaction(async (tx) => {
        const paidAt = new Date()

        const updated = await tx.payment.updateMany({
            where: {
                id: payment.id,
                status: { not: "PAID" },
            },
            data: {
                status: "PAID",
                refId: BigInt(refId),
                candidateRef: null,
                cardPan: payment.cardPan,
                gatewayCode: verification.code ?? 200,
                gatewayMessage: "Verified (admin)",
                paidAt,
            },
        })

        if (updated.count === 0) return

        await tx.order.update({
            where: { id: payment.orderId },
            data: {
                status: "PAID",
                paidAt,
            },
        })
    })

    revalidatePath("/admin-panel/payments")
    revalidatePath("/admin-panel")

    return {
        ok: true as const,
        message: "پرداخت تأیید شد.",
    }
}
