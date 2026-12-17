import { beforeEach, expect, it, vi } from 'vitest'
import { createCategory, deleteCategory, updateCategory } from '@/app/actions/categories'
import { requireAdmin } from '@/lib/auth/admin'
import { revalidatePath } from 'next/cache'
import { db } from '../support/db'

vi.mock('@/lib/auth/admin', () => ({ requireAdmin: vi.fn() }))
beforeEach(() => { vi.mocked(requireAdmin).mockReset().mockResolvedValue({ id: 'admin' } as never) })

it('requires admin access before creating, updating or deleting categories', async () => {
  vi.mocked(requireAdmin).mockRejectedValue(new Error('forbidden'))
  await expect(createCategory('داستان')).rejects.toThrow('forbidden')
  await expect(updateCategory('category-1', 'داستان')).rejects.toThrow('forbidden')
  await expect(deleteCategory('category-1')).rejects.toThrow('forbidden')
  expect(db.category.findUnique).not.toHaveBeenCalled()
  expect(db.category.update).not.toHaveBeenCalled()
  expect(db.category.delete).not.toHaveBeenCalled()
})

it.each(['', 'ا', 'ا'.repeat(61), {}, null])('rejects invalid category input %j', async input => {
  expect((await createCategory(input)).ok).toBe(false)
  expect(db.category.create).not.toHaveBeenCalled()
})

it('rejects duplicate trimmed names', async () => {
  db.category.findUnique.mockResolvedValue({ id: 'existing' })
  expect((await createCategory('  داستان  ')).ok).toBe(false)
  expect(db.category.findUnique).toHaveBeenCalledWith({ where: { name: 'داستان' } })
  expect(db.category.create).not.toHaveBeenCalled()
})

it.each(['  داستان  ', { name: '  داستان  ' }])('creates a trimmed category and refreshes both lists from %j', async input => {
  db.category.findUnique.mockResolvedValue(null)
  expect(await createCategory(input)).toEqual({ ok: true })
  expect(db.category.create).toHaveBeenCalledWith({ data: { name: 'داستان' } })
  expect(revalidatePath).toHaveBeenCalledWith('/admin-panel/categories')
  expect(revalidatePath).toHaveBeenCalledWith('/library')
})

it('updates a category name and rejects duplicates from other categories', async () => {
  db.category.findUnique.mockResolvedValue({ id: 'other' })
  expect((await updateCategory('category-1', '  داستان  ')).ok).toBe(false)
  expect(db.category.update).not.toHaveBeenCalled()

  db.category.findUnique.mockResolvedValue({ id: 'category-1' })
  expect(await updateCategory('category-1', '  داستان  ')).toEqual({ ok: true })
  expect(db.category.update).toHaveBeenCalledWith({ where: { id: 'category-1' }, data: { name: 'داستان' } })
  expect(revalidatePath).toHaveBeenCalledWith('/admin-panel/categories')
  expect(revalidatePath).toHaveBeenCalledWith('/library')
})

it('deletes categories', async () => {
  expect(await deleteCategory('category-1')).toEqual({ ok: true })
  expect(db.category.delete).toHaveBeenCalledWith({ where: { id: 'category-1' } })
  expect(revalidatePath).toHaveBeenCalledWith('/library')
})
