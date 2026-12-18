import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET, POST } from '@/app/api/payments/callback/route'
import { GET as redirectPayment } from '@/app/api/payments/redirect/route'
import { GET as mockPayment } from '@/app/api/payments/mock/route'
import { verifyMehraPayment, isMockMode } from '@/lib/payment/mehra'
import { handleSepCallback } from '@/lib/payment/sep-callback'
import { getCurrentUser } from '@/lib/auth/session'
import { user } from '../support/fixtures'
import { db } from '../support/db'
import { payment } from '../support/fixtures'

vi.mock('@/lib/auth/session', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/lib/payment/mehra', () => ({ getMerchantId: () => 'test-merchant', verifyMehraPayment: vi.fn(), isMockMode: vi.fn() }))
vi.mock('@/lib/payment/sep-callback', () => ({ handleSepCallback: vi.fn() }))
const callback = (patch: Record<string, string> = {}) => new NextRequest(`http://localhost:3000/api/payments/callback?${new URLSearchParams({ Authority: 'token-1', MerchantId: 'test-merchant', OrderId: 'order-1', RefId: '123', ...patch })}`)
function status(response: Response) { return new URL(response.headers.get('location')!).searchParams.get('status') }
beforeEach(() => {
  vi.mocked(getCurrentUser).mockReset().mockResolvedValue(user as never)
  db.payment.findUnique.mockResolvedValue({ ...payment, provider: 'MEHRA' })
  db.payment.updateMany.mockResolvedValue({ count: 1 })
  vi.mocked(verifyMehraPayment).mockReset().mockResolvedValue({ success: true, amount: undefined, refId: undefined, cardPan: undefined, code: 100, message: 'ok', raw: {} })
  vi.mocked(handleSepCallback).mockReset()
  vi.mocked(isMockMode).mockReset().mockReturnValue(false)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
it('rejects missing parameters, wrong merchant and wrong order', async () => {
  for (const request of [new NextRequest('http://localhost/callback'), callback({ MerchantId: 'other' }), callback({ OrderId: 'other' })]) expect(status(await GET(request))).toBe('failed')
  expect(verifyMehraPayment).not.toHaveBeenCalled()
})
it('marks a valid callback paid exactly once', async () => {
  expect(status(await GET(callback()))).toBe('success')
  expect(verifyMehraPayment).toHaveBeenCalledWith({ authority: 'token-1', refId: 123, expectedAmount: payment.amount })
  expect(db.payment.update).not.toHaveBeenCalled()
  expect(db.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'PAID', refId: BigInt(123), candidateRef: null, gatewayCode: 100, gatewayMessage: 'Verified' }) }))
  expect(db.order.update).toHaveBeenCalledWith({ where: { id: payment.orderId }, data: { status: 'PAID', paidAt: expect.any(Date) } })
  db.payment.findUnique.mockResolvedValue({ ...payment, provider: 'MEHRA', status: 'PAID' })
  expect(status(await GET(callback()))).toBe('success')
  expect(verifyMehraPayment).toHaveBeenCalledTimes(1)
  expect(db.order.update).toHaveBeenCalledTimes(1)
})
it('marks a payment canceled and cancels its order when the user cancels at the gateway', async () => {
  expect(status(await GET(callback({ Status: '108', RefId: '0' })))).toBe('canceled')
  expect(db.payment.updateMany).toHaveBeenCalledWith({
    where: { id: payment.id, status: 'PENDING' },
    data: { status: 'CANCELLED', gatewayCode: 108, gatewayMessage: 'User canceled at gateway' },
  })
  expect(db.order.updateMany).toHaveBeenCalledWith({
    where: { id: payment.orderId, status: 'PENDING' },
    data: { status: 'CANCELLED' },
  })
  expect(verifyMehraPayment).not.toHaveBeenCalled()
  db.order.updateMany.mockClear()
  db.payment.updateMany.mockResolvedValue({ count: 0 })
  expect(status(await GET(callback({ Status: '108' })))).toBe('canceled')
  expect(db.order.updateMany).not.toHaveBeenCalled()
})
it('keeps unknown gateway statuses and invalid refs pending', async () => {
  expect(status(await GET(callback({ Status: '5' })))).toBe('pending')
  expect(status(await GET(callback({ RefId: '0' })))).toBe('pending')
  expect(status(await GET(callback({ RefId: 'abc' })))).toBe('pending')
  expect(verifyMehraPayment).not.toHaveBeenCalled()
  expect(db.payment.updateMany).not.toHaveBeenCalled()
})
it('does not update the order when another callback already paid the payment', async () => {
  db.payment.updateMany.mockResolvedValue({ count: 0 })
  expect(status(await GET(callback()))).toBe('success')
  expect(db.order.update).not.toHaveBeenCalled()
})
it('allows correction of unconfirmed references and leaves network failures pending for retry', async () => {
  db.payment.findUnique.mockResolvedValueOnce({ ...payment, provider: 'MEHRA', refId: BigInt(999) })
  expect(status(await GET(callback()))).toBe('success')
  db.order.update.mockClear()
  vi.mocked(verifyMehraPayment).mockRejectedValue(new Error('offline'))
  expect(status(await GET(callback()))).toBe('pending')
  expect(db.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'UNKNOWN' }) }))
  expect(db.order.update).not.toHaveBeenCalled()
})
it('accepts case insensitive GET names and JSON payload inside a POST form', async () => {
  const lower = new NextRequest('http://localhost/callback?authority=token-1&merchantid=test-merchant&refid=123')
  expect(status(await GET(lower))).toBe('success')
  const form = new URLSearchParams({ payload: JSON.stringify({ Data: { Authority: 'token-1', MerchantId: 'test-merchant', RefId: '123' } }) })
  expect(status(await POST(new NextRequest('http://localhost/callback', { method: 'POST', body: form })))).toBe('success')
})
it('routes SEP GET and POST callbacks to verification and uses a 303 result redirect', async () => {
  vi.mocked(handleSepCallback).mockResolvedValue({ status: 'success', orderId: 'order-1' })
  const params = new URLSearchParams({ Token: 'token-1', ResNum: 'order-1', RefNum: 'ref-1', TerminalId: '123456', State: 'OK', Status: '2' })
  for (const response of [await GET(new NextRequest(`http://localhost/callback?${params}`)), await POST(new NextRequest('http://localhost/callback', { method: 'POST', body: params }))]) {
    expect(response.status).toBe(303)
    expect(status(response)).toBe('success')
  }
  expect(handleSepCallback).toHaveBeenCalledWith(expect.objectContaining({ RefNum: 'ref-1', Token: 'token-1' }))
})
it('validates redirect payments and escapes gateway tokens in the HTML form', async () => {
  expect((await redirectPayment(new NextRequest('http://localhost/redirect'))).status).toBe(400)
  db.payment.findUnique.mockResolvedValueOnce({ ...payment, order: { userId: user.id }, status: 'PAID' }).mockResolvedValueOnce({ ...payment, order: { userId: user.id }, authority: '\"><script>alert(1)</script>' })
  const request = () => new NextRequest('http://localhost/redirect?paymentId=payment-1')
  expect((await redirectPayment(request())).status).toBe(404)
  const response = await redirectPayment(request())
  const html = await response.text()
  expect(html).toContain('&quot;&gt;&lt;script&gt;')
  expect(html).not.toContain('<script>alert(1)</script>')
  expect(response.headers.get('cache-control')).toBe('no-store')
})
it('hides the mock gateway unless mock mode is enabled', async () => {
  expect((await mockPayment(new NextRequest('http://localhost/mock?authority=token-1'))).status).toBe(404)
  expect(db.payment.findUnique).not.toHaveBeenCalled()
  vi.mocked(isMockMode).mockReturnValue(true)
  const response = await mockPayment(new NextRequest('http://localhost/mock?authority=token-1&action=cancel'))
  expect(response.status).toBe(303)
  expect(new URL(response.headers.get('location')!).searchParams.get('Status')).toBe('108')
})
it('keeps a payment pending when Mehra verification is rejected', async () => {
  vi.mocked(verifyMehraPayment).mockResolvedValue({ success: false, amount: undefined, refId: undefined, cardPan: undefined, code: 17, message: 'declined', raw: { code: 17, message: 'declined' } })
  expect(status(await GET(callback()))).toBe('pending')
  expect(db.order.update).not.toHaveBeenCalled()
  expect(db.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    data: { status: 'UNKNOWN', candidateRef: '123', gatewayCode: 17, gatewayMessage: JSON.stringify('declined') },
  }))
  for (const [query] of db.payment.updateMany.mock.calls) {
    expect(query.data).not.toHaveProperty('refId')
    expect(query.data.status).not.toBe('PAID')
  }
})
it('uses a generic message when verification fails without one', async () => {
  vi.mocked(verifyMehraPayment).mockResolvedValue({ success: false, amount: undefined, refId: undefined, cardPan: undefined, code: undefined, message: undefined, raw: null })
  expect(status(await GET(callback()))).toBe('pending')
  expect(db.order.update).not.toHaveBeenCalled()
  expect(db.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    data: { status: 'UNKNOWN', candidateRef: '123', gatewayCode: null, gatewayMessage: JSON.stringify('Verification rejected') },
  }))
})
it('rejects unknown payments, wrong providers and oversized callback fields', async () => {
  db.payment.findUnique.mockResolvedValueOnce(null)
  expect(status(await GET(callback()))).toBe('failed')
  db.payment.findUnique.mockResolvedValueOnce(payment)
  expect(status(await GET(callback()))).toBe('failed')
  expect(status(await GET(callback({ Authority: 'a'.repeat(513) })))).toBe('failed')
  expect(status(await GET(callback({ MerchantId: 'm'.repeat(201) })))).toBe('failed')
  expect(status(await GET(callback({ OrderId: 'o'.repeat(129) })))).toBe('failed')
  expect(verifyMehraPayment).not.toHaveBeenCalled()
  expect(db.payment.updateMany).not.toHaveBeenCalled()
  expect(db.order.update).not.toHaveBeenCalled()
})
it('rejects oversized callback URLs with 414', async () => {
  const response = await GET(new NextRequest(`http://localhost/callback?x=${'a'.repeat(8200)}`))
  expect(response.status).toBe(414)
  expect(verifyMehraPayment).not.toHaveBeenCalled()
})
it('rejects Mehra callbacks for payments belonging to SEP', async () => {
  db.payment.findUnique.mockResolvedValue(payment)
  expect(status(await GET(callback()))).toBe('failed')
  expect(verifyMehraPayment).not.toHaveBeenCalled()
  expect(db.payment.updateMany).not.toHaveBeenCalled()
})
it('keeps an invalid ref as a retry candidate without locking out a later genuine ref', async () => {
  vi.mocked(verifyMehraPayment).mockRejectedValueOnce(new Error('offline'))
  expect(status(await GET(callback({ RefId: '999' })))).toBe('pending')
  expect(db.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ candidateRef: '999', status: 'UNKNOWN' }) }))
  db.payment.findUnique.mockResolvedValue({ ...payment, provider: 'MEHRA', status: 'UNKNOWN', candidateRef: '999' })
  expect(status(await GET(callback()))).toBe('success')
})
it('does not disclose a gateway token to another user or an anonymous visitor', async () => {
  vi.mocked(getCurrentUser).mockResolvedValueOnce(null)
  expect((await redirectPayment(new NextRequest('http://localhost/redirect?paymentId=payment-1'))).status).toBe(401)
  db.payment.findUnique.mockResolvedValue({ ...payment, order: { userId: 'someone-else' } })
  expect((await redirectPayment(new NextRequest('http://localhost/redirect?paymentId=payment-1'))).status).toBe(404)
})
it('rejects oversized callback bodies before parsing and permits cross-site bank forms', async () => {
  const response = await POST(new NextRequest('http://localhost/callback', { method: 'POST', body: new URLSearchParams({ payload: 'x'.repeat(17000) }) }))
  expect(response.status).toBe(413)
})
it('rejects malformed Mehra POST payloads and accepts a valid payload', async () => {
  const post = (body: URLSearchParams) => new NextRequest('http://localhost/callback', { method: 'POST', body })
  expect((await POST(new NextRequest('http://localhost/callback', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x' }))).status).toBe(415)
  expect(status(await POST(post(new URLSearchParams())))).toBe('failed')
  expect(status(await POST(post(new URLSearchParams({ payload: 'null' }))))).toBe('failed')
  expect(status(await POST(post(new URLSearchParams({ payload: '[]' }))))).toBe('failed')
  expect(status(await POST(post(new URLSearchParams({ payload: '{' }))))).toBe('pending')
  expect(status(await POST(post(new URLSearchParams({ payload: JSON.stringify({ Data: { Authority: 'token-1' } }) }))))).toBe('failed')
  expect(status(await POST(post(new URLSearchParams({ payload: JSON.stringify({ Data: { Authority: 'a'.repeat(513), MerchantId: 'test-merchant' } }) }))))).toBe('failed')
  expect(status(await POST(post(new URLSearchParams({ Token: 't'.repeat(513) }))))).toBe('failed')
  expect(verifyMehraPayment).not.toHaveBeenCalled()
  const valid = new URLSearchParams({ payload: JSON.stringify({ Data: { Authority: 'token-1', MerchantId: 'test-merchant', RefId: '123', OrderId: 'order-1' }, ReturnMessage: { Status: '0' } }) })
  expect(status(await POST(post(valid)))).toBe('success')
  expect(verifyMehraPayment).toHaveBeenCalledWith({ authority: 'token-1', refId: 123, expectedAmount: payment.amount })
})

it('limits callback replays before contacting either payment gateway', async () => {
  db.$queryRaw.mockResolvedValue([{ count: 99, retryAfter: 30 }])
  expect((await GET(callback())).status).toBe(429)
  expect(verifyMehraPayment).not.toHaveBeenCalled()
  expect(db.order.update).not.toHaveBeenCalled()
})
