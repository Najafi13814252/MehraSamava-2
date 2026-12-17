"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon, ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import BookTile, { type CatalogBook } from "@/components/book-tile"

export default function BookSection({
    title,
    eyebrow,
    label,
    href,
    linkLabel,
    books,
}: {
    title: string
    eyebrow?: string
    label?: string
    href: string
    linkLabel: string
    books: CatalogBook[]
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
    }, [updateButtons, books.length])

    const scrollByStep = (direction: -1 | 1) => {
        const el = trackRef.current
        if (!el) return
        const card = el.firstElementChild as HTMLElement | null
        const step = card ? card.offsetWidth + 20 : 300
        const rtl = getComputedStyle(el).direction === "rtl"
        el.scrollBy({ left: direction * (rtl ? -1 : 1) * step, behavior: "smooth" })
    }

    return (
        <section className="space-y-4" aria-label={label ?? title}>
            <div className="flex items-center justify-between gap-4">
                <div className="section-heading">
                    {eyebrow && <p className="eyebrow">{eyebrow}</p>}
                    <h2>{title}</h2>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <div className="hidden items-center gap-2 sm:flex">
                        <button
                            type="button"
                            aria-label={`کتاب‌های قبلی ${title}`}
                            onClick={() => scrollByStep(-1)}
                            disabled={!canPrev}
                            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-gray-middle bg-white text-foreground-1 hover:border-primary disabled:opacity-40"
                        >
                            <HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
                        </button>
                        <button
                            type="button"
                            aria-label={`کتاب‌های بعدی ${title}`}
                            onClick={() => scrollByStep(1)}
                            disabled={!canNext}
                            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-gray-middle bg-white text-foreground-1 hover:border-primary disabled:opacity-40"
                        >
                            <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
                        </button>
                    </div>
                    <Link
                        href={href}
                        className="inline-flex min-h-11 items-center text-sm text-primary"
                    >
                        {linkLabel}
                    </Link>
                </div>
            </div>
            <div ref={trackRef} onScroll={updateButtons} className="book-scroll">
                {books.map((book) => <BookTile key={book.id} book={book} />)}
            </div>
        </section>
    )
}
