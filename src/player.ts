import { create } from 'zustand'
import { artwork, audioURL, release } from './lib/storage'
import { neighbor, shuffled, uuid, type Track, type Playback, type Listen } from './lib/model'
import { useApp, library, state, notify, attempt, commit, sync, message } from './store'

// This is the only playback element. Nothing in the React route tree owns it.
const audio = new Audio()
audio.preload = 'metadata'
export const usePlayer = create(() => ({ playing: false, busy: false, time: 0 }))
const put = usePlayer.setState,
  clock = usePlayer.getState
const now = () => library().play
const current = () => library().tracks.find((t) => t.id === now().current)
let source = '',
  image = '',
  loaded = '',
  revision = 0,
  retries = 0,
  retryTimer = 0,
  desired = false
let listen: Listen | undefined,
  lastTime = 0,
  lastSave = 0
const session = navigator.mediaSession

function report() {
  if (!session) return
  session.playbackState = clock().playing ? 'playing' : 'paused'
  if (!audio.duration || !Number.isFinite(audio.duration) || !session.setPositionState) return
  try {
    session.setPositionState({
      duration: audio.duration,
      position: Math.min(audio.currentTime, audio.duration),
      playbackRate: audio.playbackRate,
    })
  } catch {
    /* Position support is optional. */
  }
}
async function metadata(t: Track) {
  if (!session || typeof MediaMetadata === 'undefined') return
  release(image)
  image = ''
  const tags = { title: t.title, artist: t.artist, album: t.album }
  session.metadata = new MediaMetadata(tags)
  if (!t.cover) return
  const src = await artwork(t.cover).catch(() => '')
  if (current() !== t || !src) {
    release(src)
    return
  }
  image = src
  session.metadata = new MediaMetadata({ ...tags, artwork: [{ src: new URL(src, location.href).href }] })
}
function save(remote = false) {
  if (!now().current || state().status !== 'ready') return
  const history = listen
    ? [listen, ...library().history.filter((h) => h.id !== listen?.id)]
    : library().history
  commit({ play: { ...now(), position: clock().time }, history })
  if (remote) attempt(sync(listen))
}
function patch(change: Partial<Playback>) {
  commit({ play: { ...now(), ...change } })
  attempt(sync())
}
function unload() {
  revision++
  desired = false
  clearTimeout(retryTimer)
  loaded = ''
  listen = undefined
  audio.pause()
  audio.removeAttribute('src')
  audio.load()
  release(source)
  release(image)
  source = image = ''
  put({ playing: false, busy: false, time: now().position })
  if (session) {
    session.metadata = null
    session.playbackState = 'none'
  }
}
useApp.subscribe((s, prev) => {
  if (s.status !== 'ready') {
    if (prev.status === 'ready') unload()
    return
  }
  if (prev.status !== 'ready' || s.lib.prefs.volume !== prev.lib.prefs.volume)
    audio.volume = s.lib.prefs.volume
  if (s.lib.play.current !== prev.lib.play.current || prev.status !== 'ready') unload()
  if (loaded && s.lib.tracks !== prev.lib.tracks) {
    const t = current()
    if (t) attempt(metadata(t))
  }
})
function failed(reason: string) {
  if (!desired) return
  put({ playing: false, busy: false })
  if (!navigator.onLine) {
    notify('Offline. Playback will retry when you reconnect.')
    return
  }
  if (retries++ < 2) {
    clearTimeout(retryTimer)
    retryTimer = window.setTimeout(() => start(true), retries * 900)
    put({ busy: true })
  } else {
    desired = false
    notify(reason + ' Press Play to retry.')
  }
}
async function start(renew = false) {
  const t = current()
  if (!t) return
  const sessionHint = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  if (sessionHint && sessionHint.type !== 'playback') {
    try {
      sessionHint.type = 'playback'
    } catch {
      /* Experimental and optional on WebKit. */
    }
  }
  desired = true
  clearTimeout(retryTimer)
  if (!renew) retries = 0
  const id = ++revision
  put({ busy: true })
  try {
    if (renew || loaded !== t.id || audio.error) {
      const url = await audioURL(t)
      if (id !== revision || !desired) {
        release(url)
        return
      }
      release(source)
      source = url
      loaded = t.id
      audio.src = url
      lastTime = clock().time
      if (lastTime) audio.currentTime = lastTime
      attempt(metadata(t))
    }
    await audio.play()
  } catch (e) {
    if (id !== revision || !desired) return
    if (e instanceof DOMException && e.name === 'NotAllowedError') {
      desired = false
      put({ busy: false, playing: false })
      notify('Tap Play to resume audio on this device.')
    } else if (!audio.error) failed(message(e))
  }
}
export function pause() {
  desired = false
  revision++
  clearTimeout(retryTimer)
  audio.pause()
  put({ playing: false, busy: false })
  save(true)
  report()
}
export function toggle() {
  if (clock().playing || clock().busy || desired) pause()
  else void start()
}
export function seek(n: number) {
  const t = current()
  if (!t) return
  lastTime = Math.max(0, Math.min(t.duration, n))
  if (loaded) audio.currentTime = lastTime
  put({ time: lastTime })
  report()
  save()
}
export function playSong(t: Track, tracks?: Track[], shuffle = now().shuffle) {
  if (!tracks && t.id === now().current) {
    toggle()
    return
  }
  save(true)
  const order = tracks ? [...new Set(tracks.map((t) => t.id))] : now().order.slice()
  if (!order.includes(t.id)) order.push(t.id)
  const queue = tracks
    ? shuffle
      ? [t.id, ...shuffled(order.filter((i) => i !== t.id))]
      : order
    : now().queue.includes(t.id)
      ? now().queue
      : [...now().queue, t.id]
  if (t.id === now().current) {
    listen = undefined
    seek(0)
  }
  patch({ current: t.id, queue, order, shuffle, position: 0 })
  void start()
}
export function step(dir: number, ended = false) {
  if (dir < 0 && clock().time > 4) {
    seek(0)
    return
  }
  const id = neighbor(now(), dir, ended),
    t = library().tracks.find((t) => t.id === id)
  if (!t || (ended && !library().prefs.autoplay && now().repeat === 'off')) {
    pause()
    seek(0)
    listen = undefined
    return
  }
  if (id === now().current) {
    save(true)
    listen = undefined
    seek(0)
    void start()
    return
  }
  playSong(t)
}
export function shuffle() {
  const p = now()
  patch({
    shuffle: !p.shuffle,
    queue: p.shuffle ? p.order : [p.current, ...shuffled(p.order.filter((id) => id !== p.current))],
  })
}
export function repeat() {
  const r = now().repeat
  patch({ repeat: r === 'off' ? 'all' : r === 'all' ? 'one' : 'off' })
}
export function enqueue(id: string, next = false) {
  if (now().current === id) {
    notify('This track is already selected')
    return
  }
  function add(ids: string[]) {
    const list = ids.filter((i) => i !== id)
    list.splice(next ? list.indexOf(now().current) + 1 : list.length, 0, id)
    return list
  }
  patch({ queue: add(now().queue), order: add(now().order) })
  notify(next ? 'Playing next' : 'Added to queue')
}
export function setQueue(queue: string[]) {
  patch({ queue, order: queue, shuffle: false })
}

