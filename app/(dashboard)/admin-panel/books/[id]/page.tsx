import { notFound } from "next/navigation"
import BookForm from "../_components/book-form"
import PageHeader from "@/app/(dashboard)/_components/page-header"
import { Suspense } from "react"
import { getEditedUser } from "@/data/dashboard"
import { getCategoriesForAdmin } from "@/data/category"

export default function EditBookPage({ params }: { params: Promise<{ id: string }> }) {
    return (
        <Suspense >
            <EditBookHandler params={params} />
        </Suspense>
    )
}

async function EditBookHandler({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params

    const [book, categories] = await Promise.all([
        getEditedUser(id),
        getCategoriesForAdmin(),
    ])
    if (!book) notFound()
    return (
        <>
            <PageHeader title={`ویرایش: ${book.title}`} />
            <BookForm
                bookId={book.id}
                categories={categories.map((c) => ({ id: c.id, name: c.name }))}
                initial={{
                    title: book.title,
                    description: book.description,
                    author: book.author,
                    narrator: book.narrator,
                    publisher: book.publisher,
                    audioPublishing: book.audioPublishing,
                    price: book.price,
                    discount: book.discount,
                    period: book.period,
                    priority: book.priority,
                    isPublished: book.isPublished,
                    imageUrl: book.imageUrl,
                    imageKey: book.imageKey,
                    chapters: book.chapters.map((c) => ({
                        id: c.id, title: c.title, audioKey: c.audioKey,
                        audioName: c.audioName, duration: c.duration,
                    })),
                    categoryIds: book.categories.map((c) => c.id),
                }}
            />
        </>
    )
}