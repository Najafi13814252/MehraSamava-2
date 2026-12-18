"use client"

import { useState } from "react"
import Image from "next/image"
import Link from "next/link"

import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/cn"
import { errorMessage } from "@/lib/ui-error"

type Method = "mehra" | "online"

const methods: {
    id: Method
    title: string
    description: string
}[] = [
    {
        id: "mehra",
        title: "پرداخت با مهراکارت",
        description: "پرداخت آسان با مهرا",
    },
    {
        id: "online",
        title: "پرداخت آنلاین",
        description: "خرید از طریق کارت‌های بانکی",
    },
]

function CheckoutForm() {
    const [method, setMethod] = useState<Method | null>(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState("")

    async function handleConfirm() {
        if (!method || loading) return

        setError("")
        setLoading(true)

        try {
            const response = await fetch("/api/payments", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ method }),
            })

            const result = await response.json().catch(() => null)

            if (!response.ok || !result?.paymentUrl) {
                throw new Error(
                    result?.message || "خطا در ایجاد پرداخت"
                )
            }

            window.location.assign(result.paymentUrl)
        } catch (err) {
            setError(
                errorMessage(err, "ارتباط با سرویس پرداخت برقرار نشد. اتصال را بررسی و دوباره تلاش کنید.")
            )
            setLoading(false)
        }
    }

    return (
        <>
            <section className="space-y-3">
                <h2 className="text-lg font-bold">روش پرداخت</h2>

                {methods.map((item) => (
                    <label
                        key={item.id}
                        className={cn(
                            "flex items-center gap-x-3 rounded-lg border bg-white p-3 transition-colors cursor-pointer",
                            method === item.id
                                ? "border-primary"
                                : "border-gray-middle",
                            loading && "pointer-events-none opacity-60"
                        )}
                    >
                        {item.id === "mehra" ? (
                            <Image
                                src="/mehra-logo.svg"
                                width={40}
                                height={40}
                                alt="مهراکارت"
                            />
                        ) : (
                            <Image
                                src="/sep-logo.png"
                                width={40}
                                height={40}
                                alt="sep"
                            />
                        )}

                        <div className="flex-1">
                            <p className="text-sm font-bold">
                                {item.title}
                            </p>

                            <p className="text-xs text-foreground-2">
                                {item.description}
                            </p>
                        </div>

                        <input
                            type="radio"
                            name="method"
                            value={item.id}
                            checked={method === item.id}
                            disabled={loading}
                            onChange={() => setMethod(item.id)}
                            className="size-5 accent-primary"
                        />
                    </label>
                ))}

                {error && (
                    <p role="alert" className="text-sm text-red-500">
                        {error}
                    </p>
                )}
            </section>

            <div className="transaction-actions">
                <Button
                    onClick={handleConfirm}
                    disabled={!method || loading}
                    className="flex-1 py-3 disabled:opacity-50"
                >
                    {loading ? "در حال انتقال..." : "پرداخت"}
                </Button>

                <Link
                    href="/cart"
                    aria-disabled={loading}
                    className={cn(
                        buttonVariants({ variant: "outline" }),
                        "flex-1 py-3 text-center",
                        loading && "pointer-events-none opacity-50"
                    )}
                >
                    بازگشت به سبد
                </Link>
            </div>
        </>
    )
}

export default CheckoutForm
