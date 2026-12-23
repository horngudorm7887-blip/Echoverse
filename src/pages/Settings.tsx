import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronRight } from 'lucide-react'
import { useApp, preferences, attempt, rename, notify, open, logout } from '@/store'
import { pause } from '@/player'
import { cloud } from '@/lib/cloud'
import { size } from '@/lib/model'
import { Button } from '@/components/ui/button'
export default function Settings() {
  const { name, prefs, tracks } = useApp((s) => s.lib)
  const { email, downloads } = useApp()
  const [value, set] = useState(name)
  const [disk, usage] = useState('')
  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((s) => usage(size(s.usage || 0) + ' of ' + size(s.quota || 0) + ' browser storage used'))
      .catch(() => {})
  }, [downloads])
  return (
    <div className="settings">
      <h1>Settings</h1>
      <section>
        <h2>Profile</h2>
        <p>
          {cloud
            ? email
            : 'Public releases are available to everyone. Your imports, playlists and settings stay in this browser.'}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            attempt(rename(value.trim()).then(() => notify('Profile saved')))
          }}
          className="flex gap-3"
        >
          <input
            placeholder="Display name"
            aria-label="Display name"
            value={value}
            maxLength={64}
            onChange={(e) => set(e.target.value)}
          />
          <Button disabled={!value.trim()}>Save</Button>
        </form>
      </section>
      <section>
        <h2>Appearance</h2>
        <label className="choice">
          Light theme
          <input
            type="checkbox"
            checked={prefs.theme === 'light'}
            onChange={(e) => preferences({ theme: e.target.checked ? 'light' : 'dark' })}
          />
        </label>
        <div className="choice">
          Accent color
          <div className="swatches">
            {['#bdfa63', '#8bd6ff', '#ffb79c', '#cbb4ff', 'auto'].map((ac) => (
              <button
                key={ac}
                aria-label={ac === 'auto' ? 'Match artwork' : 'Use ' + ac}
                title={ac === 'auto' ? 'Match artwork' : ac}
                onClick={() => preferences({ accent: ac })}
                style={{
                  background: ac === 'auto' ? 'linear-gradient(45deg,#8aeaff,#ffacda,#bdfa63)' : ac,
                }}
              >
                {prefs.accent === ac && <Check size={16} />}
              </button>
            ))}
          </div>
        </div>
        <label className="choice">
          Match album artwork
          <input
            type="checkbox"
            checked={prefs.accent === 'auto'}
            onChange={(e) => preferences({ accent: e.target.checked ? 'auto' : '#cbb4ff' })}
          />
        </label>
      </section>
      <section>
        <h2>Playback</h2>
        <label className="choice">
          Play next track automatically
          <input
            type="checkbox"
            checked={prefs.autoplay}
            onChange={(e) => preferences({ autoplay: e.target.checked })}
          />
        </label>
        <label className="choice">
          Remember position on launch
          <input
            type="checkbox"
            checked={prefs.resume}
            onChange={(e) => preferences({ resume: e.target.checked })}
          />
        </label>
      </section>
      <section>
        <h2>Storage</h2>
        <p>
          {tracks.length} imported tracks · {size(tracks.reduce((a, t) => a + t.bytes, 0))} of audio
          <br />
          {disk}
        </p>
        <Link className="choice" to="/downloads">
          On this device · {downloads.length} {downloads.length === 1 ? 'track' : 'tracks'}
          <ChevronRight />
        </Link>
        {cloud && (
          <button
            className="choice"
            disabled={!downloads.length}
            onClick={() => open({ kind: 'clear' })}
          >
            Clear downloads
          </button>
        )}
      </section>
      <section>
        <h2>Echoverse</h2>
        <button className="choice" onClick={() => open({ kind: 'install' })}>
          Install app
          <ChevronRight />
        </button>
        <button className="choice" onClick={() => open({ kind: 'shortcuts' })}>
          Keyboard shortcuts
          <ChevronRight />
        </button>
        {cloud && (
          <button
            className="choice danger"
            onClick={() => {
              pause()
              attempt(logout())
            }}
          >
            Sign out and clear private data
          </button>
        )}
      </section>
    </div>
  )
}
