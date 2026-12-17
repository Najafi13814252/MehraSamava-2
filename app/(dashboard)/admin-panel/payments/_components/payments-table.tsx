// payments/_components/payments-table.tsx
import Link from "next/link"
import { getPayments, parseStatus } from "@/data/payments"
import { fa, formatDateTime, normalizeDigits, parsePage } from "@/lib/format"
import VerifyButton from "./verify-button"
import ListFilters from "@/app/(dashboard)/_components/list-filters"
import PaymentStatusBadge, { paymentStatuses } from "@/app/(dashboard)/_components/payment-status-badge"
import DataTable from "@/app/(dashboard)/_components/data-table"
import Pagination from "@/app/(dashboard)/_components/pagination"

export default async function PaymentsTable({
    searchParams,
}: {
    searchParams: Promise<{ q?: string; page?: string; status?: string }>
}) {
    const sp = await searchParams
    const q = normalizeDigits((sp.q ?? "").trim())
    const status = parseStatus(sp.status)
    const page = parsePage(sp.page)

    const { total, totalPages, payments } = await getPayments({ q, page, status })

    return (
        <>
            <ListFilters
                action="/admin-panel/payments"
                q={q}
                status={status}
                statuses={paymentStatuses}
                placeholder="نام، موبایل، Authority، RefId یا شماره سفارش"
            />

            <p className="text-xs text-foreground-2 mb-2">{fa(total)} تراکنش</p>

            <DataTable
                rows={payments}
                columns={[
                    { header: "زمان", cell: (p) => formatDateTime(p.createdAt) },
                    {
                        header: "کاربر",
                        cell: (p) => (
                            <Link href={`/admin-panel/users/${p.order.user.id}`} className="hover:text-primary duration-150">
                                <p>{p.order.user.name}</p>
                                <p dir="ltr" className="text-xs text-foreground-2 text-right">{p.order.user.mobile}</p>
                            </Link>
                        ),
                    },
                    { header: "کتاب", cell: (p) => p.order.items.map((i) => i.title).join("، ") },
                    { header: "مبلغ", cell: (p) => `${fa(p.amount / 10)} تومان` },
                    {
                        header: "وضعیت",
                        cell: (p) => (
                            <span title={p.gatewayMessage ?? undefined}>
                                <PaymentStatusBadge status={p.status} />
                            </span>
                        ),
                    },
                    { header: "RefId", cell: (p) => (p.refId != null ? <span dir="ltr">{String(p.refId)}</span> : "—") },
                    { header: "درگاه", cell: (p) => (p.provider === "MEHRA" ? "مهرا" : "شتاب") },
                    {
                        header: "",
                        cell: (p) =>
                            p.status === "UNKNOWN" || (p.status === "PENDING" && p.refId != null)
                                ? <VerifyButton id={p.id} />
                                : null,
                    },
                ]}
            />

            <Pagination
                page={page}
                totalPages={totalPages}
                basePath="/admin-panel/payments"
                params={{ q, status }}
            />
        </>
    )
}