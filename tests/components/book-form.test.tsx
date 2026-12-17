// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BookForm from '@/app/(dashboard)/admin-panel/books/_components/book-form'
import { saveBook } from '@/app/actions/books'
import { uploadFile } from '@/lib/upload-client'
import { getAudioDuration } from '@/lib/audio'
import { bookInput } from '../support/fixtures'

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), refresh: vi.fn(), back: vi.fn() } }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/app/actions/books', () => ({ saveBook: vi.fn() }))
vi.mock('@/lib/upload-client', () => ({ uploadFile: vi.fn() }))
vi.mock('@/lib/audio', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/audio')>()),
  getAudioDuration: vi.fn(),
}))

afterEach(cleanup)

const twoChapters = {
  ...bookInput,
  chapters: [
    { title: 'فصل اول', audioKey: 'audio/a.mp3', audioName: 'a.mp3', duration: 90 },
    { title: 'فصل دوم', audioKey: 'audio/b.mp3', audioName: 'b.mp3', duration: 30 },
  ],
}

it('uploads a cover image and saves the new image keys', async () => {
  vi.mocked(uploadFile).mockResolvedValueOnce({ url: '/api/files/images/new.jpg', key: 'images/new.jpg', name: 'new.jpg' })
  vi.mocked(saveBook).mockResolvedValueOnce({ ok: true })
  render(<BookForm initial={{ ...bookInput, imageUrl: '', imageKey: '' }} />)
  expect(screen.getByText('جلد کتاب')).toBeInTheDocument()
  const coverInput = document.querySelector('input[type="file"][accept^="image"]') as HTMLInputElement
  await userEvent.upload(coverInput, new File(['img'], 'new.jpg', { type: 'image/jpeg' }))
  await waitFor(() => expect(uploadFile).toHaveBeenCalledWith(expect.any(File), 'images'))
  await userEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
  await waitFor(() => expect(saveBook).toHaveBeenCalledWith(
    expect.objectContaining({ imageUrl: '/api/files/images/new.jpg', imageKey: 'images/new.jpg' }),
    undefined,
  ))
})

it('shows cover upload errors and keeps the form usable', async () => {
  vi.mocked(uploadFile).mockRejectedValueOnce(new Error('حجم تصویر زیاد است'))
  render(<BookForm initial={{ ...bookInput, imageUrl: '', imageKey: '' }} />)
  const coverInput = document.querySelector('input[type="file"][accept^="image"]') as HTMLInputElement
  await userEvent.upload(coverInput, new File(['img'], 'big.jpg', { type: 'image/jpeg' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('حجم تصویر زیاد است')
  expect(screen.getByRole('button', { name: 'ذخیره' })).toBeEnabled()
})

it('uploads multiple chapters with their durations and derives titles from file names', async () => {
  vi.mocked(getAudioDuration).mockResolvedValueOnce(120).mockResolvedValueOnce(0)
  vi.mocked(uploadFile)
    .mockResolvedValueOnce({ url: '/api/files/audio/x.mp3', key: 'audio/x.mp3', name: 'x.mp3' })
    .mockResolvedValueOnce({ url: '/api/files/audio/y.mp3', key: 'audio/y.mp3', name: 'y.mp3' })
  render(<BookForm initial={{ ...bookInput, chapters: [] }} />)
  expect(screen.getByText(/۰ فصل/)).toBeInTheDocument()
  const audioInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement
  await userEvent.upload(audioInput, [
    new File(['a'], 'x.mp3', { type: 'audio/mpeg' }),
    new File(['b'], 'y.mp3', { type: 'audio/mpeg' }),
  ])
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'حذف' })).toHaveLength(2))
  expect(screen.getByText(/۲ فصل/)).toBeInTheDocument()
  expect(screen.getByDisplayValue('x')).toBeInTheDocument()
  expect(screen.getByDisplayValue('y')).toBeInTheDocument()
})

