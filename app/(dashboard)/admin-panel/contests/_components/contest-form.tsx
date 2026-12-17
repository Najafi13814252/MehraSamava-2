"use client"

import { useCallback, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import type { ContestFormValues } from "@/schemas/contest"
import { saveContest } from "@/app/actions/contest"
import JalaliDateTimePicker from "@/components/custom/jalali-datetime-picker"


const inputClass =
    "bg-gray-light border border-gray-middle rounded-lg py-2 px-3 outline-none focus:border-gray-400 text-sm w-full"

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex flex-col gap-1.5">
            <label className="text-xs text-foreground-1">{label}</label>
            {children}
        </div>
    )
}

export default function ContestForm({
    initial, books, contestId, questionsLocked = false,
}: {
    initial: ContestFormValues
    books: { id: string; title: string }[]
    contestId?: string
    questionsLocked?: boolean
}) {
    const router = useRouter()
    const [form, setForm] = useState(initial)
    const [error, setError] = useState("")
    const [pending, start] = useTransition()

    const set = useCallback(<K extends keyof ContestFormValues>(k: K, v: ContestFormValues[K]) =>
        setForm((f) => ({ ...f, [k]: v })), [])
    const setStartsAt = useCallback((v: string) => set("startsAt", v), [set])
    const setEndsAt = useCallback((v: string) => set("endsAt", v), [set])

    // ── جایزه‌ها
    const addPrize = () => set("prizes", [...form.prizes, { title: "", quantity: 1 }])
    const patchPrize = (i: number, p: Partial<ContestFormValues["prizes"][number]>) =>
        set("prizes", form.prizes.map((x, idx) => (idx === i ? { ...x, ...p } : x)))
    const removePrize = (i: number) => set("prizes", form.prizes.filter((_, idx) => idx !== i))

    // ── سؤال‌ها
    const addQuestion = () =>
        set("questions", [...form.questions, { text: "", options: ["", "", "", ""], correctIndex: 0 }])
    const patchQuestion = (i: number, q: Partial<ContestFormValues["questions"][number]>) =>
        set("questions", form.questions.map((x, idx) => (idx === i ? { ...x, ...q } : x)))
    const patchOption = (qi: number, oi: number, value: string) =>
        patchQuestion(qi, {
            options: form.questions[qi].options.map((o, idx) => (idx === oi ? value : o)),
        })
    const removeQuestion = (i: number) => set("questions", form.questions.filter((_, idx) => idx !== i))

    function submit() {
        setError("")
        start(async () => {
            const payload = {
                ...form,
                // datetime-local زمان محلی مرورگر ادمین است
                startsAt: new Date(form.startsAt).toISOString(),
                endsAt: new Date(form.endsAt).toISOString(),
            }
            const r = await saveContest(payload, contestId)
            if (!r.ok) return setError(r.message)
            router.push("/admin-panel/contests")
            router.refresh()
        })
    }

    return (
        <div className="space-y-6 max-w-4xl">
            <section className="bg-white border border-gray-middle rounded-lg p-4 space-y-4">
                <h2 className="font-bold text-sm">اطلاعات مسابقه</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                    <Field label="کتاب">
                        <select className={inputClass} value={form.bookId} onChange={(e) => set("bookId", e.target.value)}>
                            <option value="">انتخاب کنید...</option>
                            {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
                        </select>
                    </Field>
                    <Field label="عنوان مسابقه">
                        <input className={inputClass} value={form.title} onChange={(e) => set("title", e.target.value)} />
                    </Field>
                    <Field label="شروع">
                        <JalaliDateTimePicker value={form.startsAt} onChange={setStartsAt} />
                    </Field>
                    <Field label="پایان">
                        <JalaliDateTimePicker value={form.endsAt} onChange={setEndsAt} />
                    </Field>
                    <Field label="حداقل پاسخ صحیح برای ورود به قرعه‌کشی">
                        <input type="number" min={0} dir="ltr" className={inputClass} value={form.minScore} onChange={(e) => set("minScore", Number(e.target.value))} />
                    </Field>
                </div>
                <Field label="توضیحات (اختیاری)">
                    <textarea rows={3} className={inputClass} value={form.description} onChange={(e) => set("description", e.target.value)} />
                </Field>
                <label className="flex items-center gap-2 text-sm cursor-pointer w-fit">
                    <input type="checkbox" className="size-4 accent-primary" checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} />
                    مسابقه فعال باشد
                </label>
            </section>

            <section className="bg-white border border-gray-middle rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                    <h2 className="font-bold text-sm">جایزه‌ها</h2>
                    <Button type="button" variant="user" onClick={addPrize}>افزودن جایزه</Button>
                </div>
                {form.prizes.map((p, i) => (
                    <div key={p.id ?? i} className="grid sm:grid-cols-[1fr_1fr_90px_auto] gap-2 items-center">
                        <input className={inputClass} placeholder="عنوان (مثلاً کارت نقدی ۱ میلیون تومانی)" value={p.title} onChange={(e) => patchPrize(i, { title: e.target.value })} />
                        <input className={inputClass} placeholder="توضیح (اختیاری)" value={p.description ?? ""} onChange={(e) => patchPrize(i, { description: e.target.value })} />
                        <input type="number" min={1} dir="ltr" className={inputClass} value={p.quantity} onChange={(e) => patchPrize(i, { quantity: Number(e.target.value) })} aria-label="تعداد" />
                        <Button type="button" variant="outline" size="icon-sm" onClick={() => removePrize(i)} aria-label="حذف">×</Button>
                    </div>
                ))}
            </section>

            <section className="bg-white border border-gray-middle rounded-lg p-4 space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="font-bold text-sm">
                        سؤال‌ها ({form.questions.length.toLocaleString("fa-IR")})
                    </h2>
                    {!questionsLocked && <Button type="button" variant="user" onClick={addQuestion}>افزودن سؤال</Button>}
                </div>

                {questionsLocked && (
                    <p className="text-xs text-primary bg-primary/10 rounded-lg p-2">
                        کاربران به آزمون پاسخ داده‌اند؛ برای حفظ اعتبار نمره‌ها، سؤال‌ها قابل ویرایش نیستند.
                    </p>
                )}

                {form.questions.map((q, qi) => (
                    <fieldset key={q.id ?? qi} disabled={questionsLocked} className="border border-gray-middle rounded-lg p-3 space-y-2">
                        <div className="flex gap-2">
                            <span className="text-xs text-foreground-2 pt-2.5 w-5">{(qi + 1).toLocaleString("fa-IR")}.</span>
                            <input className={inputClass} placeholder="متن سؤال" value={q.text} onChange={(e) => patchQuestion(qi, { text: e.target.value })} />
                            <Button type="button" variant="outline" size="icon-sm" onClick={() => removeQuestion(qi)} aria-label="حذف سؤال">×</Button>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2 pr-7">
                            {q.options.map((o, oi) => (
                                <label key={oi} className={`flex items-center gap-2 rounded-lg border px-2 ${q.correctIndex === oi ? "border-primary bg-primary/10" : "border-gray-middle bg-gray-light"}`}>
                                    <input type="radio" name={`correct-${qi}`} className="accent-primary" checked={q.correctIndex === oi} onChange={() => patchQuestion(qi, { correctIndex: oi })} aria-label="گزینه‌ی صحیح" />
                                    <input className="bg-transparent outline-none py-2 text-sm w-full" placeholder={`گزینه ${(oi + 1).toLocaleString("fa-IR")}`} value={o} onChange={(e) => patchOption(qi, oi, e.target.value)} />
                                </label>
                            ))}
                        </div>
                    </fieldset>
                ))}
            </section>

            {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

            <div className="flex gap-2">
                <Button size="lg" onClick={submit} disabled={pending}>{pending ? "در حال ذخیره..." : "ذخیره"}</Button>
                <Button variant="user" type="button" onClick={() => router.back()}>انصراف</Button>
            </div>
        </div>
    )
}