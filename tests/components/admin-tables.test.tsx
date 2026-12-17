// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import RoleSelect from '@/app/(dashboard)/admin-panel/users/_components/role-select'
import UsersTable from '@/app/(dashboard)/admin-panel/users/_components/users-table'
import PaymentsTable from '@/app/(dashboard)/admin-panel/payments/_components/payments-table'
import BookRowActions from '@/app/(dashboard)/admin-panel/books/_components/book-row-actions'
import ContestToggle from '@/app/(dashboard)/admin-panel/contests/_components/contest-toggle'
import BannerActions from '@/app/(dashboard)/admin-panel/banners/_components/banner-actions'
import ReviewButtons from '@/app/(dashboard)/admin-panel/contests/[id]/entries/_components/review-buttons'

vi.mock('@/app/actions/user', () => ({ updateUserRole: vi.fn() }))
vi.mock('@/app/actions/books', () => ({ deleteBook: vi.fn(), togglePublish: vi.fn() }))
vi.mock('@/app/actions/contest', () => ({ toggleContest: vi.fn(), reviewVoice: vi.fn() }))
vi.mock('@/app/actions/banners', () => ({ deleteBanner: vi.fn(), toggleBanner: vi.fn() }))
vi.mock('@/lib/auth/session', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/data/users', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/data/users')>()),
  getUsers: vi.fn(),
}))
vi.mock('@/data/payments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/data/payments')>()),
  getPayments: vi.fn(),
}))

import { updateUserRole } from '@/app/actions/user'
import { deleteBook, togglePublish } from '@/app/actions/books'
import { reviewVoice, toggleContest } from '@/app/actions/contest'
import { deleteBanner, toggleBanner } from '@/app/actions/banners'
import { getCurrentUser } from '@/lib/auth/session'
import { getUsers } from '@/data/users'
import { getPayments } from '@/data/payments'

afterEach(cleanup)
beforeEach(() => {
  vi.stubGlobal('alert', vi.fn())
  vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
  vi.mocked(updateUserRole).mockResolvedValue({ ok: true })
  vi.mocked(deleteBook).mockResolvedValue({ ok: true })
  vi.mocked(togglePublish).mockResolvedValue({ ok: true } as never)
  vi.mocked(toggleContest).mockResolvedValue({ ok: true })
  vi.mocked(reviewVoice).mockResolvedValue({ ok: true })
  vi.mocked(toggleBanner).mockResolvedValue({ ok: true } as never)
  vi.mocked(deleteBanner).mockResolvedValue({ ok: true } as never)
  vi.mocked(getCurrentUser).mockResolvedValue({ id: 'me', role: 'ADMIN' } as never)
})

describe('RoleSelect', () => {
  it('saves a new role on change', async () => {
    const user = userEvent.setup()
    render(<RoleSelect userId="u1" role="USER" />)
    const select = screen.getByLabelText('نقش کاربر')
    expect(select).toHaveValue('USER')
    await user.selectOptions(select, 'ADMIN')
    await waitFor(() => expect(updateUserRole).toHaveBeenCalledWith('u1', 'ADMIN'))
    expect(select).toHaveValue('ADMIN')
    expect(alert).not.toHaveBeenCalled()
  })

  it('reverts the selection and alerts when the server rejects the change', async () => {
    vi.mocked(updateUserRole).mockResolvedValue({ ok: false, message: 'نمی‌توانید نقش حساب خودتان را تغییر دهید.' })
    const user = userEvent.setup()
    render(<RoleSelect userId="u1" role="USER" />)
    const select = screen.getByLabelText('نقش کاربر')
    await user.selectOptions(select, 'ADMIN')
    await waitFor(() => expect(alert).toHaveBeenCalledWith('نمی‌توانید نقش حساب خودتان را تغییر دهید.'))
    expect(select).toHaveValue('USER')
  })

  it('disables the select when requested', () => {
    render(<RoleSelect userId="u1" role="ADMIN" disabled />)
    expect(screen.getByLabelText('نقش کاربر')).toBeDisabled()
    expect(screen.getByLabelText('نقش کاربر')).toHaveValue('ADMIN')
  })
})

