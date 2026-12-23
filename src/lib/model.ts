export interface Track {
  id: string
  title: string
  artist: string
  album: string
  genre: string
  duration: number
  added: number
  bytes: number
  hash: string
  lyrics: string
  cover: string
  audio: string
  sample?: number
}
export type Playlist = { id: string; name: string; cover: string; ids: string[]; sample?: boolean }
export type Listen = { id: string; track: string; at: number; seconds: number }
export type Playback = {
  current: string
  queue: string[]
  position: number
  shuffle: boolean
  repeat: 'off' | 'all' | 'one'
  order: string[]
}
export type Prefs = {
  theme: 'dark' | 'light'
  accent: string
  volume: number
  autoplay: boolean
  resume: boolean
}
export interface Library {
  name: string
  tracks: Track[]
  lists: Playlist[]
  favorites: string[]
  history: Listen[]
  prefs: Prefs
  play: Playback
}
export const blank = (): Library => ({
  name: 'Listener',
  tracks: [],
  lists: [],
  favorites: [],
  history: [],
  prefs: { theme: 'dark', accent: '#cbb4ff', volume: 0.76, autoplay: true, resume: true },
  play: { current: '', queue: [], position: 0, shuffle: false, repeat: 'off', order: [] },
})
export const asset = (path: string) => import.meta.env.BASE_URL + path
export const uuid = () => crypto.randomUUID()
export const duration = (n: number) =>
  Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
export const elapsed = (n: number) =>
  n >= 3600
    ? Math.floor(n / 3600) + ' hr ' + Math.floor((n % 3600) / 60) + ' min'
    : n >= 60
      ? Math.floor(n / 60) + ' min'
      : Math.floor(n) + ' sec'
export const size = (n: number) =>
  n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : (n / 1e6).toFixed(1) + ' MB'
export function byIds(tracks: Track[], ids: string[]) {
  const map = new Map(tracks.map((t) => [t.id, t]))
  return ids.map((id) => map.get(id)).filter((t): t is Track => !!t)
}
export function shuffled<T>(input: T[]) {
  const out = input.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
export function neighbor(p: Playback, dir: number, ended = false) {
  if (ended && p.repeat === 'one') return p.current
  const i = p.queue.indexOf(p.current) + dir
  if (ended && i === p.queue.length && p.repeat !== 'all') return ''
  return p.queue[(i + p.queue.length) % p.queue.length] || ''
}
export function reorder(ids: string[], from: number, to: number) {
  const out = ids.slice()
  if (from >= 0 && to >= 0 && from < ids.length && to < ids.length)
    out.splice(to, 0, ...out.splice(from, 1))
  return out
}
export function parseLyrics(raw: string) {
  const offset = Number(raw.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0) / 1000
  const lines = raw.split(/\r?\n/).flatMap((line) => {
    const pattern = /\[(\d+):(\d{1,2}(?:\.\d{1,3})?)\]/g
    return [...line.matchAll(pattern)].map((m) => ({
      at: Number(m[1]) * 60 + Number(m[2]) - offset,
      text: line.replace(pattern, '').trim(),
    }))
  })
  return lines.sort((a, b) => a.at - b.at)
}
export function dropTracks(lib: Library, ids: string[]): Library {
  const keep = (id: string) => !ids.includes(id)
  const queue = lib.play.queue.filter(keep)
  const current = keep(lib.play.current) ? lib.play.current : queue[0] || ''
  return {
    ...lib,
    tracks: lib.tracks.filter((t) => keep(t.id)),
    lists: lib.lists.map((l) => ({ ...l, ids: l.ids.filter(keep) })),
    favorites: lib.favorites.filter(keep),
    history: lib.history.filter((h) => keep(h.track)),
    play: {
      ...lib.play,
      queue,
      order: lib.play.order.filter(keep),
      current,
      position: current === lib.play.current ? lib.play.position : 0,
    },
  }
}

// Migrate the example library shipped by older local builds. User imports use UUIDs.
export function uploadsOnly(lib: Library): Library {
  const samples = lib.tracks.filter((t) => t.sample !== undefined && !t.audio).map((t) => t.id)
  if (!samples.length && !lib.lists.some((l) => l.sample)) return lib
  const next = dropTracks(lib, samples)
  // Keep example playlists that the listener has repurposed for imported songs.
  next.lists = next.lists
    .filter((l) => !l.sample || l.ids.length > 0)
    .map((l) => (l.sample ? { id: l.id, name: l.name, cover: l.cover, ids: l.ids } : l))
  return next
}
