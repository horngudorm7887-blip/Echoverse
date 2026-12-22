export interface Env {
  MUSIC: R2Bucket
  SUPABASE_URL: string
  SUPABASE_PUBLISHABLE_KEY: string
  STREAM_SECRET: string
  ALLOWED_ORIGINS: string
}
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const lifetime = 900
const bytes = new TextEncoder()
const methods = 'GET, HEAD, POST, PUT, DELETE, OPTIONS'

export function range(header: string | null, size: number) {
  if (header === null) return undefined
  const m = header.match(/^bytes=(\d*)-(\d*)$/)
  if (!m || (!m[1] && !m[2]) || !size) return null
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  const end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size)
    return null
  return { offset: start, length: end - start + 1 }
}
export function validMedia(kind: string, mime: string, b: Uint8Array) {
  if (b.length < 12) return false
  const has = (s: string, index = 0) => [...s].every((ch, i) => b[i + index] === ch.charCodeAt(0))
  if (kind === 'cover') return mime === 'image/jpeg' && b[0] === 255 && b[1] === 216 && b[2] === 255
  switch (mime) {
    case 'audio/wav':
      return has('RIFF') && has('WAVE', 8)
    case 'audio/flac':
      return has('fLaC')
    case 'audio/mpeg':
      return has('ID3') || (b[0] === 255 && (b[1] & 224) === 224 && (b[1] & 6) !== 0)
    case 'audio/aac':
      return has('ID3') || (b[0] === 255 && (b[1] & 246) === 240)
    case 'audio/mp4':
      return has('ftyp', 4)
    default:
      return false
  }
}
async function hmac(secret: string) {
  return crypto.subtle.importKey('raw', bytes.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])
}
async function sign(secret: string, payload: string) {
  const sig = await crypto.subtle.sign('HMAC', await hmac(secret), bytes.encode(payload))
  return Array.from(new Uint8Array(sig), (n) => n.toString(16).padStart(2, '0')).join('')
}
async function verify(secret: string, payload: string, sig: string) {
  if (!/^[0-9a-f]{64}$/.test(sig)) return false
  return crypto.subtle.verify(
    'HMAC',
    await hmac(secret),
    Uint8Array.from(sig.match(/../g)!, (s) => parseInt(s, 16)),
    bytes.encode(payload),
  )
}
async function owner(req: Request, env: Env) {
  const authorization = req.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return null
  const headers = { authorization, apikey: env.SUPABASE_PUBLISHABLE_KEY }
  const auth = await fetch(env.SUPABASE_URL + '/auth/v1/user', { headers, redirect: 'manual' })
  if (!auth.ok) return null
  const { id } = await auth.json<{ id: string }>()
  if (!uuid.test(id)) return null
  const profile = await fetch(env.SUPABASE_URL + '/rest/v1/profiles?select=user_id&user_id=eq.' + id, {
    headers,
    redirect: 'manual',
  })
  if (!profile.ok) return null
  return (await profile.json<{ user_id: string }[]>())[0]?.user_id === id ? id : null
}
async function serve(req: Request, env: Env) {
  const url = new URL(req.url),
    method = req.method
  const [empty, id, kind, ...rest] = url.pathname.split('/')
  const origin = req.headers.get('Origin')
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    Vary: 'Origin',
  })
  const status = (n: number) => new Response(null, { status: n, headers })
  if (origin) {
    if (
      !env.ALLOWED_ORIGINS.split(',')
        .map((o) => o.trim())
        .includes(origin)
    )
      return status(403)
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Range')
    headers.set('Access-Control-Allow-Methods', methods)
    headers.set('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, Content-Length')
  }
  if (method === 'OPTIONS') return status(204)
  if (empty || rest.length || !uuid.test(id) || !['audio', 'cover'].includes(kind)) return status(404)
  if (!env.STREAM_SECRET || env.STREAM_SECRET.length < 32 || env.STREAM_SECRET.startsWith('REPLACE'))
    return status(503)
  const now = Math.floor(Date.now() / 1000)
  if (method === 'GET' || method === 'HEAD') {
    const uid = url.searchParams.get('u') || '',
      exp = Number(url.searchParams.get('e'))
    const key = uid + url.pathname
    if (
      !uuid.test(uid) ||
      !Number.isSafeInteger(exp) ||
      exp <= now ||
      exp > now + lifetime ||
      !(await verify(env.STREAM_SECRET, key + '|' + exp, url.searchParams.get('s') || ''))
    )
      return status(403)
    const info = await env.MUSIC.head(key)
    if (!info) return status(404)
    const part = range(req.headers.get('Range'), info.size)
    headers.set('Accept-Ranges', 'bytes')
    if (part === null) {
      headers.set('Content-Range', 'bytes */' + info.size)
      return status(416)
    }
    info.writeHttpMetadata(headers)
    headers.set('Content-Length', String(part?.length ?? info.size))
    if (part)
      headers.set(
        'Content-Range',
        'bytes ' + part.offset + '-' + (part.offset + part.length - 1) + '/' + info.size,
      )
    const code = part ? 206 : 200
    if (method === 'HEAD') return status(code)
    const file = await env.MUSIC.get(key, part ? { range: part } : {})
    if (!file) return status(404)
    return new Response(file.body, { status: code, headers })
  }
  if (!['PUT', 'DELETE', 'POST'].includes(method)) return status(405)
  const uid = await owner(req, env)
  if (!uid) return status(401)
  const path = uid + url.pathname
  if (method === 'POST') {
    const exp = now + lifetime
    url.search = new URLSearchParams({
      u: uid,
      e: String(exp),
      s: await sign(env.STREAM_SECRET, path + '|' + exp),
    }).toString()
    return Response.json({ url: url.toString(), expires: exp }, { headers })
  }
  if (method === 'DELETE') {
    await env.MUSIC.delete(path)
    return status(204)
  }
  const size = Number(req.headers.get('Content-Length')),
    mime = req.headers.get('Content-Type') || ''
  if (
    !req.body ||
    !Number.isSafeInteger(size) ||
    size < 12 ||
    size > (kind === 'cover' ? 5000000 : 95000000)
  )
    return status(413)
  const reader = req.body.getReader()
  const prefix = new Uint8Array(12)
  const chunks: Uint8Array[] = []
  let read = 0
  while (read < 12) {
    const chunk = await reader.read()
    if (chunk.done) return status(400)
    chunks.push(chunk.value)
    prefix.set(chunk.value.subarray(0, 12 - read), read)
    read += chunk.value.length
  }
  if (!validMedia(kind, mime, prefix)) {
    await reader.cancel()
    return status(415)
  }
  // Preserve a known length for R2 without buffering the whole song in Worker memory.
  const stream = new FixedLengthStream(size),
    writer = stream.writable.getWriter()
  const pump = async () => {
    try {
      for (const chunk of chunks) await writer.write(chunk)
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        await writer.write(value)
      }
      await writer.close()
    } catch (e) {
      await writer.abort(e)
      throw e
    }
  }
  const [stored] = await Promise.all([
    env.MUSIC.put(path, stream.readable, {
      onlyIf: { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: mime },
    }),
    pump(),
  ])
  return status(stored ? 201 : 409)
}
export default {
  async fetch(req: Request, env: Env) {
    try {
      return await serve(req, env)
    } catch {
      return new Response(null, { status: 502, headers: { 'Cache-Control': 'no-store' } })
    }
  },
}
