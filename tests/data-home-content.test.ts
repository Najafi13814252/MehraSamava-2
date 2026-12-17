
import { describe, expect, it } from 'vitest'
import {
    getHowItWorksSteps,
    getFaqs,
} from '@/data/home-content'
import { db } from './support/db'

describe('home content data', () => {
    it('loads steps in position and creation order', async () => {
        const steps = [
            { id: 'step-1', title: 'ثبت نام', description: 'ایجاد حساب' },
            { id: 'step-2', title: 'انتخاب کتاب', description: 'انتخاب کتاب دلخواه' },
        ]

        db.howItWorksStep.findMany.mockResolvedValue(steps)

        await expect(getHowItWorksSteps()).resolves.toEqual(steps)

        expect(db.howItWorksStep.findMany).toHaveBeenCalledWith({
            orderBy: [
                { position: 'asc' },
                { createdAt: 'asc' },
            ],
            select: {
                id: true,
                title: true,
                description: true,
            },
        })
    })

    it('loads FAQs in position and creation order', async () => {
        const faqs = [
            { id: 'faq-1', question: 'چگونه ثبت نام کنم؟', answer: 'از صفحه ورود' },
            { id: 'faq-2', question: 'چگونه خرید کنم؟', answer: 'از کتابخانه' },
        ]

        db.faq.findMany.mockResolvedValue(faqs)

        await expect(getFaqs()).resolves.toEqual(faqs)

        expect(db.faq.findMany).toHaveBeenCalledWith({
            orderBy: [
                { position: 'asc' },
                { createdAt: 'asc' },
            ],
            select: {
                id: true,
                question: true,
                answer: true,
            },
        })
    })

    it('returns empty arrays when there is no content', async () => {
        db.howItWorksStep.findMany.mockResolvedValue([])
        db.faq.findMany.mockResolvedValue([])

        await expect(getHowItWorksSteps()).resolves.toEqual([])
        await expect(getFaqs()).resolves.toEqual([])
    })

    it('propagates database errors', async () => {
        db.howItWorksStep.findMany.mockRejectedValue(
            new Error('Database error'),
        )

        await expect(getHowItWorksSteps()).rejects.toThrow(
            'Database error',
        )
    })
})
