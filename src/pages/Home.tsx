import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRight, AudioLines, Upload, ListPlus } from 'lucide-react'
import { useApp, open } from '@/store'
import { byIds, duration, shuffled, type Track } from '@/lib/model'
import { isRelease, remix } from '@/lib/catalog'
import { playSong, toggle, usePlayer } from '@/player'
import { Button } from '@/components/ui/button'
import { Icon, Like, More, Shelf, TrackRows, useArt } from '@/components/Music'
import { ReleaseRow } from '@/components/ReleaseRow'
import { PlayIcon } from '@/components/Player'

function Hero({ tracks, recent }: { tracks: Track[]; recent: Track[] }) {
  const current = useApp((s) => s.lib.play.current)
  const [slide, setSlide] = useState(0)
  const items = [
    tracks.find((t) => t.id === current)!,
    ...recent.filter((t) => t.id !== current),
    ...tracks.filter((t) => t.id !== current && !recent.includes(t)),
  ]
    .filter(Boolean)
    .slice(0, 4)
  const t = items[slide] || items[0]
  const active = t.id === current
  const playing = usePlayer((s) => s.playing || s.busy)
  const src = useArt(t.cover)
  return (
    <div className={'hero' + (t.cover === remix.cover ? ' night-drive' : '')}>
      {src && (
        <motion.img key={src} initial={{ opacity: 0 }} animate={{ opacity: 1 }} src={src} alt="" />
      )}
      <div className="hero-copy">
        <div className="kicker">
          <AudioLines size={18} />
          {active && playing
            ? 'Now playing'
            : active && recent.some((item) => item.id === t.id)
              ? 'Continue listening'
              : isRelease(t)
                ? 'Featured release'
                : 'From your library'}
        </div>
        <h1 title={t.title} className={t.title.length > 22 ? 'long-title' : 'truncate'}>
          {t.title}
        </h1>
        <div className="byline">
          <strong className="truncate">{t.artist}</strong>
          {t.album !== 'Unknown album' && !t.album.startsWith(t.artist + ' - ') && (
            <div className="version truncate">
              {t.album} <span>·</span> {duration(t.duration)}
            </div>
          )}
        </div>
        <div className="hero-buttons">
          <Button
            onClick={() => {
              if (active) toggle()
              else {
                setSlide(0)
                playSong(t, tracks)
              }
            }}
          >
            <PlayIcon active={active} />
            {active && playing ? 'Pause' : 'Play now'}
          </Button>
          <Like t={t} />
          <Icon label="Add to playlist" onClick={() => open({ kind: 'add', track: t.id })}>
            <ListPlus />
          </Icon>
          <More t={t} />
        </div>
      </div>
      {items.length > 1 && (
        <div className="dots">
          {items.map((item, i) => (
            <button
              key={item.id}
              aria-label={'Feature ' + item.title}
              aria-pressed={item === t}
              onClick={() => setSlide(i)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
export default function Home() {
  const { tracks, lists, history, favorites } = useApp((s) => s.lib)
  const recent = byIds(tracks, [...new Set(history.map((h) => h.track))])
  const random = useMemo(() => shuffled(tracks).slice(0, 10), [tracks])
  const counts = new Map<string, number>()
  history.forEach((h) => counts.set(h.track, (counts.get(h.track) || 0) + 1))
  if (!tracks.length)
    return (
      <div className="welcome">
        <Upload size={36} />
        <h1>Your library starts here</h1>
        <p>Add a song or drop your music files here.</p>
        <Button onClick={() => open({ kind: 'upload' })}>Upload music</Button>
      </div>
    )
  return (
    <>
      <Hero tracks={tracks} recent={recent} />
      {tracks.length > 1 && <Shelf title="Recently played" tracks={recent} />}
      <section>
        <div className="heading">
          <h2>Recently added</h2>
          <Link className="view" to="/library">
            View library <ArrowRight size={15} />
          </Link>
        </div>
        {tracks.length === 1 && isRelease(tracks[0]) ? (
          <ReleaseRow track={tracks[0]} />
        ) : (
          <TrackRows tracks={tracks.slice(0, 5)} />
        )}
      </section>
      <Shelf title="Your playlists" lists={lists} />
      {tracks.length > 1 && <Shelf title="Favorites" tracks={byIds(tracks, favorites)} />}
      {recent.length > 1 && (
        <Shelf
          title="Most played"
          tracks={[...recent].sort((a, b) => counts.get(b.id)! - counts.get(a.id)!)}
        />
      )}
      {tracks.length > 1 && <Shelf title="Rediscover" tracks={random} />}
    </>
  )
}
