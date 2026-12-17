import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"

import { Button } from "@/components/ui/button"

import PageHeader from "../../_components/page-header"
import DataTable from "../../_components/data-table"
import Badge from "../../_components/badge"
import ListFilters from "../../_components/list-filters"
import BookRowActions from "./_components/book-row-actions"
import { getBooksInDashboard, parseBookSort, parseBookStatus, parseSortDir, type BookSort } from "@/data/dashboard"
import BookHandlerSkeleton from "./_components/book-skeleton"
import Pagination from "../../_components/pagination"
import { parsePage, fa, normalizeDigits } from "@/lib/format"

type BooksSearchParams = {
    page?: string
    q?: string
    status?: string
    sort?: string
    dir?: string
}

const bookStatuses: { value: string; label: string }[] = [
    { value: "published", label: "منتشرشده" },
    { value: "draft", label: "پیش‌نویس" },
]

export default function BooksPage({ searchParams }: { searchParams: Promise<BooksSearchParams> }) {
    return (
        <>
            <PageHeader
                title="کتاب‌ها"
                description="مدیریت کتاب‌های صوتی و فصل‌ها"
                action={<Link href="/admin-panel/books/new"><Button>کتاب جدید</Button></Link>}
            />
            <Suspense fallback={<BookHandlerSkeleton />}>
                <BookHandler searchParams={searchParams} />
            </Suspense>
        </>
    )
}

async function BookHandler({ searchParams }: { searchParams: Promise<BooksSearchParams> }) {
    const sp = await searchParams
    const page = parsePage(sp.page)
    const q = normalizeDigits((sp.q ?? "").trim())
    const status = parseBookStatus(sp.status)
    const sort = parseBookSort(sp.sort)
    const dir = parseSortDir(sp.dir)
    const { total, totalPages, books } = await getBooksInDashboard({ page, q, status, sort, dir })

    const sortHeader = (label: string, key: Exclude<BookSort, "createdAt">) => {
        const active = sort === key
        const params = new URLSearchParams()
        if (q) params.set("q", q)
        if (status) params.set("status", status)
        params.set("sort", key)
        params.set("dir", active && dir === "asc" ? "desc" : "asc")
        return (
            <Link href={`/admin-panel/books?${params.toString()}`} className="inline-flex items-center gap-1 hover:text-primary duration-150" title="مرتب‌سازی">
                <span>{label}</span>
                <span className={active ? "text-primary" : "opacity-40"}>{active && dir === "desc" ? "↓" : "↑"}</span>
            </Link>
        )
    }

    const sortParams = { sort: sort !== "createdAt" ? sort : undefined, dir: sort !== "createdAt" ? dir : undefined }

    return (
        <>
            <ListFilters
                action="/admin-panel/books"
                q={q}
                status={status}
                statuses={bookStatuses}
                placeholder="جست‌وجوی عنوان کتاب"
                hidden={sortParams}
            />

            <p className="text-xs text-foreground-2 mb-2">{fa(total)} کتاب</p>

            <DataTable
                rows={books}
                columns={[
                    {
                        header: "کتاب",
                        cell: (b) => (
                            <div className="flex items-center gap-x-3">
                                <div className="relative size-12 shrink-0">
                                    <Image src={b.imageUrl} alt="" fill className="rounded-md object-cover" />
                                </div>
                                <div>
                                    <p className="font-medium">{b.title}</p>
                                    <p className="text-xs text-foreground-2">دوره {b.period.toLocaleString("fa-IR")}</p>
                                </div>
                            </div>
                        ),
                    },
                    { header: sortHeader("قیمت", "price"), cell: (b) => `${b.price.toLocaleString("fa-IR")} تومان` },
                    { header: sortHeader("تخفیف", "discount"), cell: (b) => `${b.discount.toLocaleString("fa-IR")}٪` },
                    { header: sortHeader("فروش", "sales"), cell: (b) => b._count.orderItems.toLocaleString("fa-IR") },
                    { header: sortHeader("اولویت", "priority"), cell: (b) => b.priority.toLocaleString("fa-IR") },
                    {
                        header: "وضعیت",
                        cell: (b) => <Badge tone={b.isPublished ? "success" : "neutral"}>{b.isPublished ? "منتشرشده" : "پیش‌نویس"}</Badge>,
                    },
                    { header: "", cell: (b) => <BookRowActions id={b.id} isPublished={b.isPublished} /> },
                ]}
            />
            <Pagination
                page={page}
                totalPages={totalPages}
                basePath="/admin-panel/books"
                params={{ q, status, ...sortParams }}
            />
        </>
    )
}
