import { beforeAll, afterAll, expect, it, vi } from 'vitest'
import { mkdtemp, mkdir, rm, utimes, writeFile, readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import pg from 'pg'
import { prisma } from '@/lib/prisma'
import { rateLimit } from '@/lib/security/rate-limit'
import { NextRequest } from 'next/server'
import { POST as verifyOtp } from '@/app/api/verify-otp/route'
import { hashOtp } from '@/lib/auth/otp'
import { RequestError } from '@/lib/security/request'
import { handleSepCallback } from '@/lib/payment/sep-callback'
import { verifySepPayment } from '@/lib/payment/sep'

vi.mock('@/lib/payment/sep', () => ({ verifySepPayment: vi.fn() }))
const client = new pg.Client({ connectionString: process.env.SECURITY_TEST_DATABASE_URL })
beforeAll(async () => {
  if (!process.env.SECURITY_TEST_DATABASE_URL || new URL(process.env.SECURITY_TEST_DATABASE_URL).pathname !== '/mehra_security_test') throw new Error('Dedicated test DB required')
  await client.connect()
  // The runner only ever points at the explicit, disposable test database.
  await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
  for (const name of (await readdir('prisma/migrations')).sort()) {
    if (!/^\d/.test(name)) continue
    if (name === '20261214120000_security_controls') {
      await client.query(`INSERT INTO "User" (id,name,mobile,"updatedAt") VALUES ('legacy-user','Test','09000000002',NOW());
        INSERT INTO "Order" (id,"userId",amount,"updatedAt") VALUES ('legacy-order','legacy-user',100,NOW());
        INSERT INTO "Payment" (id,"orderId",amount,"refId",status,"updatedAt") VALUES ('legacy-pending','legacy-order',1000,321,'PENDING',NOW()),('legacy-paid','legacy-order',1000,654,'PAID',NOW())`)
    }
    await client.query(await readFile(path.join('prisma/migrations', name, 'migration.sql'), 'utf8'))
  }
})
afterAll(async () => { await prisma.$disconnect(); await client.end() })
it('applies the full migration history and security schema to real PostgreSQL', async () => {
  const result = await client.query('SELECT "adminAuthVersion" FROM "Session" LIMIT 1')
  expect(result.rows).toEqual([])
})
it('unpins unverified historical references without altering confirmed payments', async () => {
  expect(await prisma.payment.findUnique({ where: { id: 'legacy-pending' } })).toMatchObject({ refId: null, candidateRef: '321' })
  expect(await prisma.payment.findUnique({ where: { id: 'legacy-paid' } })).toMatchObject({ refId: BigInt(654), candidateRef: null })
})
it('allows exactly one of 20 simultaneous OTP resend claims across connections', async () => {
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => rateLimit([{ key: 'integration:otp', limit: 1, windowMs: 60000 }])))
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
  for (const r of results) if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(RequestError)
  expect((await client.query('SELECT count(*)::int AS n FROM "SecurityRateLimit"')).rows[0].n).toBe(1)
})
it('rolls back earlier quotas if a later quota fails, then resets an expired window', async () => {
  await rateLimit([{ key: 'integration:full', limit: 1, windowMs: 60000 }])
  await expect(rateLimit([{ key: 'integration:new', limit: 5, windowMs: 60000 }, { key: 'integration:full', limit: 1, windowMs: 60000 }])).rejects.toMatchObject({ status: 429 })
  expect((await client.query('SELECT count(*)::int AS n FROM "SecurityRateLimit"')).rows[0].n).toBe(2)
  await client.query('UPDATE "SecurityRateLimit" SET "expiresAt" = NOW() - INTERVAL \'1 second\'')
  await expect(rateLimit([{ key: 'integration:full', limit: 1, windowMs: 60000 }])).resolves.toBeUndefined()
})
it('atomically consumes admin TOTP counters only once under concurrent attempts', async () => {
  await prisma.user.create({ data: { id: 'admin-1', name: 'Test', mobile: '09000000001', role: 'ADMIN' } })
  const outcomes = await Promise.all(Array.from({ length: 10 }, () => prisma.user.updateMany({
    where: { id: 'admin-1', OR: [{ adminTotpLastStep: null }, { adminTotpLastStep: { lt: BigInt(123) } }] }, data: { adminTotpLastStep: BigInt(123) },
  })))
  expect(outcomes.reduce((n, value) => n + value.count, 0)).toBe(1)
})
it('recovers a SEP payment after an invalid reference and grants an order only once', async () => {
  vi.stubEnv('SEP_TERMINAL_ID', '123456')
  await prisma.order.create({ data: { id: 'order-1', userId: 'admin-1', amount: 10000, payments: { create: { id: 'payment-1', provider: 'ONLINE', authority: 'token-1', amount: 100000 } } } })
  const callback = { Token: 'token-1', ResNum: 'order-1', RefNum: 'wrong', TerminalId: '123456', State: 'OK', Status: '2' }
  vi.mocked(verifySepPayment).mockResolvedValue({ success: false, resultCode: -1, message: 'invalid', detail: undefined })
  expect((await handleSepCallback(callback)).status).toBe('pending')
  expect(await prisma.payment.findUnique({ where: { id: 'payment-1' } })).toMatchObject({ gatewayRef: null, candidateRef: 'wrong', status: 'UNKNOWN' })
  vi.mocked(verifySepPayment).mockResolvedValue({ success: true, resultCode: 0, message: 'ok', detail: {} })
  const results = await Promise.all(Array.from({ length: 8 }, () => handleSepCallback({ ...callback, RefNum: 'real-bank-ref' })))
  expect(results.every(result => result.status === 'success')).toBe(true)
  expect(await prisma.payment.findUnique({ where: { id: 'payment-1' } })).toMatchObject({ status: 'PAID', gatewayRef: 'real-bank-ref', candidateRef: null })
  expect(await prisma.order.findUnique({ where: { id: 'order-1' } })).toMatchObject({ status: 'PAID' })
})
it('allows the documented runtime role to read app tables but not alter the schema', async () => {
  await client.query(await readFile('deploy/runtime-permissions.sql', 'utf8'))
  await client.query('SET ROLE mehra_runtime')
  try {
    expect((await client.query('SELECT count(*)::int AS n FROM "Payment"')).rows[0].n).toBeGreaterThan(0)
    await expect(client.query('CREATE TABLE public.must_not_exist (id int)')).rejects.toMatchObject({ code: '42501' })
    await expect(client.query('ALTER TABLE "User" ADD COLUMN must_not_exist int')).rejects.toMatchObject({ code: '42501' })
  } finally { await client.query('RESET ROLE') }
})

