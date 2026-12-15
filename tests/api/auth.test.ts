import { beforeEach, expect, it, vi } from 'vitest'
import { POST as checkMobile } from '@/app/api/check-mobile/route'
import { POST as sendOtp } from '@/app/api/send-otp/route'
import { POST as verifyOtp } from '@/app/api/verify-otp/route'
import { hashOtp } from '@/lib/auth/otp'
import { hashSessionToken } from '@/lib/auth/session'
import { db } from '../support/db'
import { jsonRequest, user } from '../support/fixtures'
import { sendOtpSms } from '@/lib/sms'

const { cookieStore } = vi.hoisted(() => ({ cookieStore: { set: vi.fn() } }))
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }))
vi.mock('@/lib/sms', () => ({ sendOtpSms: vi.fn() }))
const sms = vi.mocked(sendOtpSms)
const sendBody = { mobile: user.mobile, name: user.name }
beforeEach(() => { sms.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => {}) })
it('checks whether a mobile already exists', async () => {
  db.user.findUnique.mockResolvedValueOnce({ id: user.id }).mockResolvedValueOnce(null)
  const found = await checkMobile(jsonRequest({ mobile: user.mobile }))
  expect(found.status).toBe(200)
  expect(found.headers.get('cache-control')).toBe('no-store')
  expect(await found.json()).toEqual({ exists: true })
  expect(db.user.findUnique).toHaveBeenCalledWith({ where: { mobile: user.mobile }, select: { id: true } })
  expect(await (await checkMobile(jsonRequest({ mobile: user.mobile }))).json()).toEqual({ exists: false })
  expect((await checkMobile(jsonRequest({ mobile: 'bad' }))).status).toBe(400)
})
it('rejects an invalid mobile and requires a name only for new accounts', async () => {
  expect((await sendOtp(jsonRequest({ mobile: 'bad' }))).status).toBe(400)
  db.user.findUnique.mockResolvedValueOnce(null)
  expect((await sendOtp(jsonRequest({ mobile: user.mobile }))).status).toBe(400)
  expect(db.otp.upsert).not.toHaveBeenCalled()
  expect(sms).not.toHaveBeenCalled()
  vi.stubEnv('NODE_ENV', 'production')
  db.user.findUnique.mockResolvedValueOnce(user)
  expect((await sendOtp(jsonRequest({ mobile: user.mobile }))).status).toBe(200)
  expect(sms).toHaveBeenCalledOnce()
  expect(db.otp.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ name: user.name }) }))
})
it('enforces database quotas before sending SMS', async () => {
  db.$queryRaw.mockResolvedValue([{ count: 11, retryAfter: 60 }])
  const response = await sendOtp(jsonRequest(sendBody))
  expect(response.status).toBe(429)
  expect(response.headers.get('retry-after')).toBe('60')
  expect(sms).not.toHaveBeenCalled()
  expect(db.otp.upsert).not.toHaveBeenCalled()
})
it('stores only a hash and never exposes codes in production', async () => {
  vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('SMS_MODE', 'sandbox')
  db.user.findUnique.mockResolvedValue(user)
  const response = await sendOtp(jsonRequest(sendBody))
  expect(response.status).toBe(200)
  expect(await response.json()).not.toHaveProperty('debugOtp')
  const { code } = sms.mock.calls[0][0]
  expect(db.otp.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ codeHash: hashOtp(user.mobile, code), attempts: 0, name: user.name }) }))
})
it('preserves development-only sandbox login and never sends real SMS there', async () => {
  vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('SMS_MODE', 'sandbox')
  db.user.findUnique.mockResolvedValue(null)
  const response = await sendOtp(jsonRequest(sendBody))
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ debugOtp: '123456' })
  expect(sms).not.toHaveBeenCalled()
  const stored = db.otp.upsert.mock.calls[0][0].create
  expect(stored.codeHash).toBe(hashOtp(user.mobile, '123456'))
  db.otp.findUnique.mockResolvedValue({ ...stored, id: 'sandbox-otp' })
  db.otp.deleteMany.mockResolvedValue({ count: 1 })
  db.user.upsert.mockResolvedValue(user)
  db.session.create.mockImplementation(async ({ data }) => data)
  expect((await verifyOtp(jsonRequest({ mobile: user.mobile, code: '123456' }))).status).toBe(200)
})
it('removes the exact OTP if delivery fails', async () => {
  db.user.findUnique.mockResolvedValue(user)
  sms.mockRejectedValue(new Error('offline'))
  expect((await sendOtp(jsonRequest(sendBody))).status).toBe(502)
  expect(db.otp.deleteMany).toHaveBeenCalledWith({ where: { mobile: user.mobile, codeHash: expect.any(String) } })
})
function validOtp() { return { id: 'otp-1', name: user.name, mobile: user.mobile, codeHash: hashOtp(user.mobile, '123456'), attempts: 0, expiresAt: new Date(Date.now() + 60000) } }
it('rejects invalid, missing, expired and locked OTPs', async () => {
  expect((await verifyOtp(jsonRequest({ mobile: user.mobile, code: 'bad' }))).status).toBe(400)
  db.otp.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...validOtp(), expiresAt: new Date(0) }).mockResolvedValueOnce({ ...validOtp(), attempts: 5 })
  for (const status of [404, 400, 429]) expect((await verifyOtp(jsonRequest({ mobile: user.mobile, code: '123456' }))).status).toBe(status)
  expect(cookieStore.set).not.toHaveBeenCalled()
})
it('increments attempts on an incorrect code', async () => {
  db.otp.findUnique.mockResolvedValue(validOtp())
  expect((await verifyOtp(jsonRequest({ mobile: user.mobile, code: '654321' }))).status).toBe(400)
  expect(db.otp.updateMany).toHaveBeenCalledWith({ where: { id: 'otp-1', codeHash: hashOtp(user.mobile, '123456'), attempts: { lt: 5 } }, data: { attempts: { increment: 1 } } })
})
it('creates ordinary accounts when the mobile is not in the admin allowlist', async () => {
  vi.stubEnv('ADMIN_PHONE_NUMBERS', '')
  db.otp.findUnique.mockResolvedValue(validOtp()); db.otp.deleteMany.mockResolvedValue({ count: 1 })
  db.user.upsert.mockResolvedValue(user); db.session.create.mockImplementation(async ({ data }) => data)
  expect((await verifyOtp(jsonRequest({ mobile: user.mobile, code: '123456' }))).status).toBe(200)
  const token = cookieStore.set.mock.calls[0][1]
  expect(db.session.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tokenHash: hashSessionToken(token), userId: user.id, adminAuthVersion: null }) })
  expect(db.user.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ role: 'USER' }), update: {} }))
  expect(db.otp.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(db.user.upsert.mock.invocationCallOrder[0])
})
it('rejects OTP reuse before creating a session', async () => {
  db.otp.findUnique.mockResolvedValue(validOtp()); db.otp.deleteMany.mockResolvedValue({ count: 0 })
  expect((await verifyOtp(jsonRequest({ mobile: user.mobile, code: '123456' }))).status).toBe(400)
  expect(db.user.upsert).not.toHaveBeenCalled()
})
it('grants admin access to the allowlisted mobile on OTP login without an extra code', async () => {
  vi.stubEnv('ADMIN_PHONE_NUMBERS', user.mobile)
  db.otp.findUnique.mockResolvedValue(validOtp()); db.otp.deleteMany.mockResolvedValue({ count: 1 })
  db.user.upsert.mockResolvedValue({ ...user, role: 'ADMIN' }); db.session.create.mockImplementation(async ({ data }) => data)
  const response = await verifyOtp(jsonRequest({ mobile: user.mobile, code: '123456' }))
  expect(response.status).toBe(200)
  expect(db.user.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ role: 'ADMIN' }), update: { role: 'ADMIN' } }))
  expect(db.session.create).toHaveBeenCalledWith({ data: expect.objectContaining({ adminAuthVersion: expect.stringMatching(/^[a-f0-9]{64}$/) }) })
})
