import "server-only"

import { prisma } from "@/lib/prisma"
import { parsePage } from "@/lib/format"
import type { Prisma } from "@/generated/prisma/client"
import { FREE_CATEGORY_ID } from "@/lib/categories"

export { FREE_CATEGORY_ID }
export const LIBRARY_PAGE_SIZE = 8

const publishedBookSelect = {
    id: true,
    imageUrl: true,
    title: true,
    discount: true,
    price: true,
    author: true,
    narrator: true,
    durationSec: true,
    period: true,
} as const

// A book belongs to the Free category when it is assigned to it or its final price is zero.
const freeBookWhere: Prisma.BookWhereInput = {
    OR: [
        { categories: { some: { id: FREE_CATEGORY_ID } } },
        { price: 0 },
        { discount: { gte: 100 } },
    ],
}

export async function getCategories() {
    const [categories, freeCount] = await Promise.all([
        prisma.category.findMany({
            orderBy: { createdAt: "asc" },
            select: {
                id: true,
                name: true,
                _count: { select: { books: { where: { isPublished: true } } } },
            },
        }),
        prisma.book.count({ where: { isPublished: true, ...freeBookWhere } }),
    ])

    return categories.map((c) => ({
        id: c.id,
        name: c.name,
        count: c.id === FREE_CATEGORY_ID ? freeCount : c._count.books,
    }))
}

export async function getCategoriesForAdmin() {
    return prisma.category.findMany({
        orderBy: { createdAt: "asc" },
        select: {
            id: true,
            name: true,
            createdAt: true,
            _count: { select: { books: true } },
        },
    })
}

export function parseLibraryQuery(sp: { q?: string; category?: string; page?: string }) {
    const q = (sp.q ?? "").trim().slice(0, 100)
    const category = (sp.category ?? "").trim().slice(0, 100)
    const page = parsePage(sp.page)
    return { q, category, page }
}

export async function getLibraryBooks({
    q = "",
    category = "",
    page = 1,
}: {
    q?: string
    category?: string
    page?: number
}) {
    const where: Prisma.BookWhereInput = { isPublished: true }

    if (q) {
        where.OR = [
            { title: { contains: q, mode: "insensitive" } },
            { author: { contains: q, mode: "insensitive" } },
            { narrator: { contains: q, mode: "insensitive" } },
        ]
    }

    if (category) {
        where.AND = [
            category === FREE_CATEGORY_ID
                ? freeBookWhere
                : { categories: { some: { id: category } } },
        ]
    }

    const [total, books] = await Promise.all([
        prisma.book.count({ where }),
        prisma.book.findMany({
            where,
            select: publishedBookSelect,
            orderBy: { period: "asc" },
            skip: (page - 1) * LIBRARY_PAGE_SIZE,
            take: LIBRARY_PAGE_SIZE,
        }),
    ])

    const totalPages = Math.max(1, Math.ceil(total / LIBRARY_PAGE_SIZE))

    return {
        books,
        total,
        totalPages,
        page: Math.min(page, totalPages),
    }
}
