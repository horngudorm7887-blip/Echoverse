import { it, expect } from 'vitest'
import { buildSync } from 'esbuild'
import { Miniflare, convertV4MiniflareOptions, Response as WorkerResponse } from 'miniflare'
import { compose } from './synth'

it('streams through a real local Worker runtime and an emulated R2 bucket', async () => {
  const script = buildSync({
    entryPoints: ['worker/src/index.ts'],
    format: 'esm',
    bundle: true,
    write: false,
  }).outputFiles[0].text
  const user = crypto.randomUUID()
  const origin = 'https://test.example'
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script,
      compatibilityDate: '2026-04-01',
      r2Buckets: ['MUSIC'],
      bindings: {
        SUPABASE_URL: 'https://mock.example',
        SUPABASE_PUBLISHABLE_KEY: 'local-test',
        ALLOWED_ORIGINS: origin,
        STREAM_SECRET: crypto.randomUUID(),
      },
      outboundService: async (req) => {
        const path = new URL(req.url).pathname
        if (req.headers.get('authorization') !== 'Bearer test')
          return new WorkerResponse(null, { status: 401 })
        return WorkerResponse.json(path === '/auth/v1/user' ? { id: user } : [{ user_id: user }])
      },
    }),
  )
  try {
    const url = 'https://worker.example/' + crypto.randomUUID() + '/audio'
    const headers = { Authorization: 'Bearer test', Origin: origin, 'Content-Type': 'audio/wav' }
    const wav = await compose(0, 3).arrayBuffer()
    const upload = await mf.dispatchFetch(url, { method: 'PUT', headers, body: wav.slice(0) })
    expect(upload.status).toBe(201)
    const bucket = await mf.getR2Bucket('MUSIC')
    expect((await bucket.list()).objects.map((o) => o.key)).toEqual([user + new URL(url).pathname])
    const result = await mf.dispatchFetch(url, { method: 'POST', headers })
    const signed = ((await result.json()) as { url: string }).url
    const part = await mf.dispatchFetch(signed, { headers: { Range: 'bytes=2-9' } })
    expect(part.status).toBe(206)
    expect(part.headers.get('Content-Type')).toBe('audio/wav')
    expect(new Uint8Array(await part.arrayBuffer())).toEqual(new Uint8Array(wav.slice(2, 10)))
    const head = await mf.dispatchFetch(signed, { method: 'HEAD' })
    expect(head.headers.get('Content-Length')).toBe(String(wav.byteLength))
    expect((await mf.dispatchFetch(url, { method: 'DELETE', headers })).status).toBe(204)
    expect((await mf.dispatchFetch(signed)).status).toBe(404)
  } finally {
    await mf.dispose()
  }
}, 30000)