audio.onplaying = () => {
  if (!loaded) return
  desired = true
  put({ playing: true, busy: false })
  if (!listen) {
    listen = { id: uuid(), track: loaded, at: Date.now(), seconds: 0 }
    lastTime = audio.currentTime
    lastSave = Date.now()
    save(true)
  }
  report()
}
audio.onpause = () => {
  if (!loaded || !audio.paused) return
  put({ playing: false, busy: !!audio.error && desired })
  if (!audio.ended && !audio.error) {
    desired = false
    save(true)
  }
  report()
}
audio.onended = () => step(1, true)
audio.onerror = () => {
  if (loaded && audio.error) failed('Unable to play this file or renew its stream.')
}
audio.onwaiting = () => {
  if (desired) put({ busy: true })
}
audio.onseeked = () => {
  lastTime = audio.currentTime
  report()
  if (!audio.paused) put({ busy: false })
}
audio.ontimeupdate = () => {
  if (!loaded || audio.seeking || !audio.readyState) return
  const time = audio.currentTime
  if (listen && time > lastTime) listen = { ...listen, seconds: listen.seconds + (time - lastTime) }
  lastTime = time
  put({ time })
  if (Date.now() - lastSave >= 15000) {
    lastSave = Date.now()
    save(true)
    report()
    retries = 0
  }
}
window.addEventListener('online', () => {
  if (desired && audio.paused) void start(true)
})
window.addEventListener('pagehide', () => save(true))
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save(true)
})
if (session) {
  const actions: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
    play: () => void start(),
    pause,
    stop: () => {
      pause()
      seek(0)
    },
    nexttrack: () => step(1),
    previoustrack: () => step(-1),
    seekbackward: (d) => seek(clock().time - (d.seekOffset ?? 10)),
    seekforward: (d) => seek(clock().time + (d.seekOffset ?? 10)),
    seekto: (d) => seek(d.seekTime ?? 0),
  }
  for (const [key, fn] of Object.entries(actions))
    try {
      session.setActionHandler(key as MediaSessionAction, fn)
    } catch {
      /* Unsupported action on this OS. */
    }
}
