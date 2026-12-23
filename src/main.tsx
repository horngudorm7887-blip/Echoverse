import { createRoot } from 'react-dom/client'
import { HashRouter, NavLink, Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { motion, MotionConfig } from 'motion/react'
import {
  House,
  LibraryBig,
  Heart,
  ChartNoAxesColumn,
  Settings,
  Plus,
  FolderPlus,
  Search,
  X,
  ListMusic,
  ArrowDownToLine,
  WifiOff,
  Menu,
  ChevronDown,
} from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { boot, useApp, open, update, attempt, logout, message, preferences } from './store'
import { db } from './lib/cloud'
import { asset, byIds } from './lib/model'
import { toggle, step, seek, usePlayer } from './player'
import Player from './components/Player'
import { Icon, Cover, useArt } from './components/Music'
import { Button } from './components/ui/button'
import Home from './pages/Home'
import '@fontsource-variable/inter'
import './styles.css'
import './views.css'

const Library = lazy(() => import('./pages/Library'))
const SettingsPage = lazy(() => import('./pages/Settings'))
const Stats = lazy(() => import('./pages/Stats'))
const Modals = lazy(() => import('./components/Modals'))
const Receive = lazy(() => import('./components/Receive'))
const nav = [
  ['/', 'Home', House],
  ['/library', 'Library', LibraryBig],
  ['/favorites', 'Favorites', Heart],
  ['/downloads', 'Downloads', ArrowDownToLine],
  ['/stats', 'Statistics', ChartNoAxesColumn],
] as const
function Brand() {
  return (
    <Link to="/" className="brand">
      <img src={asset('mark.svg')} alt="" />
      Echoverse
    </Link>
  )
}
function Sidebar({ close }: { close: () => void }) {
  const { lists, tracks } = useApp((s) => s.lib)
  return (
    <aside
      onClick={(e) => {
        if ((e.target as Element).closest('a,button')) close()
      }}
    >
      <div className="side-top">
        <Brand />
        <Icon className="mobile" label="Close navigation" onClick={close}>
          <X />
        </Icon>
      </div>
      <nav>
        {nav.map(([url, label, Icon]) => (
          <NavLink key={url} to={url}>
            <Icon />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-divider" />
      <div className="playlist-label">
        <Link to="/playlists">Playlists</Link>
        <Icon label="New playlist" onClick={() => open({ kind: 'new' })}>
          <Plus />
        </Icon>
      </div>
      <nav className="playlists">
        {lists.map((l) => (
          <NavLink key={l.id} to={'/playlist/' + l.id}>
            <Cover path={l.cover || byIds(tracks, l.ids)[0]?.cover || ''} />
            <span className="truncate">{l.name}</span>
          </NavLink>
        ))}
        {!lists.length && (
          <button className="create-list" onClick={() => open({ kind: 'new' })}>
            <ListMusic />
            Create playlist
          </button>
        )}
      </nav>
      <nav className="side-bottom">
        <NavLink to="/settings">
          <Settings />
          Settings
        </NavLink>
      </nav>
    </aside>
  )
}
function Header({ show }: { show: () => void }) {
  const online = useApp((s) => s.online),
    name = useApp((s) => s.lib.name)
  const { pathname, search } = useLocation(),
    navigate = useNavigate()
  const query = new URLSearchParams(search).get('q') || ''
  const field = useRef<HTMLInputElement>(null)
  const [searching, setSearching] = useState(false)
  function showSearch() {
    setSearching(true)
    requestAnimationFrame(() => field.current?.focus())
  }
  const back = useRef('/')
  const set = (value: string) => {
    if (pathname !== '/search') back.current = pathname + search
    navigate(value ? '/search?q=' + encodeURIComponent(value) : back.current, {
      replace: pathname === '/search',
    })
  }
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (e.altKey || e.metaKey || e.ctrlKey || document.querySelector('[role=dialog],[role=menu]'))
        return
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable]'))
        return
      if (e.key === '/' || e.key === ' ' || e.key.startsWith('Arrow')) {
        if (e.key === ' ' && e.target instanceof HTMLButtonElement) return
        e.preventDefault()
        if (e.key === '/') showSearch()
        if (e.key === ' ') toggle()
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          const direction = e.key === 'ArrowRight' ? 1 : -1
          if (e.shiftKey) step(direction)
          else seek(usePlayer.getState().time + direction * 10)
        }
        if (['ArrowUp', 'ArrowDown'].includes(e.key))
          preferences({
            volume: Math.min(
              1,
              Math.max(0, useApp.getState().lib.prefs.volume + (e.key === 'ArrowUp' ? 0.05 : -0.05)),
            ),
          })
      }
      if (e.key === '?') open({ kind: 'shortcuts' })
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [])
  return (
    <header className={searching || query ? 'search-open' : ''}>
      <Icon className="mobile" label="Open navigation" onClick={show}>
        <Menu />
      </Icon>
      <Brand />
      <Icon className="find" label="Open search" onClick={showSearch}>
        <Search />
      </Icon>
      <label className="search">
        <Search size={19} />
        <input
          aria-label="Search music"
          ref={field}
          placeholder="Search songs, artists, albums"
          value={query}
          onChange={(e) => set(e.target.value)}
          onBlur={() => setSearching(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              set('')
              field.current?.blur()
            }
          }}
        />
        {query ? (
          <Icon label="Clear search" onClick={() => set('')}>
            <X />
          </Icon>
        ) : (
          <kbd>/</kbd>
        )}
      </label>
      <div className="flex-1" />
      {!online && <WifiOff aria-label="Offline" size={19} />}
      <Button
        variant="outline"
        aria-label="Upload music"
        className="upload"
        onClick={() => open({ kind: 'upload' })}
      >
        <FolderPlus size={18} />
        <span>Upload music</span>
      </Button>
      <Link to="/settings" className="profile" aria-label="Profile settings">
        <span>{name.slice(0, 1).toUpperCase()}</span>
        <ChevronDown size={15} />
      </Link>
    </header>
  )
}
function Loading() {
  return (
    <div className="skeleton">
      <div />
      <div />
      <div />
    </div>
  )
}
function Account() {
  const { status, error } = useApp()
  const [notice, set] = useState(''),
    [busy, wait] = useState(false)
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    wait(true)
    set('')
    try {
      const { error } = await db.auth.signInWithPassword({
        email: String(fields.get('email')).trim(),
        password: String(fields.get('password')),
      })
      if (error) set(error.message)
    } catch (e) {
      set(message(e))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="account">
      <form className="form" onSubmit={login}>
        <Brand />
        {status === 'error' ? (
          <>
            <p role="alert">{error}</p>
            <Button type="button" onClick={() => location.reload()}>
              Retry
            </Button>
            {db && (
              <Button type="button" variant="outline" onClick={() => attempt(logout())}>
                Sign out
              </Button>
            )}
          </>
        ) : (
          <>
            <h2>Sign in to your library</h2>
            <label>
              Email
              <input type="email" name="email" autoComplete="email" required />
            </label>
            <label>
              Password
              <input type="password" name="password" autoComplete="current-password" required />
            </label>
            {notice && <span role="alert">{notice}</span>}
            <Button disabled={busy}>Sign in</Button>
          </>
        )}
      </form>
    </div>
  )
}
function Theme() {
  const prefs = useApp((s) => s.lib.prefs)
  const path = useApp((s) => s.lib.tracks.find((t) => t.id === s.lib.play.current)?.cover || '')
  const src = useArt(prefs.accent === 'auto' ? path : '')
  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = prefs.theme
    root.style.setProperty('--accent', prefs.accent === 'auto' ? '#cbb4ff' : prefs.accent)
    if (src && prefs.accent === 'auto') {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.height = canvas.width = 16
        const c = canvas.getContext('2d')!
        c.drawImage(img, 0, 0, 16, 16)
        const pixels = c.getImageData(0, 0, 16, 16).data
        let best = 25
        for (let i = 0; i < pixels.length; i += 4) {
          const rgb = Array.from(pixels.slice(i, i + 3)),
            score = Math.max(...rgb) - Math.min(...rgb)
          if (score > best) {
            best = score
            root.style.setProperty(
              '--accent',
              'rgb(' + rgb.map((v) => Math.round(115 + v * 0.55)).join(',') + ')',
            )
          }
        }
      }
      img.src = src
      return () => {
        img.onload = null
      }
    }
  }, [prefs.theme, prefs.accent, src])
  return null
}
function App() {
  const status = useApp((s) => s.status),
    notice = useApp((s) => s.notice),
    modal = useApp((s) => s.modal)
  const [side, setSide] = useState(false)
  const { pathname } = useLocation()
  const {
    needRefresh: [refresh, dismiss],
    updateServiceWorker,
  } = useRegisterSW()
  useEffect(() => {
    window.scrollTo(0, 0)
    setSide(false)
  }, [pathname])
  useEffect(() => {
    const drag = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      if (e.type === 'drop' && status === 'ready' && !useApp.getState().modal) {
        const files = Array.from(e.dataTransfer.files)
        if (files.length) open({ kind: 'upload', files })
      }
    }
    window.addEventListener('dragover', drag)
    window.addEventListener('drop', drag)
    return () => {
      window.removeEventListener('dragover', drag)
      window.removeEventListener('drop', drag)
    }
  }, [status])
  if (status === 'loading') return <Loading />
  if (status !== 'ready') return <Account />
  return (
    <div className={side ? 'app side-open' : 'app'}>
      <Theme />
      {side && (
        <button className="shade" aria-label="Dismiss navigation" onClick={() => setSide(false)} />
      )}
      <Sidebar close={() => setSide(false)} />
      <main>
        <Header show={() => setSide(true)} />
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
        >
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/receive" element={<Receive />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/stats" element={<Stats />} />
              <Route path="/playlist/:id" element={<Library />} />
              <Route path="*" element={<Library />} />
            </Routes>
          </Suspense>
        </motion.div>
      </main>
      <Player />
      <nav className="mobile-tabs">
        {[nav[0], nav[1], ['/playlists', 'Playlists', ListMusic] as const, nav[2]].map(
          ([url, label, I]) => (
            <NavLink key={label} to={url}>
              <I />
              {label}
            </NavLink>
          ),
        )}
      </nav>
      {modal && (
        <Suspense fallback={null}>
          <Modals key={modal.kind + modal.id} />
        </Suspense>
      )}
      {notice ? (
        <button role="status" className="toast" onClick={() => update({ notice: '' })}>
          {notice}
        </button>
      ) : (
        refresh && (
          <div className="toast">
            Update ready{' '}
            <button className="on" onClick={() => updateServiceWorker(true)}>
              Reload
            </button>
            <Icon label="Later" onClick={() => dismiss(false)}>
              <X />
            </Icon>
          </div>
        )
      )}
    </div>
  )
}
void boot()
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <HashRouter>
      <App />
    </HashRouter>
  </MotionConfig>,
)
