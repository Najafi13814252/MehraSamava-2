import { expect, it, vi } from 'vitest'
import { createMehraPayment, getMehraPaymentUrl, verifyMehraPayment, isMockMode, getMerchantId } from '@/lib/payment/mehra'
import { createSepToken, getSepPaymentUrl, verifySepPayment } from '@/lib/payment/sep'
import { sendOtpSms } from '@/lib/sms'
import { uploadFile } from '@/lib/upload-client'

function respond(body: unknown, status = 200) { vi.mocked(fetch).mockResolvedValueOnce(Response.json(body, { status })) }
const input = { amount: 100000, description: 'خرید کتاب', orderId: 'order-1', callbackUrl: 'http://localhost:3000/api/payments/callback', mobile: '09123456789' }
it.each([0, 999, 2147483648, 1000.5, NaN])('rejects invalid Mehra amount %s without network access', async amount => {
  await expect(createMehraPayment({ ...input, amount })).rejects.toThrow('Invalid payment amount')
  expect(fetch).not.toHaveBeenCalled()
})
it('creates a Mehra request in rial and limits the description', async () => {
  respond({ data: { code: 100, authority: 'auth', fee: 0, feeType: 'Merchant' } })
  expect(await createMehraPayment({ ...input, description: 'x'.repeat(600) })).toEqual({ authority: 'auth', fee: 0, feeType: 'Merchant' })
  const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))
  expect(body).toMatchObject({ Amount: 100000, MerchantId: 'test-merchant', Metadata: { Mobile: input.mobile } })
  expect(body.Description).toHaveLength(500)
})
it('creates a Mehra request without optional mobile metadata', async () => {
  respond({ data: { code: 100, authority: 'auth', fee: 0, feeType: 'Merchant' } })
  await createMehraPayment({ ...input, mobile: undefined })
  const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))
  expect(body).not.toHaveProperty('Metadata')
})
it('creates a mock Mehra authority without network access', async () => {
  vi.stubEnv('MEHRA_MODE', 'mock')
  vi.stubEnv('NODE_ENV', 'test')
  const result = await createMehraPayment(input)
  expect(result.authority).toMatch(/^A[0-9a-f]{27}MzQ1Ng$/)
  expect(result.fee).toBe(0)
  expect(result.feeType).toBe('Merchant')
  expect(fetch).not.toHaveBeenCalled()
})
it('rejects gateway errors and malformed responses', async () => {
  respond({ errors: ['denied'] }, 400)
  await expect(createMehraPayment(input)).rejects.toThrow('denied')
  vi.mocked(fetch).mockResolvedValueOnce(new Response('not json'))
  await expect(createMehraPayment(input)).rejects.toThrow()
})
it('verifies Mehra success, propagates response fields and rejects reported errors', async () => {
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  respond({ code: 0, message: 'ok', amount: 100000, refId: 123 })
  expect(await verifyMehraPayment({ authority: 'auth', refId: 123 })).toEqual({
    success: true,
    code: 0,
    message: 'ok',
    raw: { code: 0, message: 'ok', amount: 100000, refId: 123 },
  })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('https://ipg.mehracard.ir/api/Verify/request')
  expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toEqual({ MerchantId: 'test-merchant', Authority: 'auth', RefId: 123 })
  respond({ code: 0, errors: [] })
  expect((await verifyMehraPayment({ authority: 'auth', refId: 123 })).success).toBe(true)
  respond({ code: 0, errors: ['denied'] })
  expect((await verifyMehraPayment({ authority: 'auth', refId: 123 })).success).toBe(false)
  respond({ code: 5, message: 'rejected' })
  expect(await verifyMehraPayment({ authority: 'auth', refId: 123 })).toMatchObject({ success: false, code: 5, message: 'rejected' })
  respond({ code: 0 }, 500)
  expect((await verifyMehraPayment({ authority: 'auth', refId: 123 })).success).toBe(false)
  vi.mocked(fetch).mockResolvedValueOnce(new Response('not json'))
  expect(await verifyMehraPayment({ authority: 'auth', refId: 123 })).toEqual({ success: false, code: undefined, message: undefined, raw: null })
  expect(errorSpy).toHaveBeenCalled()
})
it('verifies Mehra payments in mock mode without network access', async () => {
  vi.stubEnv('MEHRA_MODE', 'mock')
  vi.stubEnv('NODE_ENV', 'test')
  expect(await verifyMehraPayment({ authority: 'auth', refId: 123, expectedAmount: 100000 })).toEqual({ success: true, amount: 100000, refId: 123, cardPan: undefined, code: 200, message: 'mock', raw: null })
  expect(fetch).not.toHaveBeenCalled()
})
it('disables mock payments in production and encodes redirect values', () => {
  vi.stubEnv('MEHRA_MODE', 'mock'); vi.stubEnv('NODE_ENV', 'production')
  expect(isMockMode()).toBe(false)
  expect(getMehraPaymentUrl('a&b')).toContain('authority=a%26b')
  vi.stubEnv('NODE_ENV', 'test')
  expect(isMockMode()).toBe(true)
  expect(getMehraPaymentUrl('a&b')).toBe('http://localhost:3000/api/payments/mock?authority=a%26b')
  vi.stubEnv('APP_URL', '')
  expect(() => getMehraPaymentUrl('a&b')).toThrow('APP_URL')
  vi.stubEnv('APP_URL', 'http://localhost:3000')
  vi.stubEnv('MEHRA_MERCHANT_ID', '')
  expect(getMerchantId()).toBe('mock-merchant-id')
  vi.stubEnv('MEHRA_MODE', 'live')
  expect(() => getMerchantId()).toThrow('MEHRA_MERCHANT_ID')
})
it('requests a SEP token with callback, rial amount and normalized mobile', async () => {
  respond({ status: 1, token: 'sep-token' })
  expect(await createSepToken(input)).toEqual({ token: 'sep-token' })
  expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toMatchObject({ Amount: 100000, ResNum: 'order-1', CellNumber: '9123456789', RedirectUrl: 'http://localhost:3000/api/payments/callback' })
  expect(getSepPaymentUrl('a&b')).toContain('paymentId=a%26b')
})
it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])('rejects invalid SEP amount %s', async amount => {
  await expect(createSepToken({ ...input, amount })).rejects.toThrow('Invalid SEP payment amount')
})
it.each([{}, { RefNum: 'wrong' }, { TerminalNumber: 999 }, { OrginalAmount: 999 }])('verifies exact SEP amount, reference and terminal %j', async patch => {
  respond({ Success: true, ResultCode: 0, TransactionDetail: { RefNum: 'ref', TerminalNumber: 123456, OrginalAmount: 100000, ...patch } })
  expect((await verifySepPayment({ refNum: 'ref', expectedAmount: 100000 })).success).toBe(Object.keys(patch).length === 0)
})
it('rejects SEP token rejection and missing configuration', async () => {
  respond({ status: -1, errorDesc: 'denied' })
  await expect(createSepToken(input)).rejects.toThrow('denied')
  vi.stubEnv('SEP_TERMINAL_ID', '')
  await expect(createSepToken(input)).rejects.toThrow('SEP_TERMINAL_ID')
})
it('sends OTP with configured template and rejects provider failures', async () => {
  vi.stubEnv('SMS_IR_API_KEY', 'test-key'); vi.stubEnv('SMS_IR_TEMPLATE_ID', '123')
  respond({ status: 1, message: 'ok' })
  await sendOtpSms({ mobile: input.mobile, code: '123456' })
  expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toEqual({ mobile: input.mobile, templateId: 123, parameters: [{ name: 'OTP', value: '123456' }] })
  respond({ status: 0, message: 'denied' })
  await expect(sendOtpSms({ mobile: input.mobile, code: '123456' })).rejects.toThrow('denied')
  respond({}, 503)
  await expect(sendOtpSms({ mobile: input.mobile, code: '123456' })).rejects.toThrow('503')
  vi.stubEnv('SMS_IR_API_KEY', '')
  await expect(sendOtpSms({ mobile: input.mobile, code: '123456' })).rejects.toThrow('configuration')
})
it('uploads multipart data and reports server errors', async () => {
  respond({ url: '/image', key: 'images/test.jpg', name: 'test.jpg' })
  expect(await uploadFile(new File(['x'], 'test.jpg'), 'images')).toMatchObject({ key: 'images/test.jpg' })
  const body = vi.mocked(fetch).mock.calls[0][1]?.body as FormData
  expect(body.get('kind')).toBe('images')
  expect(body.get('file')).toBeInstanceOf(File)
  respond({ message: 'too large' }, 413)
  await expect(uploadFile(new File(['x'], 'test.jpg'), 'images')).rejects.toThrow('too large')
})
