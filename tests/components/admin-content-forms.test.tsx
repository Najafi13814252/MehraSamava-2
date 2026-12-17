// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import CategoryForm from '@/app/(dashboard)/admin-panel/categories/_components/category-form'
import CategoryActions from '@/app/(dashboard)/admin-panel/categories/_components/category-actions'
import FaqForm from '@/app/(dashboard)/admin-panel/faqs/_components/faq-form'
import FaqActions from '@/app/(dashboard)/admin-panel/faqs/_components/faq-actions'
import StepForm from '@/app/(dashboard)/admin-panel/how-it-works/_components/step-form'
import StepActions from '@/app/(dashboard)/admin-panel/how-it-works/_components/step-actions'

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
vi.mock('@/app/actions/categories', () => ({
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  deleteCategory: vi.fn(),
}))
vi.mock('@/app/actions/home-content', () => ({
  createFaq: vi.fn(),
  updateFaq: vi.fn(),
  deleteFaq: vi.fn(),
  createStep: vi.fn(),
  updateStep: vi.fn(),
  deleteStep: vi.fn(),
}))

import { createCategory, deleteCategory, updateCategory } from '@/app/actions/categories'
import { createFaq, createStep, deleteFaq, deleteStep, updateFaq, updateStep } from '@/app/actions/home-content'

afterEach(cleanup)
beforeEach(() => {
  vi.mocked(createCategory).mockResolvedValue({ ok: true })
  vi.mocked(updateCategory).mockResolvedValue({ ok: true })
  vi.mocked(deleteCategory).mockResolvedValue({ ok: true } as never)
  vi.mocked(createFaq).mockResolvedValue({ ok: true })
  vi.mocked(updateFaq).mockResolvedValue({ ok: true })
  vi.mocked(deleteFaq).mockResolvedValue({ ok: true })
  vi.mocked(createStep).mockResolvedValue({ ok: true })
  vi.mocked(updateStep).mockResolvedValue({ ok: true })
  vi.mocked(deleteStep).mockResolvedValue({ ok: true })
})

