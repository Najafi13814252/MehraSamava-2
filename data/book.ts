import 'server-only'

import { prisma } from '@/lib/prisma'
import { cacheLife, cacheTag } from 'next/cache'

export async function getBooks() {
    // The library calls this after connection(); read current catalog data,
    // including changes made by imports and the standalone demo seed.
    const books = await prisma.book.findMany({
        where: { isPublished: true },
        select: {
            id: true,
            imageUrl: true,
            title: true,
            discount: true,
            price: true,
            author: true,
            narrator: true,
            durationSec: true,
            period: true,
        },
        orderBy: { period: 'asc' },
    })

    return books
}

export async function getPriorityBooks() {
    const books = await prisma.book.findMany({
        where: { isPublished: true },
        select: {
            id: true,
            imageUrl: true,
            title: true,
            discount: true,
            price: true,
            author: true,
            narrator: true,
            durationSec: true,
            period: true,
        },
        orderBy: [{ priority: 'desc' }, { period: 'asc' }],
        take: 10,
    })

    return books
}

export async function getBookById(bookId: string) {
    "use cache"
    cacheTag(`book:${bookId}`)
    const book = await prisma.book.findUnique({
        where: {
            id: bookId, isPublished: true
        }
    })

    return book
}

export async function getAudiobook(bookId: string) {
    "use cache"
    const audioBook = await prisma.book.findUnique({
        where: {
            id: bookId, isPublished: true
        },
        select: {
            title: true,
            imageUrl: true
        }
    })

    return audioBook
}
export async function getBookChapters(bookId: string) {
    "use cache"
    cacheLife("hours")
    cacheTag(`chapters:${bookId}`)

    return prisma.chapter.findMany({
        where: { bookId },
        orderBy: { position: "asc" },
        select: { id: true, title: true, duration: true },
    })
}
