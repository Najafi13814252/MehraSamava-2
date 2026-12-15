import { Suspense } from "react"
import Link from "next/link"
import { requireAdmin } from "@/lib/auth/admin"
import { getCategoriesForAdmin } from "@/data/category"
import { FREE_CATEGORY_ID } from "@/lib/categories"
import PageHeader from "../../_components/page-header"
import DataTable from "../../_components/data-table"
import Badge from "../../_components/badge"
import EmptyState from "@/components/feedback/empty-state"
import { Button } from "@/components/ui/button"
import { fa, formatDateTime } from "@/lib/format"
import CategoryForm from "./_components/category-form"
import CategoryActions from "./_components/category-actions"

export default function CategoriesPage() {
    return (
        <section className="space-y-6">
            <PageHeader title="دسته‌بندی‌ها" description="ساخت دسته‌بندی و نمایش کتاب‌ها بر اساس دسته در کتابخانه" />
            <Suspense fallback={<div className="skeleton h-40 rounded-lg" />}>
                <CategoryHandler />
            </Suspense>
        </section>
    )
}

async function CategoryHandler() {
    await requireAdmin()
    const categories = await getCategoriesForAdmin()

    return (
        <div className="space-y-6">
            <CategoryForm />

            {!categories.length ? (
                <EmptyState
                    title="هنوز دسته‌بندی‌ای ساخته نشده است"
                    description="از فرم بالا اولین دسته‌بندی را بسازید و سپس در فرم هر کتاب، آن را به دسته‌بندی وصل کنید."
                />
            ) : (
                <DataTable
                    rows={categories}
                    columns={[
                        {
                            header: "نام دسته‌بندی",
                            cell: (c) => (
                                <div className="flex items-center gap-2">
                                    <span className="font-medium">{c.name}</span>
                                    {c.id === FREE_CATEGORY_ID && <Badge tone="success">پیش‌فرض</Badge>}
                                </div>
                            ),
                        },
                        {
                            header: "کتاب‌ها",
                            cell: (c) => (
                                <Link href={`/library?category=${c.id}`} className="text-primary hover:underline">
                                    {fa(c._count.books)} کتاب
                                </Link>
                            ),
                        },
                        { header: "تاریخ ساخت", cell: (c) => formatDateTime(c.createdAt) },
                        {
                            header: "",
                            cell: (c) => (
                                <div className="flex justify-end gap-2">
                                    <Link href={`/library?category=${c.id}`}>
                                        <Button variant="user">کتاب‌های این دسته</Button>
                                    </Link>
                                    {c.id !== FREE_CATEGORY_ID && <CategoryActions id={c.id} name={c.name} />}
                                </div>
                            ),
                        },
                    ]}
                />
            )}

            <p className="text-xs leading-6 text-foreground-2">
                برای وصل کردن کتاب به دسته‌بندی، کتاب را در بخش «کتاب‌ها» ویرایش کنید و دسته‌بندی‌های موردنظر را انتخاب کنید.
                کتاب‌هایی که قیمت نهایی‌شان صفر است به‌صورت خودکار در دسته‌بندی «Free» دیده می‌شوند.
            </p>
        </div>
    )
}
