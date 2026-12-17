"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { createStep } from "@/app/actions/home-content"

const inputClass =
    "bg-gray-light border border-gray-middle rounded-lg py-2 px-3 outline-none focus:border-gray-400 text-sm w-full"

export default function StepForm() {
    const router = useRouter()
    const [title, setTitle] = useState("")
    const [description, setDescription] = useState("")
    const [error, setError] = useState("")
    const [pending, start] = useTransition()

    function submit() {
        setError("")
        start(async () => {
            const result = await createStep({ title, description })
            if (!result.ok) return setError(result.message)
            setTitle("")
            setDescription("")
            router.refresh()
        })
    }

    return (
        <div className="bg-white border border-gray-middle rounded-lg p-4 space-y-3">
            <h2 className="font-bold text-sm">قدم جدید</h2>
            <div className="grid gap-2 sm:grid-cols-2">
                <label className="sr-only" htmlFor="step-title">عنوان قدم</label>
                <input
                    id="step-title"
                    className={inputClass}
                    value={title}
                    placeholder="عنوان قدم"
                    disabled={pending}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") submit()
                    }}
                />
                <label className="sr-only" htmlFor="step-description">توضیح قدم</label>
                <input
                    id="step-description"
                    className={inputClass}
                    value={description}
                    placeholder="توضیح قدم"
                    disabled={pending}
                    onChange={(e) => setDescription(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") submit()
                    }}
                />
            </div>
            {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
            <Button onClick={submit} disabled={pending || !title.trim() || !description.trim()}>
                {pending ? "در حال ثبت..." : "افزودن قدم"}
            </Button>
        </div>
    )
}
