"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { deleteStep, updateStep } from "@/app/actions/home-content"

const inputClass =
    "bg-gray-light border border-gray-middle rounded-lg py-2 px-3 outline-none focus:border-gray-400 text-sm w-full"

export default function StepActions({
    id,
    title: initialTitle,
    description: initialDescription,
}: {
    id: string
    title: string
    description: string
}) {
    const router = useRouter()
    const [editing, setEditing] = useState(false)
    const [title, setTitle] = useState(initialTitle)
    const [description, setDescription] = useState(initialDescription)
    const [error, setError] = useState("")
    const [pending, start] = useTransition()

    function save() {
        setError("")
        start(async () => {
            const result = await updateStep(id, { title, description })
            if (!result.ok) return setError(result.message)
            setEditing(false)
            router.refresh()
        })
    }

    function remove() {
        if (!confirm(`قدم «${initialTitle}» حذف شود؟`)) return
        setError("")
        start(async () => {
            const result = await deleteStep(id)
            if (!result.ok) return setError(result.message)
            router.refresh()
        })
    }

    if (editing) {
        return (
            <div className="space-y-2 w-full">
                <input
                    className={inputClass}
                    value={title}
                    aria-label="عنوان قدم"
                    disabled={pending}
                    onChange={(e) => setTitle(e.target.value)}
                />
                <textarea
                    className={inputClass}
                    value={description}
                    aria-label="توضیح قدم"
                    rows={3}
                    disabled={pending}
                    onChange={(e) => setDescription(e.target.value)}
                />
                {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
                <div className="flex gap-2">
                    <Button onClick={save} disabled={pending || !title.trim() || !description.trim()}>
                        {pending ? "در حال ذخیره..." : "ذخیره"}
                    </Button>
                    <Button
                        variant="outline"
                        disabled={pending}
                        onClick={() => {
                            setTitle(initialTitle)
                            setDescription(initialDescription)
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
