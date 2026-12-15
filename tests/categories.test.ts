import { expect, it } from 'vitest'
import { getCategories, getCategoriesForAdmin, getLibraryBooks, parseLibraryQuery, FREE_CATEGORY_ID } from '@/data/category'
import { db } from './support/db'

it('counts published free books by category membership or zero final price', async () => {
  db.category.findMany.mockResolvedValue([
    { id: FREE_CATEGORY_ID, name: 'رایگان', _count: { books: 1 } },
    { id: 'fiction', name: 'داستان', _count: { books: 3 } },
  ])
  db.book.count.mockResolvedValue(5)
  expect(await getCategories()).toEqual([
    { id: FREE_CATEGORY_ID, name: 'رایگان', count: 5 },
    { id: 'fiction', name: 'داستان', count: 3 },
  ])
  expect(db.book.count).toHaveBeenCalledWith({ where: { isPublished: true, OR: [
    { categories: { some: { id: FREE_CATEGORY_ID } } }, { price: 0 }, { discount: { gte: 100 } },
  ] } })
  expect(db.category.findMany).toHaveBeenCalledWith(expect.objectContaining({ select: expect.objectContaining({
    _count: { select: { books: { where: { isPublished: true } } } },
  }) }))
})

it('includes unpublished books in admin category counts', async () => {
  const categories = [{ id: 'fiction', name: 'داستان', _count: { books: 4 } }]
  db.category.findMany.mockResolvedValue(categories)
  expect(await getCategoriesForAdmin()).toEqual(categories)
  expect(db.category.findMany).toHaveBeenCalledWith(expect.objectContaining({ select: expect.objectContaining({ _count: { select: { books: true } } }) }))
})

it('normalizes and bounds library query parameters', () => {
  expect(parseLibraryQuery({})).toEqual({ q: '', category: '', page: 1 })
  expect(parseLibraryQuery({ q: '  کتاب  ', category: ' fiction ', page: '2' })).toEqual({ q: 'کتاب', category: 'fiction', page: 2 })
  expect(parseLibraryQuery({ q: 'x'.repeat(101), category: 'y'.repeat(101), page: '-1' })).toEqual({ q: 'x'.repeat(100), category: 'y'.repeat(100), page: 1 })
})

it('returns a published-only empty library with one page by default', async () => {
  db.book.count.mockResolvedValue(0)
  db.book.findMany.mockResolvedValue([])
  expect(await getLibraryBooks({})).toEqual({ books: [], total: 0, totalPages: 1, page: 1 })
  expect(db.book.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { isPublished: true }, skip: 0, take: 8, orderBy: { period: 'asc' } }))
})

it.each(['fiction', FREE_CATEGORY_ID])('combines search, category %s and pagination without exposing drafts', async category => {
  db.book.count.mockResolvedValue(17)
  db.book.findMany.mockResolvedValue([{ id: 'book-1' }])
  expect(await getLibraryBooks({ q: 'کتاب', category, page: 2 })).toEqual({ books: [{ id: 'book-1' }], total: 17, totalPages: 3, page: 2 })
  const where = {
    isPublished: true,
    OR: ['title', 'author', 'narrator'].map(field => ({ [field]: { contains: 'کتاب', mode: 'insensitive' } })),
    AND: [category === FREE_CATEGORY_ID ? { OR: [
      { categories: { some: { id: FREE_CATEGORY_ID } } }, { price: 0 }, { discount: { gte: 100 } },
    ] } : { categories: { some: { id: category } } }],
  }
  expect(db.book.count).toHaveBeenCalledWith({ where })
  expect(db.book.findMany).toHaveBeenCalledWith(expect.objectContaining({ where, skip: 8, take: 8 }))
})
