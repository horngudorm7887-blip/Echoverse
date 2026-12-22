import { loadTestLibrary } from './fixture'
import { expect, test } from '@playwright/test'
import { compose } from '../tests/synth'
test('starts empty, accepts file drops and plays the import after offline reload', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('Your library starts here')
  const wav = Buffer.from(await compose(4, 6).arrayBuffer()).toString('base64')
  await page.evaluate((wav) => {
    const dataTransfer = new DataTransfer()
    const bytes = Uint8Array.from(atob(wav), (c) => c.charCodeAt(0))
    dataTransfer.items.add(new File([bytes], 'Coast.wav', { type: 'audio/wav' }))
    window.dispatchEvent(new DragEvent('drop', { dataTransfer }))
  }, wav)
  await expect(page.getByText('Added', { exact: true })).toBeVisible()
  await page.getByText('Done', { exact: true }).click()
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
