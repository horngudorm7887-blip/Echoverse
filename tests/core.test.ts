import { describe, it, expect, vi, afterEach } from 'vitest'
import { demo } from './legacy'
import { dropTracks, neighbor, parseLyrics, reorder, shuffled } from '../src/lib/model'
import { compose } from './synth'
import worker, { range, validMedia, type Env } from '../worker/src/index'

describe('queue and lyrics', () => {
  it('handles repeat boundaries, manual skips and deletion', () => {
    const lib = demo(),
      p = lib.play
    expect(neighbor(p, -1)).toBe(p.queue.at(-1))
    p.current = p.queue.at(-1)!
    expect(neighbor(p, 1, true)).toBe('')
    p.repeat = 'all'
    expect(neighbor(p, 1, true)).toBe(p.queue[0])
    p.repeat = 'one'
    expect(neighbor(p, 1, true)).toBe(p.current)
    expect(neighbor(p, 1)).toBe(p.queue[0])
    expect(dropTracks(lib, [p.current]).play.position).toBe(0)
    expect(
      dropTracks(
        lib,
        lib.tracks.map((t) => t.id),
      ).play.current,
    ).toBe('')
  })
  it('does not mutate order, shuffle retains every song', () => {
    const ids = ['A', 'B', 'C']
    expect(reorder(ids, 2, 0)).toEqual(['C', 'A', 'B'])
    expect(shuffled(ids).sort()).toEqual(ids)
    expect(ids).toEqual(['A', 'B', 'C'])
  })
  it('handles multiple timestamps, offsets, plain text', () => {
    expect(
      parseLyrics('[offset:100]\n[00:01.10][00:02.100]One\n[00:00.10]Two').map((l) => l.at),
    ).toEqual([0, 1, 2])
    expect(parseLyrics('hello')).toEqual([])
  })
  it('synthesizes a WAV in memory', async () => {
    const b = compose(2, 1)
    expect(b.size).toBe(44144)
    expect(validMedia('audio', 'audio/wav', new Uint8Array(await b.arrayBuffer()))).toBe(true)
  })
})
describe('Worker', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('handles open, suffix, clamped and unsatisfiable ranges', () => {
    expect(range('bytes=5-', 10)).toEqual({ offset: 5, length: 5 })
    expect(range('bytes=-4', 10)).toEqual({ offset: 6, length: 4 })
    expect(range('bytes=6-100', 10)).toEqual({ offset: 6, length: 4 })
    for (const h of ['bytes=10-', 'bytes=-', 'bytes=4-3', 'bytes=-0', 'bytes=0-1,4-5'])
      expect(range(h, 10)).toBeNull()
  })
  it('rejects unrelated file signatures', () => {
    expect(validMedia('cover', 'image/jpeg', new Uint8Array(12))).toBe(false)
    expect(validMedia('audio', 'audio/mpeg', new Uint8Array(12))).toBe(false)
  })
  it('requires account approval, signs only the owner path and limits reads', async () => {
    const id = crypto.randomUUID(),
      uid = crypto.randomUUID()
    const path = 'https://worker.example/' + id + '/audio'
    const origin = 'https://music.example'
    const env = {
      MUSIC: {
        head: vi.fn(async () => ({ size: 10, writeHttpMetadata: () => {} })),
        get: vi.fn(async () => ({ body: '123' })),
        delete: vi.fn(),
      },
      SUPABASE_URL: 'https://db.example',
      SUPABASE_PUBLISHABLE_KEY: 'test',
      STREAM_SECRET: crypto.randomUUID(),
      ALLOWED_ORIGINS: origin,
    } as unknown as Env
    const headers = { Authorization: 'Bearer test', Origin: origin }
    const mint = () => worker.fetch(new Request(path, { method: 'POST', headers }), env)
    expect((await worker.fetch(new Request(path, { method: 'POST' }), env)).status).toBe(401)
    expect(
      (await worker.fetch(new Request(path, { headers: { Origin: 'https://wrong.example' } }), env))
        .status,
    ).toBe(403)
    let approved = false
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        Response.json(url.includes('/auth/') ? { id: uid } : approved ? [{ user_id: uid }] : []),
      ),
    )
    expect((await mint()).status).toBe(401)
    approved = true
    const result = await mint()
    expect(result.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    const { url } = (await result.json()) as { url: string }
    const read = (url: string, range = 'bytes=1-3') =>
      worker.fetch(new Request(url, { headers: { Range: range } }), env)
    expect((await read(url.replace(uid, crypto.randomUUID()))).status).toBe(403)
    expect((await read(url.replace(id, crypto.randomUUID()))).status).toBe(403)
    expect((await read(url, 'bytes=11-')).status).toBe(416)
    const bytes = await read(url)
    expect(bytes.status).toBe(206)
    expect(bytes.headers.get('Content-Range')).toBe('bytes 1-3/10')
    expect(env.MUSIC.get).toHaveBeenCalledWith(uid + '/' + id + '/audio', {
      range: { offset: 1, length: 3 },
    })
    const time = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 901000)
    expect((await read(url)).status).toBe(403)
    time.mockRestore()
    expect((await worker.fetch(new Request(path, { method: 'DELETE', headers }), env)).status).toBe(204)
    expect(env.MUSIC.delete).toHaveBeenCalledWith(uid + '/' + id + '/audio')
  })
})
