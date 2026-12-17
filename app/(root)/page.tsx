import { publicMetadata, serializeJsonLd, siteDescription, siteTitle, siteUrl } from "@/lib/seo"

export const metadata = publicMetadata(siteTitle, siteDescription, "/")

import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { getBooks, getPriorityBooks } from "@/data/book"
import { getActiveBanners } from "@/data/banner"
import { getHowItWorksSteps, getFaqs } from "@/data/home-content"
import { getMyLibraryBooks } from "@/data/users"
import { getCurrentUser } from "@/lib/auth/session"
import { getFinalPrice } from "@/lib/payment/pricing"
import { formatDuration } from "@/lib/audio"
import { buttonVariants } from "@/components/ui/button"
import BookSection from "@/components/book-section"
import EmptyState from "@/components/feedback/empty-state"
import PageLoading from "@/components/feedback/page-loading"
import ResumeListening from "@/components/resume-listening"

async function HomeContent() {
    await connection()
    const [books, priorityBooks, user, steps, faqs, banners] = await Promise.all([getBooks(), getPriorityBooks(), getCurrentUser(), getHowItWorksSteps(), getFaqs(), getActiveBanners()])
    const owned = user ? await getMyLibraryBooks() : []
    const featured = books[0]
    return <div className="space-y-12 sm:space-y-16">
        {user && <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">سلام {user.name}، خوش آمدید</h2><Link className="text-sm text-primary" href="/profile/my-library">کتابخانه من ←</Link></div><ResumeListening userId={user.id} fallbackBook={owned?.[0]} /></div>}
        {banners.length > 0 && <section className="flex flex-col gap-4">{banners.map((banner) => {
            const image = <Image src={banner.imageUrl} alt={banner.title} width={1200} height={400} sizes="(max-width: 900px) 100vw, 1100px" className="h-auto w-full rounded-2xl object-cover" />
            return <div key={banner.id}>{banner.link ? <Link href={banner.link}>{image}</Link> : image}</div>
        })}</section>}
        <section className="home-hero">
            <div className="space-y-6"><p className="eyebrow">باشگاه کتاب صوتی سماوا و مترو تهران</p><h1>مسیر هر روز،<br /><span className="text-primary">یک داستان تازه.</span></h1><p className="max-w-lg text-base leading-8 text-foreground-1">زمان رفت‌وآمد، فرصتی برای شنیدن است. کتاب همراهتان را انتخاب کنید، فصل‌به‌فصل گوش بدهید و در مسابقهٔ آن شرکت کنید.</p><div className="flex flex-wrap gap-3"><Link href={featured ? `/library/${featured.id}` : "/library"} className={buttonVariants({ size: "lg" })}>انتخاب کتاب و شروع شنیدن</Link><Link href="#how-it-works" className={buttonVariants({ variant: "outline", size: "lg" })}>چطور همراه شویم؟</Link></div><p className="text-xs leading-6 text-foreground-2">معرفی و جزئیات کتاب‌ها را بدون ثبت‌نام ببینید.</p></div>
            {featured ? <Link href={`/library/${featured.id}`} className="featured-book"><div className="relative mx-auto aspect-3/4 w-36 sm:w-48"><Image src={featured.imageUrl} alt={`جلد ${featured.title}`} fill priority sizes="200px" className="rounded-xl object-cover shadow-lg" /></div><div className="mt-5 space-y-2 text-center"><span className="eyebrow">پیشنهاد این دوره</span><h2 className="text-xl font-bold">{featured.title}</h2><p className="text-xs text-foreground-2">با صدای {featured.narrator} · {formatDuration(featured.durationSec)}</p><p className="font-bold text-primary">{getFinalPrice(featured).toLocaleString("fa-IR")} تومان {featured.discount > 0 && <span className="text-xs">· {featured.discount.toLocaleString("fa-IR")}٪ تخفیف</span>}</p><span className="block text-sm">آشنایی با کتاب ←</span></div></Link> : <EmptyState title="به‌زودی همراه تازه‌ای معرفی می‌کنیم" description="کتاب دورهٔ بعد هنوز منتشر نشده است. راهنمای باشگاه را در ادامه ببینید." />}
        </section>
        {steps.length > 0 && <section id="how-it-works" className="space-y-6"><div className="section-heading"><p className="eyebrow">از اولین انتخاب تا آخرین فصل</p><h2>سه قدم تا همراهی با کتاب</h2></div><ol className="grid gap-4 md:grid-cols-3">{steps.map((step, index) => <li key={step.id} className="rounded-2xl border border-gray-middle bg-white p-6"><span className="mb-4 inline-flex size-10 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">{(index + 1).toLocaleString("fa-IR")}</span><h3 className="font-bold">{step.title}</h3><p className="mt-2 text-sm leading-7 text-foreground-2">{step.description}</p></li>)}</ol></section>}
        {priorityBooks.length ? <BookSection eyebrow="همراه بعدی شما" title="کتاب‌های صوتی باشگاه" label="کتاب‌های صوتی باشگاه" href="/library" linkLabel="همهٔ کتاب‌ها ←" books={priorityBooks} /> : <EmptyState title="هنوز کتابی منتشر نشده است" description="پس از انتشار، کتاب‌ها همراه با قیمت و مشخصات در این بخش نمایش داده می‌شوند." />}
        {faqs.length > 0 && <section id="questions" className="mx-auto max-w-3xl space-y-5">
            <div className="section-heading">
                <h2>پرسش‌های متداول</h2>
            </div>{faqs.map((faq) => <details key={faq.id} className="rounded-xl border border-gray-middle p-5"><summary className="cursor-pointer font-medium">{faq.question}</summary><p className="mt-3 text-sm leading-8 text-foreground-2">{faq.answer}</p></details>)}
        </section>}
    </div>
}

export default function Home() {
    return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd({ "@context": "https://schema.org", "@type": "WebSite", name: "خط صوتی", alternateName: "باشگاه کتاب صوتی مترو", url: siteUrl(), inLanguage: "fa-IR" }) }} /><Suspense fallback={<PageLoading cards label="در حال آماده‌سازی پیشنهادهای باشگاه…" />}><HomeContent /></Suspense></>
}
