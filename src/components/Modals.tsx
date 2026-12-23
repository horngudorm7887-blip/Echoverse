import { useState, useRef, useEffect, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useNavigate } from 'react-router-dom'
import { Plus, UploadCloud, X } from 'lucide-react'
import { Button } from './ui/button'
import { Icon, AddToList } from './Music'
import {
  useApp,
  open,
  message,
  changeArt,
  deleteTrack,
  deleteList,
  clearDownloads,
  notify,
} from '@/store'
import { uuid } from '@/lib/model'
import { cloud } from '@/lib/cloud'
import { importSong, prepareCover } from '@/lib/import'
const titles = {
  upload: 'Upload music',
  new: 'New playlist',
  editList: 'Edit playlist',
  deleteList: 'Delete playlist?',
  edit: 'Edit track',
  delete: 'Delete track?',
  add: 'Add to playlist',
  clear: 'Remove downloads?',
  install: 'Install Echoverse',
  shortcuts: 'Keyboard shortcuts',
}
export default function Modals() {
  const modal = useApp((s) => s.modal)!
  const { kind, id, track } = modal
  const { lists, tracks } = useApp((s) => s.lib)
  const t = tracks.find((t) => t.id === id),
    list = lists.find((l) => l.id === id)
  const [error, setError] = useState(''),
    [busy, wait] = useState(false)
  const [files, setFiles] = useState<{ name: string; status: string }[]>([])
  const picker = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const destructive = ['clear', 'delete', 'deleteList'].includes(kind)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    wait(true)
    setError('')
    const form = new FormData(e.currentTarget)
    const field = (k: string) => String(form.get(k) || '').trim()
    try {
      const file = form.get('cover') as File | null
      const art = file?.size ? await prepareCover(file) : undefined
      if (kind === 'edit' && t) {
        if (!field('title')) throw Error('Enter a track title.')
        await changeArt(
          {
            ...t,
            title: field('title'),
            artist: field('artist') || 'Unknown artist',
            album: field('album') || 'Unknown album',
            genre: field('genre') || 'Other',
            lyrics: field('lyrics'),
          },
          art,
        )
      } else if (kind === 'new' || kind === 'editList') {
        if (!field('name')) throw Error('Enter a playlist name.')
        const data = list || { id: uuid(), ids: track ? [track] : [], cover: '' }
        await changeArt({ ...data, name: field('name') }, art)
        navigate('/playlist/' + data.id)
      } else if (kind === 'delete' && t) await deleteTrack(t)
      else if (kind === 'deleteList' && list) {
        await deleteList(list)
        navigate('/playlists')
      } else if (kind === 'clear') await clearDownloads()
      open()
      notify(destructive ? 'Removed' : 'Saved')
    } catch (err) {
      setError(message(err))
    } finally {
      wait(false)
    }
  }
  async function upload(input: File[] | FileList | null) {
    if (!input?.length || busy) return
    const batch = Array.from(input)
    setFiles(batch.map((f) => ({ name: f.name, status: 'Waiting' })))
    wait(true)
    for (const [i, file] of batch.entries()) {
      const line = (status: string) =>
        setFiles((all) => all.map((el, j) => (i === j ? { ...el, status } : el)))
      line('Reading tags…')
      try {
        await importSong(file, (p) => line(p + '%'))
        line('Added')
      } catch (e) {
        line(message(e))
      }
    }
    wait(false)
    if (picker.current) picker.current.value = ''
  }
  const startBatch = useRef(upload)
  useEffect(() => {
    if (modal.files) void startBatch.current(modal.files)
  }, [modal.files])
  return (
    <Dialog.Root
      open
      onOpenChange={(val) => {
        if (!val && !busy) open()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="shade modal-bg" />
        <Dialog.Content aria-describedby={undefined} className="modal">
          <div className="heading">
            <Dialog.Title>{titles[kind]}</Dialog.Title>
            <Icon disabled={busy} label="Close" onClick={() => open()}>
              <X />
            </Icon>
          </div>
          {kind === 'upload' ? (
            <>
              <button
                className="drop"
                disabled={busy}
                onClick={() => picker.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  void upload(e.dataTransfer.files)
                }}
              >
                <UploadCloud size={38} />
                <strong>Drop music here or browse files</strong>
                <p>MP3, M4A, AAC, WAV and FLAC · Up to 95 MB each</p>
              </button>
              <input
                hidden
                ref={picker}
                type="file"
                multiple
                accept=".mp3,.m4a,.aac,.wav,.flac"
                onChange={(e) => void upload(e.target.files)}
              />
              <p className="my-4">
                {cloud
                  ? 'Music is saved in your private cloud library.'
                  : 'Only you can see these imports in this browser. Adding a file here won’t publish it to Echoverse.'}
              </p>
              <div aria-live="polite">
                {files.map((f, i) => (
                  <div className="choice" key={i}>
                    <span className="truncate">{f.name}</span>
                    <span>{f.status}</span>
                  </div>
                ))}
              </div>
              {!!files.length && (
                <Button className="mt-4" disabled={busy} onClick={() => open()}>
                  Done
                </Button>
              )}
            </>
          ) : kind === 'add' ? (
            <>
              <button className="choice on" onClick={() => open({ kind: 'new', track })}>
                New playlist
                <Plus />
              </button>
              {lists.map((l) => (
                <AddToList key={l.id} l={l} id={track!} />
              ))}
            </>
          ) : kind === 'install' ? (
            <p>
              On iPhone or iPad, open Echoverse in Safari. Tap Share, then Add to Home Screen and Add. On
              Android, open the Chrome menu and choose Install app or Add to Home screen. Use HTTPS for
              installation. Tap Play before locking your screen. Your device can interrupt or suspend
              background audio.
            </p>
          ) : kind === 'shortcuts' ? (
            <>
              {[
                ['Play / pause', 'Space'],
                ['Seek 10 seconds', '← / →'],
                ['Previous / next', 'Shift + ← / →'],
                ['Volume', '↑ / ↓'],
                ['Search', '/'],
                ['Shortcuts', '?'],
              ].map(([a, b]) => (
                <div key={a} className="choice">
                  {a}
                  <kbd>{b}</kbd>
                </div>
              ))}
            </>
          ) : (
            <form className="form" onSubmit={submit}>
              {destructive ? (
                <p>
                  {kind === 'delete'
                    ? 'Permanently remove “' +
                      t?.title +
                      '”, its audio, artwork, history and playlist entries?'
                    : kind === 'deleteList'
                      ? 'Remove “' + list?.name + '”? Songs will remain in your library.'
                      : 'Remove offline music from this device? Cloud files are kept.'}
                </p>
              ) : (
                <>
                  {t ? (
                    <>
                      {!cloud && <p>Edits are saved in this browser only.</p>}
                      {(['title', 'artist', 'album', 'genre'] as const).map((k) => (
                        <label key={k} className="capitalize">
                          {k}
                          <input name={k} maxLength={240} defaultValue={t[k]} required={k === 'title'} />
                        </label>
                      ))}
                      <label>
                        Lyrics · LRC or plain text
                        <textarea
                          name="lyrics"
                          maxLength={80000}
                          defaultValue={t.lyrics}
                          placeholder="[00:12.00] First line"
                          rows={4}
                        />
                      </label>
                    </>
                  ) : (
                    <label>
                      Playlist name
                      <input name="name" maxLength={120} required defaultValue={list?.name} />
                    </label>
                  )}
                  <label>
                    Cover artwork
                    <input type="file" accept="image/png,image/jpeg,image/webp" name="cover" />
                  </label>
                </>
              )}
              {error && (
                <span className="danger" role="alert">
                  {error}
                </span>
              )}
              <div className="flex gap-3 justify-end">
                <Button type="button" disabled={busy} variant="outline" onClick={() => open()}>
                  Cancel
                </Button>
                <Button disabled={busy} variant={destructive ? 'destructive' : 'default'}>
                  {destructive ? 'Remove' : kind === 'new' ? 'Create playlist' : 'Save changes'}
                </Button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
