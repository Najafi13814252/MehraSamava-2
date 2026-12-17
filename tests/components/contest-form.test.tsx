// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ContestForm from '@/app/(dashboard)/admin-panel/contests/_components/contest-form'
import { saveContest } from '@/app/actions/contest'
import { contestInput } from '../support/fixtures'

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), refresh: vi.fn(), back: vi.fn() } }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/app/actions/contest', () => ({ saveContest: vi.fn(), runDraw: vi.fn(), removeWinner: vi.fn() }))

afterEach(cleanup)

const initial = {
  ...contestInput,
  description: '',
  startsAt: contestInput.startsAt.toISOString(),
  endsAt: contestInput.endsAt.toISOString(),
}

it('adds, edits and removes prizes and questions with their options', async () => {
  vi.mocked(saveContest).mockResolvedValue({ ok: true })
  const user = userEvent.setup({ delay: null })
  render(<ContestForm initial={initial} books={[{ id: 'book-1', title: 'کتاب' }]} />)

  await user.click(screen.getByRole('button', { name: 'افزودن جایزه' }))
  const prizeTitles = screen.getAllByPlaceholderText(/عنوان \(مثلاً/)
  expect(prizeTitles).toHaveLength(2)
  fireEvent.change(prizeTitles[1], { target: { value: 'جایزه دوم' } })
  const prizeDescriptions = screen.getAllByPlaceholderText('توضیح (اختیاری)')
  fireEvent.change(prizeDescriptions[1], { target: { value: 'توضیح جایزه' } })
  const quantities = screen.getAllByLabelText('تعداد')
  fireEvent.change(quantities[1], { target: { value: '3' } })

  await user.click(screen.getByRole('button', { name: 'افزودن سؤال' }))
  expect(screen.getAllByPlaceholderText('متن سؤال')).toHaveLength(2)
  fireEvent.change(screen.getAllByPlaceholderText('متن سؤال')[1], { target: { value: 'سؤال دوم؟' } })
  const optionInputs = screen.getAllByPlaceholderText('گزینه ۲')
  fireEvent.change(optionInputs[1], { target: { value: 'گزینه جدید' } })
  const radios = screen.getAllByRole('radio', { name: 'گزینه‌ی صحیح' })
  await user.click(radios[radios.length - 1])

  await user.click(screen.getAllByRole('button', { name: 'حذف' })[1])
  await user.click(screen.getAllByRole('button', { name: 'حذف سؤال' })[1])
  expect(screen.getAllByPlaceholderText(/عنوان \(مثلاً/)).toHaveLength(1)
  expect(screen.getAllByPlaceholderText('متن سؤال')).toHaveLength(1)

  await user.click(screen.getByRole('button', { name: 'ذخیره' }))
  await waitFor(() => expect(saveContest).toHaveBeenCalled())
})

it('saves edited prize and question details, book and active state', async () => {
  vi.mocked(saveContest).mockResolvedValue({ ok: true })
  const user = userEvent.setup({ delay: null })
  render(<ContestForm initial={initial} books={[{ id: 'book-1', title: 'کتاب' }]} contestId="contest-1" />)

  await user.selectOptions(screen.getByRole('combobox'), 'book-1')
  const titleInput = document.querySelectorAll('input')[0] as HTMLInputElement
  fireEvent.change(titleInput, { target: { value: `${titleInput.value} جدید` } })
  await user.click(screen.getByRole('checkbox', { name: 'مسابقه فعال باشد' }))

  const prizeTitleInput = screen.getByPlaceholderText(/عنوان \(مثلاً/) as HTMLInputElement
  fireEvent.change(prizeTitleInput, { target: { value: `${prizeTitleInput.value} دوم` } })
  fireEvent.change(screen.getAllByPlaceholderText('توضیح (اختیاری)')[0], { target: { value: 'شرح' } })
  const questionTextInput = screen.getAllByPlaceholderText('متن سؤال')[0] as HTMLInputElement
  fireEvent.change(questionTextInput, { target: { value: `${questionTextInput.value} ویرایش` } })
  const optionInput = screen.getAllByPlaceholderText('گزینه ۱')[0] as HTMLInputElement
  fireEvent.change(optionInput, { target: { value: `${optionInput.value}الف` } })
  const radios = screen.getAllByRole('radio', { name: 'گزینه‌ی صحیح' })
  await user.click(radios[2])

  await user.click(screen.getByRole('button', { name: 'انصراف' }))
  expect(router.back).toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: 'ذخیره' }))
  await waitFor(() => expect(saveContest).toHaveBeenCalledWith(
    expect.objectContaining({
      bookId: 'book-1',
      title: `${contestInput.title} جدید`,
      isActive: false,
      prizes: [expect.objectContaining({ title: `${contestInput.prizes[0].title} دوم`, description: 'شرح' })],
      questions: [expect.objectContaining({
        text: `${contestInput.questions[0].text} ویرایش`,
        options: ['الفالف', 'ب', 'ج', 'د'],
        correctIndex: 2,
      })],
    }),
    'contest-1',
  ))
})

it('disables saving while the request is pending', async () => {
  let resolve!: (value: { ok: true }) => void
  vi.mocked(saveContest).mockReturnValueOnce(new Promise((r) => { resolve = r }))
  render(<ContestForm initial={initial} books={[]} />)
  await userEvent.click(screen.getByRole('button', { name: 'ذخیره' }))
  expect(await screen.findByRole('button', { name: 'در حال ذخیره...' })).toBeDisabled()
  resolve({ ok: true })
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin-panel/contests'))
})
