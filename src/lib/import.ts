import { parseBlob } from 'music-metadata'
import { uuid, type Track } from './model'
import { put, remove } from './storage'
import { changeArt, library, message, refreshFiles } from '../store'
const types: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  flac: 'audio/flac',
  aac: 'audio/aac',
}
export async function prepareCover(blob: Blob) {
  if (blob.size > 12000000 || !/^image\/(jpeg|png|webp)$/.test(blob.type))
    throw Error('Use a JPEG, PNG or WebP under 12 MB.')
  const image = new Image()
  const src = URL.createObjectURL(blob)
  try {
    image.src = src
    await image.decode()
    const width = Math.min(image.naturalWidth, image.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = Math.min(960, width)
    canvas
      .getContext('2d')!
      .drawImage(
        image,
        (image.naturalWidth - width) / 2,
        (image.naturalHeight - width) / 2,
        width,
        width,
        0,
        0,
        canvas.width,
        canvas.height,
      )
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Cannot read artwork'))), 'image/jpeg', 0.89),
    )
  } finally {
    URL.revokeObjectURL(src)
  }
}
export async function importSong(
  file: File,
  progress: (pct: number) => void,
  labels?: { title: string; artist: string },
) {
  const type = types[file.name.split('.').pop()!.toLowerCase()]
  if (!type) throw Error('Unsupported extension')
  if (!file.size || file.size > 95000000) throw Error('Choose a nonempty file under 95 MB')
  const blob = file.slice(0, file.size, type)
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())),
    (n) => n.toString(16).padStart(2, '0'),
  ).join('')
  if (library().tracks.some((t) => t.hash === hash)) throw Error('Duplicate file')
  const { format, common } = await parseBlob(blob, { duration: true })
  if (!format.duration || !Number.isFinite(format.duration)) throw Error('Could not read audio duration')
  const id = uuid(),
    audio = id + '/audio'
  const song: Track = {
    id,
    hash,
    audio,
    bytes: file.size,
    duration: format.duration,
    title: labels?.title.trim() || common.title?.trim() || file.name.replace(/\.[^.]+$/, ''),
    artist: labels?.artist.trim() || common.artist?.trim() || 'Unknown artist',
    album: common.album?.trim() || 'Unknown album',
    genre: common.genre?.[0]?.trim() || 'Other',
    lyrics: common.lyrics?.[0]?.text || '',
    added: Date.now(),
    cover: '',
  }
  const embedded = common.picture?.[0]
  let cover: Blob | undefined
  if (embedded)
    try {
      cover = await prepareCover(new Blob([new Uint8Array(embedded.data)], { type: embedded.format }))
    } catch {
      /* An unreadable embedded thumbnail should not block a valid song. */
    }
  progress(5)
  await put(audio, blob, (n) => progress(5 + Math.round(n * 0.9)))
  try {
    await changeArt(song, cover)
  } catch (e) {
    await remove(audio)
    throw Error(message(e))
  }
  await refreshFiles()
  progress(100)
}