it('provisions and revokes an administrator explicitly and invalidates their sessions', async () => {
  const run = promisify(execFile)
  await prisma.session.create({ data: { userId: 'admin-1', tokenHash: 'cli-session', expiresAt: new Date(Date.now() + 60000) } })
  const env = { ...process.env, ADMIN_DATABASE_URL: process.env.SECURITY_TEST_DATABASE_URL, ADMIN_PHONE_NUMBERS: '09000000001' }
  await run(process.execPath, ['scripts/manage-admin.mjs', 'revoke', '09000000001'], { env })
  expect((await prisma.user.findUnique({ where: { id: 'admin-1' } }))?.role).toBe('USER')
  expect(await prisma.session.count({ where: { userId: 'admin-1' } })).toBe(0)
  await run(process.execPath, ['scripts/manage-admin.mjs', 'grant', '09000000001'], { env })
  expect(await prisma.user.findUnique({ where: { id: 'admin-1' } })).toMatchObject({ role: 'ADMIN', adminTotpLastStep: null })
})
it('cleanup removes expired secrets and old unreferenced files while preserving referenced and new files', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'mehra-cleanup-test-'))
  try {
    await mkdir(path.join(directory, 'images'))
    const old = new Date(Date.now() - 8 * 86400000)
    for (const name of ['old.jpg', 'referenced.jpg', 'recent.jpg']) await writeFile(path.join(directory, 'images', name), 'fixture')
    for (const name of ['old.jpg', 'referenced.jpg']) await utimes(path.join(directory, 'images', name), old, old)
    await prisma.banner.create({ data: { title: 'Keep', imageKey: 'images/referenced.jpg', imageUrl: '/api/files/images/referenced.jpg' } })
    await prisma.session.create({ data: { userId: 'admin-1', tokenHash: 'expired', expiresAt: old } })
    await prisma.otp.create({ data: { name: 'Old', mobile: '09000000009', codeHash: 'expired', expiresAt: old } })
    await promisify(execFile)(process.execPath, ['scripts/security-cleanup.mjs'], { env: { ...process.env, DATABASE_URL: process.env.SECURITY_TEST_DATABASE_URL, UPLOAD_DIR: directory } })
    expect((await readdir(path.join(directory, 'images'))).sort()).toEqual(['recent.jpg', 'referenced.jpg'])
    expect(await prisma.session.count({ where: { tokenHash: 'expired' } })).toBe(0)
    expect(await prisma.otp.count({ where: { mobile: '09000000009' } })).toBe(0)
  } finally { await rm(directory, { recursive: true, force: true }) }
})

it.each(['expired', 'incorrect'])('does not let a stale %s OTP request delete or lock a freshly resent code', async mode => {
  vi.stubEnv('APP_URL', 'http://localhost:3000'); vi.stubEnv('OTP_SECRET', 'isolated-integration-otp-secret')
  const mobile = mode === 'expired' ? '09000000005' : '09000000006'
  await prisma.otp.create({ data: { mobile, name: 'Test', codeHash: hashOtp(mobile, '111111'), expiresAt: new Date(Date.now() + (mode === 'expired' ? -60000 : 60000)) } })
  const stale = await prisma.otp.findUniqueOrThrow({ where: { mobile } })
  const freshHash = hashOtp(mobile, '222222')
  await prisma.otp.update({ where: { mobile }, data: { codeHash: freshHash, attempts: 0, expiresAt: new Date(Date.now() + 120000) } })
  // Model a query that already read the old row before the resend committed.
  const read = vi.spyOn(prisma.otp, 'findUnique').mockResolvedValueOnce(stale)
  try {
    const response = await verifyOtp(new NextRequest('http://localhost:3000/api/verify-otp', { method: 'POST', headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' }, body: JSON.stringify({ mobile, code: '333333' }) }))
    expect(response.status).toBe(400)
  } finally { read.mockRestore() }
  expect(await prisma.otp.findUnique({ where: { mobile } })).toMatchObject({ codeHash: freshHash, attempts: 0 })
})
