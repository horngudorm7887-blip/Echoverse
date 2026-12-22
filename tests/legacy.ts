import { blank, type Library } from '../src/lib/model'
export function demo(): Library {
  const now = Date.now()
  const data = [
    ['Afterglow', 'Elias North', 'Fading Light', 'Ambient', 232],
    ['Red Horizon', 'Sol Atlas', 'Outlands', 'Electronic', 214],
    ['Slow Motion', 'Mira Lane', 'In Blue', 'Dream pop', 187],
    ['Forma', 'Aether', 'Forma', 'Electronic', 286],
    ['Last Exit', 'Pacific Run', 'Golden Hour', 'Chillwave', 244],
    ['Weightless', 'Luna Vale', 'Drift', 'Ambient', 202],
    ['Nocturne', 'Theo Jameson', 'After Hours', 'Jazz', 199],
    ['Undertow', 'Ocean State', 'Tidal', 'Ambient', 264],
    ['Bloom', 'Hazel June', 'Wildflower', 'Indie', 184],
    ['Neon Signs', 'Kairo', 'Midnight City', 'Electronic', 221],
  ] as const
  const tracks = data
    .map(([title, artist, album, genre, duration], i) => ({
      id: 'sample-' + i,
      title,
      artist,
      album,
      genre,
      duration,
      added: now - ([8, 5, 6, 4, 2, 7, 3, 0, 1, 9][i] + 1) * 3600000,
      bytes: 0,
      hash: '',
      lyrics: '',
      sample: i,
      cover: 'art/' + i + '.webp',
      audio: '',
    }))
    .sort((a, b) => b.added - a.added)
  const ids = (...indices: number[]) => indices.map((i) => 'sample-' + i)
  const lists = [
    ['Night Drive', 9, 4, 1, 2, 3],
    ['Deep Focus', 7, 3, 0, 5],
    ['Slow Mornings', 8, 5, 2, 0],
    ['Late Night Jazz', 6, 0, 4],
  ].map(([name, ...order], index) => ({
    id: 'set-' + index,
    name: String(name),
    ids: ids(...order.map(Number)),
    cover: '',
    sample: true,
  }))
  const lib = blank()
  const queue = ids(0, 1, 2, 3, 4, 5, 6, 7, 8, 9)
  return {
    ...lib,
    name: 'Alex',
    tracks,
    lists,
    favorites: ids(0, 2, 5, 8),
    history: ids(1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 2, 4, 5, 2, 4, 1).map((track, i) => ({
      id: 'example-' + i,
      track,
      at: now - (i + 1) * 4800000,
      seconds: 120 + i * 3,
    })),
    play: { ...lib.play, queue, order: queue, current: queue[0], position: 78 },
  }
}
