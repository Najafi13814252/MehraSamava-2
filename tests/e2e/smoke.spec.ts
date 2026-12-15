import { test, expect } from '@playwright/test'

test('production login renders and validates a mobile number without sending an SMS', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByLabel('شماره همراه')).toBeVisible()
  await expect(page.getByRole('button', { name: 'ادامه' })).toBeDisabled()
  await page.getByLabel('شماره همراه').fill('08123456789')
  await page.getByRole('button', { name: 'ادامه' }).click()
  await expect(page.locator('form [role="alert"]')).toHaveText('شماره موبایل معتبر نیست.')
})

test('production registration switches to the OTP step using intercepted APIs', async ({ page }) => {
  await page.route('**/api/send-otp', async route => {
    expect(route.request().postDataJSON()).toEqual({ mobile: '09123456789', name: 'کاربر تست' })
    await route.fulfill({ json: { success: true } })
  })
  await page.route('**/api/verify-otp', route => route.fulfill({ status: 400, json: { message: 'کد تأیید اشتباه است' } }))
  await page.goto('/login')
  await page.getByLabel('شماره همراه').fill('09123456789')
  await page.getByRole('button', { name: 'ادامه' }).click()
  await page.getByLabel('نام', { exact: true }).fill('کاربر تست')
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click()
  await page.getByLabel('کد تأیید', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'تأیید و ورود' }).click()
  await expect(page.locator('form [role="alert"]')).toHaveText('کد تأیید اشتباه است')
})

for (const path of ['/cart', '/profile', '/library/test/chapters', '/library/test/listen', '/checkout', '/payment/result']) {
  test(`production proxy protects ${path}`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status()).toBe(307)
    expect(new URL(response.headers().location, 'http://127.0.0.1:3100').pathname).toBe('/login')
  })
}

for (const path of ['/api/upload', '/api/payments', '/api/contests/test/quiz', '/api/contests/test/voice']) {
  test(`production API requires a session for ${path}`, async ({ request }) => {
    const response = await request.post(path, { data: {} })
    expect(response.status()).toBe(401)
  })
}

test('production hides the mock gateway and protects chapter streaming', async ({ request }) => {
  expect((await request.get('/api/payments/mock?authority=test')).status()).toBe(404)
  expect((await request.get('/api/chapters/test/stream')).status()).toBe(401)
})


test('production rejects forged session cookies and guards mobile lookup', async ({ request }) => {
  const response = await request.get('/library/test/listen', { headers: { cookie: 'auth_session=forged' }, maxRedirects: 0 })
  expect(response.status()).toBe(307)
  expect((await request.post('/api/check-mobile', { data: { mobile: '09123456789' } })).status()).toBe(403)
})

test('production login rejects cross-site requests before reading credentials', async ({ request }) => {
  for (const path of ['/api/check-mobile', '/api/send-otp', '/api/verify-otp']) {
    const response = await request.post(path, { headers: { origin: 'https://attacker.invalid' }, data: { mobile: '09123456789', code: '123456' } })
    expect(response.status()).toBe(403)
  }
})

test('production serves browser security headers without breaking the login UI', async ({ page }) => {
  const response = await page.goto('/login')
  expect(response!.headers()['x-frame-options']).toBe('DENY')
  expect(response!.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(response!.headers()['strict-transport-security']).toContain('max-age=')
  expect(response!.headers()['referrer-policy']).toBe('no-referrer')
  expect(response!.headers()['x-powered-by']).toBeUndefined()
  await expect(page.locator('script[src][integrity]')).not.toHaveCount(0)
})

test('production accepts same-origin JSON validation without touching a database', async ({ request }) => {
  const response = await request.post('/api/send-otp', { headers: { origin: 'http://127.0.0.1:3100' }, data: { mobile: 'invalid', name: 'Test' } })
  expect(response.status()).toBe(400)
})
