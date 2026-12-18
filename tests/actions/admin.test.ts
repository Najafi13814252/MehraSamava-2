import { beforeEach, describe, expect, it, vi } from 'vitest'
import { requireAdmin } from '@/lib/auth/admin'
import { saveBook, deleteBook, togglePublish } from '@/app/actions/books'
import { createBanner, toggleBanner, deleteBanner } from '@/app/actions/banners'
import { saveContest, toggleContest, reviewVoice, runDraw, removeWinner } from '@/app/actions/contest'
import { reverifyPayment } from '@/app/actions/payments'
import { updateUserRole } from '@/app/actions/user'
import { deleteUploads } from '@/lib/storage'
import { handleSepCallback } from '@/lib/payment/sep-callback'
import { verifyMehraPayment } from '@/lib/payment/mehra'
import { db } from '../support/db'
import { bookInput, contestInput, payment } from '../support/fixtures'

vi.mock('@/lib/auth/admin', () => ({ requireAdmin: vi.fn() }))
vi.mock('@/lib/storage', () => ({ deleteUploads: vi.fn() }))
vi.mock('@/lib/payment/sep-callback', () => ({ handleSepCallback: vi.fn() }))
vi.mock('@/lib/payment/mehra', () => ({ verifyMehraPayment: vi.fn() }))
beforeEach(() => {
  vi.mocked(requireAdmin).mockReset().mockResolvedValue({ id: 'admin' } as never)
  vi.mocked(deleteUploads).mockReset().mockResolvedValue(undefined)
  vi.mocked(verifyMehraPayment).mockReset()
})
describe('admin authorization', () => {
  const operations = [
    () => saveBook(bookInput), () => deleteBook('b'), () => togglePublish('b', true),
    () => createBanner({}), () => toggleBanner('b', true), () => deleteBanner('b'),
    () => saveContest(contestInput), () => toggleContest('c', true), () => reviewVoice('e', 'APPROVED'),
    () => runDraw('c', 'p'), () => removeWinner('w'), () => reverifyPayment('p'), () => updateUserRole('u', 'ADMIN'),
  ]
  it.each(operations.map((operation, index) => [index, operation] as const))('rejects unauthorized mutation %s before querying', async (_index, operation) => {
    vi.mocked(requireAdmin).mockRejectedValue(new Error('forbidden'))
    await expect(operation()).rejects.toThrow('forbidden')
    for (const model of Object.values(db)) if (typeof model === 'object') for (const fn of Object.values(model)) expect(fn).not.toHaveBeenCalled()
  })
})
describe('books', () => {
  it('preserves retained chapter assets and updates category assignments', async () => {
    db.book.findUnique.mockResolvedValue({ imageKey: bookInput.imageKey, chapters: [{ id: 'chapter-1', audioKey: 'audio/test.mp3' }] })
    expect(await saveBook({ ...bookInput, categoryIds: ['fiction'], chapters: [{ ...bookInput.chapters[0], id: 'chapter-1' }] }, 'book-1')).toEqual({ ok: true })
    expect(db.book.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ categories: { set: [{ id: 'fiction' }] } }) }))
    expect(db.chapter.update).toHaveBeenCalledWith({ where: { id: 'chapter-1', bookId: 'book-1' }, data: { ...bookInput.chapters[0], position: 1 } })
    expect(deleteUploads).not.toHaveBeenCalled()
  })
  it('validates input and computes duration and chapter order on creation', async () => {
    expect((await saveBook({})).ok).toBe(false)
    expect(db.book.create).not.toHaveBeenCalled()
    expect(await saveBook({ ...bookInput, chapters: [...bookInput.chapters, { ...bookInput.chapters[0], duration: 30 }] })).toEqual({ ok: true })
    expect(db.book.create).toHaveBeenCalledWith({ data: expect.objectContaining({ durationSec: 120, chapters: { create: [expect.objectContaining({ position: 1 }), expect.objectContaining({ position: 2 })] } }) })
  })
  it('removes obsolete uploads only after updating a book', async () => {
    db.book.findUnique.mockResolvedValue({ imageKey: 'images/old.jpg', chapters: [{ id: 'old', audioKey: 'audio/old.mp3' }] })
    expect((await saveBook(bookInput, 'book-1')).ok).toBe(true)
    expect(deleteUploads).toHaveBeenCalledWith(['audio/old.mp3', 'images/old.jpg'])
    expect(db.$transaction.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(deleteUploads).mock.invocationCallOrder[0])
  })
  it('protects sold books and treats missing books as already deleted', async () => {
    db.orderItem.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0)
    expect((await deleteBook('book-1')).ok).toBe(false)
    expect(db.book.delete).not.toHaveBeenCalled()
    db.book.findUnique.mockResolvedValue(null)
    expect((await deleteBook('missing')).ok).toBe(true)
  })
  it('deletes book assets after deleting the book', async () => {
    db.orderItem.count.mockResolvedValue(0)
    db.book.findUnique.mockResolvedValue({ imageKey: 'images/cover.jpg', chapters: [{ audioKey: 'audio/chapter.mp3' }] })
    await deleteBook('book-1')
    expect(db.book.delete).toHaveBeenCalledWith({ where: { id: 'book-1' } })
    expect(deleteUploads).toHaveBeenCalledWith(['images/cover.jpg', 'audio/chapter.mp3'])
  })
})
describe('banners', () => {
  it('validates uploaded image keys and appends a banner after the last position', async () => {
    expect((await createBanner({ title: 'تست', imageUrl: 'https://external.test/x', imageKey: '../x' })).ok).toBe(false)
    db.banner.findFirst.mockResolvedValue({ position: 4 })
    expect((await createBanner({ title: ' بنر تست ', imageUrl: '/api/files/images/test.jpg', imageKey: 'images/test.jpg', link: '' })).ok).toBe(true)
    expect(db.banner.create).toHaveBeenCalledWith({ data: { title: 'بنر تست', imageUrl: '/api/files/images/test.jpg', imageKey: 'images/test.jpg', link: null, position: 5 } })
  })
  it('toggles and deletes banners with their assets', async () => {
    await toggleBanner('banner-1', false)
    expect(db.banner.update).toHaveBeenCalledWith({ where: { id: 'banner-1' }, data: { isActive: false } })
    db.banner.delete.mockResolvedValue({ imageKey: 'images/test.jpg' })
    await deleteBanner('banner-1')
    expect(deleteUploads).toHaveBeenCalledWith(['images/test.jpg'])
  })
})
describe('contests and draws', () => {
  it('updates retained questions and prizes and appends new ones before any quiz submission', async () => {
    db.contest.findUnique.mockResolvedValue({ prizes: [{ id: 'prize-1', title: 'جایزه', _count: { winners: 1 } }] })
    db.contestEntry.count.mockResolvedValue(0)
    expect(await saveContest({ ...contestInput,
      questions: [{ ...contestInput.questions[0], id: 'question-1' }, contestInput.questions[0]],
      prizes: [{ ...contestInput.prizes[0], id: 'prize-1' }, contestInput.prizes[0]],
    }, 'contest-1')).toEqual({ ok: true })
    expect(db.question.deleteMany).toHaveBeenCalledWith({ where: { contestId: 'contest-1', id: { notIn: ['question-1'] } } })
    expect(db.question.update).toHaveBeenCalledWith({ where: { id: 'question-1', contestId: 'contest-1' }, data: { ...contestInput.questions[0], position: 1 } })
    expect(db.question.create).toHaveBeenCalledWith({ data: { ...contestInput.questions[0], contestId: 'contest-1', position: 2 } })
    expect(db.prize.update).toHaveBeenCalledWith({ where: { id: 'prize-1', contestId: 'contest-1' }, data: { ...contestInput.prizes[0], position: 1 } })
    expect(db.prize.create).toHaveBeenCalledWith({ data: { ...contestInput.prizes[0], contestId: 'contest-1', position: 2 } })
  })
  it('creates ordered questions and prizes from valid input', async () => {
    expect((await saveContest({})).ok).toBe(false)
    expect((await saveContest(contestInput)).ok).toBe(true)
    expect(db.contest.create).toHaveBeenCalledWith({ data: expect.objectContaining({ questions: { create: [expect.objectContaining({ position: 1 })] }, prizes: { create: [expect.objectContaining({ position: 1 })] } }) })
  })
  it('prevents reducing or removing prizes with existing winners', async () => {
    db.contest.findUnique.mockResolvedValue({ prizes: [{ id: 'prize-1', title: 'جایزه', _count: { winners: 2 } }] })
    expect((await saveContest(contestInput, 'contest-1')).ok).toBe(false)
    expect(db.$transaction).not.toHaveBeenCalled()
  })
  it('locks questions once a quiz has been submitted', async () => {
    db.contest.findUnique.mockResolvedValue({ prizes: [] })
    db.contestEntry.count.mockResolvedValue(1)
    expect((await saveContest(contestInput, 'contest-1')).ok).toBe(true)
    expect(db.question.deleteMany).not.toHaveBeenCalled()
    expect(db.question.create).not.toHaveBeenCalled()
    expect(db.prize.create).toHaveBeenCalled()
  })
  it('requires prizes before activation and prevents rejecting winning voices', async () => {
    db.prize.count.mockResolvedValue(0)
    expect((await toggleContest('contest-1', true)).ok).toBe(false)
    expect(db.contest.update).not.toHaveBeenCalled()
    db.contestEntry.findUnique.mockResolvedValue({ winner: { id: 'winner-1' } })
    expect((await reviewVoice('entry-1', 'REJECTED')).ok).toBe(false)
    expect(db.contestEntry.update).not.toHaveBeenCalled()
  })
  it('updates voice review and allows disabling contests', async () => {
    db.contestEntry.findUnique.mockResolvedValue({ contestId: 'contest-1', winner: null })
    expect((await reviewVoice('entry-1', 'APPROVED')).ok).toBe(true)
    expect(db.contestEntry.update).toHaveBeenCalledWith({ where: { id: 'entry-1' }, data: { voiceStatus: 'APPROVED' } })
    expect((await toggleContest('contest-1', false)).ok).toBe(true)
  })
  it.each(['missing', 'future', 'full', 'empty'])('refuses draw when %s', async mode => {
    db.contest.findUnique.mockResolvedValue(mode === 'missing' ? null : { endsAt: new Date(mode === 'future' ? Date.now() + 60000 : 0), minScore: 1 })
    db.prize.findFirst.mockResolvedValue({ quantity: 1, _count: { winners: mode === 'full' ? 1 : 0 } })
    db.contestEntry.findMany.mockResolvedValue([])
    expect((await runDraw('contest-1', 'prize-1')).ok).toBe(false)
    expect(db.winner.createMany).not.toHaveBeenCalled()
  })
  it('draws unique eligible winners up to remaining capacity in a serializable transaction', async () => {
    db.contest.findUnique.mockResolvedValue({ endsAt: new Date(0), minScore: 2 })
    db.prize.findFirst.mockResolvedValue({ quantity: 3, _count: { winners: 1 } })
    db.contestEntry.findMany.mockResolvedValue(Array.from({ length: 5 }, (_, i) => ({ id: `entry-${i}`, userId: `user-${i}` })))
    expect((await runDraw('contest-1', 'prize-1')).ok).toBe(true)
    const { data } = db.winner.createMany.mock.calls[0][0]
    expect(data).toHaveLength(2)
    expect(new Set(data.map((entry: { entryId: string }) => entry.entryId)).size).toBe(2)
    expect(db.contestEntry.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ winner: null, OR: [{ voiceStatus: 'APPROVED' }, { quizAt: { not: null }, score: { gte: 2 } }] }) }))
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' })
  })
})
describe('user roles', () => {
  it('validates the role and prevents changing your own role', async () => {
    vi.mocked(requireAdmin).mockResolvedValue({ id: 'admin' } as never)
    expect((await updateUserRole('admin', 'USER')).ok).toBe(false)
    expect((await updateUserRole('u1', 'OWNER' as never)).ok).toBe(false)
    expect(db.user.findUnique).not.toHaveBeenCalled()
    db.user.findUnique.mockResolvedValue(null)
    expect((await updateUserRole('missing', 'ADMIN')).ok).toBe(false)
    expect(db.$transaction).not.toHaveBeenCalled()
  })
  it('promotes a user to admin and updates their sessions', async () => {
    vi.mocked(requireAdmin).mockResolvedValue({ id: 'admin' } as never)
    db.user.findUnique.mockResolvedValue({ id: 'u1', mobile: '09121234567' })
    expect((await updateUserRole('u1', 'ADMIN')).ok).toBe(true)
    expect(db.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { role: 'ADMIN' } })
    expect(db.session.updateMany).toHaveBeenCalledWith({ where: { userId: 'u1' }, data: { adminAuthVersion: null } })
    expect(db.$transaction).toHaveBeenCalled()
  })
  it('demotes an admin to user and clears the admin session version', async () => {
    vi.mocked(requireAdmin).mockResolvedValue({ id: 'admin' } as never)
    db.user.findUnique.mockResolvedValue({ id: 'u1', mobile: '09121234567' })
    expect((await updateUserRole('u1', 'USER')).ok).toBe(true)
    expect(db.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { role: 'USER' } })
    expect(db.session.updateMany).toHaveBeenCalledWith({ where: { userId: 'u1' }, data: { adminAuthVersion: null } })
  })
})
describe('payment review', () => {
  it('does not reverify paid payments or payments without a reference', async () => {
    db.payment.findUnique.mockResolvedValueOnce({ ...payment, provider: 'MEHRA', status: 'PAID' }).mockResolvedValueOnce(payment)
    expect((await reverifyPayment('payment-1')).ok).toBe(true)
    expect((await reverifyPayment('payment-1')).ok).toBe(false)
    expect(verifyMehraPayment).not.toHaveBeenCalled()
  })
  it('reports a missing payment and a missing authority', async () => {
    db.payment.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...payment, provider: 'MEHRA', candidateRef: '123', authority: '' })
    expect(await reverifyPayment('missing')).toEqual({ ok: false, message: 'پرداخت یافت نشد.' })
    expect((await reverifyPayment('payment-1')).ok).toBe(false)
    expect(verifyMehraPayment).not.toHaveBeenCalled()
  })
  it('marks unverified Mehra payments unknown and reports gateway errors', async () => {
    db.payment.findUnique.mockResolvedValue({ ...payment, provider: 'MEHRA', refId: BigInt(123) })
    vi.mocked(verifyMehraPayment).mockResolvedValueOnce({ success: false, amount: undefined, refId: undefined, cardPan: undefined, code: 17, message: 'declined', raw: { errors: ['bad', 'amount'] } })
    expect(await reverifyPayment('payment-1')).toEqual({ ok: false, message: 'درگاه پرداخت را تأیید نکرد.' })
    expect(db.payment.updateMany).toHaveBeenCalledWith({
      where: { id: payment.id, status: { not: 'PAID' } },
      data: { status: 'UNKNOWN', gatewayCode: 17, gatewayMessage: JSON.stringify(['bad', 'amount']).slice(0, 2000) },
    })
    db.payment.updateMany.mockClear()
    vi.mocked(verifyMehraPayment).mockResolvedValueOnce({ success: false, amount: undefined, refId: undefined, cardPan: undefined, code: undefined, message: 'nope', raw: null })
    await reverifyPayment('payment-1')
    expect(db.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'UNKNOWN', gatewayCode: null, gatewayMessage: JSON.stringify('nope') }) }))
    db.payment.updateMany.mockClear()
    vi.mocked(verifyMehraPayment).mockResolvedValueOnce({ success: false, amount: undefined, refId: undefined, cardPan: undefined, code: undefined, message: undefined, raw: null })
    await reverifyPayment('payment-1')
    expect(db.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ gatewayMessage: JSON.stringify('Verification rejected') }) }))
    expect(db.order.update).not.toHaveBeenCalled()
  })
  it('marks verified payment paid and avoids a duplicate order update', async () => {
    db.payment.findUnique.mockResolvedValue({ ...payment, provider: 'MEHRA', refId: BigInt(123), cardPan: '603799******1234' })
    vi.mocked(verifyMehraPayment).mockResolvedValue({ success: true, amount: undefined, refId: undefined, cardPan: undefined, code: 0, message: 'ok', raw: {} })
    db.payment.updateMany.mockResolvedValue({ count: 1 })
    expect(await reverifyPayment('payment-1')).toEqual({ ok: true, message: 'پرداخت تأیید شد.' })
    expect(verifyMehraPayment).toHaveBeenCalledWith({ authority: payment.authority, refId: 123, expectedAmount: payment.amount })
    expect(db.payment.updateMany).toHaveBeenCalledWith({
      where: { id: payment.id, status: { not: 'PAID' } },
      data: {
        status: 'PAID',
        refId: BigInt(123),
        candidateRef: null,
        cardPan: '603799******1234',
        gatewayCode: 0,
        gatewayMessage: 'Verified (admin)',
        paidAt: expect.any(Date),
      },
    })
    expect(db.order.update).toHaveBeenCalledWith({ where: { id: payment.orderId }, data: { status: 'PAID', paidAt: expect.any(Date) } })
    expect(db.order.update).toHaveBeenCalledTimes(1)
    db.payment.updateMany.mockResolvedValue({ count: 0 })
    await reverifyPayment('payment-1')
    expect(db.order.update).toHaveBeenCalledTimes(1)
  })
})

