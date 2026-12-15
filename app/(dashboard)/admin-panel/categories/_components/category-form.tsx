"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { createCategory } from "@/app/actions/categories"

const inputClass =
    "bg-gray-light border border-gray-middle rounded-lg py-2 px-3 outline-none focus:border-gray-400 text-sm w-full"

export default function CategoryForm() {
    const router = useRouter()
    const [name, setName] = useState("")
    const [error, setError] = useState("")
    const [pending, start] = useTransition()

    function submit() {
        setError("")
        start(async () => {
            const result = await createCategory({ name })
            if (!result.ok) return setError(result.message)
            setName("")
            router.refresh()
        })
    }

    return (
        <div className="bg-white border border-gray-middle rounded-lg p-4 space-y-3">
            <h2 className="font-bold text-sm">دسته‌بندی جدید</h2>
            <div className="flex flex-col gap-2 sm:flex-row">
                <label className="sr-only" htmlFor="category-name">نام دسته‌بندی</label>
                <input
                    id="category-name"
                    className={inputClass}
                    value={name}
                    placeholder="نام دسته‌بندی"
                    disabled={pending}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") submit()
                    }}
                />
                <Button onClick={submit} disabled={pending || !name.trim()}>
                    {pending ? "در حال ثبت..." : "ساخت دسته‌بندی"}
                </Button>
            </div>
            {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        </div>
    )
}
