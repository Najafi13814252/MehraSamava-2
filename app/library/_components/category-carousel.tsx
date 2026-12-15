"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon, ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { cn } from "@/lib/cn"
import { fa } from "@/lib/format"

export type CarouselCategory = { id: string; name: string; count: number }

export default function CategoryCarousel({
    categories,
    active,
    query,
}: {
    categories: CarouselCategory[]
    active: string
    query: string
}) {
    const trackRef = useRef<HTMLDivElement>(null)
    const [canPrev, setCanPrev] = useState(false)
    const [canNext, setCanNext] = useState(false)

    const updateButtons = useCallback(() => {
        const el = trackRef.current
        if (!el) return
        const offset = Math.abs(el.scrollLeft)
        setCanPrev(offset > 2)
        setCanNext(offset + el.clientWidth < el.scrollWidth - 2)
    }, [])

    useEffect(() => {
        updateButtons()
        window.addEventListener("resize", updateButtons)
        return () => window.removeEventListener("resize", updateButtons)
    }, [updateButtons, categories.length])

    const scrollByStep = (direction: -1 | 1) => {
        const el = trackRef.current
        if (!el) return
        const rtl = getComputedStyle(el).direction === "rtl"
        el.scrollBy({ left: direction * (rtl ? -1 : 1) * 260, behavior: "smooth" })
    }

    const href = (categoryId: string) => {
        const sp = new URLSearchParams()
        if (categoryId) sp.set("category", categoryId)
        if (query) sp.set("q", query)
        const qs = sp.toString()
        return qs ? `/library?${qs}` : "/library"
    }

    const chipClass = (isActive: boolean) =>
        cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm duration-150 whitespace-nowrap",
            isActive
                ? "border-primary bg-primary text-primary-foreground"
                : "border-gray-middle bg-white text-foreground-1 hover:border-primary"
        )

    return (
        <div className="relative" role="region" aria-label="دسته‌بندی کتاب‌ها">
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    aria-label="دسته‌بندی‌های قبلی"
                    onClick={() => scrollByStep(-1)}
                    disabled={!canPrev}
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-gray-middle bg-white text-foreground-1 hover:border-primary disabled:opacity-40"
                >
                    <HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
                </button>

                <div
                    ref={trackRef}
                    onScroll={updateButtons}
                    className="flex flex-1 gap-2 overflow-x-auto scroll-smooth py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                    <Link href={href("")} className={chipClass(!active)} aria-current={!active ? "true" : undefined}>
                        همه
                    </Link>
                    {categories.map((c) => {
                        const isActive = active === c.id
                        return (
                            <Link
                                key={c.id}
                                href={href(c.id)}
                                className={chipClass(isActive)}
                                aria-current={isActive ? "true" : undefined}
                            >
                                <span>{c.name}</span>
                                <span className={cn("text-xs", isActive ? "opacity-80" : "text-foreground-2")}>
                                    ({fa(c.count)})
                                </span>
                            </Link>
                        )
                    })}
                </div>

                <button
                    type="button"
                    aria-label="دسته‌بندی‌های بعدی"
                    onClick={() => scrollByStep(1)}
                    disabled={!canNext}
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-gray-middle bg-white text-foreground-1 hover:border-primary disabled:opacity-40"
                >
                    <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
                </button>
            </div>
        </div>
    )
}
