"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { useDebouncedValue } from "@/lib/use-debounce"

export default function BookSearch({ initialQuery }: { initialQuery: string }) {
    const [value, setValue] = useState(initialQuery)
    const debounced = useDebouncedValue(value, 400)
    const router = useRouter()
    const pathname = usePathname()
    const params = useSearchParams()
    const lastApplied = useRef(initialQuery)

    useEffect(() => {
        const next = debounced.trim()
        if (next === lastApplied.current) return
        lastApplied.current = next

        const sp = new URLSearchParams(params.toString())
        if (next) sp.set("q", next)
        else sp.delete("q")
        sp.delete("page")

        const qs = sp.toString()
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    }, [debounced, params, pathname, router])

    return (
        <div className="relative w-full sm:max-w-sm">
            <label htmlFor="library-search" className="sr-only">
                جستجوی کتاب
            </label>
            <HugeiconsIcon
                icon={Search01Icon}
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-foreground-2"
            />
            <input
                id="library-search"
                type="search"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="جستجو بر اساس عنوان، نویسنده یا گوینده"
                className="w-full rounded-lg border border-gray-middle bg-white py-2 pr-10 pl-3 text-sm outline-none focus:border-gray-400"
            />
        </div>
    )
}