it('reports chapter upload failures', async () => {
  vi.mocked(getAudioDuration).mockResolvedValueOnce(10)
  vi.mocked(uploadFile).mockRejectedValueOnce('network')
  render(<BookForm initial={{ ...bookInput, chapters: [] }} />)
  const audioInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement
  await userEvent.upload(audioInput, new File(['a'], 'bad.mp3', { type: 'audio/mpeg' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('خطا در آپلود')
})

it('toggles categories and shows the empty categories message', async () => {
  const categories = [{ id: 'cat-1', name: 'ادبیات' }, { id: 'cat-2', name: 'شعر' }]
  vi.mocked(saveBook).mockResolvedValueOnce({ ok: true })
  const { rerender } = render(
    <BookForm initial={{ ...bookInput, categoryIds: ['cat-1'] }} categories={categories} />,
  )
  const literature = screen.getByRole('checkbox', { name: 'ادبیات' }) as HTMLInputElement
  const poetry = screen.getByRole('checkbox', { name: 'شعر' }) as HTMLInputElement
  expect(literature.checked).toBe(true)
  await userEvent.click(literature)
  await userEvent.click(poetry)
  await userEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
  await waitFor(() => expect(saveBook).toHaveBeenCalledWith(
    expect.objectContaining({ categoryIds: ['cat-2'] }),
    undefined,
  ))

  rerender(<BookForm initial={bookInput} categories={[]} />)
  expect(screen.getByText(/هنوز دسته‌بندی‌ای ساخته نشده است/)).toBeInTheDocument()
})

it('edits, reorders and removes chapters', async () => {
  const user = userEvent.setup()
  render(<BookForm initial={twoChapters} />)
  const titles = screen.getAllByDisplayValue(/فصل/)
  await user.clear(titles[0])
  await user.type(titles[0], 'فصل تغییر')
  expect(screen.getByDisplayValue('فصل تغییر')).toBeInTheDocument()

  const downButtons = screen.getAllByRole('button', { name: 'پایین' })
  const upButtons = screen.getAllByRole('button', { name: 'بالا' })
  expect(upButtons[0]).toBeDisabled()
  expect(downButtons[1]).toBeDisabled()

  await user.click(downButtons[0])
  const reordered = screen.getAllByDisplayValue(/فصل/).map((el) => (el as HTMLInputElement).value)
  expect(reordered).toEqual(['فصل دوم', 'فصل تغییر'])

  await user.click(screen.getAllByRole('button', { name: 'حذف' })[0])
  expect(screen.queryByDisplayValue('فصل دوم')).not.toBeInTheDocument()
  expect(screen.getByDisplayValue('فصل تغییر')).toBeInTheDocument()
})

it('clamps priority, toggles publish state and supports cancel', async () => {
  vi.mocked(saveBook).mockResolvedValueOnce({ ok: true })
  render(<BookForm initial={{ ...bookInput, priority: 5 }} />)
  const numbers = document.querySelectorAll('input[type="number"]')
  fireEvent.change(numbers[3], { target: { value: '-3' } })
  expect(numbers[3]).toHaveValue(0)

  const publish = screen.getByRole('checkbox', { name: /منتشر شود/ })
  await userEvent.click(publish)
  await userEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
  await waitFor(() => expect(saveBook).toHaveBeenCalledWith(
    expect.objectContaining({ priority: 0, isPublished: false }),
    undefined,
  ))
  await userEvent.click(screen.getByRole('button', { name: 'انصراف' }))
  expect(router.back).toHaveBeenCalled()
})

it('shows the saving label and disables actions while saving', async () => {
  let resolve!: (value: { ok: true }) => void
  vi.mocked(saveBook).mockReturnValueOnce(new Promise((r) => { resolve = r }))
  render(<BookForm initial={bookInput} bookId="book-1" />)
  await userEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
  expect(await screen.findByRole('button', { name: 'در حال ذخیره...' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'انصراف' })).toBeDisabled()
  resolve({ ok: true })
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin-panel/books'))
  expect(router.refresh).toHaveBeenCalled()
})
