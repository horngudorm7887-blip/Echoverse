import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cloud } from '@/lib/cloud'
import { importSong } from '@/lib/import'
import { persist } from '@/lib/storage'
import { library, notify, message } from '@/store'
import { Button } from './ui/button'

async function receive(ticket: string) {
  if (cloud || location.hostname !== '127.0.0.1' || !/^[a-f0-9]{48}$/.test(ticket))
    throw Error('Open this link in the local Echoverse preview.')
  const request = (part: string) =>
    fetch('/__echoverse/inbox/' + part, {
      method: 'POST',
      headers: { 'X-Echoverse-Ticket': ticket },
      cache: 'no-store',
      redirect: 'error',
      mode: 'same-origin',
    })
  const res = await request('file')
  const filename = res.headers.get('X-Echoverse-Name')
  if (!res.ok || !filename)
    throw Error(
      'This local import link is no longer active. Check your library or upload the file directly.',
    )
  const file = new File([await res.blob()], decodeURIComponent(filename))
  const title = decodeURIComponent(res.headers.get('X-Echoverse-Title') || '')
  const artist = decodeURIComponent(res.headers.get('X-Echoverse-Artist') || '')
  try {
    await importSong(file, () => {}, { title, artist })
  } catch (e) {
    if (message(e) !== 'Duplicate file') throw e
  }
  await persist(library())
  await request('received')
}
export default function Receive() {
  const [error, setError] = useState('')
  const nav = useNavigate()
  const once = useRef<Promise<void> | null>(null)
  useEffect(() => {
    const ticket = new URLSearchParams(location.hash.split('?')[1]).get('ticket') || ''
    once.current ??= receive(ticket)
    let live = true
    once.current
      .then(() => {
        if (live) {
          nav('/', { replace: true })
          notify('Track saved to this browser')
        }
      })
      .catch((e) => {
        if (live) setError(message(e))
      })
    return () => {
      live = false
    }
  }, [nav])
  return (
    <div className="welcome" role="status">
      {error ? (
        <>
          <p>{error}</p>
          <Button onClick={() => nav('/', { replace: true })}>Open library</Button>
        </>
      ) : (
        <h2>Adding your track…</h2>
      )}
    </div>
  )
}
