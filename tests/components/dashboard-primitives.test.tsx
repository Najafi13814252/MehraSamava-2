
// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import PageHeader from '@/app/(dashboard)/_components/page-header'
import StatCard from '@/app/(dashboard)/_components/stat-card'
import Pagination from '@/app/(dashboard)/_components/pagination'

afterEach(() => {
    cleanup()
})

describe('PageHeader', () => {
    it('renders title and description', () => {
        render(
            <PageHeader
                title="مدیریت کتاب‌ها"
                description="فهرست کتاب‌های فروشگاه"
            />,
        )

        expect(
            screen.getByRole('heading', { name: 'مدیریت کتاب‌ها' }),
        ).toBeInTheDocument()

        expect(
            screen.getByText('فهرست کتاب‌های فروشگاه'),
        ).toBeInTheDocument()
    })

    it('renders an optional action', () => {
        render(
            <PageHeader
                title="کتاب‌ها"
                action={<button>افزودن کتاب</button>}
            />,
        )

        expect(
            screen.getByRole('button', { name: 'افزودن کتاب' }),
        ).toBeInTheDocument()
    })

    it('does not render an empty description', () => {
        const { container } = render(
            <PageHeader title="داشبورد" />,
        )

        expect(container.querySelector('h1')).toHaveTextContent('داشبورد')
        expect(container.querySelector('p')).not.toBeInTheDocument()
    })
})

describe('StatCard', () => {
    it('renders label and value', () => {
        render(
            <StatCard label="فروش کل" value="۱۲۵ میلیون" />,
        )

        expect(screen.getByText('فروش کل')).toBeInTheDocument()
        expect(screen.getByText('۱۲۵ میلیون')).toBeInTheDocument()
    })

    it('renders optional hint', () => {
        render(
            <StatCard
                label="کاربران"
                value="۵۰۰"
                hint="افزایش نسبت به ماه قبل"
            />,
        )

        expect(
            screen.getByText('افزایش نسبت به ماه قبل'),
        ).toBeInTheDocument()
    })
})

describe('Pagination', () => {
    it('does not render when there is only one page', () => {
        const { container } = render(
            <Pagination
                page={1}
                totalPages={1}
                basePath="/admin/books"
                params={{ q: 'کتاب' }}
            />,
        )

        expect(container.firstChild).toBeNull()
    })

    it('preserves query parameters in pagination links', () => {
        render(
            <Pagination
                page={2}
                totalPages={5}
                basePath="/admin/books"
                params={{ q: 'کتاب', status: 'active' }}
            />,
        )

        expect(screen.getByRole('link', { name: 'قبلی' }))
            .toHaveAttribute(
                'href',
                expect.stringContaining('page=1'),
            )

        expect(screen.getByRole('link', { name: 'بعدی' }))
            .toHaveAttribute(
                'href',
                expect.stringContaining('page=3'),
            )

        expect(screen.getByRole('link', { name: 'بعدی' }))
            .toHaveAttribute(
                'href',
                expect.stringContaining('status=active'),
            )
    })


    it('disables previous navigation on the first page', () => {
        render(
            <Pagination
                page={1}
                totalPages={3}
                basePath="/admin/books"
                params={{}}
            />,
        )

        const nav = screen.getByRole('navigation', { name: 'صفحه‌بندی' })

        expect(
            screen.queryByRole('link', { name: 'قبلی' }),
        ).not.toBeInTheDocument()

        expect(nav).toHaveTextContent('قبلی')
    })

    it('disables next navigation on the last page', () => {
        render(
            <Pagination
                page={3}
                totalPages={3}
                basePath="/admin/books"
                params={{}}
            />,
        )

        const nav = screen.getByRole('navigation', { name: 'صفحه‌بندی' })

        expect(
            screen.queryByRole('link', { name: 'بعدی' }),
        ).not.toBeInTheDocument()

        expect(nav).toHaveTextContent('بعدی')
    })

})
