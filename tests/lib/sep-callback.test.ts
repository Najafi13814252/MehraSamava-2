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
it.each(['rejected', 'network'])('keeps unconfirmed %s payments UNKNOWN for retry', async mode => {
  if (mode === 'network') vi.mocked(verifySepPayment).mockRejectedValue(new Error('offline'))
  else vi.mocked(verifySepPayment).mockResolvedValue({ success: false, resultCode: -1, message: 'unknown', detail: undefined })
  expect((await handleSepCallback(callback)).status).toBe('pending')
  expect(db.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'UNKNOWN', candidateRef: 'ref-1' }) }))
  expect(db.order.updateMany).not.toHaveBeenCalled()
})
