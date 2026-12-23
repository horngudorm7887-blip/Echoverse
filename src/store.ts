import { create } from 'zustand'
import { isRelease, withCatalog } from './lib/catalog'
import { get, set, del } from 'idb-keyval'
import {
  blank,
  uploadsOnly,
  dropTracks,
  type Library,
  type Playlist,
  type Track,
  type Listen,
} from './lib/model'
import {
  scope,
  snapshot,
  persist,
  localFiles,
  key,
  clearPrivate,
  offline,
  remove,
  put,
} from './lib/storage'
import { cloud, db, connect, check, fetchLibrary, saveSong, saveHistory, saveList } from './lib/cloud'

type Modal = {
  kind:
    | 'upload'
    | 'new'
    | 'editList'
    | 'deleteList'
    | 'edit'
    | 'delete'
    | 'add'
    | 'clear'
    | 'install'
    | 'shortcuts'
  id?: string
  track?: string
  files?: File[]
}
type Session = {
  status: 'loading' | 'ready' | 'login' | 'error'
  owner: string
  email: string
  lib: Library
  error: string
  downloads: string[]
  notice: string
  modal?: Modal
  panel?: 'queue' | 'player' | 'lyrics'
  online: boolean
}
export const useApp = create<Session>(() => ({
  status: 'loading',
  owner: '',
  email: '',
  error: '',
  lib: blank(),
  downloads: [],
  notice: '',
  online: navigator.onLine,
}))
export const state = useApp.getState
export const update = useApp.setState
export const library = () => state().lib
export const open = (modal?: Modal) => update({ modal })
let timer = 0
export function notify(notice: string) {
  update({ notice })
  clearTimeout(timer)
  timer = window.setTimeout(() => update({ notice: '' }), 4000)
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : 'Unable to complete this action.'
}
export function attempt(action: Promise<unknown>) {
  action.catch((e) => notify(message(e)))
}
export function commit(patch: Partial<Library>) {
  const lib = { ...library(), ...patch }
  update({ lib })
  attempt(persist(lib))
}
export async function refreshFiles() {
  const files = await localFiles()
  update({
    downloads: library()
      .tracks.filter((t) => files.includes(t.audio))
      .map((t) => t.id),
  })
}
async function initialize(owner: string, email = '') {
  scope(owner)
  const cached = await snapshot()
  const lib = cloud
    ? navigator.onLine
      ? await fetchLibrary()
      : cached
    : withCatalog(uploadsOnly(cached ?? blank()))
  if (!lib) throw Error('Go online to load your library for the first time.')
  const pending = cloud ? await get<Listen[]>(key('pending')) : null
  if (pending?.length) {
    const valid = pending.filter((h) => lib.tracks.some((t) => t.id === h.track))
    lib.history = [...valid, ...lib.history.filter((h) => !pending.some((p) => p.id === h.id))]
    if (cached) lib.play = cached.play
  }
  const ids = lib.tracks.map((t) => t.id)
  const valid = new Set(ids)
  const p = lib.play
  p.queue = p.queue.filter((id) => valid.has(id))
  p.order = p.order.filter((id) => valid.has(id))
  if (!p.queue.length) p.queue = ids
  if (!p.order.length) p.order = p.queue
  if (!p.queue.includes(p.current)) {
    p.current = p.queue[0] || ''
    p.position = 0
  }
  if (!lib.prefs.resume) p.position = 0
  if (cloud && activeUser !== owner) return
  update({ owner, email, lib, status: 'ready', error: '' })
  await persist(lib)
  await refreshFiles()
  if (pending && navigator.onLine) attempt(sync())
}
let activeUser = ''
export async function boot() {
  try {
    if (!cloud) return await initialize('local')
    await connect()
    db.auth.onAuthStateChange((event, session) => {
      if (session && session.user.id !== activeUser) {
        activeUser = session.user.id
        window.setTimeout(
          () =>
            initialize(session.user.id, session.user.email).catch((e) =>
              update({ status: 'error', error: message(e) }),
            ),
          0,
        )
      } else if (!session && (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION')) {
        const old = activeUser
        activeUser = ''
        if (old) attempt(clearPrivate())
        update({
          status: 'login',
          lib: blank(),
          owner: '',
          email: '',
          downloads: [],
          panel: undefined,
          modal: undefined,
        })
      }
    })
  } catch (e) {
    update({ status: 'error', error: message(e) })
  }
}
export async function logout() {
  if (!cloud || !db) return
  await chain.catch(() => {})
  const { error } = await db.auth.signOut({ scope: 'local' })
  if (error) throw error
  await clearPrivate()
}
let chain = Promise.resolve()
export function sync(entry?: Listen) {
  if (!cloud || !state().owner) return Promise.resolve()
  const uid = state().owner,
    pendingKey = key('pending'),
    play = library().play
  chain = chain
    .catch(() => {})
    .then(async () => {
      if (uid !== state().owner) return
      const pending = (await get<Listen[]>(pendingKey)) ?? []
      if (entry) {
        const idx = pending.findIndex((h) => h.id === entry.id)
        if (idx >= 0) pending[idx] = entry
        else pending.push(entry)
      }
      const valid = pending.filter((h) => library().tracks.some((t) => t.id === h.track))
      await set(pendingKey, valid)
      if (!navigator.onLine || uid !== state().owner) return
      await saveHistory(uid, valid)
      check(await db.from('playback_state').upsert({ user_id: uid, state: play }))
      await del(pendingKey)
    })
  return chain
}
window.addEventListener('online', () => {
  update({ online: true })
  attempt(sync())
})
window.addEventListener('offline', () => update({ online: false }))
export async function favorite(id: string) {
  const remove = library().favorites.includes(id)
  if (cloud)
    check(
      await (remove
        ? db.from('favorites').delete().eq('track_id', id)
        : db
            .from('favorites')
            .upsert({ user_id: state().owner, track_id: id }, { onConflict: 'user_id,track_id' })),
    )
  const rest = library().favorites.filter((i) => i !== id)
  commit({ favorites: remove ? rest : [id, ...rest] })
}
export async function changeList(list: Playlist) {
  if (cloud) await saveList(list)
  const lists = library().lists
  commit({
    lists: lists.some((l) => l.id === list.id)
      ? lists.map((l) => (l.id === list.id ? list : l))
      : [list, ...lists],
  })
}
export async function deleteList(list: Playlist) {
  if (cloud) check(await db.from('playlists').delete().eq('id', list.id))
  commit({ lists: library().lists.filter((l) => l.id !== list.id) })
  await remove(list.cover)
}
export async function changeSong(song: Track) {
  if (cloud) await saveSong(song)
  const lib = library()
  if (lib.tracks.some((t) => t.id === song.id))
    commit({ tracks: lib.tracks.map((t) => (t.id === song.id ? song : t)) })
  else
    commit({
      tracks: [song, ...lib.tracks],
      play: {
        ...lib.play,
        queue: [...lib.play.queue, song.id],
        order: [...lib.play.order, song.id],
        current: lib.play.current || song.id,
      },
    })
}
export async function changeArt(item: Playlist | Track, art?: Blob) {
  const old = item.cover
  const path = art ? crypto.randomUUID() + '/cover' : old
  if (art) await put(path, art)
  try {
    if ('ids' in item) await changeList({ ...item, cover: path })
    else await changeSong({ ...item, cover: path })
  } catch (e) {
    if (art) await remove(path)
    throw e
  }
  if (art) await remove(old)
}
export async function deleteTrack(track: Track) {
  if (isRelease(track)) throw Error('This release is part of the public catalog.')
  await remove(track.audio)
  await remove(track.cover)
  if (cloud) check(await db.from('tracks').delete().eq('id', track.id))
  commit(dropTracks(library(), [track.id]))
  await refreshFiles()
}
export async function download(t: Track, erase: boolean) {
  if (!cloud && !isRelease(t)) return
  notify(erase ? 'Removing download…' : 'Downloading ' + t.title + '…')
  await offline(t, erase)
  await refreshFiles()
  notify(erase ? 'Download removed' : 'Saved for offline listening')
}
export async function clearDownloads() {
  if (cloud)
    for (const t of library().tracks) if (state().downloads.includes(t.id)) await offline(t, true)
  await refreshFiles()
}
let prefTimer = 0
export function preferences(patch: Partial<Library['prefs']>) {
  const prefs = { ...library().prefs, ...patch }
  commit({ prefs })
  clearTimeout(prefTimer)
  if (cloud)
    prefTimer = window.setTimeout(() => {
      if (state().owner)
        attempt(
          (async () =>
            check(
              await db.from('user_settings').upsert({ user_id: state().owner, preferences: prefs }),
            ))(),
        )
    }, 400)
}
export async function rename(name: string) {
  if (cloud) check(await db.from('profiles').update({ display_name: name }).eq('user_id', state().owner))
  commit({ name })
}
