import { connection } from "next/server"
import { getCategories, getCategorySections, getLibraryBooks, parseLibraryQuery } from "@/data/category"
import BookTile from "@/components/book-tile"
import EmptyState from "@/components/feedback/empty-state"
import Pagination from "@/app/(dashboard)/_components/pagination"
import { fa } from "@/lib/format"
import BookSearch from "./book-search"
import CategoryCarousel from "./category-carousel"
import BookSection from "@/components/book-section"

export default async function LibraryContent({
    searchParams,
}: {
    searchParams: Promise<{ q?: string; category?: string; page?: string }>
}) {
    await connection()
    const sp = await searchParams
    const { q, category, page } = parseLibraryQuery(sp)
    const showSections = !q && !category
    const [categories, result, sections] = await Promise.all([
        getCategories(),
        getLibraryBooks({ q, category, page }),
        showSections ? getCategorySections(10) : Promise.resolve([]),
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

            {showSections && sections.length > 0 && (
                <div className="space-y-10">
                    {sections.map((section) => (
                        <BookSection
                            key={section.id}
                            title={section.name}
                            href={`/library/category/${encodeURIComponent(section.id)}`}
                            linkLabel="مشاهده همه ←"
                            books={section.books}
                        />
                    ))}
                </div>
            )}

            {!showSections && result.books.length ? (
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
            ) : !showSections ? (
                <EmptyState
                    title="کتابی با این مشخصات پیدا نشد"
                    description="عبارت جستجو یا دسته‌بندی را تغییر دهید. اگر قبلاً خرید کرده‌اید، کتابخانه شخصی‌تان همچنان در دسترس است."
                    href="/profile/my-library"
                    action="رفتن به کتابخانه من"
                />
            ) : null}
        </div>
    )
}
