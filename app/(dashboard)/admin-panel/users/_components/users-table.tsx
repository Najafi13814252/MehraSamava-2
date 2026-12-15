import Link from "next/link"
import { getUsers } from "@/data/users"
import { fa, formatDateTime, normalizeDigits, parsePage } from "@/lib/format"
import { Button } from "@/components/ui/button"
import ListFilters from "@/app/(dashboard)/_components/list-filters"
import DataTable from "@/app/(dashboard)/_components/data-table"
import Badge from "@/app/(dashboard)/_components/badge"
import Pagination from "@/app/(dashboard)/_components/pagination"
import { getCurrentUser } from "@/lib/auth/session"
import RoleSelect from "./role-select"

export default async function UsersTable({
    searchParams,
}: {
    searchParams: Promise<{ q?: string; page?: string }>
}) {
    const sp = await searchParams
    const q = normalizeDigits((sp.q ?? "").trim())
    const page = parsePage(sp.page)

    const { total, totalPages, users } = await getUsers({ q, page })
    const currentUser = await getCurrentUser()

    return (
        <>
            <ListFilters action="/admin-panel/users" q={q} placeholder="جست‌وجوی نام یا شماره موبایل" />

            <p className="text-xs text-foreground-2 mb-2">{fa(total)} کاربر</p>

            <DataTable
                rows={users}
                columns={[
                    { header: "نام", cell: (u) => u.name },
                    { header: "موبایل", cell: (u) => <span dir="ltr">{u.mobile}</span> },
                    { header: "عضویت", cell: (u) => formatDateTime(u.createdAt) },
                    {
                        header: "نقش",
                        cell: (u) => (
                            <RoleSelect userId={u.id} role={u.role} disabled={u.id === currentUser?.id} />
                        ),
                    },
                    {
                        header: "خرید موفق",
                        cell: (u) => {
                            const paid = u.orders.filter((o) => o.status === "PAID")
                            if (paid.length === 0) return <Badge>ندارد</Badge>
                            const sum = paid.reduce((s, o) => s + o.amount, 0)
                            return <Badge tone="success">{fa(paid.length)} سفارش · {fa(sum)} تومان</Badge>
                        },
                    },
                    {
                        header: "",
                        cell: (u) => (
                            <div className="flex justify-end">
                                <Link href={`/admin-panel/users/${u.id}`}><Button variant="user">جزئیات</Button></Link>
                            </div>
                        ),
                    },
                ]}
            />

            <Pagination page={page} totalPages={totalPages} basePath="/admin-panel/users" params={{ q }} />
        </>
    )
}