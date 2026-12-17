import "server-only"

import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/admin"
import { io } from "next/cache"

const DAY = 24 * 60 * 60 * 1000

export async function getStats() {
    await io()
    await requireAdmin()
    const now = new Date()

    const [users, newUsers, revenue, sold, activeContests] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { createdAt: { gte: new Date(now.getTime() - 7 * DAY) } } }),
        prisma.order.aggregate({
            where: { status: "PAID" },
            _sum: { amount: true },
            _count: true,
        }),
        prisma.orderItem.aggregate({
            where: { order: { status: "PAID" } },
            _sum: { quantity: true },
        }),
        prisma.contest.count({
            where: { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } },
        }),
    ])

    return {
        users,
        newUsers,
        revenue: revenue._sum.amount ?? 0,
        paidOrders: revenue._count,
        booksSold: sold._sum.quantity ?? 0,
        activeContests,
    }
}

export async function getAttention() {
    await io()
    await requireAdmin()
    const now = new Date()

    const [unknownPayments, pendingVoices, endedContests] = await Promise.all([
        prisma.payment.count({ where: { status: "UNKNOWN" } }),
        prisma.contestEntry.count({ where: { voiceStatus: "PENDING" } }),
        prisma.contest.findMany({
            where: { isActive: true, endsAt: { lt: now } },
            select: {
                id: true,
                title: true,
                prizes: { select: { quantity: true } },
                _count: { select: { winners: true } },
            },
        }),
    ])

    const undrawn = endedContests.filter(
        (c) => c._count.winners < c.prizes.reduce((s, p) => s + p.quantity, 0)
    )

    return { unknownPayments, pendingVoices, undrawn }
}

export async function getSalesSeries(days = 14) {
    await io()
    await requireAdmin()

    const since = new Date(Date.now() - days * DAY)
    const orders = await prisma.order.findMany({
        where: { status: "PAID", paidAt: { gte: since } },
        select: { amount: true, paidAt: true },
    })

    // گروه‌بندی بر اساس روز به وقت تهران
    const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" })

    const buckets = new Map<string, { amount: number; count: number }>()
    for (let i = days - 1; i >= 0; i--) {
        buckets.set(dayKey(new Date(Date.now() - i * DAY)), { amount: 0, count: 0 })
    }

    for (const o of orders) {
        const bucket = buckets.get(dayKey(o.paidAt!))
        if (bucket) {
            bucket.amount += o.amount
            bucket.count += 1
        }
    }

    return [...buckets].map(([date, v]) => ({
        label: new Date(`${date}T12:00:00Z`).toLocaleDateString("fa-IR", {
            month: "numeric",
            day: "numeric",
            timeZone: "UTC",
        }),
        ...v,
    }))
}

