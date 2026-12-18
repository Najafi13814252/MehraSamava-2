import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getMerchantId, verifyMehraPayment } from "@/lib/payment/mehra";
import { handleSepCallback } from "@/lib/payment/sep-callback";
import { readForm, requestError } from "@/lib/security/request";
import { limitRequest } from "@/lib/security/rate-limit";

interface CallbackInfo {
    authority: string;
    merchantId: string;
    orderId?: string;
    refId: number; // در انصراف 0 است
    status?: string; // "108" = انصراف | "0" یا خالی = موفق
}

function resultRedirect(status: string, orderId?: string) {
    const base = process.env.APP_URL ?? "http://localhost:3000";
    const url = new URL("/payment/result", base);

    url.searchParams.set("status", status);
    if (orderId) url.searchParams.set("orderId", orderId);

    return NextResponse.redirect(url, 303);
}

function pick(params: URLSearchParams, name: string) {
    for (const [key, value] of params) {
        if (key.toLowerCase() === name.toLowerCase()) return value;
    }
    return null;
}

function toRefId(value: unknown) {
    const n = Number(value ?? 0);
    return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

// حالت CallBackPostFlag = false
function parseGet(request: NextRequest): CallbackInfo | null {
    const p = request.nextUrl.searchParams;

    const authority = pick(p, "Authority");
    const merchantId = pick(p, "MerchantId");

    if (!authority || !merchantId) return null;

    return {
        authority,
        merchantId,
        orderId: pick(p, "OrderId") ?? undefined,
        refId: toRefId(pick(p, "RefId")),
        status: pick(p, "Status") ?? undefined,
    };
}

async function markUnknown(paymentId: string, message: string) {
    await prisma.payment.updateMany({
        where: { id: paymentId, status: { in: ["PENDING", "UNKNOWN", "FAILED"] } },
        data: { status: "UNKNOWN", gatewayMessage: message.slice(0, 2000) },
    });
}


async function markPaymentFailed(
    paymentId: string,
    orderId: string,
    message: string
) {
    await prisma.$transaction(async (tx) => {
        const updated = await tx.payment.updateMany({
            where: {
                id: paymentId,
                status: { in: ["PENDING", "UNKNOWN", "FAILED"] },
            },
            data: {
                status: "FAILED",
                gatewayMessage: message.slice(0, 2000),
                gatewayCode: null,
            },
        });

        if (updated.count === 1) {
            await tx.order.updateMany({
                where: {
                    id: orderId,
                    status: { not: "PAID" },
                },
                data: {
                    status: "CANCELLED",
                },
            });
        }
    });
}


async function handleCallback(callback: CallbackInfo | null) {
    if (!callback || callback.authority.length > 512 || callback.merchantId.length > 200 || (callback.orderId?.length ?? 0) > 128) return resultRedirect("failed");

    const { authority, merchantId, orderId, refId, status } = callback;

    if (merchantId.toLowerCase() !== getMerchantId().toLowerCase()) {
        return resultRedirect("failed");
    }

    const payment = await prisma.payment.findUnique({ where: { authority } });

    if (!payment || payment.provider !== "MEHRA") return resultRedirect("failed");

    if (orderId && orderId !== payment.orderId) {
        return resultRedirect("failed");
    }

    // callback تکراری (رفرش صفحه)
    if (payment.status === "PAID") {
        return resultRedirect("success", payment.orderId);
    }

    // A browser callback is not an authenticated cancellation from the bank.
    // Keep the payment recoverable until a server-to-server verification succeeds.

    if (status === "108") {
        await markPaymentFailed(
            payment.id,
            payment.orderId,
            "User cancelled payment at Mehra gateway"
        );

        return resultRedirect("failed", payment.orderId);
    }


    // وضعیت ناشناخته از طرف درگاه
    if ((status && status !== "0") || refId <= 0) {
        console.error("Unexpected Mehra callback status");
        return resultRedirect("pending", payment.orderId);
    }

    let verification;

    try {
        verification = await verifyMehraPayment({ authority, refId, expectedAmount: payment.amount });
    } catch (error) {
        console.error("Mehra verify error:", error);
        await markUnknown(payment.id, "Verify request failed");
        await prisma.payment.updateMany({ where: { id: payment.id, status: { in: ["PENDING", "UNKNOWN", "FAILED"] } }, data: { candidateRef: String(refId) } });
        return resultRedirect("pending", payment.orderId);
    }

    if (!verification.success) {
        await markUnknown(
            payment.id,
            verification.message ?? "Mehra verification failed"
        );

        await prisma.payment.updateMany({
            where: {
                id: payment.id,
                status: { in: ["PENDING", "UNKNOWN", "FAILED"] },
            },
            data: {
                candidateRef: String(refId),
                gatewayCode: verification.code ?? null,
            },
        });

        return resultRedirect("pending", payment.orderId);
    }


    // ثبت نهایی (اتمیک؛ در برابر callback همزمان امن است)
    await prisma.$transaction(async (tx) => {
        const paidAt = new Date();

        const updated = await tx.payment.updateMany({
            where: { id: payment.id, status: { in: ["PENDING", "UNKNOWN", "FAILED"] } },
            data: {
                status: "PAID",
                refId: BigInt(refId),
                candidateRef: null,
                gatewayCode: 100,
                gatewayMessage: "Verified",
                paidAt,
            },
        });

        if (updated.count === 1) {
            await tx.order.update({
                where: { id: payment.orderId },
                data: { status: "PAID", paidAt },
            });
        }
    });

    return resultRedirect("success", payment.orderId);
}

async function handleSepGet(request: NextRequest) {
    const p = request.nextUrl.searchParams;

    const result = await handleSepCallback({
        Token: p.get("Token") ?? "",
        ResNum: p.get("ResNum") ?? "",
        RefNum: p.get("RefNum") ?? "",
        TraceNo: p.get("TraceNo") ?? undefined,
        State: p.get("State") ?? undefined,
        Status: p.get("Status") ?? undefined,
        TerminalId: p.get("TerminalId") ?? undefined,
        MID: p.get("MID") ?? undefined,
    });

    return resultRedirect(
        result.status,
        "orderId" in result ? result.orderId : undefined
    );
}

async function handleSepPost(form: FormData) {

    const result = await handleSepCallback({
        Token: String(form.get("Token") ?? ""),
        ResNum: String(form.get("ResNum") ?? ""),
        RefNum: String(form.get("RefNum") ?? ""),
        TraceNo: String(form.get("TraceNo") ?? ""),
        State: String(form.get("State") ?? ""),
        Status: String(form.get("Status") ?? ""),
        TerminalId: String(form.get("TerminalId") ?? ""),
        MID: String(form.get("MID") ?? ""),
    });

    return resultRedirect(
        result.status,
        "orderId" in result ? result.orderId : undefined
    );
}

export async function GET(request: NextRequest) {
    try {
        if (request.url.length > 8192) return new NextResponse(null, { status: 414 });
        const key = request.nextUrl.searchParams.get("Token") ?? pick(request.nextUrl.searchParams, "Authority");
        if (key && key.length <= 512) await limitRequest(request, "bank-callback", key, 20);
        if (request.nextUrl.searchParams.has("Token")) {
            return await handleSepGet(request);
        }

        return await handleCallback(parseGet(request));
    } catch (error) {
        const response = requestError(error);
        if (response) return response;
        console.error("Payment GET callback:", error);
        return resultRedirect("pending");
    }
}

export async function POST(request: NextRequest) {
    try {
        const form = await readForm(request, 16 * 1024);
        if (form.has("Token")) {
            const token = form.get("Token");
            if (typeof token !== "string" || token.length > 512) return resultRedirect("failed");
            await limitRequest(request, "bank-callback", token, 20);
            return await handleSepPost(form);
        }
        // Parse the already bounded form once; never clone and buffer the body twice.
        const payload = form.get("payload");
        if (typeof payload !== "string") return resultRedirect("failed");
        const parsed: unknown = JSON.parse(payload);
        if (!parsed || typeof parsed !== "object") return resultRedirect("failed");
        const value = parsed as { Data?: Record<string, unknown>; ReturnMessage?: { Status?: unknown } };
        const data = value.Data;
        if (!data || typeof data.Authority !== "string" || typeof data.MerchantId !== "string") return resultRedirect("failed");
        if (data.Authority.length > 512) return resultRedirect("failed");
        await limitRequest(request, "bank-callback", data.Authority, 20);
        return await handleCallback({
            authority: data.Authority, merchantId: data.MerchantId,
            orderId: typeof data.OrderId === "string" ? data.OrderId : undefined,
            refId: toRefId(data.RefId), status: typeof value.ReturnMessage?.Status === "string" ? value.ReturnMessage.Status : typeof data.Status === "string" ? data.Status : undefined
        });
    } catch (error) {
        const response = requestError(error);
        if (response) return response;
        console.error("Payment POST callback failed");
        return resultRedirect("pending");
    }
}
