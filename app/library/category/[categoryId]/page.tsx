import { connection } from "next/server"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { getCategoryBooks, getCategoryById, parseLibraryQuery } from "@/data/category"
import BookTile from "@/components/book-tile"
import EmptyState from "@/components/feedback/empty-state"
import PageLoading from "@/components/feedback/page-loading"
import { fa } from "@/lib/format"
import BookSearch from "../../_components/book-search"

async function CategoryContent({
    params,
    searchParams,
}: {
    params: Promise<{ categoryId: string }>
    searchParams: Promise<{ q?: string }>
}) {
    await connection()
    const { categoryId } = await params
    const category = await getCategoryById(categoryId)
    if (!category) notFound()

    const sp = await searchParams
    const { q } = parseLibraryQuery(sp)
    const books = await getCategoryBooks(category.id, q)

    return (
        <div className="space-y-6">
            <nav aria-label="مسیر صفحه" className="text-sm text-foreground-2">
                <ol className="flex flex-wrap items-center gap-2">
                    <li>
                        <Link href="/" className="hover:text-primary">خانه</Link>
                    </li>
                    <li aria-hidden="true">/</li>
                    <li>
                        <Link href="/library" className="hover:text-primary">کتاب‌های صوتی</Link>
                    </li>
                    <li aria-hidden="true">/</li>
                    <li>
                        <span aria-current="page" className="font-medium text-foreground">{category.name}</span>
                    </li>
                </ol>
            </nav>
            <h1 className="sr-only">{category.name}</h1>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <BookSearch initialQuery={q} />
                <p className="text-xs text-foreground-2" role="status" aria-live="polite">
                    {fa(books.length)} کتاب
                </p>
            </div>

            {books.length ? (
                <div className="book-grid">
                    {books.map((book) => (
                        <BookTile key={book.id} book={book} />
                    ))}
                </div>
            ) : (
                <EmptyState
                    title="کتابی با این مشخصات پیدا نشد"
                    description="عبارت جستجو را تغییر دهید یا به همهٔ کتاب‌های این دسته‌بندی برگردید."
                    href={`/library/category/${encodeURIComponent(category.id)}`}
                    action="حذف جستجو"
                />
            )}
        </div>
    )
}

export default function CategoryPage({
    params,
    searchParams,
}: {
    params: Promise<{ categoryId: string }>
    searchParams: Promise<{ q?: string }>
}) {
    return (
        <Suspense fallback={<PageLoading cards label="در حال دریافت کتاب‌های دسته‌بندی…" />}>
            <CategoryContent params={params} searchParams={searchParams} />
        </Suspense>
    )
}
