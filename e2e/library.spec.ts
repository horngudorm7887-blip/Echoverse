import { loadTestLibrary } from './fixture'
import { expect, test } from '@playwright/test'
import { compose } from '../tests/synth'
test('streams the public release, seeks, saves offline and removes its download', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('bye x Into You')
  await expect(page.locator('.song')).toHaveCount(1)
  await expect(page.locator('.byline')).toContainText('Ariana Grande')
  await page.getByRole('button', { name: 'Play now', exact: true }).click()
  const position = () =>
    page.getByLabel('Seek', { exact: true }).evaluate((el) => Number((el as HTMLInputElement).value))
  await expect.poll(position, { timeout: 15000 }).toBeGreaterThan(0.2)
  await page.locator('footer').getByLabel('Pause', { exact: true }).click()
  await page.getByLabel('Seek in waveform').press('End')
  await expect.poll(position).toBeGreaterThan(588)
  await page.getByLabel('Seek in waveform').press('Home')
  await page.getByRole('button', { name: 'Save offline', exact: true }).click()
  await expect(page.getByLabel('Remove download', { exact: true })).toBeEnabled({ timeout: 45000 })
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  await page.locator('footer').getByLabel('Play', { exact: true }).click()
  await expect.poll(position).toBeGreaterThan(0.2)
  await page.locator('footer').getByLabel('Pause', { exact: true }).click()
  await page.getByRole('button', { name: 'Remove download', exact: true }).click()
  await expect(page.getByLabel('Save offline', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.locator('.song')).toHaveCount(1)
})
test('accepts file drops alongside the public release and plays the import after offline reload', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('bye x Into You')
  const wav = Buffer.from(await compose(4, 6).arrayBuffer()).toString('base64')
  await page.evaluate((wav) => {
    const dataTransfer = new DataTransfer()
    const bytes = Uint8Array.from(atob(wav), (c) => c.charCodeAt(0))
    dataTransfer.items.add(new File([bytes], 'Coast.wav', { type: 'audio/wav' }))
    window.dispatchEvent(new DragEvent('drop', { dataTransfer }))
  }, wav)
  await expect(page.getByText('Added', { exact: true })).toBeVisible()
  await page.getByText('Done', { exact: true }).click()
  await expect(page.locator('.song')).toHaveCount(2)
  await page.locator('.song').getByRole('button', { name: 'Play Coast', exact: true }).click()
  await page.locator('footer').getByLabel('Pause', { exact: true }).click()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('Coast')
  await page.locator('footer').getByLabel('Play', { exact: true }).click()
  await expect
    .poll(() =>
      page.getByLabel('Seek', { exact: true }).evaluate((el) => +(el as HTMLInputElement).value),
    )
    .toBeGreaterThan(0.1)
})
test('drag playlist reordering, artwork theme and statistics', async ({ page }) => {
  await loadTestLibrary(page)
  await page.getByRole('link', { name: 'Night Drive', exact: true }).click()
  const songs = page.locator('.song')
  await expect(songs.first()).toContainText('Neon Signs')
  await songs.first().dragTo(songs.nth(1))
  await expect(songs.first()).toContainText('Last Exit')
  await page.reload()
  await expect(songs.first()).toContainText('Last Exit')
  await page.getByLabel('Shuffle tracks').click()
  await expect(page.getByLabel('Shuffle', { exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByLabel('Light theme').check()
  await page.getByLabel('Match album artwork').check()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByRole('link', { name: 'Statistics', exact: true }).click()
  await page.getByText('7 days', { exact: true }).click()
  await expect(page.getByText('Listening history')).toBeVisible()
})
