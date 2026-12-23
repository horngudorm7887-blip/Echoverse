import { useState } from 'react'
import { CheckCircle2, Download, LoaderCircle } from 'lucide-react'
import { duration, type Track } from '@/lib/model'
import { seek, toggle, usePlayer } from '@/player'
import { download, useApp, message, notify } from '@/store'
import { Cover, Icon, Info, Like, More } from './Music'
import { PlayIcon } from './Player'

// RMS levels at evenly spaced points through the extended mix, normalized to 100.
const levels = [
  66, 53, 66, 58, 79, 66, 55, 64, 78, 72, 80, 66, 71, 79, 74, 61, 74, 62, 87, 59, 52, 52, 53, 100, 64,
  57, 65, 88, 74, 93, 77, 73, 65, 74, 75, 59, 69, 69, 42, 46, 40, 51, 97, 65, 75, 72, 90, 93, 80, 67, 57,
  56, 73, 68, 63, 79, 71, 77, 67, 59, 54, 69, 52, 22, 43, 41, 94, 86, 78, 62, 64, 90, 74, 76, 59, 62, 60,
  62, 68, 68, 75, 65, 76, 57, 52, 63, 65, 45, 51, 48, 81, 76, 74, 82, 67, 76, 72, 64, 68, 69, 74, 60, 78,
  63, 72, 84, 95, 62, 64, 62, 65, 7,
]

function Waveform({ length }: { length: number }) {
  const time = usePlayer((s) => s.time)
  const [cursor, setCursor] = useState<number>()
  return (
    <div className="waveform">
      <div aria-hidden="true" className="wave-bars">
        {levels.map((v, i) => (
          <i
            key={i}
            style={{ height: Math.max(9, (v * v) / 100) + '%' }}
            className={
              i / levels.length < time / length
                ? 'elapsed'
                : cursor !== undefined && i / levels.length < cursor
                  ? 'preview'
                  : ''
            }
          />
        ))}
      </div>
      {cursor !== undefined && (
        <output style={{ left: cursor * 100 + '%' }}>{duration(length * cursor)}</output>
      )}
      <input
        type="range"
        aria-label="Seek in waveform"
        aria-valuetext={duration(time)}
        min={0}
        max={length}
        value={time}
        step={0.1}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          setCursor(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)))
        }}
        onPointerLeave={() => setCursor(undefined)}
        onPointerCancel={() => setCursor(undefined)}
        onChange={(event) => seek(Number(event.target.value))}
      />
    </div>
  )
}

export function ReleaseRow({ track }: { track: Track }) {
  const saved = useApp((s) => s.downloads.includes(track.id))
  const playing = usePlayer((s) => s.playing || s.busy)
  const [busy, setBusy] = useState(false)
  async function save() {
    if (busy) return
    setBusy(true)
    try {
      await download(track, saved)
    } catch (err) {
      notify(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="song release-row">
      <button
        className="row-play"
        onClick={toggle}
        aria-label={(playing ? 'Pause ' : 'Play ') + track.title}
      >
        <span className="relative">
          <Cover path={track.cover} />
          <span className={playing ? 'over visible-play' : 'over'}>
            <PlayIcon />
          </span>
        </span>
        <Info t={track} />
      </button>
      <Waveform length={track.duration} />
      <span className="length">{duration(track.duration)}</span>
      <div className="song-tools">
        <Like t={track} />
        <Icon
          className={saved ? 'on' : ''}
          label={saved ? 'Remove download' : 'Save offline'}
          disabled={busy}
          onClick={save}
        >
          {busy ? <LoaderCircle className="animate-spin" /> : saved ? <CheckCircle2 /> : <Download />}
        </Icon>
        <More t={track} />
      </div>
    </div>
  )
}
