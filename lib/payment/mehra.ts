import "server-only";

import { randomBytes } from "node:crypto";

const BASE_URL = (
    process.env.MEHRA_IPG_BASE_URL ?? "https://ipg.mehracard.ir"
).replace(/\/$/, "");

export function isMockMode() {
    return (
        process.env.MEHRA_MODE === "mock" &&
        process.env.NODE_ENV !== "production"
    );
}

export function getMerchantId() {
    const id = process.env.MEHRA_MERCHANT_ID;

    if (id) return id;
    if (isMockMode()) return "mock-merchant-id";

    throw new Error("MEHRA_MERCHANT_ID is not configured");
}

function getAppUrl() {
    const url = process.env.APP_URL?.replace(/\/$/, "");
    if (!url) throw new Error("APP_URL is not configured");
    return url;
}

async function readJson<T>(response: Response): Promise<T | null> {
    try {
        return (await response.json()) as T;
    } catch {
        return null;
    }
}

interface PaymentRequestResponse {
    data?: {
        code: number;
        message: string;
        authority: string;
        feeType: string;
        fee: number;
    } | null;
    errors?: string[] | null;
}

// 1) درخواست پرداخت — amount بر حسب «ریال»
export async function createMehraPayment({
    amount,
    description,
    orderId,
    callbackUrl,
    mobile,
}: {
    amount: number;
    description: string;
    orderId: string;
    callbackUrl: string;
    mobile?: string;
}) {
    if (!Number.isInteger(amount) || amount < 1000 || amount > 2147483647) {
        throw new Error("Invalid payment amount");
    }

    if (isMockMode()) {
        const authority =
            "A" + randomBytes(14).toString("hex").slice(0, 27) + "MzQ1Ng";
        return { authority, fee: 0, feeType: "Merchant" };
    }

    const response = await fetch(`${BASE_URL}/api/payment/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            MerchantId: getMerchantId(),
            Amount: amount,
            CallbackUrl: callbackUrl,
            Description: description.slice(0, 500),
            OrderId: orderId,
            ...(mobile ? { Metadata: { Mobile: mobile, Email: "" } } : {}),
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
    });

    const result = await readJson<PaymentRequestResponse>(response);

    if (!response.ok || result?.data?.code !== 100 || !result.data.authority) {
        throw new Error(
            JSON.stringify(result?.errors ?? result?.data ?? response.status)
        );
    }

    return {
        authority: result.data.authority,
        fee: result.data.fee,
        feeType: result.data.feeType,
    };
}

// 2) هدایت کاربر به صفحه درگاه
export function getMehraPaymentUrl(authority: string) {
    const encoded = encodeURIComponent(authority);

    if (isMockMode()) {
        return `${getAppUrl()}/api/payments/mock?authority=${encoded}`;
    }

    return `${BASE_URL}/pay/StartPayment?authority=${encoded}`;
}

// 4) تأیید تراکنش — اگر شبکه قطع شود throw می‌کند (نتیجه نامعلوم)

export async function verifyMehraPayment({
    authority,
    refId,
}: {
    authority: string;
    refId: number;
    expectedAmount?: number;
}) {
    if (isMockMode()) {
        return {
            success: true,
            code: 0,
            message: "mock",
            raw: null,
        };
    }

    const response = await fetch(`${BASE_URL}/api/Verify/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            MerchantId: getMerchantId(),
            Authority: authority,
            RefId: refId,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
    });

    const result = await readJson<{
        code?: number;
        message?: string;
        errors?: unknown[] | null;
    }>(response);

    const noErrors =
        result?.errors == null ||
        (Array.isArray(result.errors) && result.errors.length === 0);

    const success =
        response.ok &&
        result?.code === 0 &&
        noErrors;

    if (!success) {
        console.error(
            "Mehra verify failed:",
            response.status,
            JSON.stringify(result)
        );
    }

    return {
        success,
        code: result?.code,
        message: result?.message,
        raw: result,
    };
}
