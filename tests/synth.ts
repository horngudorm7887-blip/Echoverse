// Generate WAV fixtures for browser and storage tests without shipping audio in Echoverse.
export function compose(seed: number, seconds: number) {
  const rate = 22050
  const count = seconds * rate
  const buffer = new ArrayBuffer(44 + count * 2)
  const header = new DataView(buffer)
  function tag(pos: number, s: string) {
    for (const ch of s) header.setUint8(pos++, ch.charCodeAt(0))
  }
  tag(0, 'RIFF')
  tag(8, 'WAVEfmt ')
  tag(36, 'data')
  for (const [offset, value] of [
    [4, 36 + count * 2],
    [16, 16],
    [24, rate],
    [28, rate * 2],
    [40, count * 2],
  ])
    header.setUint32(offset, value, true)
  for (const [offset, value] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    header.setUint16(offset, value, true)
  const out = new Int16Array(buffer, 44)
  const beat = Math.round((rate * 60) / [84, 108, 92, 120, 104, 78, 88, 76, 100, 115][seed])
  const root = [48, 45, 53, 50, 55, 46, 51, 43, 48, 47][seed]
  const chords = [
    [0, 4, 7, 11],
    [-3, 0, 4, 7],
    [-5, -1, 2, 5],
    [-7, -3, 0, 4],
  ]
  const sequence = [0, 1, 3, 2, 1, 3, 0, 2]
  const motif = [4, 2, 3, 1, 2, 0, 1, 3, 2, 1, 4, 3, 1, 3, 2, 0]
  const phrase = new Float32Array(beat * 32)
  const tau = Math.PI * 2
  function note(at: number, midi: number, len: number, vol: number, soft = false) {
    const hz = 440 * 2 ** ((midi - 69) / 12)
    const step = (tau * hz) / rate
    const n = Math.floor(len * beat)
    for (let i = 0; i < n; i++) {
      const t = i / n,
        x = i * step
      const env = Math.min(1, t * (soft ? 7 : 180)) * (1 - t) ** (soft ? 1.1 : 3)
      phrase[(Math.floor(at * beat) + i) % phrase.length] +=
        vol * env * (Math.sin(x) + 0.24 * Math.sin(x * 2.002) + 0.13 * Math.sin(x * 1.005))
    }
  }
  for (let bar = 0; bar < 8; bar++) {
    const chord = chords[sequence[(seed + bar) % 8]]
    chord.forEach((n) => note(bar * 4, root + n, 6, 0.066, true))
    note(bar * 4, root + chord[0] - 12, 4, 0.19)
    for (let j = 0; j < 8; j++) {
      const k = motif[(bar * 3 + j + seed) % 16]
      if (k !== 4 && (j % 2 === 0 || bar % 3 === 1))
        note(bar * 4 + j * 0.5, root + 12 + chord[k], 2.6, 0.14)
    }
  }
  for (let b = 0; b < 32; b++) {
    for (let i = 0; i < beat; i++) {
      const t = i / rate
      if (b % 2 === 0)
        phrase[b * beat + i] +=
          0.22 * Math.sin(tau * (49 * t - 2 * Math.exp(-36 * t))) * Math.exp(-14 * t)
      if (b % 4 === 2) phrase[b * beat + i] += (Math.random() - 0.5) * 0.11 * Math.exp(-18 * t)
      if (i > beat * 0.5)
        phrase[b * beat + i] += (Math.random() - 0.5) * 0.065 * Math.exp((-90 * (i - beat * 0.5)) / rate)
    }
  }
  for (let i = 0; i < count; i++)
    out[i] =
      Math.tanh(phrase[i % phrase.length] * 1.5) *
      26000 *
      Math.min(1, i / rate, (count - i) / (3 * rate))
  return new Blob([buffer], { type: 'audio/wav' })
}
