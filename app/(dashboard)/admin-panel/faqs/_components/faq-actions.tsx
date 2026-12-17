"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { deleteFaq, updateFaq } from "@/app/actions/home-content"

const inputClass =
    "bg-gray-light border border-gray-middle rounded-lg py-2 px-3 outline-none focus:border-gray-400 text-sm w-full"

export default function FaqActions({
    id,
    question: initialQuestion,
    answer: initialAnswer,
}: {
    id: string
    question: string
    answer: string
}) {
    const router = useRouter()
    const [editing, setEditing] = useState(false)
    const [question, setQuestion] = useState(initialQuestion)
    const [answer, setAnswer] = useState(initialAnswer)
    const [error, setError] = useState("")
    const [pending, start] = useTransition()

    function save() {
        setError("")
        start(async () => {
            const result = await updateFaq(id, { question, answer })
            if (!result.ok) return setError(result.message)
            setEditing(false)
            router.refresh()
        })
    }

    function remove() {
        if (!confirm("این سؤال حذف شود؟")) return
        setError("")
        start(async () => {
            const result = await deleteFaq(id)
            if (!result.ok) return setError(result.message)
            router.refresh()
        })
    }

    if (editing) {
        return (
            <div className="space-y-2 w-full">
                <input
                    className={inputClass}
                    value={question}
                    aria-label="متن سؤال"
                    disabled={pending}
                    onChange={(e) => setQuestion(e.target.value)}
                />
                <textarea
                    className={inputClass}
                    value={answer}
                    aria-label="پاسخ سؤال"
                    rows={4}
                    disabled={pending}
                    onChange={(e) => setAnswer(e.target.value)}
                />
                {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
                <div className="flex gap-2">
                    <Button onClick={save} disabled={pending || !question.trim() || !answer.trim()}>
                        {pending ? "در حال ذخیره..." : "ذخیره"}
                    </Button>
                    <Button
                        variant="outline"
                        disabled={pending}
                        onClick={() => {
                            setQuestion(initialQuestion)
                            setAnswer(initialAnswer)
                            setError("")
                            setEditing(false)
                        }}
                    >
                        انصراف
                    </Button>
                </div>
            </div>
        )
    }

    return (
        <div className="flex flex-wrap items-center gap-2">
            <Button variant="user" disabled={pending} onClick={() => setEditing(true)}>
                ویرایش
            </Button>
            <Button variant="outline" disabled={pending} onClick={remove}>
                {pending ? "در حال حذف..." : "حذف"}
            </Button>
            {error && <span role="alert" className="text-xs text-red-500">{error}</span>}
        </div>
    )
}
