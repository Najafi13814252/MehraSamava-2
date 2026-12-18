import { getBookById, getBookChapters } from "@/data/book"
import Image from "next/image"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { getFinalPrice } from "@/lib/payment/pricing"
import { getCurrentUser } from "@/lib/auth/session"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { hasPurchasedBook } from "@/data/order"
import { isInCart } from "@/data/cart"
import { formatDuration } from "@/lib/audio"
import { loginHref } from "@/lib/navigation"
import { prisma } from "@/lib/prisma"
import EmptyState from "@/components/feedback/empty-state"
import AddToCartButton from "./add-to-cart-button"

export default async function BookDetails({ params }: { params: Promise<{ bookId: string }> }) {
    await connection()
    const { bookId } = await params
    const [book, user] = await Promise.all([getBookById(bookId), getCurrentUser()])
    if (!book) notFound()
    const isPurchased = user ? await hasPurchasedBook(user.id, book.id) : false
    const canListen = isPurchased || user?.role === "ADMIN"
    const inCart = user && !isPurchased ? await isInCart(user.id, book.id) : false
    const [chapters, contest] = await Promise.all([
        getBookChapters(bookId),
        prisma.contest.findFirst({ where: { bookId, isActive: true, startsAt: { lte: new Date() }, endsAt: { gte: new Date() } }, select: { title: true, endsAt: true } }),
    ])
    return <article className="space-y-8">
        <nav aria-label="مسیر صفحه" className="flex flex-wrap gap-2 text-xs text-foreground-2"><Link href="/library">کتاب‌های صوتی</Link><span aria-hidden="true">/</span><span>{book.title}</span></nav>
        <div className="mx-auto max-w-2xl space-y-6">
            <div className="rounded-3xl bg-gray-light p-6 sm:p-10"><div className="relative mx-auto aspect-3/4 w-36 sm:w-full sm:max-w-52"><Image src={book.imageUrl} fill sizes="260px" priority alt={`جلد ${book.title}`} className="rounded-xl object-cover shadow-lg" /></div></div>
            <div className="flex items-start justify-between gap-4">
                <h1 className="text-2xl font-bold leading-relaxed">{book.title}</h1>
                <span className="shrink-0 rounded-full bg-gray-light px-3 py-1 text-xs font-medium text-foreground-2">دوره {book.period.toLocaleString("fa-IR")}</span>
            </div>
            <p className="text-sm text-foreground-2 line-clamp-2">{book.description}</p>
            <dl className="divide-y divide-gray-light rounded-2xl text-sm">
                <h2 className="text-lg font-bold pb-4">درباره کتاب</h2>
                <div className="flex items-center gap-3 py-3"><dt className="text-foreground-2">نویسنده</dt><dd className="font-medium">{book.author}</dd></div>
                <div className="flex items-center gap-3 py-3"><dt className="text-foreground-2">گوینده</dt><dd className="font-medium">{book.narrator}</dd></div>
                <div className="flex items-center gap-3 py-3"><dt className="text-foreground-2">ناشر</dt><dd className="font-medium">{book.publisher}</dd></div>
                <div className="flex items-center gap-3 py-3"><dt className="text-foreground-2">نشر صوتی</dt><dd className="font-medium">{book.audioPublishing}</dd></div>
                <div className="flex items-center gap-3 py-3"><dt className="text-foreground-2">مدت شنیدن</dt><dd className="font-medium">{formatDuration(book.durationSec)}</dd></div>
                <div className="flex items-center gap-3 py-3"><dt className="text-foreground-2">تعداد فصل‌ها</dt><dd className="font-medium">{chapters.length.toLocaleString("fa-IR")} فصل</dd></div>
            </dl>
            <section className="space-y-3"><h2 className="text-lg font-bold">درباره کتاب</h2><p className="whitespace-pre-line text-sm leading-8 text-foreground-1">{book.description}</p></section>
        </div>
        <section className="space-y-4"><h2 className="text-lg font-bold">فهرست فصل‌ها</h2>{chapters.length ? <ol className="divide-y divide-gray-light rounded-2xl border border-gray-middle px-5">{chapters.map((chapter, i) => <li key={chapter.id} className="flex items-center justify-between gap-3 py-4"><div className="flex items-center gap-3"><span className="text-xs text-foreground-2">{(i + 1).toLocaleString("fa-IR")}</span>{canListen ? <Link className="text-sm text-primary" href={`/library/${bookId}/listen?chapter=${chapter.id}`}>{chapter.title} · پخش</Link> : <span className="text-sm">{chapter.title}</span>}</div><span dir="ltr" className="shrink-0 text-xs text-foreground-2">{formatDuration(chapter.duration)}</span></li>)}</ol> : <EmptyState title="هنوز فصلی منتشر نشده است" description="پس از آماده‌شدن فایل‌های صوتی، فهرست فصل‌ها در این قسمت نمایش داده می‌شود." href="/library" action="دیدن کتاب‌های دیگر" />}</section>
        <div className="sticky bottom-0 z-10 rounded-t-2xl border border-gray-middle bg-white/95 p-4 shadow-lg backdrop-blur sm:rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-4">
                {canListen ? <><div><p className="font-bold">{isPurchased ? "این کتاب در کتابخانهٔ شماست" : "دسترسی مدیریت به کتاب"}</p><p className="mt-2 text-xs text-foreground-2">فصل‌ها را به ترتیب یا از فهرست پخش کنید.</p></div><Link href={`/library/${bookId}/listen`} className={buttonVariants({ size: "lg" })}>شروع شنیدن</Link></> : <><div>{book.discount > 0 && <p className="mb-1 text-xs text-foreground-2"><del>{book.price.toLocaleString("fa-IR")}</del> · {book.discount.toLocaleString("fa-IR")}٪ تخفیف</p>}<p className="text-lg font-bold">{getFinalPrice(book).toLocaleString("fa-IR")} تومان</p><p className="mt-1 text-xs text-foreground-2">دسترسی به تمام فصل‌ها پس از تأیید پرداخت</p></div>{!user ? <Link href={loginHref(`/library/${bookId}`)} className={buttonVariants({ size: "lg" })}>ورود و خرید کتاب</Link> : inCart ? <Link href="/cart" className={buttonVariants({ variant: "outline", size: "lg" })}>مشاهده سبد خرید</Link> : <AddToCartButton bookId={bookId} />}</>}
            </div>
        </div>
        {contest && <section className="rounded-2xl bg-primary/5 p-6"><p className="eyebrow">پس از شنیدن کتاب</p><h2 className="mt-2 text-lg font-bold">{contest.title}</h2><p className="my-3 text-sm leading-7">مهلت شرکت تا {contest.endsAt.toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" })}. شرایط خرید و روش‌های شرکت را پیش از ثبت بخوانید.</p><Link href="/contest" className={buttonVariants({ variant: "outline" })}>دیدن شرایط مسابقه</Link></section>}
    </article>
}