it('routes manual SEP reverification to SEP and reports pending results', async () => {
  db.payment.findUnique.mockResolvedValue({ ...payment, candidateRef: 'bank-ref' })
  vi.mocked(handleSepCallback).mockResolvedValueOnce({ status: 'success', orderId: payment.orderId }).mockResolvedValueOnce({ status: 'pending', orderId: payment.orderId })
  expect((await reverifyPayment(payment.id)).ok).toBe(true)
  expect((await reverifyPayment(payment.id)).ok).toBe(false)
  expect(handleSepCallback).toHaveBeenCalledWith(expect.objectContaining({ RefNum: 'bank-ref', Token: payment.authority }))
  expect(verifyMehraPayment).not.toHaveBeenCalled()
})
it('reports invalid reference and offline verification without granting access', async () => {
  db.payment.findUnique.mockResolvedValueOnce({ ...payment, provider: 'MEHRA', candidateRef: 'invalid' }).mockResolvedValue({ ...payment, provider: 'MEHRA', candidateRef: '123' })
  expect((await reverifyPayment(payment.id)).ok).toBe(false)
  vi.mocked(verifyMehraPayment).mockRejectedValue(new Error('offline'))
  expect((await reverifyPayment(payment.id)).ok).toBe(false)
  expect(verifyMehraPayment).toHaveBeenCalledWith({ authority: payment.authority, refId: 123, expectedAmount: payment.amount })
  expect(db.order.update).not.toHaveBeenCalled()
})
it('rejects unsafe banner link schemes and allows internal and HTTPS destinations', async () => {
  const input = { title: 'بنر تست', imageUrl: '/api/files/images/test.jpg', imageKey: 'images/test.jpg' }
  for (const link of ['javascript:alert(1)', '//evil.invalid', '/\\evil.invalid', 'http://evil.invalid', 'invalid']) expect((await createBanner({ ...input, link })).ok).toBe(false)
  for (const link of ['/library', 'https://example.com/']) expect((await createBanner({ ...input, link })).ok).toBe(true)
})
