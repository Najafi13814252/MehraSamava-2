import { requireAdmin } from "@/lib/auth/admin"
import { getCategoriesForAdmin } from "@/data/category"
import BookForm from "../_components/book-form"
import PageHeader from "@/app/(dashboard)/_components/page-header"

export default async function NewBookPage() {
    await requireAdmin()
    const categories = await getCategoriesForAdmin()
    return (
        <>
            <PageHeader title="کتاب جدید" />
            <BookForm
                categories={categories.map((c) => ({ id: c.id, name: c.name }))}
                initial={{
                    title: "", description: "", author: "", narrator: "",
                    publisher: "", audioPublishing: "سماوا",
                    price: 0, discount: 0, period: 1, priority: 0, isPublished: false,
                    imageUrl: "", imageKey: "", chapters: [], categoryIds: [],
                }}
            />
        </>
    )
}
