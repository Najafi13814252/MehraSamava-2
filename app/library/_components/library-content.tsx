import { connection } from "next/server"
import { getCategories, getLibraryBooks, parseLibraryQuery } from "@/data/category"
import BookTile from "@/components/book-tile"
import EmptyState from "@/components/feedback/empty-state"
import Pagination from "@/app/(dashboard)/_components/pagination"
import { fa } from "@/lib/format"
import BookSearch from "./book-search"
import CategoryCarousel from "./category-carousel"

export default async function LibraryContent({
    searchParams,
}: {
    searchParams: Promise<{ q?: string; category?: string; page?: string }>
}) {
    await connection()
    const sp = await searchParams
    const { q, category, page } = parseLibraryQuery(sp)
    const [categories, result] = await Promise.all([
        getCategories(),
        getLibraryBooks({ q, category, page }),
    ])

    return (
        <div className="space-y-6">
            <CategoryCarousel categories={categories} active={category} query={q} />

            <div className="flex flex-wrap items-center justify-between gap-3">
                <BookSearch initialQuery={q} />
                <p className="text-xs text-foreground-2" role="status" aria-live="polite">
                    {fa(result.total)} کتاب
                </p>
            </div>

            {result.books.length ? (
                <>
                    <div className="book-grid">
                        {result.books.map((book) => (
                            <BookTile key={book.id} book={book} />
                        ))}
                    </div>
                    <Pagination
                        page={result.page}
                        totalPages={result.totalPages}
                        basePath="/library"
                        params={{ q: q || undefined, category: category || undefined }}
                    />
                </>
            ) : (
                <EmptyState
                    title="کتابی با این مشخصات پیدا نشد"
                    description="عبارت جستجو یا دسته‌بندی را تغییر دهید. اگر قبلاً خرید کرده‌اید، کتابخانه شخصی‌تان همچنان در دسترس است."
                    href="/profile/my-library"
                    action="رفتن به کتابخانه من"
                />
            )}
        </div>
    )
}