describe('UsersTable', () => {
  it('renders users, paid order totals and disables editing the current user', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u1', role: 'ADMIN' } as never)
    vi.mocked(getUsers).mockResolvedValue({
      total: 2,
      totalPages: 2,
      users: [
        {
          id: 'u1', name: 'مدیر اصلی', mobile: '09120000000', role: 'ADMIN', createdAt: new Date('2026-01-01'),
          orders: [{ status: 'PAID', amount: 20000 }, { status: 'FAILED', amount: 5000 }],
        },
        {
          id: 'u2', name: 'کاربر عادی', mobile: '09121111111', role: 'USER', createdAt: new Date('2026-01-02'),
          orders: [],
        },
      ],
    } as never)
    render(await UsersTable({ searchParams: Promise.resolve({ q: 'کاربر', page: '2' }) }))
    expect(screen.getByText('۲ کاربر')).toBeInTheDocument()
    expect(screen.getByText('مدیر اصلی')).toBeInTheDocument()
    expect(screen.getByText('کاربر عادی')).toBeInTheDocument()
    const roleSelects = screen.getAllByRole('combobox', { name: 'نقش کاربر' })
    expect(roleSelects[0]).toBeDisabled()
    expect(roleSelects[1]).toBeEnabled()
    expect(screen.getByText((_, el) => el?.tagName === 'SPAN' && (el.textContent ?? '').includes('۲۰٬۰۰۰ تومان'))).toBeInTheDocument()
    expect(screen.getByText('ندارد')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'جزئیات' })[0]).toHaveAttribute('href', '/admin-panel/users/u1')
    expect(getUsers).toHaveBeenCalledWith({ q: 'کاربر', page: 2 })
  })

  it('renders empty results and normalized search digits', async () => {
    vi.mocked(getUsers).mockResolvedValue({ total: 0, totalPages: 1, users: [] } as never)
    render(await UsersTable({ searchParams: Promise.resolve({}) }))
    expect(screen.getByText('۰ کاربر')).toBeInTheDocument()
    expect(screen.getByText('موردی یافت نشد.')).toBeInTheDocument()
    expect(getUsers).toHaveBeenCalledWith({ q: '', page: 1 })
  })
})

describe('PaymentsTable', () => {
  const payment = {
    id: 'p1', status: 'UNKNOWN', provider: 'MEHRA', refId: null, gatewayMessage: 'پیام درگاه',
    createdAt: new Date('2026-01-02T10:00:00Z'), amount: 100000,
    order: {
      user: { id: 'u1', name: 'کاربر تست', mobile: '09123456789' },
      items: [{ title: 'کتاب الف' }],
    },
  }

  it('renders payment rows, status badge, verify button and gateway label', async () => {
    vi.mocked(getPayments).mockResolvedValue({
      total: 3,
      totalPages: 2,
      payments: [
        payment,
        { ...payment, id: 'p2', status: 'PENDING', provider: 'SEP', refId: BigInt(12345) },
        { ...payment, id: 'p3', status: 'PAID', provider: 'SEP', refId: BigInt(999) },
      ],
    } as never)
    render(await PaymentsTable({ searchParams: Promise.resolve({ q: 'کاربر', page: '1', status: 'PAID' }) }))
    expect(screen.getByText('۳ تراکنش')).toBeInTheDocument()
    expect(screen.getAllByText('کاربر تست')).toHaveLength(3)
    expect(screen.getAllByText('کتاب الف')).toHaveLength(3)
    expect(screen.getAllByText('مهرا')).toHaveLength(1)
    expect(screen.getAllByText('شتاب')).toHaveLength(2)
    expect(screen.getAllByText('نامشخص')).toHaveLength(2)
    expect(screen.getAllByText('موفق')).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: /کاربر تست/ })[0]).toHaveAttribute('href', '/admin-panel/users/u1')
    expect(screen.getByText('12345')).toBeInTheDocument()
    expect(screen.getByText('—')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'استعلام مجدد' })).toHaveLength(2)
    expect(getPayments).toHaveBeenCalledWith({ q: 'کاربر', page: 1, status: 'PAID' })
  })

  it('renders the empty state and ignores invalid status values', async () => {
    vi.mocked(getPayments).mockResolvedValue({ total: 0, totalPages: 1, payments: [] } as never)
    render(await PaymentsTable({ searchParams: Promise.resolve({ status: 'BOGUS' }) }))
    expect(screen.getByText('موردی یافت نشد.')).toBeInTheDocument()
    expect(getPayments).toHaveBeenCalledWith({ q: '', page: 1, status: undefined })
  })
})

