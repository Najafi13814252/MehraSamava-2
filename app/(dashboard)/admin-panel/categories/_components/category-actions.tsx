"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { deleteCategory, updateCategory } from "@/app/actions/categories"

const inputClass =
    "bg-gray-light border border-gray-middle rounded-lg py-1.5 px-3 outline-none focus:border-gray-400 text-sm"

export default function CategoryActions({ id, name }: { id: string; name: string }) {
    const router = useRouter()
    const [editing, setEditing] = useState(false)
    const [value, setValue] = useState(name)
    const [error, setError] = useState("")
    const [pending, start] = useTransition()

    function rename() {
        setError("")
        start(async () => {
            const result = await updateCategory(id, { name: value })
            if (!result.ok) return setError(result.message)
            setEditing(false)
            router.refresh()
        })
    }

    function remove() {
        if (!confirm(`دسته‌بندی «${name}» حذف شود؟`)) return
        setError("")
        start(async () => {
            try {
                await deleteCategory(id)
                router.refresh()
            } catch {
                setError("حذف دسته‌بندی انجام نشد.")
            }
        })
    }

    if (editing) {
        return (
            <div className="flex flex-col items-end gap-1">
                <div className="flex items-center gap-1">
                    <label className="sr-only" htmlFor={`category-name-${id}`}>نام دسته‌بندی</label>
                    <input
                        id={`category-name-${id}`}
                        className={inputClass}
                        value={value}
                        disabled={pending}
                        onChange={(e) => setValue(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") rename()
                            if (e.key === "Escape") {
                                setValue(name)
                                setError("")
                                setEditing(false)
                            }
                        }}
                    />
                    <Button variant="user" disabled={pending || !value.trim()} onClick={rename}>
                        {pending ? "در حال ذخیره..." : "ذخیره"}
                    </Button>
                    <Button
                        variant="outline"
                        disabled={pending}
                        onClick={() => {
                            setValue(name)
                            setError("")
                            setEditing(false)
                        }}
                    >
                        انصراف
                    </Button>
                </div>
                {error && <span role="alert" className="text-xs text-red-500">{error}</span>}
            </div>
        )
    }

    return (
        <>
            <Button
                variant="user"
                disabled={pending}
                onClick={() => {
                    setValue(name)
                    setError("")
                    setEditing(true)
                }}
            >
                ویرایش
            </Button>
            <Button variant="outline" disabled={pending} onClick={remove}>
                {pending ? "در حال حذف..." : "حذف"}
            </Button>
            {error && <span role="alert" className="text-xs text-red-500">{error}</span>}
        </>
    )
}
