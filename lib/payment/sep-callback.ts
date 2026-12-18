
import "server-only";

import { prisma } from "@/lib/prisma";
import { verifySepPayment } from "@/lib/payment/sep";

export interface SepCallbackData {
    Token: string;
    ResNum: string;
    RefNum: string;
    TraceNo?: string;
    State?: string;
    Status?: string;
    TerminalId?: string;
    MID?: string;
}

export async function handleSepCallback(data: SepCallbackData) {
    if (!data.Token || !data.ResNum || !data.RefNum || data.Token.length > 512 || data.ResNum.length > 128 || data.RefNum.length > 128) {
        return { status: "failed" as const };
    }

    const terminalId = process.env.SEP_TERMINAL_ID;

    if (
        !terminalId ||
        String(data.TerminalId) !== String(terminalId)
    ) {
        return { status: "failed" as const };
    }

    const payment = await prisma.payment.findUnique({
        where: {
            authority: data.Token,
        },
        include: {
            order: true,
        },
    });

    if (!payment || payment.provider !== "ONLINE") {
        return { status: "failed" as const };
    }

    if (payment.orderId !== data.ResNum) {
        return { status: "failed" as const };
    }

    // Callback تکراری پس از پرداخت موفق
    if (payment.status === "PAID") {
        return {
            status: "success" as const,
            orderId: payment.orderId,
        };
    }


    const normalizedState = (data.State ?? "").toLowerCase();
    const normalizedStatus = (data.Status ?? "").toLowerCase();

    const userCancelled =
        normalizedState === "canceledbyuser" ||
        normalizedState === "cancelledbyuser" ||
        normalizedStatus === "1";

    const definitivelyFailed =
        normalizedState === "failed" ||
        normalizedStatus === "3";

    if (userCancelled || definitivelyFailed) {
        await prisma.$transaction(async (tx) => {
            const updated = await tx.payment.updateMany({
                where: {
                    id: payment.id,
                    status: { in: ["PENDING", "UNKNOWN", "FAILED"] },
                },
                data: {
                    status: "FAILED",
                    gatewayMessage: userCancelled
                        ? "User cancelled payment at SEP gateway"
                        : "SEP payment failed",
                },
            });

            if (updated.count === 1) {
                await tx.order.updateMany({
                    where: {
                        id: payment.orderId,
                        status: { not: "PAID" },
                    },
                    data: {
                        status: "CANCELLED",
                    },
                });
            }
        });

        return {
            status: "failed" as const,
            orderId: payment.orderId,
        };
    }


    // در مستند نسخه 3.6 وضعیت موفق:
    // State = OK و Status = 2
    if (data.State !== "OK" || data.Status !== "2") {
        return {
            status: "failed" as const,
            orderId: payment.orderId,
        };
    }

    try {
        const verification = await verifySepPayment({
            refNum: data.RefNum,
            expectedAmount: payment.amount,
        });

        if (!verification.success) {
            await prisma.payment.updateMany({
                where: {
                    id: payment.id,
                    status: { in: ["PENDING", "UNKNOWN", "FAILED"] },
                },
                data: {
                    status: "UNKNOWN",
                    candidateRef: data.RefNum,
                    gatewayCode: verification.resultCode,
                    gatewayMessage: verification.message,
                },
            });

            return {
                status: "pending" as const,
                orderId: payment.orderId,
            };
        }

        // ثبت اتمیک پرداخت
        const result = await prisma.$transaction(async (tx) => {
            const updated = await tx.payment.updateMany({
                where: {
                    id: payment.id,
                    status: { in: ["PENDING", "UNKNOWN", "FAILED"] },
                },
                data: {
                    status: "PAID",
                    gatewayRef: data.RefNum,
                    candidateRef: null,
                    gatewayCode: 0,
                    gatewayMessage: JSON.stringify({
                        traceNo: data.TraceNo ?? null,
                        rrn: verification.detail?.RRN ?? null,
                        verified: true,
                    }),
                    paidAt: new Date(),
                },
            });

            if (updated.count === 0) {
                const current = await tx.payment.findUnique({
                    where: { id: payment.id },
                });

                return current?.status === "PAID";
            }

            await tx.order.updateMany({
                where: { id: payment.orderId },
                data: {
                    status: "PAID",
                    paidAt: new Date(),
                },
            });

            return true;
        });

        if (!result) {
            return {
                status: "pending" as const,
                orderId: payment.orderId,
            };
        }

        return {
            status: "success" as const,
            orderId: payment.orderId,
        };
    } catch (error) {
        console.error("SEP Verify error:", error);

        // قطع ارتباط به معنی شکست قطعی تراکنش نیست.
        await prisma.payment.updateMany({
            where: {
                id: payment.id,
                status: { in: ["PENDING", "UNKNOWN", "FAILED"] },
            },
            data: {
                status: "UNKNOWN",
                candidateRef: data.RefNum,
                gatewayMessage: "SEP verification request failed",
            },
        });

        return {
            status: "pending" as const,
            orderId: payment.orderId,
        };
    }
}
