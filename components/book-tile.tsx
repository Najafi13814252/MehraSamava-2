import Image from "next/image"
import Link from "next/link"
import { getFinalPrice } from "@/lib/payment/pricing"
import { formatDuration } from "@/lib/audio"

export type CatalogBook = { id: string; imageUrl: string; title: string; price: number; discount: number; author: string; narrator: string; durationSec: number; period: number }

export default function BookTile({ book }: { book: CatalogBook }) {
    return <Link href={`/library/${book.id}`} className="book-tile group">
        <div className="relative aspect-4/3 overflow-hidden rounded-xl bg-gray-low"><Image src={book.imageUrl} alt={`جلد ${book.title}`} fill sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 280px" className="object-contain p-4 transition-transform group-hover:scale-105" />{book.discount > 0 && <span className="absolute right-3 top-3 rounded-lg bg-primary px-2 py-1 text-xs font-bold text-white">{book.discount.toLocaleString("fa-IR")}٪ تخفیف</span>}</div>
        <div className="space-y-3 p-1 pt-4"><p className="text-xs text-foreground-2">دوره {book.period.toLocaleString("fa-IR")} · {formatDuration(book.durationSec)}</p><h2 className="text-base font-bold leading-7">{book.title}</h2><p className="text-xs text-foreground-2">{book.author} · با صدای {book.narrator}</p><div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-light pt-3"><span className="text-sm font-bold">{getFinalPrice(book).toLocaleString("fa-IR")} تومان</span>{book.discount > 0 && <del className="text-xs text-foreground-2">{book.price.toLocaleString("fa-IR")}</del>}</div><span className="block text-xs font-medium text-primary">معرفی و جزئیات کتاب ←</span></div>
    </Link>
}
