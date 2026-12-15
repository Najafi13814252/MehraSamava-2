
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { safeReturnTo } from "@/lib/navigation";
import { normalizeDigits } from "@/lib/format";
import { errorMessage } from "@/lib/ui-error";

type Step = "mobile" | "register" | "verify";

function LoginPage() {
    const router = useRouter();

    const [step, setStep] = useState<Step>("mobile");

    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [code, setCode] = useState("");

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [resendIn, setResendIn] = useState(0);
    const [debugCode, setDebugCode] = useState("");
    useEffect(() => {
        if (resendIn <= 0) return;
        const timer = setTimeout(() => setResendIn(value => value - 1), 1000);
        return () => clearTimeout(timer);
    }, [resendIn]);

    // ارسال درخواست
    const sendOtp = async (userName?: string) => {
        const response = await fetch("/api/send-otp", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                mobile: phone,
                ...(userName ? { name: userName } : {}),
            }),
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.message || "ارسال کد تأیید ناموفق بود."
            );
        }

        if (
            process.env.NODE_ENV === "development" &&
            result.debugOtp
        ) {
            setDebugCode(result.debugOtp);
        }

        setCode("");
        setStep("verify");
        setResendIn(60);
    };

    // مرحله اول: بررسی شماره موبایل
    const handleCheckMobile = async (
        e: React.FormEvent<HTMLFormElement>
    ) => {
        e.preventDefault();

        if (loading) return;

        setError("");

        if (!/^09\d{9}$/.test(phone)) {
            setError("شماره موبایل معتبر نیست.");
            return;
        }

        try {
            setLoading(true);

            const response = await fetch("/api/check-mobile", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ mobile: phone }),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "بررسی شماره موبایل ناموفق بود."
                );
            }

            if (result.exists) {
                // کاربر قبلاً ثبت‌نام کرده؛ نام از دیتابیس خوانده می‌شود.
                await sendOtp();
            } else {
                setStep("register");
            }
        } catch (error) {
            setError(
                errorMessage(error, "ارتباط برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.")
            );
        } finally {
            setLoading(false);
        }
    };

    // مرحله دوم: ثبت نام و ارسال OTP
    const handleRegister = async (
        e: React.FormEvent<HTMLFormElement>
    ) => {
        e.preventDefault();

        if (loading) return;

        setError("");

        const normalizedName = name.trim();

        if (normalizedName.length < 2) {
            setError("نام باید حداقل ۲ کاراکتر باشد.");
            return;
        }

        try {
            setLoading(true);
            await sendOtp(normalizedName);
        } catch (error) {
            setError(
                errorMessage(error, "ارتباط برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره کد بگیرید.")
            );
        } finally {
            setLoading(false);
        }
    };

    // مرحله سوم: تأیید OTP
    const handleVerifyOtp = async (
        e: React.FormEvent<HTMLFormElement>
    ) => {
        e.preventDefault();

        if (loading) return;

        setError("");

        if (!/^\d{6}$/.test(code)) {
            setError("کد تأیید باید ۶ رقم باشد.");
            return;
        }

        try {
            setLoading(true);

            const response = await fetch("/api/verify-otp", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    mobile: phone,
                    code,
                }),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "کد تأیید نامعتبر است."
                );
            }

            router.replace(safeReturnTo(new URLSearchParams(window.location.search).get("next")));
            router.refresh();
        } catch (error) {
            setError(
                errorMessage(error, "ارتباط برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.")
            );
        } finally {
            setLoading(false);
        }
    };

    // بازگشت به مرحله قبل
    const handleBack = () => {
        if (loading) return;

        setError("");
        setCode("");

        if (step === "verify") {
            setStep("mobile");
        } else if (step === "register") {
            setStep("mobile");
        }
    };

    return (
        <form
            onSubmit={
                step === "mobile"
                    ? handleCheckMobile
                    : step === "register"
                        ? handleRegister
                        : handleVerifyOtp
            }
            aria-busy={loading}
            className="mx-auto my-8 flex w-full max-w-md flex-col items-center gap-y-5 rounded-2xl border border-gray-middle bg-white p-6 sm:my-14 sm:p-8"
        >
            <Image
                src="/mehra-logo.svg"
                className="mx-auto"
                width={80}
                height={80}
                alt="خط صوتی"
            />

            <h1 className="text-xl font-bold">ورود به خط صوتی</h1>

            {/* مرحله اول: شماره موبایل */}
            {step === "mobile" && (
                <>
                    <span>
                        برای ورود یا عضویت، شماره موبایل خود را وارد کنید.
                    </span>

                    <div className="flex flex-col gap-2 w-full">
                        <label
                            htmlFor="phone"
                            className="text-xs text-foreground-1"
                        >
                            شماره همراه
                        </label>

                        <input
                            type="tel"
                            id="phone"
                            dir="ltr"
                            inputMode="numeric"
                            autoComplete="tel"
                            maxLength={11}
                            value={phone}
                            onChange={(e) =>
                                setPhone(
                                    normalizeDigits(e.target.value)
                                        .replace(/\D/g, "")
                                        .slice(0, 11)
                                )
                            }
                            placeholder="09123456789"
                            className="bg-gray-light border border-gray-middle rounded-lg py-2 px-3 outline-none focus:border-gray-400"
                            disabled={loading}
                        />
                    </div>

                    {error && (
                        <p
                            role="alert"
                            className="text-sm text-red-500 w-full"
                        >
                            {error}
                        </p>
                    )}

                    <Button
                        type="submit"
                        disabled={loading || phone.length !== 11}
                        className="w-full mt-4"
                    >
                        {loading
                            ? "در حال بررسی..."
                            : "ادامه"}
                    </Button>
                </>
            )}

            {/* مرحله دوم: نام کاربر جدید */}
            {step === "register" && (
                <>
                    <span>
                        برای ورود یا عضویت، نام خود را وارد کنید.
                    </span>

                    <p dir="ltr" className="font-medium">
                        {phone}
                    </p>

                    <div className="flex flex-col gap-2 w-full">
                        <label
                            htmlFor="name"
                            className="text-xs text-foreground-1"
                        >
                            نام
                        </label>

                        <input
                            type="text"
                            id="name"
                            autoComplete="name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="نام خود را وارد کنید"
                            className="bg-gray-light border border-gray-middle rounded-lg py-2 px-3 outline-none focus:border-gray-400"
                            disabled={loading}
                        />
                    </div>

                    {error && (
                        <p
                            role="alert"
                            className="text-sm text-red-500 w-full"
                        >
                            {error}
                        </p>
                    )}

                    <Button
                        type="submit"
                        disabled={loading || name.trim().length < 2}
                        className="w-full mt-4"
                    >
                        {loading
                            ? "در حال ارسال..."
                            : "دریافت کد تأیید"}
                    </Button>

                    <button
                        type="button"
                        onClick={handleBack}
                        disabled={loading}
                        className="text-sm text-gray-500 hover:text-gray-800"
                    >
                        تغییر شماره موبایل
                    </button>
                </>
            )}

            {/* مرحله سوم: تأیید OTP */}
            {step === "verify" && (
                <>
                    <span>
                        کد تأیید ارسال‌شده به شماره زیر را وارد کنید.
                    </span>

                    <p dir="ltr" className="font-medium">
                        {phone}
                    </p>

                    <div className="flex flex-col gap-1 w-full">
                        <label
                            htmlFor="code"
                            className="text-sm"
                        >
                            کد تأیید
                        </label>

                        <input
                            type="text"
                            id="code"
                            dir="ltr"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={code}
                            onChange={(e) =>
                                setCode(
                                    normalizeDigits(e.target.value)
                                        .replace(/\D/g, "")
                                        .slice(0, 6)
                                )
                            }
                            placeholder="------"
                            className="bg-gray-100 border border-gray-200 rounded py-2 px-3 text-center tracking-[0.5em] outline-none focus:border-gray-400"
                            disabled={loading}
                            autoFocus
                        />
                    </div>

                    {error && (
                        <p
                            role="alert"
                            className="text-sm text-red-500 w-full"
                        >
                            {error}
                        </p>
                    )}

                    <Button
                        type="submit"
                        disabled={loading || code.length !== 6}
                        className="w-full mt-4"
                    >
                        {loading
                            ? "در حال بررسی..."
                            : "تأیید و ورود"}
                    </Button>

                    <button
                        type="button"
                        onClick={handleBack}
                        disabled={loading}
                        className="text-sm text-gray-500 hover:text-gray-800"
                    >
                        تغییر شماره موبایل
                    </button>
                    {debugCode && <p className="text-xs text-foreground-2">محیط آزمایشی؛ کد ورود: <b dir="ltr">{debugCode}</b></p>}
                    <button type="button" className="text-sm text-primary" disabled={loading || resendIn > 0} onClick={async () => {
                        setError(""); setLoading(true);
                        try { await sendOtp(name.trim()); } catch (error) { setError(error instanceof Error ? error.message : "ارسال مجدد انجام نشد."); } finally { setLoading(false); }
                    }}>{resendIn > 0 ? `ارسال مجدد تا ${resendIn.toLocaleString("fa-IR")} ثانیه دیگر` : "ارسال مجدد کد"}</button>
                </>
            )}
        </form>
    );
}

export default LoginPage;