describe('CategoryForm', () => {
  it('keeps submit disabled until a name is entered', async () => {
    const user = userEvent.setup()
    render(<CategoryForm />)
    const button = screen.getByRole('button', { name: 'ساخت دسته‌بندی' })
    expect(button).toBeDisabled()
    await user.type(screen.getByPlaceholderText('نام دسته‌بندی'), '   ')
    expect(button).toBeDisabled()
    expect(createCategory).not.toHaveBeenCalled()
  })

  it('submits a trimmed name, clears the form and refreshes on success', async () => {
    const user = userEvent.setup()
    render(<CategoryForm />)
    await user.type(screen.getByPlaceholderText('نام دسته‌بندی'), 'ادبیات')
    await user.click(screen.getByRole('button', { name: 'ساخت دسته‌بندی' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(createCategory).toHaveBeenCalledWith({ name: 'ادبیات' })
    expect(screen.getByPlaceholderText('نام دسته‌بندی')).toHaveValue('')
  })

  it('shows the server error without clearing the input', async () => {
    vi.mocked(createCategory).mockResolvedValue({ ok: false, message: 'این دسته‌بندی از قبل وجود دارد.' })
    const user = userEvent.setup()
    render(<CategoryForm />)
    await user.type(screen.getByPlaceholderText('نام دسته‌بندی'), 'ادبیات')
    await user.click(screen.getByRole('button', { name: 'ساخت دسته‌بندی' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('این دسته‌بندی از قبل وجود دارد.')
    expect(refresh).not.toHaveBeenCalled()
    expect(screen.getByPlaceholderText('نام دسته‌بندی')).toHaveValue('ادبیات')
  })

  it('submits with Enter and shows the pending label while waiting', async () => {
    let resolve!: (value: { ok: true }) => void
    vi.mocked(createCategory).mockReturnValue(new Promise((r) => { resolve = r }))
    const user = userEvent.setup()
    render(<CategoryForm />)
    await user.type(screen.getByPlaceholderText('نام دسته‌بندی'), 'ادبیات{Enter}')
    expect(await screen.findByRole('button', { name: 'در حال ثبت...' })).toBeDisabled()
    expect(screen.getByPlaceholderText('نام دسته‌بندی')).toBeDisabled()
    resolve({ ok: true })
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })
})

describe('CategoryActions', () => {
  it('renames a category and closes the editor', async () => {
    const user = userEvent.setup()
    render(<CategoryActions id="cat-1" name="ادبیات" />)
    await user.click(screen.getByRole('button', { name: 'ویرایش' }))
    const input = screen.getByLabelText('نام دسته‌بندی')
    expect(input).toHaveValue('ادبیات')
    await user.clear(input)
    await user.type(input, 'شعر')
    await user.click(screen.getByRole('button', { name: 'ذخیره' }))
    await waitFor(() => expect(updateCategory).toHaveBeenCalledWith('cat-1', { name: 'شعر' }))
    expect(refresh).toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: 'ویرایش' })).toBeInTheDocument()
  })

  it('shows rename failures and cancels on Escape', async () => {
    vi.mocked(updateCategory).mockResolvedValue({ ok: false, message: 'نام تکراری است' })
    const user = userEvent.setup()
    render(<CategoryActions id="cat-1" name="ادبیات" />)
    await user.click(screen.getByRole('button', { name: 'ویرایش' }))
    const input = screen.getByLabelText('نام دسته‌بندی')
    await user.type(input, '2')
    await user.click(screen.getByRole('button', { name: 'ذخیره' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('نام تکراری است')
    input.focus()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'ویرایش' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'ویرایش' }))
    const reopened = screen.getByLabelText('نام دسته‌بندی')
    expect(reopened).toHaveValue('ادبیات')
    await user.type(reopened, ' شعر{Enter}')
    await waitFor(() => expect(updateCategory).toHaveBeenCalledTimes(2))
  })

  it('discards edits when the cancel button is used', async () => {
    const user = userEvent.setup()
    render(<CategoryActions id="cat-1" name="ادبیات" />)
    await user.click(screen.getByRole('button', { name: 'ویرایش' }))
    await user.type(screen.getByLabelText('نام دسته‌بندی'), 'x')
    await user.click(screen.getByRole('button', { name: 'انصراف' }))
    expect(screen.getByRole('button', { name: 'ویرایش' })).toBeInTheDocument()
    expect(updateCategory).not.toHaveBeenCalled()
  })

  it('asks for confirmation before deleting and refreshes on success', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true))
    const user = userEvent.setup()
    render(<CategoryActions id="cat-1" name="ادبیات" />)
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    expect(deleteCategory).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith('cat-1'))
    expect(refresh).toHaveBeenCalled()
  })

  it('shows an error message when deletion fails', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    vi.mocked(deleteCategory).mockRejectedValue(new Error('boom'))
    const user = userEvent.setup()
    render(<CategoryActions id="cat-1" name="ادبیات" />)
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('حذف دسته‌بندی انجام نشد.')
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('FaqForm', () => {
  it('requires both question and answer before enabling submit', async () => {
    const user = userEvent.setup()
    render(<FaqForm />)
    const button = screen.getByRole('button', { name: 'افزودن سؤال' })
    expect(button).toBeDisabled()
    await user.type(screen.getByPlaceholderText('متن سؤال'), 'سؤال؟')
    expect(button).toBeDisabled()
    await user.type(screen.getByPlaceholderText('پاسخ سؤال'), 'پاسخ')
    expect(button).toBeEnabled()
  })

  it('creates a FAQ, clears fields and refreshes', async () => {
    const user = userEvent.setup()
    render(<FaqForm />)
    await user.type(screen.getByPlaceholderText('متن سؤال'), 'سؤال؟')
    await user.type(screen.getByPlaceholderText('پاسخ سؤال'), 'پاسخ')
    await user.click(screen.getByRole('button', { name: 'افزودن سؤال' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(createFaq).toHaveBeenCalledWith({ question: 'سؤال؟', answer: 'پاسخ' })
    expect(screen.getByPlaceholderText('متن سؤال')).toHaveValue('')
    expect(screen.getByPlaceholderText('پاسخ سؤال')).toHaveValue('')
  })

  it('shows validation errors returned by the server', async () => {
    vi.mocked(createFaq).mockResolvedValue({ ok: false, message: 'پاسخ کوتاه است' })
    const user = userEvent.setup()
    render(<FaqForm />)
    await user.type(screen.getByPlaceholderText('متن سؤال'), 'سؤال؟')
    await user.type(screen.getByPlaceholderText('پاسخ سؤال'), 'پ')
    await user.click(screen.getByRole('button', { name: 'افزودن سؤال' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('پاسخ کوتاه است')
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('FaqActions', () => {
  const props = { id: 'faq-1', question: 'سؤال اول', answer: 'پاسخ اول' }

  it('edits and saves a FAQ', async () => {
    const user = userEvent.setup()
    render(<FaqActions {...props} />)
    await user.click(screen.getByRole('button', { name: 'ویرایش' }))
    const question = screen.getByLabelText('متن سؤال')
    expect(question).toHaveValue('سؤال اول')
    await user.clear(question)
    await user.type(question, 'سؤال تازه')
    await user.clear(screen.getByLabelText('پاسخ سؤال'))
    await user.type(screen.getByLabelText('پاسخ سؤال'), 'پاسخ تازه')
    await user.click(screen.getByRole('button', { name: 'ذخیره' }))
    await waitFor(() => expect(updateFaq).toHaveBeenCalledWith('faq-1', { question: 'سؤال تازه', answer: 'پاسخ تازه' }))
    expect(refresh).toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: 'ویرایش' })).toBeInTheDocument()
  })

  it('shows save errors and restores values on cancel', async () => {
    vi.mocked(updateFaq).mockResolvedValue({ ok: false, message: 'ذخیره نشد' })
    const user = userEvent.setup()
    render(<FaqActions {...props} />)
    await user.click(screen.getByRole('button', { name: 'ویرایش' }))
    await user.type(screen.getByLabelText('متن سؤال'), 'x')
    await user.click(screen.getByRole('button', { name: 'ذخیره' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ذخیره نشد')
    await user.click(screen.getByRole('button', { name: 'انصراف' }))
    expect(screen.getByRole('button', { name: 'ویرایش' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ویرایش' }))
    expect(screen.getByLabelText('متن سؤال')).toHaveValue('سؤال اول')
  })

  it('confirms before deleting and shows delete failures', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValue(true))
    vi.mocked(deleteFaq).mockResolvedValueOnce({ ok: false, message: 'حذف نشد' })
    const user = userEvent.setup()
    render(<FaqActions {...props} />)
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    expect(deleteFaq).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('حذف نشد')
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })
})

describe('StepForm', () => {
  it('requires title and description, then submits with Enter', async () => {
    const user = userEvent.setup()
    render(<StepForm />)
    const button = screen.getByRole('button', { name: 'افزودن قدم' })
    expect(button).toBeDisabled()
    await user.type(screen.getByPlaceholderText('عنوان قدم'), 'قدم اول')
    await user.type(screen.getByPlaceholderText('توضیح قدم'), 'توضیح قدم{Enter}')
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(createStep).toHaveBeenCalledWith({ title: 'قدم اول', description: 'توضیح قدم' })
    expect(screen.getByPlaceholderText('عنوان قدم')).toHaveValue('')
  })

  it('submits from the title field and shows server errors', async () => {
    vi.mocked(createStep).mockResolvedValue({ ok: false, message: 'عنوان تکراری است' })
    const user = userEvent.setup()
    render(<StepForm />)
    await user.type(screen.getByPlaceholderText('عنوان قدم'), 'قدم اول')
    await user.type(screen.getByPlaceholderText('توضیح قدم'), 'توضیح')
    await user.click(screen.getByPlaceholderText('عنوان قدم'))
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('عنوان تکراری است')
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('StepActions', () => {
  const props = { id: 'step-1', title: 'قدم اول', description: 'توضیح اول' }

  it('edits and saves a step', async () => {
    const user = userEvent.setup()
    render(<StepActions {...props} />)
    await user.click(screen.getByRole('button', { name: 'ویرایش' }))
    const title = screen.getByLabelText('عنوان قدم')
    await user.clear(title)
    await user.type(title, 'قدم دوم')
    await user.click(screen.getByRole('button', { name: 'ذخیره' }))
    await waitFor(() => expect(updateStep).toHaveBeenCalledWith('step-1', { title: 'قدم دوم', description: 'توضیح اول' }))
    expect(refresh).toHaveBeenCalled()
  })

  it('shows save errors and discards edits on cancel', async () => {
    vi.mocked(updateStep).mockResolvedValue({ ok: false, message: 'ذخیره نشد' })
    const user = userEvent.setup()
    render(<StepActions {...props} />)
    await user.click(screen.getByRole('button', { name: 'ویرایش' }))
    await user.type(screen.getByLabelText('توضیح قدم'), 'x')
    await user.click(screen.getByRole('button', { name: 'ذخیره' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ذخیره نشد')
    await user.click(screen.getByRole('button', { name: 'انصراف' }))
    expect(screen.getByRole('button', { name: 'ویرایش' })).toBeInTheDocument()
  })

  it('confirms deletion and reports delete failures', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValue(true))
    vi.mocked(deleteStep).mockResolvedValueOnce({ ok: false, message: 'حذف نشد' })
    const user = userEvent.setup()
    render(<StepActions {...props} />)
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    expect(deleteStep).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('حذف نشد')
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })
})
