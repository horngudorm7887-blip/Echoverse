import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  Shuffle,
  SkipBack,
  Play,
  Pause,
  SkipForward,
  Repeat,
  Repeat1,
  Mic2,
  ListMusic,
  Volume2,
  VolumeX,
  Maximize2,
  ChevronDown,
  LoaderCircle,
  X,
} from 'lucide-react'
import { useApp, open, update, preferences } from '@/store'
import { byIds, duration, parseLyrics, type Track } from '@/lib/model'
import { toggle, step, seek, shuffle, repeat, usePlayer, setQueue } from '@/player'
import { Cover, Icon, Info, Like, More, TrackRows } from './Music'

export function PlayIcon({ active = true }: { active?: boolean }) {
  const playing = usePlayer((s) => s.playing)
  const busy = usePlayer((s) => s.busy)
  return active && busy ? (
    <LoaderCircle className="animate-spin" />
  ) : active && playing ? (
    <Pause fill="currentColor" />
  ) : (
    <Play fill="currentColor" className="ml-0.5" />
  )
}
function Controls() {
  const mode = useApp((s) => s.lib.play.repeat),
    random = useApp((s) => s.lib.play.shuffle)
  const playing = usePlayer((s) => s.playing || s.busy)
  return (
    <div className="controls">
      <Icon className={random ? 'on' : ''} label="Shuffle" aria-pressed={random} onClick={shuffle}>
        <Shuffle />
      </Icon>
      <Icon label="Previous track" onClick={() => step(-1)}>
        <SkipBack fill="currentColor" />
      </Icon>
      <Icon className="play" label={playing ? 'Pause' : 'Play'} onClick={toggle}>
        <PlayIcon />
      </Icon>
      <Icon label="Next track" onClick={() => step(1)}>
        <SkipForward fill="currentColor" />
      </Icon>
      <Icon label={'Repeat: ' + mode} className={mode !== 'off' ? 'on' : ''} onClick={repeat}>
        {mode === 'one' ? <Repeat1 /> : <Repeat />}
      </Icon>
    </div>
  )
}
function Timeline({ t }: { t: Track }) {
  const time = usePlayer((s) => s.time)
  return (
    <div className="timeline">
      <span>{duration(time)}</span>
      <input
        aria-label="Seek"
        type="range"
        step={0.1}
        value={time}
        max={t.duration}
        onChange={(e) => seek(+e.target.value)}
        style={{ backgroundSize: (100 * time) / t.duration + '% 100%' }}
      />
      <span>{duration(t.duration)}</span>
    </div>
  )
}
function Volume() {
  const vol = useApp((s) => s.lib.prefs.volume)
  const [stored, set] = useState(0.75)
  return (
    <div className="volume">
      <Icon
        label={vol ? 'Mute' : 'Unmute'}
        onClick={() => {
          if (vol) set(vol)
          preferences({ volume: vol ? 0 : stored })
        }}
      >
        {vol ? <Volume2 /> : <VolumeX />}
      </Icon>
      <input
        type="range"
        aria-label="Volume"
        min="0"
        max="1"
        step=".01"
        value={vol}
        onChange={(e) => preferences({ volume: +e.target.value })}
        style={{ backgroundSize: vol * 100 + '% 100%' }}
      />
    </div>
  )
}
function Lyrics({ t }: { t: Track }) {
  const time = usePlayer((s) => s.time)
  const lines = useMemo(() => parseLyrics(t.lyrics), [t.lyrics])
  const index = lines.filter((line) => time >= line.at).length - 1
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [index])
  if (!t.lyrics)
    return (
      <button className="on" onClick={() => open({ kind: 'edit', id: t.id })}>
        Add lyrics
      </button>
    )
  return (
    <div className="lyrics">
      {!lines.length
        ? t.lyrics
        : lines.map((line, i) => (
            <button
              key={i}
              className={i === index ? 'on' : ''}
              ref={index === i ? active : null}
              onClick={() => seek(line.at)}
            >
              {line.text || '♪'}
            </button>
          ))}
    </div>
  )
}
function Panel({ t }: { t: Track }) {
  const panel = useApp((s) => s.panel)
  const { tracks, play } = useApp((s) => s.lib)
  const close = () => update({ panel: undefined })
  const lyrics = panel === 'lyrics',
    queue = panel === 'queue'
  const touch = useRef([0, 0])
  return (
    <Dialog.Root
      open={!!panel}
      onOpenChange={(val) => {
        if (!val) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content
          aria-describedby={undefined}
          className={queue ? 'panel queue' : 'panel expanded'}
        >
          <div className="heading">
            <Icon label="Close player" onClick={close}>
              {queue ? <X /> : <ChevronDown />}
            </Icon>
            <Dialog.Title>{queue ? 'Playback queue' : lyrics ? 'Lyrics' : 'Now playing'}</Dialog.Title>
            <More t={t} />
          </div>
          {queue ? (
            <>
              <div className="heading">
                <span>
                  {play.queue.length} {play.queue.length === 1 ? 'track' : 'tracks'}
                </span>
                <button className="on" onClick={() => setQueue([t.id])}>
                  Clear other tracks
                </button>
              </div>
              <TrackRows queue tracks={byIds(tracks, play.queue)} />
              <Controls />
            </>
          ) : (
            <>
              <div
                className="art-stage"
                onTouchStart={(e) => {
                  touch.current = [e.touches[0].clientX, e.touches[0].clientY]
                }}
                onTouchEnd={(e) => {
                  const dx = e.changedTouches[0].clientX - touch.current[0],
                    dy = e.changedTouches[0].clientY - touch.current[1]
                  if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy)) step(dx > 0 ? -1 : 1)
                  else if (dy > 100 && !lyrics) close()
                }}
              >
                {lyrics ? (
                  <Lyrics t={t} />
                ) : (
                  <motion.div
                    key={t.id}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                  >
                    <Cover path={t.cover} />
                  </motion.div>
                )}
              </div>
              <div className="flex items-center justify-between gap-4">
                <Info t={t} sub={t.artist + ' · ' + t.album} />
                <Like t={t} />
              </div>
              <Timeline t={t} />
              <Controls />
              <div className="flex justify-between items-center">
                <Icon
                  label="Lyrics"
                  className={lyrics ? 'on' : ''}
                  onClick={() => update({ panel: lyrics ? 'player' : 'lyrics' })}
                >
                  <Mic2 />
                </Icon>
                <Volume />
                <Icon label="Queue" onClick={() => update({ panel: 'queue' })}>
                  <ListMusic />
                </Icon>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export default function Player() {
  const t = useApp((s) => s.lib.tracks.find((t) => t.id === s.lib.play.current))
  if (!t) return null
  const expand = () => update({ panel: 'player' })
  return (
    <>
      <footer className="player">
        <div className="playing">
          <button
            className="flex items-center text-left gap-3.5 min-w-0"
            aria-label="Now playing"
            onClick={expand}
          >
            <Cover path={t.cover} />
            <Info t={t} />
          </button>
          <Like t={t} />
        </div>
        <div className="middle">
          <Controls />
          <Timeline t={t} />
        </div>
        <div className="tools">
          <Icon label="Lyrics" onClick={() => update({ panel: 'lyrics' })}>
            <Mic2 />
          </Icon>
          <Icon label="Queue" onClick={() => update({ panel: 'queue' })}>
            <ListMusic />
          </Icon>
          <Volume />
          <Icon label="Expand player" onClick={expand}>
            <Maximize2 />
          </Icon>
        </div>
      </footer>
      <Panel t={t} />
    </>
  )
}
