"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { createFaq } from "@/app/actions/home-content"

const inputClass =
    "bg-gray-light border border-gray-middle rounded-lg py-2 px-3 outline-none focus:border-gray-400 text-sm w-full"

export default function FaqForm() {
    const router = useRouter()
    const [question, setQuestion] = useState("")
    const [answer, setAnswer] = useState("")
    const [error, setError] = useState("")
    const [pending, start] = useTransition()

    function submit() {
        setError("")
        start(async () => {
            const result = await createFaq({ question, answer })
            if (!result.ok) return setError(result.message)
            setQuestion("")
            setAnswer("")
            router.refresh()
        })
    }

    return (
        <div className="bg-white border border-gray-middle rounded-lg p-4 space-y-3">
            <h2 className="font-bold text-sm">سؤال جدید</h2>
            <label className="sr-only" htmlFor="faq-question">متن سؤال</label>
            <input
                id="faq-question"
                className={inputClass}
                value={question}
                placeholder="متن سؤال"
                disabled={pending}
                onChange={(e) => setQuestion(e.target.value)}
            />
            <label className="sr-only" htmlFor="faq-answer">پاسخ سؤال</label>
            <textarea
                id="faq-answer"
                className={inputClass}
                value={answer}
                placeholder="پاسخ سؤال"
                rows={3}
                disabled={pending}
                onChange={(e) => setAnswer(e.target.value)}
            />
            {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
            <Button onClick={submit} disabled={pending || !question.trim() || !answer.trim()}>
                {pending ? "در حال ثبت..." : "افزودن سؤال"}
            </Button>
        </div>
    )
}
