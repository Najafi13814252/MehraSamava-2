import { getMyPayments } from "@/data/users";
import {
    ArrowRight02Icon,
    ReceiptTextIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

const paymentStatusLabels = {
    PENDING: "در انتظار پرداخت",
    PAID: "پرداخت موفق",
    FAILED: "پرداخت ناموفق",
    CANCELLED: "پرداخت لغوشده",
    UNKNOWN: "وضعیت نامشخص",
} as const;

const paymentProviderLabels = {
    MEHRA: "درگاه مهرآ",
    ONLINE: "درگاه آنلاین",
} as const;

const dateFormatter = new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "medium",
    timeStyle: "short",
});

const numberFormatter = new Intl.NumberFormat("fa-IR");

export default async function UserPayments() {
    const payments = await getMyPayments();

    if (!payments) {
        return (
            <section className="py-6">
                <div className="flex items-center gap-2">
                    <Link href="/profile">
                        <HugeiconsIcon
                            icon={ArrowRight02Icon}
                            className="size-5"
                        />
                    </Link>
                    <h1 className="font-bold">تاریخچه پرداخت‌ها</h1>
                </div>

                <p className="py-10 text-center text-sm text-gray-500">
                    برای مشاهده تاریخچه پرداخت‌ها ابتدا وارد حساب کاربری شوید.
                </p>
                <Link href="/login" className="inline-flex min-h-11 items-center px-4 text-sm text-primary">ورود و مشاهده پرداخت‌ها</Link>
            </section>
        );
    }

    return (
        <section className="pb-10">
            {/* Header */}
            <div className="flex items-center gap-2 py-5">
                <Link href="/profile">
                    <HugeiconsIcon
                        icon={ArrowRight02Icon}
                        className="size-5"
                    />
                </Link>

                <h1 className="font-bold">تاریخچه پرداخت‌ها</h1>
            </div>

            <div className="mb-5 flex items-center justify-between">
                <p className="text-sm text-gray-500">
                    تمام تراکنش‌های حساب شما
                </p>

                <span className="text-xs text-gray-500">
                    {numberFormatter.format(payments.length)} تراکنش
                </span>
            </div>

            {payments.length === 0 ? (
                <div className="rounded-xl border border-gray-light px-4 py-10 text-center">
                    <HugeiconsIcon
                        icon={ReceiptTextIcon}
                        className="mx-auto mb-4 size-10 text-gray-400"
                    />

                    <p className="font-medium">
                        هنوز پرداختی ثبت نشده است
                    </p>

                    <p className="mt-2 text-sm text-gray-500">
                        بعد از انجام اولین خرید، تراکنش شما در این قسمت نمایش داده می‌شود.
                    </p>
                    <Link href="/library" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm text-white">انتخاب کتاب صوتی</Link>
                </div>
            ) : (
                <div className="space-y-3">
                    {payments.map((payment) => (
                        <div
                            key={payment.id}
                            className="rounded-xl border border-gray-light p-4"
                        >
                            <div className="flex items-center justify-between gap-3">
                                <p className="font-bold">
                                    {numberFormatter.format(
                                        payment.amount / 10
                                    )}{" "}
                                    تومان
                                </p>

                                <span
                                    className={`shrink-0 text-xs ${payment.status === "PAID"
                                        ? "text-green-600"
                                        : payment.status === "FAILED"
                                            ? "text-red-500"
                                            : payment.status === "CANCELLED"
                                                ? "text-gray-500"
                                                : "text-gray-500"
                                        }`}
                                >
                                    {paymentStatusLabels[payment.status]}
                                </span>
                            </div>

                            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-gray-500">
                                <span>
                                    {paymentProviderLabels[payment.provider]}
                                </span>

                                <span>
                                    {dateFormatter.format(payment.createdAt)}
                                </span>
                            </div>

                            {payment.refId !== null && (
                                <div className="mt-3 border-t border-gray-light pt-3">
                                    <p className="text-xs text-gray-500">
                                        کد پیگیری:{" "}
                                        <span className="text-foreground">
                                            {payment.refId.toString()}
                                        </span>
                                    </p>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