describe('BookRowActions', () => {
  it('links to editing and toggles publish state', async () => {
    const user = userEvent.setup()
    render(<BookRowActions id="book-1" isPublished />)
    expect(screen.getByRole('link', { name: 'ویرایش' })).toHaveAttribute('href', '/admin-panel/books/book-1')
    await user.click(screen.getByRole('button', { name: 'پیش‌نویس' }))
    await waitFor(() => expect(togglePublish).toHaveBeenCalledWith('book-1', false))
  })

  it('shows the publish label for drafts', () => {
    render(<BookRowActions id="book-1" isPublished={false} />)
    expect(screen.getByRole('button', { name: 'انتشار' })).toBeInTheDocument()
  })

  it('confirms deletion and alerts when delete fails', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true))
    vi.mocked(deleteBook).mockResolvedValue({ ok: false, message: 'کتاب حذف نشد' })
    const user = userEvent.setup()
    render(<BookRowActions id="book-1" isPublished />)
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    expect(deleteBook).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    await waitFor(() => expect(alert).toHaveBeenCalledWith('کتاب حذف نشد'))
  })
})

describe('ContestToggle', () => {
  it('toggles an active contest and alerts on failures', async () => {
    vi.mocked(toggleContest).mockResolvedValueOnce({ ok: false, message: 'مسابقه فعال است' })
    const user = userEvent.setup()
    render(<ContestToggle id="contest-1" isActive />)
    await user.click(screen.getByRole('button', { name: 'غیرفعال‌سازی' }))
    await waitFor(() => expect(toggleContest).toHaveBeenCalledWith('contest-1', false))
    expect(alert).toHaveBeenCalledWith('مسابقه فعال است')
  })

  it('activates an inactive contest', async () => {
    const user = userEvent.setup()
    render(<ContestToggle id="contest-1" isActive={false} />)
    await user.click(screen.getByRole('button', { name: 'فعال‌سازی' }))
    await waitFor(() => expect(toggleContest).toHaveBeenCalledWith('contest-1', true))
  })
})

describe('BannerActions', () => {
  it('toggles the banner', async () => {
    const user = userEvent.setup()
    render(<BannerActions id="banner-1" isActive />)
    await user.click(screen.getByRole('button', { name: 'غیرفعال' }))
    await waitFor(() => expect(toggleBanner).toHaveBeenCalledWith('banner-1', false))
  })

  it('only deletes after confirmation', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true))
    const user = userEvent.setup()
    render(<BannerActions id="banner-1" isActive={false} />)
    expect(screen.getByRole('button', { name: 'فعال' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    expect(deleteBanner).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'حذف' }))
    await waitFor(() => expect(deleteBanner).toHaveBeenCalledWith('banner-1'))
  })
})

describe('ReviewButtons', () => {
  it('approves and rejects entries', async () => {
    const user = userEvent.setup()
    render(<ReviewButtons entryId="entry-1" />)
    await user.click(screen.getByRole('button', { name: 'تأیید' }))
    await waitFor(() => expect(reviewVoice).toHaveBeenCalledWith('entry-1', 'APPROVED'))
    await user.click(screen.getByRole('button', { name: 'رد' }))
    await waitFor(() => expect(reviewVoice).toHaveBeenCalledWith('entry-1', 'REJECTED'))
  })

  it('shows review failures as an alert', async () => {
    vi.mocked(reviewVoice).mockResolvedValue({ ok: false, message: 'بررسی قبلاً انجام شده' })
    const user = userEvent.setup()
    render(<ReviewButtons entryId="entry-1" />)
    await user.click(screen.getByRole('button', { name: 'تأیید' }))
    await waitFor(() => expect(alert).toHaveBeenCalledWith('بررسی قبلاً انجام شده'))
  })
})
