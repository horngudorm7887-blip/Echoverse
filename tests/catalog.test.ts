import { describe, expect, it } from 'vitest'
import { blank } from '../src/lib/model'
import { withCatalog, remix } from '../src/lib/catalog'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

describe('public release', () => {
  it('has the approved recording and artwork at the expected public paths', () => {
    const mp3 = readFileSync('public/' + remix.audio)
    expect(mp3.byteLength).toBe(remix.bytes)
    expect(createHash('sha256').update(mp3).digest('hex')).toBe(remix.hash)
    expect(readFileSync('public/' + remix.cover).length).toBeGreaterThan(0)
  })
  it('appears once for both new and returning visitors', () => {
    const lib = withCatalog(blank())
    expect(withCatalog(lib).tracks).toEqual([remix])
  })
  it('preserves an existing import, user tags, and its references', () => {
    const lib = blank()
    lib.tracks = [{ ...remix, id: 'local', title: 'My version', audio: 'local/audio' }]
    lib.favorites = ['local']
    lib.lists = [{ id: 'old', cover: '', name: 'Playlist', ids: ['local'] }]
    expect(withCatalog(lib)).toBe(lib)
    expect(lib.tracks).toHaveLength(1)
  })
})
