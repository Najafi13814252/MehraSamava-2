import "server-only"

import { prisma } from "@/lib/prisma"
import { parsePage } from "@/lib/format"
import type { Prisma } from "@/generated/prisma/client"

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

export async function getCategories() {
    const categories = await prisma.category.findMany({
        orderBy: { createdAt: "asc" },
        select: {
            id: true,
            name: true,
            _count: { select: { books: { where: { isPublished: true } } } },
        },
    })

    return categories.map((c) => ({
        id: c.id,
        name: c.name,
        count: c._count.books,
    }))
}

export async function getCategoryById(categoryId: string) {
    return prisma.category.findUnique({
        where: { id: categoryId },
        select: { id: true, name: true },
    })
}

export async function getCategoryBooks(categoryId: string, q = "") {
    const where: Prisma.BookWhereInput = {
        isPublished: true,
        AND: [
            { categories: { some: { id: categoryId } } },
            ...(q
                ? [{
                    OR: [
                        { title: { contains: q, mode: "insensitive" as const } },
                        { author: { contains: q, mode: "insensitive" as const } },
                        { narrator: { contains: q, mode: "insensitive" as const } },
                    ],
                }]
                : []),
        ],
    }

    return prisma.book.findMany({
        where,
        select: publishedBookSelect,
        orderBy: { period: "asc" },
    })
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

export async function getCategorySections(limit = 10) {
    const categories = await getCategories()
    const sections = await Promise.all(
        categories.map(async (category) => {
            const where: Prisma.BookWhereInput = {
                isPublished: true,
                categories: { some: { id: category.id } },
            }
            const books = await prisma.book.findMany({
                where,
                select: publishedBookSelect,
                orderBy: { period: "asc" },
                take: limit,
            })
            return { ...category, books }
        })
    )

    return sections.filter((section) => section.books.length > 0)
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
        where.AND = [{ categories: { some: { id: category } } }]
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
