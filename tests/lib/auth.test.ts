import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateOtp, hashOtp, verifyOtpHash } from '@/lib/auth/otp'
import { createSession, deleteSession, getCurrentUser, generateSessionToken, hashSessionToken } from '@/lib/auth/session'
import { requireAdmin } from '@/lib/auth/admin'
import { adminAuthVersion } from '@/lib/auth/admin-security'
import { db } from '../support/db'
import { user } from '../support/fixtures'

const { cookieStore } = vi.hoisted(() => ({ cookieStore: { get: vi.fn(), set: vi.fn(), delete: vi.fn() } }))
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => cookieStore) }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))
beforeEach(() => { cookieStore.get.mockReset() })

describe('OTP cryptography', () => {
  it('generates six digits and binds the hash to both code and mobile', () => {
    for (let i = 0; i < 20; i++) expect(generateOtp()).toMatch(/^[1-9]\d{5}$/)
    const hash = hashOtp(user.mobile, '123456')
    expect(hash).not.toContain('123456')
    expect(verifyOtpHash(user.mobile, '123456', hash)).toBe(true)
    expect(verifyOtpHash(user.mobile, '654321', hash)).toBe(false)
    expect(verifyOtpHash('09999999999', '123456', hash)).toBe(false)
    expect(verifyOtpHash(user.mobile, '123456', 'invalid')).toBe(false)
  })
  it('fails closed without the secret', () => {
    vi.stubEnv('OTP_SECRET', '')
    expect(() => hashOtp(user.mobile, '123456')).toThrow('OTP_SECRET')
  })
})
describe('sessions', () => {
  it('creates a random token but stores only its hash with a secure production cookie', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SESSION_EXPIRES_IN', '3600')
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-14T10:00:00Z'))
    await createSession(user.id)
    const [name, token, options] = cookieStore.set.mock.calls[0]
    expect(name).toBe('auth_session')
    expect(token).toMatch(/^[a-f0-9]{64}$/)
    expect(db.session.create).toHaveBeenCalledWith({ data: { userId: user.id, tokenHash: hashSessionToken(token), expiresAt: new Date('2026-12-14T11:00:00Z') } })
    expect(options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' })
    expect(generateSessionToken()).not.toBe(generateSessionToken())
  })
  it('returns null without a cookie and does not query the database', async () => {
    expect(await getCurrentUser()).toBeNull()
    expect(db.session.findUnique).not.toHaveBeenCalled()
  })
  it('rejects missing and expired sessions', async () => {
    cookieStore.get.mockReturnValue({ value: 'a'.repeat(64) })
    db.session.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ expiresAt: new Date(0), user })
    expect(await getCurrentUser()).toBeNull()
    expect(await getCurrentUser()).toBeNull()
  })
  it('loads a valid session by its hash and removes it on logout', async () => {
    cookieStore.get.mockReturnValue({ value: 'a'.repeat(64) })
    db.session.findUnique.mockResolvedValue({ expiresAt: new Date(Date.now() + 60000), user })
    expect(await getCurrentUser()).toEqual(user)
    expect(db.session.findUnique).toHaveBeenCalledWith({ where: { tokenHash: hashSessionToken('a'.repeat(64)) }, include: { user: true } })
    await deleteSession()
    expect(db.session.deleteMany).toHaveBeenCalledWith({ where: { tokenHash: hashSessionToken('a'.repeat(64)) } })
    expect(cookieStore.delete).toHaveBeenCalledWith('auth_session')
  })
  it('clears the cookie even when already logged out', async () => {
    await deleteSession()
    expect(db.session.deleteMany).not.toHaveBeenCalled()
    expect(cookieStore.delete).toHaveBeenCalledWith('auth_session')
  })
  it('allows only admins', async () => {
    await expect(requireAdmin()).rejects.toThrow('NEXT_NOT_FOUND')
    cookieStore.get.mockReturnValue({ value: 'a'.repeat(64) })
    db.session.findUnique.mockResolvedValue({ expiresAt: new Date(Date.now() + 60000), user })
    await expect(requireAdmin()).rejects.toThrow('NEXT_NOT_FOUND')
    vi.stubEnv('ADMIN_PHONE_NUMBERS', user.mobile)
    db.session.findUnique.mockResolvedValue({ expiresAt: new Date(Date.now() + 60000), adminAuthVersion: adminAuthVersion(user.mobile), user: { ...user, role: 'ADMIN' } })
    expect(await requireAdmin()).toMatchObject({ role: 'ADMIN' })
  })
})
