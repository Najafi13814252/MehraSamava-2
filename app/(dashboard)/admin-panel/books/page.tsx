import Image from "next/image"
import Link from "next/link"

import { Button } from "@/components/ui/button"

import { formatDuration } from "@/lib/audio"
import PageHeader from "../../_components/page-header"
import DataTable from "../../_components/data-table"
import Badge from "../../_components/badge"
import BookRowActions from "./_components/book-row-actions"
import { getBooksInDashboard } from "@/data/dashboard"
import { Suspense } from "react"
import BookHandlerSkeleton from "./_components/book-skeleton"
import Pagination from "../../_components/pagination"
import { parsePage, fa } from "@/lib/format"

export default function BooksPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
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

async function BookHandler({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
    const sp = await searchParams
    const page = parsePage(sp.page)
    const { total, totalPages, books } = await getBooksInDashboard({ page })
    return (
        <>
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
                { header: "قیمت", cell: (b) => `${b.price.toLocaleString("fa-IR")} تومان` },
                { header: "تخفیف", cell: (b) => `${b.discount.toLocaleString("fa-IR")}٪` },
                {
                    header: "دسته‌بندی‌ها",
                    cell: (b) =>
                        b.categories.length
                            ? b.categories.map((c) => c.name).join("، ")
                            : "—",
                },
                { header: "فصل‌ها", cell: (b) => `${b._count.chapters.toLocaleString("fa-IR")} · ${formatDuration(b.durationSec)}` },
                { header: "فروش", cell: (b) => b._count.orderItems.toLocaleString("fa-IR") },
                {
                    header: "وضعیت",
                    cell: (b) => <Badge tone={b.isPublished ? "success" : "neutral"}>{b.isPublished ? "منتشرشده" : "پیش‌نویس"}</Badge>,
                },
                { header: "", cell: (b) => <BookRowActions id={b.id} isPublished={b.isPublished} /> },
            ]}
        />
        <Pagination page={page} totalPages={totalPages} basePath="/admin-panel/books" params={{}} />
        </>
    )
}