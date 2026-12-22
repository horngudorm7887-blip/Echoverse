import { createReadStream, statSync } from 'node:fs'
import { basename, extname } from 'node:path'
import type { Plugin } from 'vite'

// Only the explicitly configured loopback preview can deliver one local audio file.
// The path comes from the preview process. No request is allowed to specify a file path.
export function localInbox(): Plugin {
  return {
    name: 'echoverse-local-inbox',
    configurePreviewServer(server) {
      const file = process.env.ECHOVERSE_LOCAL_FILE
      const ticket = process.env.ECHOVERSE_LOCAL_TICKET
      if (!file || !ticket || !/^[a-f0-9]{48}$/.test(ticket)) return
      const info = statSync(file)
      if (!info.isFile() || info.size > 95_000_000 || !/^\.(mp3|m4a|aac|wav|flac)$/i.test(extname(file)))
        throw Error('Select a supported audio file under 95 MB.')
      let pending = true
      server.middlewares.use('/__echoverse/inbox', (req, res) => {
        res.setHeader('Cache-Control', 'private, no-store')
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
        const host = '127.0.0.1:' + req.socket.localPort
        if (
          !pending ||
          req.socket.remoteAddress !== '127.0.0.1' ||
          req.headers.host !== host ||
          req.headers.origin !== 'http://' + host ||
          req.headers['sec-fetch-site'] !== 'same-origin' ||
          req.headers['x-echoverse-ticket'] !== ticket ||
          req.method !== 'POST'
        ) {
          res.writeHead(404).end()
          return
        }
        if (req.url === '/received') {
          pending = false
          console.info('Echoverse received confirmation that local import is saved.')
          res.writeHead(204).end()
          return
        }
        if (req.url !== '/file') {
          res.writeHead(404).end()
          return
        }
        res.setHeader('Content-Type', 'application/octet-stream')
        res.setHeader('Content-Length', info.size)
        res.setHeader('X-Echoverse-Name', encodeURIComponent(basename(file)))
        if (process.env.ECHOVERSE_LOCAL_TITLE)
          res.setHeader('X-Echoverse-Title', encodeURIComponent(process.env.ECHOVERSE_LOCAL_TITLE))
        if (process.env.ECHOVERSE_LOCAL_ARTIST)
          res.setHeader('X-Echoverse-Artist', encodeURIComponent(process.env.ECHOVERSE_LOCAL_ARTIST))
        const input = createReadStream(file)
        input.on('error', () => res.destroy())
        input.pipe(res)
      })
    },
  }
}
