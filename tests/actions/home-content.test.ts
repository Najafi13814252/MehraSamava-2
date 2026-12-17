
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
    createStep,
    updateStep,
    deleteStep,
    createFaq,
    updateFaq,
    deleteFaq,
} from '@/app/actions/home-content'

import { requireAdmin } from '@/lib/auth/admin'
import { revalidatePath } from 'next/cache'
import { db } from '../support/db'

vi.mock('@/lib/auth/admin', () => ({
    requireAdmin: vi.fn(),
}))

const validStep = {
    title: 'مرحله اول',
    description: 'توضیحات مرحله اول',
}

const validFaq = {
    question: 'چگونه ثبت نام کنیم؟',
    answer: 'با وارد کردن شماره موبایل خود ثبت نام کنید.',
}

beforeEach(() => {
    vi.mocked(requireAdmin)
        .mockReset()
        .mockResolvedValue({ id: 'admin' } as never)
})

describe('home content authorization', () => {
    it('requires admin for every operation', async () => {
        vi.mocked(requireAdmin).mockRejectedValue(
            new Error('forbidden')
        )

        const operations = [
            () => createStep(validStep),
            () => updateStep('step-1', validStep),
            () => deleteStep('step-1'),
            () => createFaq(validFaq),
            () => updateFaq('faq-1', validFaq),
            () => deleteFaq('faq-1'),
        ]

        for (const operation of operations) {
            await expect(operation()).rejects.toThrow('forbidden')
        }

        expect(db.howItWorksStep.create).not.toHaveBeenCalled()
        expect(db.howItWorksStep.update).not.toHaveBeenCalled()
        expect(db.howItWorksStep.delete).not.toHaveBeenCalled()

        expect(db.faq.create).not.toHaveBeenCalled()
        expect(db.faq.update).not.toHaveBeenCalled()
        expect(db.faq.delete).not.toHaveBeenCalled()
    })
})

describe('how it works steps', () => {
    it('rejects invalid step input', async () => {
        expect((await createStep({})).ok).toBe(false)
        expect(db.howItWorksStep.create).not.toHaveBeenCalled()
    })

    it('creates first step with position one', async () => {
        db.howItWorksStep.findFirst.mockResolvedValue(null)

        expect(await createStep(validStep)).toEqual({ ok: true })

        expect(db.howItWorksStep.create).toHaveBeenCalledWith({
            data: {
                ...validStep,
                position: 1,
            },
        })
    })

    it('appends a step after the last position', async () => {
        db.howItWorksStep.findFirst.mockResolvedValue({
            position: 4,
        })

        expect(await createStep(validStep)).toEqual({ ok: true })

        expect(db.howItWorksStep.create).toHaveBeenCalledWith({
            data: {
                ...validStep,
                position: 5,
            },
        })
    })

    it('updates an existing step', async () => {
        expect(await updateStep('step-1', validStep)).toEqual({
            ok: true,
        })

        expect(db.howItWorksStep.update).toHaveBeenCalledWith({
            where: { id: 'step-1' },
            data: validStep,
        })
    })

    it('handles missing step during update', async () => {
        db.howItWorksStep.update.mockRejectedValue(
            new Error('not found')
        )

        expect(await updateStep('missing', validStep)).toEqual({
            ok: false,
            message: 'این قدم دیگر وجود ندارد.',
        })
    })

    it('deletes an existing step', async () => {
        expect(await deleteStep('step-1')).toEqual({
            ok: true,
        })

        expect(db.howItWorksStep.delete).toHaveBeenCalledWith({
            where: { id: 'step-1' },
        })
    })

    it('handles missing step during deletion', async () => {
        db.howItWorksStep.delete.mockRejectedValue(
            new Error('not found')
        )

        expect(await deleteStep('missing')).toEqual({
            ok: false,
            message: 'این قدم دیگر وجود ندارد.',
        })
    })
})

describe('FAQ management', () => {
    it('rejects invalid FAQ input', async () => {
        expect((await createFaq({})).ok).toBe(false)
        expect(db.faq.create).not.toHaveBeenCalled()
    })

    it('creates first FAQ with position one', async () => {
        db.faq.findFirst.mockResolvedValue(null)

        expect(await createFaq(validFaq)).toEqual({
            ok: true,
        })

        expect(db.faq.create).toHaveBeenCalledWith({
            data: {
                ...validFaq,
                position: 1,
            },
        })
    })

    it('appends FAQ after the last position', async () => {
        db.faq.findFirst.mockResolvedValue({
            position: 3,
        })

        expect(await createFaq(validFaq)).toEqual({
            ok: true,
        })

        expect(db.faq.create).toHaveBeenCalledWith({
            data: {
                ...validFaq,
                position: 4,
            },
        })
    })

    it('updates an existing FAQ', async () => {
        expect(await updateFaq('faq-1', validFaq)).toEqual({
            ok: true,
        })

        expect(db.faq.update).toHaveBeenCalledWith({
            where: { id: 'faq-1' },
            data: validFaq,
        })
    })

    it('handles missing FAQ during update', async () => {
        db.faq.update.mockRejectedValue(
            new Error('not found')
        )

        expect(await updateFaq('missing', validFaq)).toEqual({
            ok: false,
            message: 'این سؤال دیگر وجود ندارد.',
        })
    })

    it('deletes an existing FAQ', async () => {
        expect(await deleteFaq('faq-1')).toEqual({
            ok: true,
        })

        expect(db.faq.delete).toHaveBeenCalledWith({
            where: { id: 'faq-1' },
        })
    })

    it('handles missing FAQ during deletion', async () => {
        db.faq.delete.mockRejectedValue(
            new Error('not found')
        )

        expect(await deleteFaq('missing')).toEqual({
            ok: false,
            message: 'این سؤال دیگر وجود ندارد.',
        })
    })
})

describe('home content cache invalidation', () => {
    it('revalidates all relevant pages after successful operations', async () => {
        db.howItWorksStep.findFirst.mockResolvedValue(null)
        db.faq.findFirst.mockResolvedValue(null)

        await createStep(validStep)
        await updateStep('step-1', validStep)
        await deleteStep('step-1')

        await createFaq(validFaq)
        await updateFaq('faq-1', validFaq)
        await deleteFaq('faq-1')

        expect(revalidatePath).toHaveBeenCalledWith(
            '/admin-panel/how-it-works'
        )

        expect(revalidatePath).toHaveBeenCalledWith(
            '/admin-panel/faqs'
        )

        expect(revalidatePath).toHaveBeenCalledWith('/')
    })
})
