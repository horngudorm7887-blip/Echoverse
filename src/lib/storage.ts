import { get, set, del, keys, delMany } from 'idb-keyval'
import { cloud, temporaryURL, uploadRemote, removeRemote } from './cloud'
import { asset, type Library, type Track } from './model'
import { isRelease, remix } from './catalog'
let owner = ''
export const scope = (uid: string) => {
  owner = uid
}
// Keep the original IndexedDB prefix so upgrades can still read existing libraries and audio.
export const key = (path: string) => 'sonora:' + owner + ':' + path
export const snapshot = () => get<Library>(key('library'))
export const persist = (lib: Library) => set(key('library'), lib)
export const localFiles = async () =>
  (await keys<string>())
    .filter((k) => typeof k === 'string' && k.startsWith(key('')))
    .map((k) => k.slice(key('').length))
export async function clearPrivate() {
  const prefix = key('')
  await delMany((await keys()).filter((k) => typeof k === 'string' && k.startsWith(prefix)))
}
export async function put(path: string, file: Blob, progress?: (pct: number) => void) {
  if (cloud) await uploadRemote(path, file, progress)
  else await set(key(path), file)
}
export async function remove(path: string) {
  if (!path || path.startsWith('art/') || path === remix.audio) return
  if (cloud) await removeRemote(path)
  await del(key(path))
}
async function retrieve(path: string) {
  const res = await fetch(await temporaryURL(path), { cache: 'no-store' })
  if (!res.ok) throw Error('Download failed. Please try again.')
  return res.blob()
}
export async function offline(track: Track, erase: boolean) {
  const prefix = key('')
  if (isRelease(track)) {
    const audioKey = prefix + remix.audio
    if (erase) return del(audioKey)
    const response = await fetch(asset(remix.audio))
    if (!response.ok) throw Error('Could not download this track. Try again when online.')
    const data = await response.blob()
    if (data.size !== remix.bytes) throw Error('Incomplete download. Try again.')
    if (prefix === key('')) await set(audioKey, data)
    return
  }
  if (erase) {
    await delMany([track.audio, track.cover].filter(Boolean).map((p) => prefix + p))
    return
  }
  const file = await retrieve(track.audio)
  if (file.size !== track.bytes) throw Error('Incomplete download')
  const cover = track.cover ? await retrieve(track.cover) : null
  if (prefix !== key('')) return
  if (cover) await set(prefix + track.cover, cover)
  await set(prefix + track.audio, file)
}
export async function artwork(path: string) {
  if (path.startsWith('art/')) return asset(path)
  const file = (await get<Blob>(key(path))) ?? (cloud ? await retrieve(path) : null)
  return file ? URL.createObjectURL(file) : ''
}
export async function audioURL(t: Track) {
  const local = await get<Blob>(key(t.audio))
  if (local) return URL.createObjectURL(local)
  if (isRelease(t)) {
    if (!navigator.onLine) throw Error('Connect to the internet or save the track offline first.')
    return asset(remix.audio)
  }
  if (!cloud) throw Error('Audio is missing from this device.')
  if (!navigator.onLine) throw Error('This track has not been downloaded.')
  return temporaryURL(t.audio)
}
export function release(url: string) {
  if (url.startsWith('blob:')) URL.revokeObjectURL(url)
}