export async function getTopBooks() {

    await requireAdmin()

    const rows = await prisma.orderItem.groupBy({
        by: ["bookId"],
        where: { order: { status: "PAID" } },
        _sum: { quantity: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 5,
    })

    const books = await prisma.book.findMany({
        where: { id: { in: rows.map((r) => r.bookId) } },
        select: { id: true, title: true, imageUrl: true },
    })

    return rows.flatMap((r) => {
        const book = books.find((b) => b.id === r.bookId)
        return book ? [{ ...book, sold: r._sum.quantity ?? 0 }] : []
    })
}

export async function getRecentOrders() {

    await requireAdmin()

    return prisma.order.findMany({
        where: { status: "PAID" },
        orderBy: { paidAt: "desc" },
        take: 6,
        include: {
            user: { select: { name: true, mobile: true } },
            items: { select: { title: true } },
        },
    })
}

export type BookSort = "createdAt" | "price" | "discount" | "priority" | "sales"
export type SortDir = "asc" | "desc"
export type BookStatusFilter = "" | "published" | "draft"

const bookSorts: BookSort[] = ["createdAt", "price", "discount", "priority", "sales"]

export function parseBookSort(value: string | undefined): BookSort {
    return bookSorts.includes(value as BookSort) ? (value as BookSort) : "createdAt"
}

export function parseSortDir(value: string | undefined): SortDir {
    return value === "asc" ? "asc" : "desc"
}

export function parseBookStatus(value: string | undefined): BookStatusFilter {
    return value === "published" || value === "draft" ? value : ""
}

export async function getBooksInDashboard({ page, q = "", status = "", sort = "createdAt", dir = "desc" }: {
    page: number
    q?: string
    status?: BookStatusFilter
    sort?: BookSort
    dir?: SortDir
}) {

    await requireAdmin()
    const PAGE_SIZE = 20
    const where = {
        ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}),
        ...(status === "published" ? { isPublished: true } : status === "draft" ? { isPublished: false } : {}),
    }
    const fieldSort = { price: { price: dir }, discount: { discount: dir }, priority: { priority: dir } }[sort as "price" | "discount" | "priority"]
    const orderBy = sort === "sales"
        ? [{ orderItems: { _count: dir } }, { createdAt: "desc" as const }]
        : fieldSort
            ? [fieldSort, { createdAt: "desc" as const }]
            : [{ createdAt: dir }]
    const [total, books] = await Promise.all([
        prisma.book.count({ where }),
        prisma.book.findMany({
            where,
            orderBy,
            skip: (page - 1) * PAGE_SIZE,
            take: PAGE_SIZE,
            include: {
                categories: { select: { id: true, name: true } },
                _count: {
                    select: {
                        chapters: true, orderItems: {
                            where: {
                                order: {
                                    status: "PAID"
                                }
                            }
                        }
                    }
                }
            },
        }),
    ])

    return { total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)), books }
}

export async function getContests({ page }: { page: number }) {

    await io()
    await requireAdmin()
    const PAGE_SIZE = 20
    const now = new Date()
    const [total, contests] = await Promise.all([
        prisma.contest.count(),
        prisma.contest.findMany({
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * PAGE_SIZE,
            take: PAGE_SIZE,
            include: {
                book: { select: { title: true } },
                prizes: { select: { quantity: true } },
                _count: { select: { entries: true, winners: true } },
            },
        }),
    ])

    return { total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)), contests, now }
}

export async function getEditedUser(id: string) {


    await requireAdmin()
    const book = await prisma.book.findUnique({
        where: { id },
        include: {
            chapters: { orderBy: { position: "asc" } },
            categories: { select: { id: true, name: true } },
        },
    })

    return book
}

export async function getEditedContest(id: string) {


    await requireAdmin()
    const [contest, books, quizCount] = await Promise.all([
        prisma.contest.findUnique({
            where: { id },
            include: {
                questions: { orderBy: { position: "asc" } },
                prizes: { orderBy: { position: "asc" } },
            },
        }),
        prisma.book.findMany({ select: { id: true, title: true } }),
        prisma.contestEntry.count({ where: { contestId: id, quizAt: { not: null } } }),
    ])

    return { contest, books, quizCount }
}

export async function getNewContest() {


    await requireAdmin()
    const books = await prisma.book.findMany({ select: { id: true, title: true }, orderBy: { createdAt: "desc" } })

    return books
}

export async function getEntries(id: string) {

    await requireAdmin()
    const contest = await prisma.contest.findUnique({ where: { id }, select: { title: true } })

    const entries = await prisma.contestEntry.findMany({
        where: { contestId: id },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { user: { select: { name: true, mobile: true } }, winner: { select: { id: true } } },
    })

    return { contest, entries }
}

export async function getDraw(id: string) {


    await requireAdmin()
    const contest = await prisma.contest.findUnique({
        where: { id },
        include: {
            prizes: {
                orderBy: { position: "asc" },
                include: { winners: { include: { user: { select: { name: true, mobile: true } } } } },
            },
        },
    })

    const [entries, eligible] = await Promise.all([
        prisma.contestEntry.count({ where: { contestId: id } }),
        prisma.contestEntry.count({
            where: {
                contestId: id,
                winner: null,
                OR: [
                    { voiceStatus: "APPROVED" },
                    { quizAt: { not: null }, score: { gte: contest!.minScore } },
                ],
            },
        }),
    ])
    const ended = contest!.endsAt <= new Date()
    return { contest, entries, eligible, ended }
}