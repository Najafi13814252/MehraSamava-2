import 'dotenv/config'
import pg from 'pg'

const [action, mobile] = process.argv.slice(2)
if (!['grant', 'revoke'].includes(action) || !/^09\d{9}$/.test(mobile ?? '')) {
  throw new Error('Usage: npm run admin:manage -- grant|revoke <mobile>')
}
if (action === 'grant') {
  const allowed = (process.env.ADMIN_PHONE_NUMBERS ?? process.env.ADMIN_PHONE_NUMBER ?? '').split(',').map(v => v.trim())
  if (!allowed.includes(mobile)) throw new Error('Add the mobile to ADMIN_PHONE_NUMBERS first')
}
const connectionString = process.env.ADMIN_DATABASE_URL || process.env.MIGRATION_DATABASE_URL || (process.env.NODE_ENV !== 'production' ? process.env.DATABASE_URL : undefined)
if (!connectionString) throw new Error('ADMIN_DATABASE_URL or MIGRATION_DATABASE_URL is required')
const client = new pg.Client({ connectionString })
try {
  await client.connect()
  await client.query('BEGIN')
  const result = await client.query('UPDATE "User" SET "role" = $1::"Role", "adminTotpLastStep" = NULL, "updatedAt" = NOW() WHERE "mobile" = $2 RETURNING "id"', [action === 'grant' ? 'ADMIN' : 'USER', mobile])
  if (result.rowCount !== 1) throw new Error('The user must register and verify their mobile first')
  await client.query('DELETE FROM "Session" WHERE "userId" = $1', [result.rows[0].id])
  await client.query('COMMIT')
  console.log('Admin role updated; existing sessions revoked.')
} catch (error) {
  await client.query('ROLLBACK').catch(() => {})
  console.error('Admin update failed:', error.code || error.message)
  process.exitCode = 1
} finally { await client.end().catch(() => {}) }
