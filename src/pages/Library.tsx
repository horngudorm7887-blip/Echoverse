import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Grid2X2, List, Shuffle, Play, Plus, Pencil, Trash2 } from 'lucide-react'
import { useApp, open } from '@/store'
import { cloud } from '@/lib/cloud'
import { byIds, elapsed, type Track } from '@/lib/model'
import { playSong } from '@/player'
import { Icon, Tile, TrackRows, Cover, PlaylistTile, Empty } from '@/components/Music'
import { Button } from '@/components/ui/button'
export default function Library() {
  const { pathname, search } = useLocation(),
    id = useParams().id
  const { tracks, lists, favorites } = useApp((s) => s.lib)
  const downloads = useApp((s) => s.downloads)
  const [grid, setGrid] = useState(false)
  const [sort, set] = useState('Default')
  const [genre, filter] = useState('')
  const params = new URLSearchParams(search)
  const q = params.get('q')?.toLowerCase() || '',
    group = params.get('group'),
    value = params.get('value')
  const field = group === 'album' || group === 'artist' || group === 'genre' ? group : undefined
  const list = lists.find((l) => l.id === id)
  const titles: Record<string, string> = {
    '/library': 'Library',
    '/favorites': 'Favorites',
    '/downloads': 'Downloads',
    '/search': 'Search results',
    '/playlists': 'Playlists',
  }
  const title = list?.name || titles[pathname] || 'Library'
  let songs = list
    ? byIds(tracks, list.ids)
    : pathname === '/favorites'
      ? byIds(tracks, favorites)
      : pathname === '/downloads'
        ? byIds(tracks, downloads)
        : tracks.slice()
  songs = songs.filter(
    (t) =>
      (!q || [t.title, t.artist, t.album, t.genre].join(' ').toLowerCase().includes(q)) &&
      (!field || !value || t[field] === value) &&
      (!genre || genre === t.genre),
  )
  const compare: Record<string, (a: Track, b: Track) => number> = {
    Title: (a, b) => a.title.localeCompare(b.title),
    Artist: (a, b) => a.artist.localeCompare(b.artist),
    Album: (a, b) => a.album.localeCompare(b.album),
    Duration: (a, b) => a.duration - b.duration,
    Newest: (a, b) => b.added - a.added,
  }
  if (compare[sort]) songs.sort(compare[sort])
  const genres = [...new Set(tracks.map((t) => t.genre))].sort()
  if (id && !list)
    return (
      <Empty>
        Playlist unavailable. <Link to="/playlists">All playlists</Link>
      </Empty>
    )
  if (pathname === '/playlists')
    return (
      <>
        <div className="heading">
          <h1>Playlists</h1>
          <Button onClick={() => open({ kind: 'new' })}>
            <Plus /> New playlist
          </Button>
        </div>
        <div className="tiles">
          {lists.map((l) => (
            <PlaylistTile list={l} key={l.id} />
          ))}
        </div>
      </>
    )
  const grouped = field && !value
  const groups = grouped ? [...new Set(songs.map((t) => t[field]))].sort() : []
  return (
    <>
      <div className="page-title">
        {list && <Cover path={list.cover || songs[0]?.cover || ''} />}
        <div className="min-w-0">
          <h1 className="truncate">{value || title}</h1>
          <p>
            {songs.length} {songs.length === 1 ? 'track' : 'tracks'} ·{' '}
            {elapsed(songs.reduce((a, t) => a + t.duration, 0))}
          </p>
        </div>
        {list && (
          <div className="flex">
            <Icon label="Edit playlist" onClick={() => open({ kind: 'editList', id })}>
              <Pencil />
            </Icon>
            <Icon label="Delete playlist" onClick={() => open({ kind: 'deleteList', id })}>
              <Trash2 />
            </Icon>
          </div>
        )}
      </div>
      {pathname === '/library' && (
        <div className="tabs">
          {[
            ['', 'All songs'],
            ['album', 'Albums'],
            ['artist', 'Artists'],
            ['genre', 'Genres'],
          ].map(([k, v]) => (
            <Link
              className={k === (group || '') ? 'selected' : ''}
              key={k}
              to={k ? '?group=' + k : '/library'}
            >
              {v}
            </Link>
          ))}
          <Link to="/favorites">Favorites</Link>
        </div>
      )}
      {pathname === '/downloads' && !cloud && (
        <p>Your imports and offline releases are stored in this browser.</p>
      )}
      {grouped ? (
        <div className="tiles">
          {groups.map((name) => {
            const matches = songs.filter((t) => t[field] === name)
            return (
              <Link
                className="tile"
                to={'?group=' + field + '&value=' + encodeURIComponent(name)}
                key={name}
              >
                <Cover path={matches[0].cover} />
                <span className="info">
                  <strong>{name}</strong>
                  <small>{matches.length} tracks</small>
                </span>
              </Link>
            )
          })}
        </div>
      ) : (
        <>
          <div className="toolbar">
            <Button disabled={!songs.length} onClick={() => playSong(songs[0], songs, false)}>
              <Play fill="currentColor" /> Play
            </Button>
            <Icon
              label="Shuffle tracks"
              disabled={!songs.length}
              onClick={() => playSong(songs[Math.floor(Math.random() * songs.length)], songs, true)}
            >
              <Shuffle />
            </Icon>
            <div className="flex-1" />
            {!list && (
              <>
                <select aria-label="Genre" value={genre} onChange={(e) => filter(e.target.value)}>
                  <option value="">All genres</option>
                  {genres.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
                <select aria-label="Sort" value={sort} onChange={(e) => set(e.target.value)}>
                  <option value="Default">Sort by</option>
                  {Object.keys(compare).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <Icon label={grid ? 'List view' : 'Grid view'} onClick={() => setGrid(!grid)}>
                  {grid ? <List /> : <Grid2X2 />}
                </Icon>
              </>
            )}
          </div>
          {grid ? (
            <div className="tiles">
              {songs.map((t) => (
                <Tile key={t.id} t={t} tracks={songs} />
              ))}
            </div>
          ) : (
            <TrackRows tracks={songs} list={list} />
          )}
        </>
      )}
      {!songs.length && (
        <Empty>
          {list
            ? 'Use the track menu in your library to add songs.'
            : q || genre
              ? 'No matching music.'
              : pathname === '/downloads' && cloud
                ? 'Choose Download in a track menu to listen offline.'
                : pathname === '/downloads'
                  ? 'Choose Save offline in the track menu to listen without a connection.'
                  : 'No tracks here yet.'}
          <Link to="/library" className="on" onClick={() => filter('')}>
            Browse library
          </Link>
        </Empty>
      )}
    </>
  )
}
