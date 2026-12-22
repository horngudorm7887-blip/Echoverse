import { expect, type Page } from '@playwright/test'
import { demo } from '../tests/legacy'

// Seed the isolated test browser with tagged imports plus a legacy entry to exercise migration.
export async function loadTestLibrary(page: Page) {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('Your library starts here')
  const library = demo()
  const sample = library.tracks[0]
  library.tracks = library.tracks.map((t) => ({
    ...t,
    cover: '',
    sample: undefined,
    audio: t.id + '/audio',
  }))
  library.lists = library.lists.map((l) => ({ ...l, sample: undefined }))
  library.tracks.push({ ...sample, id: 'legacy-example' })
  await page.evaluate(async (data) => {
    const request = indexedDB.open('keyval-store')
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tx = db.transaction('keyval', 'readwrite')
    const store = tx.objectStore('keyval')
    const fixture = new ArrayBuffer(44 + 8000 * 2 * 300)
    const header = new DataView(fixture)
    for (const [pos, value] of [
      [0, 'RIFF'],
      [8, 'WAVEfmt '],
      [36, 'data'],
    ] as const) {
      for (let i = 0; i < value.length; i++) header.setUint8(pos + i, value.charCodeAt(i))
    }
    for (const [pos, value] of [
      [4, fixture.byteLength - 8],
      [16, 16],
      [24, 8000],
      [28, 16000],
      [40, fixture.byteLength - 44],
    ])
      header.setUint32(pos, value, true)
    for (const [pos, value] of [
      [20, 1],
      [22, 1],
      [32, 2],
      [34, 16],
    ])
      header.setUint16(pos, value, true)
    const sound = new Blob([fixture], { type: 'audio/wav' })
    for (const t of data.tracks) if (t.audio) store.put(sound, 'sonora:local:' + t.audio)
    store.put(data, 'sonora:local:library')
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    db.close()
  }, library)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('Afterglow')
}
