import type { SupabaseClient } from '@supabase/supabase-js'
import { blank, type Library, type Playlist, type Track, type Listen } from './model'

const {
  VITE_SUPABASE_URL: url,
  VITE_SUPABASE_PUBLISHABLE_KEY: key,
  VITE_WORKER_URL: worker,
} = import.meta.env
export const cloud = !!(url || key || worker)
export let db: SupabaseClient
export async function connect() {
  if (!cloud) return
  if (!url || !key || !worker || !key.startsWith('sb_publishable_'))
    throw Error('Complete all three public cloud settings, using a Supabase publishable key.')
  const { createClient } = await import('@supabase/supabase-js')
  db = createClient(url, key, { auth: { detectSessionInUrl: false } })
}
export function check<T>(r: { data: T; error: { message: string } | null }) {
  if (r.error) throw Error(r.error.message)
  return r.data
}
async function rows(table: string, select: string, order = 'created_at') {
  // Keep a stable ordering even when a bulk import gives several rows the same timestamp.
  const data = []
  for (let offset = 0; ; offset += 500) {
    const result = check(
      await db
        .from(table)
        .select(select)
        .order(order, { ascending: false })
        .order('id')
        .range(offset, offset + 499),
    )
    if (!result) throw Error('Library unavailable')
    data.push(...result)
    if (result.length < 500) break
  }
  return data
}
type SongRow = {
  id: string
  title: string
  artists: { name: string }
  albums: { name: string }
  genres: { name: string }
  duration: number
  bytes: number
  file_hash: string
  created_at: string
  lyrics: string
  art_key: string
}
type ListRow = {
  id: string
  name: string
  art_key: string
  playlist_tracks: { track_id: string; position: number }[]
}
export async function fetchLibrary(): Promise<Library> {
  const profile = check(await db.from('profiles').select('display_name').maybeSingle())
  if (!profile) throw Error('This account has not been approved for Echoverse.')
  const [songs, lists, favs, history, preferences, playback] = await Promise.all([
    rows('tracks', '*,artists(name),albums(name),genres(name)'),
    rows('playlists', '*,playlist_tracks(track_id,position)'),
    rows('favorites', 'id,track_id'),
    rows('listening_history', 'id,track_id,played_at,seconds', 'played_at'),
    db.from('user_settings').select('preferences').maybeSingle(),
    db.from('playback_state').select('state').maybeSingle(),
  ])
  const defaults = blank()
  const tracks = (songs as unknown as SongRow[]).map((t) => ({
    id: t.id,
    title: t.title,
    artist: t.artists.name,
    album: t.albums.name,
    genre: t.genres.name,
    duration: t.duration,
    added: Date.parse(t.created_at),
    bytes: t.bytes,
    hash: t.file_hash,
    lyrics: t.lyrics,
    cover: t.art_key,
    audio: t.id + '/audio',
  }))
  return {
    tracks,
    name: profile.display_name,
    lists: (lists as unknown as ListRow[]).map((l) => ({
      id: l.id,
      name: l.name,
      cover: l.art_key,
      ids: l.playlist_tracks.sort((a, b) => a.position - b.position).map((p) => p.track_id),
    })),
    favorites: (favs as unknown as { track_id: string }[]).map((f) => f.track_id),
    history: (
      history as unknown as { id: string; track_id: string; played_at: string; seconds: number }[]
    ).map((h) => ({ id: h.id, track: h.track_id, at: Date.parse(h.played_at), seconds: h.seconds })),
    prefs: { ...defaults.prefs, ...check(preferences)?.preferences },
    play: { ...defaults.play, ...check(playback)?.state },
  }
}
export async function saveSong(t: Track) {
  check(
    await db.rpc('save_song', {
      song: {
        id: t.id,
        title: t.title,
        artist: t.artist,
        album: t.album,
        genre: t.genre,
        duration: t.duration,
        bytes: t.bytes,
        file_hash: t.hash,
        lyrics: t.lyrics,
        art_key: t.cover,
      },
    }),
  )
}
export async function saveList(l: Playlist) {
  check(await db.rpc('save_playlist', { list_id: l.id, list_name: l.name, art: l.cover, songs: l.ids }))
}
export async function saveHistory(owner: string, entries: Listen[]) {
  if (entries.length)
    check(
      await db.from('listening_history').upsert(
        entries.map((h) => ({
          user_id: owner,
          id: h.id,
          track_id: h.track,
          played_at: new Date(h.at).toISOString(),
          seconds: h.seconds,
        })),
      ),
    )
}
async function token() {
  const {
    data: { session },
    error,
  } = await db.auth.getSession()
  if (error) throw error
  if (!session) throw Error('Please sign in again.')
  return session.access_token
}
const endpoint = (path: string) => worker.replace(/\/$/, '') + '/' + path
export async function temporaryURL(path: string) {
  const response = await fetch(endpoint(path), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + (await token()) },
    cache: 'no-store',
  })
  if (!response.ok) throw Error('Unable to authorize stream (' + response.status + ').')
  return ((await response.json()) as { url: string }).url
}
export async function removeRemote(path: string) {
  const response = await fetch(endpoint(path), {
    method: 'DELETE',
    headers: { Authorization: 'Bearer ' + (await token()) },
  })
  if (!response.ok) throw Error('Storage deletion failed. Please retry.')
}
export async function uploadRemote(path: string, file: Blob, progress?: (n: number) => void) {
  const access = await token()
  await new Promise<void>((resolve, reject) => {
    const req = new XMLHttpRequest()
    req.open('PUT', endpoint(path))
    req.setRequestHeader('Authorization', 'Bearer ' + access)
    req.setRequestHeader('Content-Type', file.type)
    req.upload.onprogress = (e) => {
      if (e.lengthComputable) progress?.(Math.round((e.loaded / e.total) * 100))
    }
    req.onload = () =>
      req.status === 201
        ? resolve()
        : reject(
            Error('Upload rejected (' + req.status + '). Check file format, size and account access.'),
          )
    req.onerror = () => reject(Error('Upload failed. Check your connection and Worker configuration.'))
    req.send(file)
  })
}
