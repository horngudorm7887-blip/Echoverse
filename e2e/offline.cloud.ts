import { test, expect } from '@playwright/test'
import { compose } from '../tests/synth'
test('isolated cloud mode sign-in, renewable stream, offline copy and logout cleanup', async ({
  page,
  context,
}) => {
  const user = { id: crypto.randomUUID(), email: 'listener@example.invalid' }
  const wav = Buffer.from(await compose(1, 20).arrayBuffer())
  const song = {
    id: crypto.randomUUID(),
    title: 'Cloud test',
    artists: { name: 'Artist' },
    albums: { name: 'Album' },
    genres: { name: 'Genre' },
    duration: 20,
    bytes: wav.length,
    file_hash: 'a'.repeat(64),
    created_at: new Date().toISOString(),
    lyrics: '',
    art_key: '',
  }
  const headers = { 'access-control-allow-origin': 'http://127.0.0.1:4190' }
  const token = crypto.randomUUID()
  await page.route('https://db.invalid/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/auth/v1/token')
      return route.fulfill({
        headers,
        json: {
          access_token: token,
          refresh_token: crypto.randomUUID(),
          token_type: 'bearer',
          expires_in: 3600,
          user,
        },
      })
    if (route.request().method() !== 'GET') return route.fulfill({ status: 204, headers })
    if (url.pathname.endsWith('profiles'))
      return route.fulfill({ headers, json: [{ display_name: 'Listener' }] })
    if (url.pathname.endsWith('tracks')) return route.fulfill({ headers, json: [song] })
    return route.fulfill({ headers, json: [] })
  })
  let authorizations = 0
  await page.route('https://worker.invalid/**', async (route) => {
    if (route.request().method() === 'POST') {
      expect(route.request().headers().authorization).toBe('Bearer ' + token)
      authorizations++
      return route.fulfill({
        headers,
        json: { url: 'https://worker.invalid/stream?attempt=' + authorizations },
      })
    }
    if (authorizations === 1) return route.fulfill({ status: 403, headers })
    return route.fulfill({ status: 200, headers, contentType: 'audio/wav', body: wav })
  })
  page.on('pageerror', (e) => {
    throw e
  })
  await page.goto('/')
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password').fill(crypto.randomUUID())
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.locator('h1')).toHaveText('Cloud test')
  const bar = page.locator('footer')
  const elapsed = () =>
    page.getByLabel('Seek', { exact: true }).evaluate((el) => +(el as HTMLInputElement).value)
  await bar.getByLabel('Play', { exact: true }).click()
  await expect.poll(elapsed, { timeout: 10000 }).toBeGreaterThan(0.1)
  expect(authorizations).toBe(2)
  await bar.getByLabel('Pause', { exact: true }).click()
  await page.getByRole('link', { name: 'Downloads' }).click()
  await expect(page.locator('.song')).toHaveCount(0)
  await page.getByRole('link', { name: 'Library', exact: true }).click()
  await page.getByLabel('More options for Cloud test').click()
  await page.getByRole('menuitem', { name: 'Download' }).click()
  await expect(page.getByText('Saved for offline listening')).toBeVisible()
  await page.getByRole('link', { name: 'Downloads' }).click()
  await expect(page.locator('.song')).toHaveCount(1)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.song')).toHaveCount(1)
  const before = await elapsed()
  await bar.getByLabel('Play', { exact: true }).click()
  await expect.poll(elapsed).toBeGreaterThan(before + 0.1)
  expect(authorizations).toBe(3)
  await context.setOffline(false)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByText('Sign out and clear private data').click()
  await expect(page.getByLabel('Email')).toBeVisible()
  const stored = () =>
    page.evaluate(
      () =>
        new Promise<number>((resolve, reject) => {
          const r = indexedDB.open('keyval-store')
          r.onsuccess = () => {
            const count = r.result.transaction('keyval').objectStore('keyval').count()
            count.onsuccess = () => resolve(count.result)
            count.onerror = () => reject(count.error)
          }
          r.onerror = () => reject(r.error)
        }),
    )
  await expect.poll(stored).toBe(0)
})
