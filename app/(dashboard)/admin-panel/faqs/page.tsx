import { Suspense } from "react"
import { requireAdmin } from "@/lib/auth/admin"
import { getFaqs } from "@/data/home-content"
import PageHeader from "../../_components/page-header"
import EmptyState from "@/components/feedback/empty-state"
import FaqForm from "./_components/faq-form"
import FaqActions from "./_components/faq-actions"

export default function FaqsPage() {
    return (
        <section className="space-y-6">
            <PageHeader title="سوالات متداول" description="مدیریت پرسش‌ها و پاسخ‌های بخش سوالات متداول در صفحه‌ی اصلی" />
            <Suspense fallback={<div className="skeleton h-40 rounded-lg" />}>
                <FaqHandler />
            </Suspense>
        </section>
    )
}

async function FaqHandler() {
    await requireAdmin()
    const faqs = await getFaqs()

    return (
        <div className="space-y-6">
            <FaqForm />

            {!faqs.length ? (
                <EmptyState
                    title="هنوز سؤالی ثبت نشده است"
                    description="از فرم بالا اولین پرسش و پاسخ را اضافه کنید."
                />
            ) : (
                <div className="space-y-3">
                    {faqs.map((faq) => (
                        <div key={faq.id} className="bg-white border border-gray-middle rounded-lg p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="space-y-1">
                                <p className="font-bold text-sm">{faq.question}</p>
                                <p className="text-sm leading-7 text-foreground-2">{faq.answer}</p>
                            </div>
                            <FaqActions id={faq.id} question={faq.question} answer={faq.answer} />
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
