import { Suspense } from "react"
import { requireAdmin } from "@/lib/auth/admin"
import { getHowItWorksSteps } from "@/data/home-content"
import PageHeader from "../../_components/page-header"
import EmptyState from "@/components/feedback/empty-state"
import StepForm from "./_components/step-form"
import StepActions from "./_components/step-actions"

export default function HowItWorksPage() {
    return (
        <section className="space-y-6">
            <PageHeader title="نقشه راه" description="مدیریت قدم‌ها در صفحه‌ی اصلی" />
            <Suspense fallback={<div className="skeleton h-40 rounded-lg" />}>
                <StepHandler />
            </Suspense>
        </section>
    )
}

async function StepHandler() {
    await requireAdmin()
    const steps = await getHowItWorksSteps()

    return (
        <div className="space-y-6">
            <StepForm />

            {!steps.length ? (
                <EmptyState
                    title="هنوز قدمی ثبت نشده است"
                    description="از فرم بالا اولین قدم را اضافه کنید. ترتیب نمایش در صفحه‌ی اصلی به همین ترتیب افزودن است."
                />
            ) : (
                <ol className="space-y-3">
                    {steps.map((step, index) => (
                        <li
                            key={step.id}
                            className="bg-white border border-gray-middle rounded-lg p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
                        >
                            <div className="flex gap-3">
                                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">
                                    {(index + 1).toLocaleString("fa-IR")}
                                </span>
                                <div className="space-y-1">
                                    <p className="font-bold text-sm">{step.title}</p>
                                    <p className="text-sm leading-7 text-foreground-2">{step.description}</p>
                                </div>
                            </div>
                            <StepActions id={step.id} title={step.title} description={step.description} />
                        </li>
                    ))}
                </ol>
            )}
        </div>
    )
}
