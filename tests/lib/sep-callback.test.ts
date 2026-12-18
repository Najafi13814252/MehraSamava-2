import { beforeEach, expect, it, vi } from 'vitest'
import { handleSepCallback } from '@/lib/payment/sep-callback'
import { verifySepPayment } from '@/lib/payment/sep'
import { db } from '../support/db'
import { payment } from '../support/fixtures'

vi.mock('@/lib/payment/sep', () => ({ verifySepPayment: vi.fn() }))
const callback = { Token: 'token-1', ResNum: 'order-1', RefNum: 'ref-1', TerminalId: '123456', State: 'OK', Status: '2' }
beforeEach(() => {
  db.payment.findUnique.mockResolvedValue(payment)
  db.payment.updateMany.mockResolvedValue({ count: 1 })
  vi.mocked(verifySepPayment).mockReset().mockResolvedValue({ success: true, resultCode: 0, message: 'ok', detail: {} })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
it.each([{ Token: '' }, { TerminalId: 'wrong' }, { ResNum: 'wrong' }, { State: 'NOK' }, { Status: '0' }])('rejects invalid callbacks %j', async patch => {
  expect((await handleSepCallback({ ...callback, ...patch })).status).toBe('failed')
  expect(verifySepPayment).not.toHaveBeenCalled()
  expect(db.order.updateMany).not.toHaveBeenCalled()
})
it.each([{ Token: 'x'.repeat(513) }, { ResNum: 'x'.repeat(129) }, { RefNum: 'x'.repeat(129) }])('rejects callbacks with oversized fields %j', async patch => {
  expect(await handleSepCallback({ ...callback, ...patch })).toEqual({ status: 'failed' })
  expect(db.payment.findUnique).not.toHaveBeenCalled()
  expect(verifySepPayment).not.toHaveBeenCalled()
})
it('rejects a successful callback without a reference number', async () => {
  expect(await handleSepCallback({ ...callback, RefNum: '' })).toEqual({ status: 'failed', orderId: payment.orderId })
  expect(verifySepPayment).not.toHaveBeenCalled()
  expect(db.$transaction).not.toHaveBeenCalled()
})
it.each([
  { ...callback, State: 'CanceledByUser', Status: undefined },
  { ...callback, State: undefined, Status: '1' },
])('cancels the pending payment and order %j', async payload => {
  expect(await handleSepCallback(payload)).toEqual({ status: 'canceled', orderId: payment.orderId })
  expect(db.payment.updateMany).toHaveBeenCalledWith({ where: { id: payment.id, status: 'PENDING' }, data: { status: 'CANCELLED', gatewayMessage: 'User canceled at gateway' } })
  expect(db.order.updateMany).toHaveBeenCalledWith({ where: { id: payment.orderId, status: 'PENDING' }, data: { status: 'CANCELLED' } })
  expect(verifySepPayment).not.toHaveBeenCalled()
})
it('does not cancel an order when the payment is not pending', async () => {
  db.payment.updateMany.mockResolvedValue({ count: 0 })
  expect(await handleSepCallback({ ...callback, State: 'CanceledByUser' })).toEqual({ status: 'canceled', orderId: payment.orderId })
  expect(db.order.updateMany).not.toHaveBeenCalled()
  expect(verifySepPayment).not.toHaveBeenCalled()
})
it('rejects nonexistent payments and wrong providers', async () => {
  db.payment.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...payment, provider: 'MEHRA' })
  expect((await handleSepCallback(callback)).status).toBe('failed')
  expect((await handleSepCallback(callback)).status).toBe('failed')
})
it('handles repeated successful callbacks without verifying or granting twice', async () => {
  db.payment.findUnique.mockResolvedValue({ ...payment, status: 'PAID' })
  expect(await handleSepCallback(callback)).toEqual({ status: 'success', orderId: 'order-1' })
  expect(verifySepPayment).not.toHaveBeenCalled()
  expect(db.$transaction).not.toHaveBeenCalled()
})
it('can recover unconfirmed changed references and legacy failures after real verification', async () => {
  db.payment.findUnique.mockResolvedValueOnce({ ...payment, candidateRef: 'wrong', gatewayRef: 'other' }).mockResolvedValueOnce({ ...payment, status: 'FAILED' })
  expect((await handleSepCallback(callback)).status).toBe('success')
  expect((await handleSepCallback(callback)).status).toBe('success')
  expect(verifySepPayment).toHaveBeenCalledTimes(2)
})
it('atomically marks both payment and order paid after verifying the stored rial amount', async () => {
  expect((await handleSepCallback(callback)).status).toBe('success')
  expect(verifySepPayment).toHaveBeenCalledWith({ refNum: 'ref-1', expectedAmount: payment.amount })
  expect(db.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: payment.id, status: { in: ['PENDING', 'UNKNOWN', 'FAILED', 'CANCELLED'] } }, data: expect.objectContaining({ status: 'PAID' }) }))
  expect(db.order.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: payment.orderId }, data: expect.objectContaining({ status: 'PAID' }) }))
})
it('does not update the order again if another callback already finished', async () => {
  db.payment.updateMany.mockResolvedValue({ count: 0 })
  db.payment.findUnique.mockResolvedValue({ ...payment, status: 'PAID' })
  expect((await handleSepCallback(callback)).status).toBe('success')
  expect(db.order.updateMany).not.toHaveBeenCalled()
})
it('returns success without touching the order when a concurrent callback already marked it paid', async () => {
  db.payment.findUnique.mockResolvedValueOnce(payment).mockResolvedValueOnce({ ...payment, status: 'PAID' })
  db.payment.updateMany.mockResolvedValue({ count: 0 })
  expect(await handleSepCallback(callback)).toEqual({ status: 'success', orderId: payment.orderId })
  expect(db.$transaction).toHaveBeenCalledTimes(1)
  expect(db.order.updateMany).not.toHaveBeenCalled()
})
it('returns pending when a concurrent callback left the payment not paid', async () => {
  db.payment.findUnique.mockResolvedValueOnce(payment).mockResolvedValueOnce({ ...payment, status: 'CANCELLED' })
  db.payment.updateMany.mockResolvedValue({ count: 0 })
  expect(await handleSepCallback(callback)).toEqual({ status: 'pending', orderId: payment.orderId })
  expect(db.order.updateMany).not.toHaveBeenCalled()
})
it.each(['rejected', 'network'])('keeps unconfirmed %s payments UNKNOWN for retry', async mode => {
  if (mode === 'network') vi.mocked(verifySepPayment).mockRejectedValue(new Error('offline'))
  else vi.mocked(verifySepPayment).mockResolvedValue({ success: false, resultCode: -1, message: 'unknown', detail: undefined })
  expect((await handleSepCallback(callback)).status).toBe('pending')
  expect(db.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'UNKNOWN', candidateRef: 'ref-1' }) }))
  expect(db.order.updateMany).not.toHaveBeenCalled()
})
