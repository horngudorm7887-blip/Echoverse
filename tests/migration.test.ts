import { it, expect } from 'vitest'
import { blank, uploadsOnly } from '../src/lib/model'
import { demo } from './legacy'
it('removes sample music from every shelf, queue and history, including sample zero', () => {
  const old = demo()
  const updated = uploadsOnly(old)
  expect(updated.tracks).toEqual([])
  expect(updated.lists).toEqual([])
  expect(updated.favorites).toEqual([])
  expect(updated.history).toEqual([])
  expect(updated.play).toEqual(blank().play)
})
it('retains imported music, lyrics, play position, likes and user playlist edits', () => {
  const old = demo()
  const id = 'track-import'
  const song = { ...old.tracks[0], id, sample: undefined, lyrics: 'Original text', audio: id + '/audio' }
  old.tracks.push(song)
  old.favorites.push(id)
  old.play.queue = [...old.play.queue, id]
  old.play.order = [...old.play.order, id]
  old.play.current = id
  old.history.push({ id: 'listen', track: id, at: 1, seconds: 25 })
  old.lists[0].ids.push(id)
  old.lists.push({ id: 'mine', name: 'Mine', cover: '', ids: ['sample-1', id] })
  const updated = uploadsOnly(old)
  expect(updated.tracks).toEqual([song])
  expect(updated.lists.map((l) => l.ids)).toEqual([[id], [id]])
  expect(updated.favorites).toEqual([id])
  expect(updated.history.map((h) => h.track)).toEqual([id])
  expect(updated.play).toMatchObject({ queue: [id], current: id, position: 78 })
  expect(uploadsOnly(updated)).toBe(updated)
})
