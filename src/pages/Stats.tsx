import { useState } from 'react'
import { useApp } from '@/store'
import { byIds, elapsed } from '@/lib/model'
import { Empty, TrackRows } from '@/components/Music'
export default function Stats() {
  const { tracks, history } = useApp((s) => s.lib)
  const [days, set] = useState(0)
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - days + 1)
  const events = history.filter((h) => !days || h.at >= +start)
  const total = events.reduce((a, h) => a + h.seconds, 0)
  const artists = new Map<string, number>(),
    songs = new Map<string, number>()
  const map = new Map(tracks.map((t) => [t.id, t.artist]))
  events.forEach((h) => {
    const name = map.get(h.track)
    if (name) artists.set(name, (artists.get(name) || 0) + h.seconds)
    songs.set(h.track, (songs.get(h.track) || 0) + 1)
  })
  const top = [...songs.keys()].sort((a, b) => songs.get(b)! - songs.get(a)!).slice(0, 5)
  const [limit, more] = useState(25)
  return (
    <>
      <h1>Listening statistics</h1>
      <div className="tabs">
        {['Today', '7 days', '30 days', 'All time'].map((name, i) => {
          const n = [1, 7, 30, 0][i]
          return (
            <button className={days === n ? 'selected' : ''} key={name} onClick={() => set(n)}>
              {name}
            </button>
          )
        })}
      </div>
      <div className="summary">
        <h1>{elapsed(total)}</h1>
        <p>
          Listening time · {events.length} plays · {artists.size} artists
        </p>
      </div>
      {events.length ? (
        <>
          <section>
            <h2>Top artists</h2>
            {[...artists]
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5)
              .map(([a, v]) => (
                <div className="artist" key={a}>
                  <strong>{a}</strong>
                  <span style={{ width: Math.round((v / Math.max(total, 1)) * 100) + '%' }} />
                  <small>{elapsed(v)}</small>
                </div>
              ))}
          </section>
          <section>
            <div className="heading">
              <h2>Most played</h2>
            </div>
            <TrackRows tracks={byIds(tracks, top)} notes={top.map((i) => songs.get(i) + ' plays')} />
          </section>
          <section>
            <div className="heading">
              <h2>Listening history</h2>
            </div>
            <TrackRows
              tracks={byIds(
                tracks,
                events.slice(0, limit).map((h) => h.track),
              )}
              notes={events.slice(0, limit).map((h) =>
                new Date(h.at).toLocaleString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                }),
              )}
            />
            {limit < events.length && <button onClick={() => more(limit + 25)}>Show more</button>}
          </section>
        </>
      ) : (
        <Empty>No plays in this period.</Empty>
      )}
    </>
  )
}
