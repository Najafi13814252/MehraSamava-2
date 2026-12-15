"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { deleteCategory } from "@/app/actions/categories"

export default function CategoryActions({ id, name }: { id: string; name: string }) {
    const router = useRouter()
    const [error, setError] = useState("")
    const [pending, start] = useTransition()

    function remove() {
        if (!confirm(`دسته‌بندی «${name}» حذف شود؟`)) return
        setError("")
        start(async () => {
            const result = await deleteCategory(id)
            if (!result.ok) return setError(result.message)
            router.refresh()
        })
    }

    return (
        <>
            <Button variant="outline" disabled={pending} onClick={remove}>
                {pending ? "در حال حذف..." : "حذف"}
            </Button>
            {error && <span role="alert" className="text-xs text-red-500">{error}</span>}
        </>
    )
}
