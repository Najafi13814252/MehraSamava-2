// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

import Attention from '@/app/(dashboard)/_components/overview/attention'
import RecentOrders from '@/app/(dashboard)/_components/overview/recent-orders'
import SalesChart from '@/app/(dashboard)/_components/overview/sales-chart'
import Stats from '@/app/(dashboard)/_components/overview/stats'
import TopBooks from '@/app/(dashboard)/_components/overview/top-books'
import {
  getAttention,
  getRecentOrders,
  getSalesSeries,
  getStats,
  getTopBooks,
} from '@/data/dashboard'

vi.mock('@/data/dashboard', () => ({
  getAttention: vi.fn(),
  getRecentOrders: vi.fn(),
  getSalesSeries: vi.fn(),
  getStats: vi.fn(),
  getTopBooks: vi.fn(),
}))

afterEach(cleanup)
beforeEach(() => {
  vi.mocked(getAttention).mockResolvedValue({ unknownPayments: 0, pendingVoices: 0, undrawn: [] })
  vi.mocked(getRecentOrders).mockResolvedValue([])
  vi.mocked(getSalesSeries).mockResolvedValue([])
  vi.mocked(getStats).mockResolvedValue({
    users: 120, newUsers: 5, revenue: 500000, paidOrders: 12, booksSold: 7, activeContests: 2,
  })
  vi.mocked(getTopBooks).mockResolvedValue([])
})

describe('Attention', () => {
  it('shows an empty message when nothing needs attention', async () => {
    render(await Attention())
    expect(screen.getByText('موردی نیاز به اقدام نیست.')).toBeInTheDocument()
  })

  it('lists unknown payments, pending voices and undrawn contests with links', async () => {
    vi.mocked(getAttention).mockResolvedValue({
      unknownPayments: 3,
      pendingVoices: 2,
      undrawn: [{ id: 'contest-1', title: 'مسابقه بهار' }] as never,
    })
    render(await Attention())
    expect(screen.getByText('پرداخت با وضعیت نامشخص (نیازمند استعلام از درگاه)')).toBeInTheDocument()
    expect(screen.getByText('فایل صوتی منتظر بررسی')).toBeInTheDocument()
    expect(screen.getByText('مسابقه‌ی «مسابقه بهار» پایان یافته و قرعه‌کشی‌اش کامل نشده')).toBeInTheDocument()
    const links = screen.getAllByRole('link')
    expect(links[0]).toHaveAttribute('href', '/dashboard/users')
    expect(links[1]).toHaveAttribute('href', '/dashboard/contests')
    expect(links[2]).toHaveAttribute('href', '/dashboard/contests/contest-1/draw')
  })
})

describe('RecentOrders', () => {
  it('renders an empty state with no orders', async () => {
    render(await RecentOrders())
    expect(screen.getByText('هنوز خریدی ثبت نشده است.')).toBeInTheDocument()
  })

  it('renders order rows with user, items and amount', async () => {
    vi.mocked(getRecentOrders).mockResolvedValue([
      {
        user: { name: 'کاربر تست', mobile: '09123456789' },
        items: [{ title: 'کتاب الف' }, { title: 'کتاب ب' }],
        amount: 20000,
        paidAt: new Date('2026-01-02T10:00:00Z'),
      },
      {
        user: { name: 'کاربر دوم', mobile: '09120000000' },
        items: [{ title: 'کتاب ج' }],
        amount: 15000,
        paidAt: null,
      },
    ] as never)
    render(await RecentOrders())
    expect(screen.getByText('کاربر تست')).toBeInTheDocument()
    expect(screen.getByText('09123456789')).toBeInTheDocument()
    expect(screen.getByText('کتاب الف، کتاب ب')).toBeInTheDocument()
    expect(screen.getByText('—')).toBeInTheDocument()
  })
})

describe('SalesChart', () => {
  it('shows the empty state when there are no orders in range', async () => {
    vi.mocked(getSalesSeries).mockResolvedValue([
      { label: '۱', amount: 0, count: 0 },
      { label: '۲', amount: 0, count: 0 },
    ] as never)
    render(await SalesChart())
    expect(screen.getByText('در این بازه خرید موفقی ثبت نشده است')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'مشاهده پرداخت‌ها' })).toHaveAttribute('href', '/admin-panel/payments')
    expect(getSalesSeries).toHaveBeenCalledWith(14)
  })

  it('renders bars with heights based on the maximum amount', async () => {
    vi.mocked(getSalesSeries).mockResolvedValue([
      { label: 'روز اول', amount: 100, count: 1 },
      { label: 'روز دوم', amount: 0, count: 0 },
    ] as never)
    const { container } = render(await SalesChart())
    expect(screen.getByText('روز اول')).toBeInTheDocument()
    expect(screen.getByText('روز دوم')).toBeInTheDocument()
    const bars = container.querySelectorAll('div[title]')
    expect(bars).toHaveLength(2)
    expect(bars[0]).toHaveAttribute('style', expect.stringContaining('height: 100%'))
    expect(bars[1]).toHaveAttribute('style', expect.stringContaining('height: 1%'))
  })
})

describe('Stats', () => {
  it('renders formatted revenue, sales, users and contest counts', async () => {
    render(await Stats())
    expect(screen.getByText('درآمد کل')).toBeInTheDocument()
    expect(screen.getByText('۵۰۰٬۰۰۰ تومان')).toBeInTheDocument()
    expect(screen.getByText('۱۲ سفارش موفق')).toBeInTheDocument()
    expect(screen.getByText('کتاب فروخته‌شده')).toBeInTheDocument()
    expect(screen.getByText('کاربران')).toBeInTheDocument()
    expect(screen.getByText('۵ عضو جدید در ۷ روز اخیر')).toBeInTheDocument()
    expect(screen.getByText('مسابقه‌ی در حال برگزاری')).toBeInTheDocument()
  })
})

describe('TopBooks', () => {
  it('shows the empty state when no books were sold', async () => {
    render(await TopBooks())
    expect(screen.getByText('هنوز فروشی ثبت نشده است')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'مدیریت کتاب‌ها' })).toHaveAttribute('href', '/admin-panel/books')
  })

  it('lists top books with rank, title, sales count and link', async () => {
    vi.mocked(getTopBooks).mockResolvedValue([
      { id: 'book-1', title: 'کتاب پرفروش', imageUrl: '/api/files/images/a.jpg', sold: 4 },
      { id: 'book-2', title: 'کتاب دوم', imageUrl: '/api/files/images/b.jpg', sold: 1 },
    ] as never)
    render(await TopBooks())
    expect(screen.getByText('کتاب پرفروش')).toBeInTheDocument()
    expect(screen.getByText('۴ فروش')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /کتاب پرفروش/ })).toHaveAttribute('href', '/admin-panel/books/book-1')
  })
})
