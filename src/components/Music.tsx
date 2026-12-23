import { useState, useRef, useEffect, type ComponentProps, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import * as Menu from '@radix-ui/react-dropdown-menu'
import {
  Heart,
  Music2,
  Play,
  Pause,
  Ellipsis,
  ListPlus,
  ListEnd,
  ListStart,
  Trash2,
  Pencil,
  Download,
  CheckCircle2,
  MinusCircle,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  ArrowUp,
  ArrowDown,
  AudioLines,
} from 'lucide-react'
import { artwork, release } from '@/lib/storage'
import { asset, byIds, duration, reorder, type Track, type Playlist } from '@/lib/model'
import { useApp, open, favorite, attempt, changeList, download, notify } from '@/store'
import { playSong, toggle, enqueue, usePlayer, setQueue } from '@/player'
import { cloud } from '@/lib/cloud'
import { isRelease } from '@/lib/catalog'
import { cn } from '@/lib/utils'

export function Icon({ label, className, ...props }: ComponentProps<'button'> & { label: string }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn('icon', className)}
      {...props}
    />
  )
}
export function useArt(path: string) {
  const [pic, set] = useState({ path: '', src: '' })
  useEffect(() => {
    if (!path || path.startsWith('art/')) return
    let live = true,
      url = ''
    artwork(path)
      .then((src) => {
        if (!live) release(src)
        else {
          url = src
          set({ path, src })
        }
      })
      .catch(() => {})
    return () => {
      live = false
      release(url)
    }
  }, [path])
  return path.startsWith('art/') ? asset(path) : path === pic.path ? pic.src : ''
}
export function Cover({ path, className = '' }: { path: string; className?: string }) {
  const src = useArt(path)
  return (
    <span className={'cover ' + className}>
      {src ? <img key={src} src={src} alt="" loading="lazy" /> : <Music2 />}
    </span>
  )
}
export function Like({ t }: { t: Track }) {
  const on = useApp((s) => s.lib.favorites.includes(t.id))
  return (
    <Icon
      label={on ? 'Remove from favorites' : 'Add to favorites'}
      className={on ? 'on' : ''}
      aria-pressed={on}
      onClick={() => attempt(favorite(t.id))}
    >
      <Heart fill={on ? 'currentColor' : 'none'} />
    </Icon>
  )
}
export function More({ t, list, queue }: { t: Track; list?: Playlist; queue?: boolean }) {
  const saved = useApp((s) => s.downloads.includes(t.id))
  const play = useApp((s) => s.lib.play)
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <Icon label={'More options for ' + t.title}>
          <Ellipsis />
        </Icon>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="menu" align="end" sideOffset={6} collisionPadding={12}>
          <Menu.Item onSelect={() => open({ kind: 'add', track: t.id })}>
            <ListPlus />
            Add to playlist
          </Menu.Item>
          {play.current !== t.id && (
            <>
              <Menu.Item onSelect={() => enqueue(t.id, true)}>
                <ListStart />
                Play next
              </Menu.Item>
              {queue ? (
                <Menu.Item onSelect={() => setQueue(play.queue.filter((i) => i !== t.id))}>
                  <MinusCircle />
                  Remove from queue
                </Menu.Item>
              ) : (
                <Menu.Item onSelect={() => enqueue(t.id)}>
                  <ListEnd />
                  Add to queue
                </Menu.Item>
              )}
            </>
          )}
          {list && (
            <Menu.Item
              onSelect={() => attempt(changeList({ ...list, ids: list.ids.filter((i) => i !== t.id) }))}
            >
              <MinusCircle />
              Remove from playlist
            </Menu.Item>
          )}
          {(cloud || isRelease(t)) && (
            <Menu.Item onSelect={() => attempt(download(t, saved))}>
              {saved ? <CheckCircle2 /> : <Download />}
              {saved ? 'Remove download' : isRelease(t) ? 'Save offline' : 'Download'}
            </Menu.Item>
          )}
          <Menu.Item onSelect={() => open({ kind: 'edit', id: t.id })}>
            <Pencil />
            Edit track & lyrics
          </Menu.Item>
          {!isRelease(t) && (
            <>
              <Menu.Separator />
              <Menu.Item className="danger" onSelect={() => open({ kind: 'delete', id: t.id })}>
                <Trash2 />
                Delete track
              </Menu.Item>
            </>
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
export function Info({ t, sub }: { t: Track; sub?: string }) {
  return (
    <span className="info">
      <strong>{t.title}</strong>
      <small>{sub || t.artist}</small>
    </span>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Music2 size={32} />
      {children}
    </div>
  )
}
export function TrackRows({
  tracks,
  list,
  queue,
  notes,
}: {
  tracks: Track[]
  list?: Playlist
  queue?: boolean
  notes?: string[]
}) {
  const current = useApp((s) => s.lib.play.current)
  const playing = usePlayer((s) => s.playing)
  const drag = useRef(-1)
  function move(from: number, to: number) {
    const ids = reorder(
      tracks.map((t) => t.id),
      from,
      to,
    )
    if (list) attempt(changeList({ ...list, ids }))
    else if (queue) setQueue(ids)
  }
  return (
    <div className={queue ? 'rows compact' : 'rows'}>
      {tracks.map((t, i) => {
        const active = t.id === current
        return (
          <div
            key={notes ? t.id + i : t.id}
            className={'song ' + (active ? 'current' : '')}
            draggable={!!list || queue}
            onDragStart={() => {
              drag.current = i
            }}
            onDragEnd={() => {
              drag.current = -1
            }}
            onDragOver={(e) => {
              if (list || queue) e.preventDefault()
            }}
            onDrop={(e) => {
              if (drag.current >= 0) {
                e.preventDefault()
                move(drag.current, i)
                drag.current = -1
              }
            }}
          >
            {(list || queue) && (
              <Menu.Root>
                <Menu.Trigger asChild>
                  <Icon className="grip" label={'Reorder ' + t.title}>
                    <GripVertical />
                  </Icon>
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Content className="menu">
                    <Menu.Item disabled={!i} onSelect={() => move(i, i - 1)}>
                      <ArrowUp />
                      Move up
                    </Menu.Item>
                    <Menu.Item disabled={i === tracks.length - 1} onSelect={() => move(i, i + 1)}>
                      <ArrowDown />
                      Move down
                    </Menu.Item>
                  </Menu.Content>
                </Menu.Portal>
              </Menu.Root>
            )}
            <button
              className="row-play"
              onClick={() => (active ? toggle() : playSong(t, queue ? undefined : tracks))}
              aria-label={(active && playing ? 'Pause ' : 'Play ') + t.title}
            >
              <span className="relative">
                <Cover path={t.cover} />
                <span className="over">
                  {active && playing ? <AudioLines /> : <Play fill="currentColor" />}
                </span>
              </span>
              <Info t={t} />
            </button>
            <span className="album truncate">{t.album}</span>
            {notes && <span className="note truncate">{notes[i]}</span>}
            <Like t={t} />
            <span className="length">{duration(t.duration)}</span>
            <More t={t} list={list} queue={queue} />
          </div>
        )
      })}
    </div>
  )
}
export function Tile({ t, tracks }: { t: Track; tracks: Track[] }) {
  const active = useApp((s) => s.lib.play.current === t.id)
  const playing = usePlayer((s) => s.playing)
  return (
    <div className="tile">
      <button
        className="block w-full text-left"
        aria-label={(active && playing ? 'Pause ' : 'Play ') + t.title}
        onClick={() => (active ? toggle() : playSong(t, tracks))}
      >
        <span className="relative block">
          <Cover path={t.cover} />
          <span className="tile-action">
            {active && playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </span>
        </span>
        <Info t={t} />
      </button>
      <More t={t} />
    </div>
  )
}
export function PlaylistTile({ list }: { list: Playlist }) {
  const tracks = useApp((s) => s.lib.tracks)
  return (
    <Link to={'/playlist/' + list.id} className="tile">
      <Cover path={list.cover || byIds(tracks, list.ids)[0]?.cover || ''} />
      <span className="info">
        <strong>{list.name}</strong>
        <small>{list.ids.length} tracks</small>
      </span>
    </Link>
  )
}
export function Shelf({
  title,
  tracks,
  lists,
}: {
  title: string
  tracks?: Track[]
  lists?: Playlist[]
}) {
  const strip = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState([true, false])
  const count = tracks?.length || lists?.length || 0
  useEffect(() => {
    const el = strip.current
    if (!el) return
    const measure = () =>
      setEdges([el.scrollLeft <= 1, el.scrollLeft + el.clientWidth >= el.scrollWidth - 2])
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    el.addEventListener('scroll', measure)
    measure()
    return () => {
      obs.disconnect()
      el.removeEventListener('scroll', measure)
    }
  }, [count])
  if (!count) return null
  const scroll = (dir: number) =>
    strip.current?.scrollBy({ left: dir * strip.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <section>
      <div className="heading">
        <h2>{title}</h2>
        {!edges.every(Boolean) && (
          <div className="flex gap-2">
            <Icon
              className="ring-btn"
              label={'Previous ' + title}
              disabled={edges[0]}
              onClick={() => scroll(-1)}
            >
              <ChevronLeft />
            </Icon>
            <Icon
              className="ring-btn"
              label={'Next ' + title}
              disabled={edges[1]}
              onClick={() => scroll(1)}
            >
              <ChevronRight />
            </Icon>
          </div>
        )}
      </div>
      <div className="strip" ref={strip}>
        {tracks?.map((t) => (
          <Tile t={t} tracks={tracks} key={t.id} />
        ))}
        {lists?.map((l) => (
          <PlaylistTile key={l.id} list={l} />
        ))}
      </div>
    </section>
  )
}
export function AddToList({ l, id }: { l: Playlist; id: string }) {
  const exists = l.ids.includes(id)
  return (
    <button
      className="choice"
      onClick={() =>
        attempt(
          changeList({ ...l, ids: exists ? l.ids.filter((i) => i !== id) : [...l.ids, id] }).then(() =>
            notify(exists ? 'Removed from ' + l.name : 'Added to ' + l.name),
          ),
        )
      }
    >
      {l.name}
      {exists ? <CheckCircle2 className="on" /> : <ListPlus />}
    </button>
  )
}
