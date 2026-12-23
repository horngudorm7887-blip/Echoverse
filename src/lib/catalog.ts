import type { Library, Track } from './model'

export const remix: Track = {
  id: 'echoverse-bye-into-you',
  title: 'bye x Into You',
  artist: 'Ariana Grande',
  album: 'Altare Remix · Extended Mix',
  genre: 'Pop',
  audio: 'music/bye-x-into-you.mp3',
  cover: 'art/after-hours.webp',
  bytes: 9668483,
  hash: '2ee3b0d36ae4703d295f711f959594d4b6f488e79bff563cadb90e33bf01ba38',
  duration: 590.3,
  added: Date.UTC(2026, 11, 22),
  lyrics: '',
}

export const isRelease = (track: Track) => track.id === remix.id && track.audio === remix.audio

// Existing listeners may already have a local copy with custom tags or a playlist entry.
export function withCatalog(library: Library): Library {
  if (library.tracks.some((track) => track.id === remix.id || track.hash === remix.hash)) return library
  return { ...library, tracks: [...library.tracks, { ...remix }] }
}
