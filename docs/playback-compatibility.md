# Playback compatibility report

Test date was 22 December 2026 on Windows. The tests used isolated browser profiles, generated audio and a loopback server. No private music, hosted Supabase project, live R2 bucket or public website was used.

## Results

| Target | Observed result | Outstanding |
| --- | --- | --- |
| Chrome 159.0.8154.110 on Windows | 6 local-mode production checks passed. The separate simulated cloud test passed. | Real OS media keys, lock and hidden-tab suspension |
| Edge 159.0.4402.72 on Windows | 6 local-mode production checks passed | Real OS media keys, lock and hidden-tab suspension |
| iOS Safari | Untested. No iOS device was available. | Run the device procedure in Safari |
| Installed iOS PWA | Untested. No iOS device was available. | Install, launch separately and repeat |
| Android Chrome | Untested. No Android device or SDK emulator was available. | Run the device procedure in Chrome |
| Installed Android PWA | Untested. No Android device or SDK emulator was available. | Install, launch separately and repeat |

Desktop Chrome and Edge used Playwright in headless mode. Both passed the same six checks in [player.spec.ts](../e2e/player.spec.ts) and [library.spec.ts](../e2e/library.spec.ts).

1. Playback advanced across route changes. Media Session title, pause, seek, skip, shuffle, repeat, saved position and a paused reload were checked.
2. Search, favorites and creating, populating, renaming and deleting a playlist worked.
3. Generated WAV import, exact-duplicate detection, timed lyrics, automatic advancement after the WAV ended and deletion worked.
4. At a 390 × 844 CSS-pixel viewport, the service worker restored the app offline. The expanded player, playback and queue worked.
5. Starting with an empty library, a dropped WAV persisted through a disconnected reload and played from IndexedDB.
6. Dragging a playlist song changed its stored order. Playlist shuffle, light theme, artwork matching controls and a statistics range were exercised.

Test-only audio and playlist fixtures are loaded into isolated test profiles. The app itself starts empty.

The desktop page was also inspected at 1280 × 800 and 1440 × 960. A viewport check on desktop does not exercise a mobile operating system.

### Background observation

A separate local development run moved another headless tab to the front. Both playback clocks advanced by about 5.3 seconds over a 5.2-second observation. A second run requested minimized windows with focus emulation and Playwright background-throttling overrides disabled. Chromium reported the window state as minimized. The Chrome clock moved from 78.74 to 83.81 seconds and Edge from 78.87 to 83.91 seconds. Both continued reporting a visible document. This does **not** establish playback during genuine background suspension, audible output, OS screen lock or headset behavior.

### Cloud and storage verification

- [Simulated cloud browser test](../e2e/offline.cloud.ts) used the real frontend and Supabase JS client with intercepted requests to reserved .invalid domains. A rejected first stream was renewed. Streaming left Downloads empty, explicit Download enabled offline replay, and logout cleared account records in IndexedDB. This does not test hosted Auth or network latency.
- Eleven Vitest tests passed. Two cover removal of legacy demo data while retaining imported music, favorites, history, lyrics, queue state and playlist edits. The database test used PGlite with a minimal Auth schema to exercise the migration, RLS, cross-owner foreign keys, denied self-registration, atomic playlist writes and cascades. The storage test used workerd, simulated Auth responses and local R2 emulation for streaming PUT, signed range GET, HEAD and DELETE. Other tests exercised URL expiry, denied access, file signatures, range parsing, queue boundaries, lyrics, synthesis and reordering.
- ESLint, strict TypeScript, production Vite builds at `/` and `/Echoverse/`, service worker generation and a Wrangler dry run passed. Chrome on the hosted site was tested with a generated WAV, an offline reload and local playback. Physical device and hosted cloud sync tests are still pending.

## Why background audio can stop

[The player](../src/player.ts) owns a single HTMLAudioElement outside the route tree. It provides Media Session metadata and supported play, pause, stop, seek, previous and next handlers. It requests the playback audio-session type where available. The service worker caches the app shell and does not play music. Closing or force-quitting the app can terminate playback.

[Media Session](https://developer.mozilla.org/en-US/docs/Web/API/Media_Session_API) exposes actions through the browser and operating system. The OS decides which controls and artwork appear. Calls, competing media, battery restrictions, memory pressure, device volume policy and network changes may interrupt the session. JavaScript suspension can delay the ended callback or renewal of a temporary URL. Background audio is best effort. Mobile volume may follow hardware controls.

On launch the app restores state without autoplay. If a browser [rejects playback](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play), press Play again. If a stream fails, the player tries to renew it twice, preserving position, and listens for connectivity to return. An expired sign-in can require logging back in. A download can reduce network dependence. A valid cached account session and retained browser data are still required.

## Independent device test procedure

Record the OS build, browser version, browser or standalone mode, battery restrictions, output device and network for each row above. Use a trusted HTTPS deployment and two short tracks followed by a longer track.

1. Start from a cold launch. Confirm the restored position is paused. Tap Play, change pages, seek, then verify audio and position remain continuous.
2. Lock the screen for at least two minutes across a track boundary. Record any gaps and whether title, artist, album cover, seek, previous, next, pause and resume appear and work. Try headset commands.
3. Repeat with the screen on while another app is foregrounded. Test interruption and recovery during an incoming call or competing audio. Test repeat-one, repeat-all, shuffle and auto-next disabled.
4. Test an online song, a manually downloaded song and an undownloaded song in airplane mode. Restore the connection. Pause an online stream for more than 15 minutes, then seek past the buffered region to exercise URL renewal.
5. Relaunch, check queue and position, delete a download, and sign out online. Check that private music is unavailable after sign-out. Repeat independently in the installed app, including a fresh sign-in if storage is separate.
6. Test representative MP3, M4A, AAC, WAV and FLAC encodings from your own collection. Only generated PCM WAV audio was used for these automated playback checks.
