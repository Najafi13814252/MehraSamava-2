// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

import Badge from '@/app/(dashboard)/_components/badge'
import DataTable, { type Column } from '@/app/(dashboard)/_components/data-table'
import ListFilters from '@/app/(dashboard)/_components/list-filters'
import PageLoading from '@/app/(dashboard)/_components/page-loading'
import PaymentStatusBadge, { paymentStatuses } from '@/app/(dashboard)/_components/payment-status-badge'

afterEach(cleanup)

describe('Badge', () => {
  it('renders children with the default neutral tone', () => {
    render(<Badge>پیش‌نویس</Badge>)
    expect(screen.getByText('پیش‌نویس')).toBeInTheDocument()
  })

  it.each(['success', 'danger', 'warning', 'neutral'] as const)('renders the %s tone', (tone) => {
    render(<Badge tone={tone}>{tone}</Badge>)
    expect(screen.getByText(tone)).toBeInTheDocument()
  })
})

describe('DataTable', () => {
  const columns: Column<{ name: string; amount: number }>[] = [
    { header: 'نام', cell: (row) => row.name },
    { header: 'مبلغ', cell: (row) => row.amount.toLocaleString('fa-IR') },
  ]

  it('renders headers and rows', () => {
    render(<DataTable columns={columns} rows={[{ name: 'کتاب الف', amount: 1000 }]} />)
    expect(screen.getByRole('columnheader', { name: 'نام' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'مبلغ' })).toBeInTheDocument()
    expect(screen.getByText('کتاب الف')).toBeInTheDocument()
    expect(screen.getByText('۱٬۰۰۰')).toBeInTheDocument()
  })

  it('renders the default empty state when there are no rows', () => {
    render(<DataTable columns={columns} rows={[]} />)
    expect(screen.getByText('موردی یافت نشد.')).toBeInTheDocument()
    expect(screen.queryByText('کتاب الف')).not.toBeInTheDocument()
  })

  it('renders a custom empty message', () => {
    render(<DataTable columns={columns} rows={[]} empty="موردی برای نمایش نیست" />)
    expect(screen.getByText('موردی برای نمایش نیست')).toBeInTheDocument()
  })
})

describe('ListFilters', () => {
  it('renders the search input, hidden fields and submit button', () => {
    render(
      <ListFilters action="/admin-panel/users" q="علی" placeholder="جست‌وجو" hidden={{ q: 'علی', empty: '' }} />,
    )
    expect(screen.getByPlaceholderText('جست‌وجو')).toHaveValue('علی')
    const hidden = document.querySelectorAll('input[type="hidden"]')
    expect(hidden).toHaveLength(1)
    expect(hidden[0]).toHaveAttribute('name', 'q')
    expect(hidden[0]).toHaveValue('علی')
    expect(screen.getByRole('button', { name: 'جست‌وجو' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('renders status options and selects the current status', () => {
    render(
      <ListFilters
        action="/admin-panel/payments"
        q=""
        placeholder="جست‌وجو"
        status="PAID"
        statuses={[{ value: 'PAID', label: 'موفق' }, { value: 'FAILED', label: 'ناموفق' }]}
      />,
    )
    const select = screen.getByRole('combobox')
    expect(select).toHaveValue('PAID')
    expect(screen.getByRole('option', { name: 'همه‌ی وضعیت‌ها' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'موفق' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'ناموفق' })).toBeInTheDocument()
  })

  it('defaults the status select to all statuses', () => {
    render(
      <ListFilters
        action="/admin-panel/payments"
        q=""
        placeholder="جست‌وجو"
        statuses={[{ value: 'PAID', label: 'موفق' }]}
      />,
    )
    expect(screen.getByRole('combobox')).toHaveValue('')
  })
})

describe('PageLoading', () => {
  it('renders an accessible loading status', () => {
    render(<PageLoading />)
    expect(screen.getByRole('status', { name: 'در حال بارگذاری' })).toBeInTheDocument()
  })
})

describe('PaymentStatusBadge', () => {
  it.each([
    ['PAID', 'موفق'],
    ['PENDING', 'در انتظار'],
    ['FAILED', 'ناموفق'],
    ['UNKNOWN', 'نامشخص'],
  ] as const)('renders the %s status label', (status, label) => {
    render(<PaymentStatusBadge status={status} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('exposes all payment statuses for filter selects', () => {
    expect(paymentStatuses).toEqual([
      { value: 'PAID', label: 'موفق' },
      { value: 'PENDING', label: 'در انتظار' },
      { value: 'FAILED', label: 'ناموفق' },
      { value: 'CANCELLED', label: 'لغوشده' },
      { value: 'UNKNOWN', label: 'نامشخص' },
    ])
  })
})
