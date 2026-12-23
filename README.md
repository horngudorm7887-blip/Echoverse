# Echoverse

[Open Echoverse](https://music.alwx.tech/) to stream the featured release. **Save offline** keeps a local copy on this device. **Upload music** adds personal tracks to the current browser.

A personal music player built with React, Vite, strict TypeScript, Tailwind CSS, a shadcn/ui button and Radix primitives, Lucide, Motion and Zustand. The production frontend is static. Supabase handles accounts and PostgreSQL, and a Cloudflare Worker guards a private R2 bucket. No always-on Node.js service is required.

## Listen locally

Use Node.js 24 and pnpm 11.25.0. From the directory containing package.json, run

```sh
pnpm install --frozen-lockfile
pnpm dev --host 127.0.0.1 --port 5173
```

Open [Echoverse locally](http://127.0.0.1:5173/). Use the same host, port and browser profile on later visits. Each browser origin has separate storage.

With the three cloud variables empty, Echoverse stores imports and metadata in this browser's IndexedDB. Local mode has no sign-in gate. Use it only in a trusted browser profile and keep originals backed up. Clearing site data or browser storage eviction can erase the library.

The browser library includes the public release listed in `src/lib/catalog.ts`. Its MP3 and artwork are public files, accessible without an account. An existing copy of the same recording takes precedence. Echoverse removes legacy examples on startup, keeping imports, personal playlists and listening history. Private cloud libraries remain separate.

## Using the app

- Drop audio onto the app or choose **Upload music**. A batch runs sequentially. Each file is checked for an exact content duplicate and parsed for tags and embedded artwork. The supported inputs are MP3, M4A, AAC, WAV and FLAC up to 95,000,000 bytes each. Browser decoding support varies. There is no transcoder or DRM support.
- Search any title, artist, album or genre. **Library** has group, sort, genre and view controls. Select a card to play. Use a song's three-dot menu to play next, queue, edit, delete or manage playlist membership. A given track appears once per playlist and queue.
- Use **+** beside Playlists to create one. Edit its name or upload a JPEG, PNG or WebP. Drag playlist rows to reorder them or use the grip menu to move tracks on touch screens or with a keyboard. The queue offers the same reordering controls.
- Select the bottom artwork to expand. Swipe horizontally across artwork to change tracks or down to close. The microphone opens lyrics. Paste plain text or LRC such as `[00:12.50]First line` in **Edit track & lyrics**. Tap a timed line to seek.
- In cloud mode choose **Download** in a song menu to keep that audio and cover on this device. Use **Remove download** or **Settings → Clear downloads** to free space. Removing a download leaves R2 intact. **Delete track** removes the library entry and its files. Local imports already reside on the device.
- **Statistics** shows plays, elapsed listening time, artists and history for today, the last 7 or 30 calendar days or all time. Playback progress updates the active listening event. Seeking skips the intervening time.
- **Settings** controls the profile name, theme, accent, auto-next and position restoration. Artwork matching derives an accent from sampled pixels and falls back to lime for low-saturation artwork.

| Shortcut | Action |
| --- | --- |
| Space | Play or pause |
| Left or right | Seek 10 seconds |
| Shift + left or right | Previous or next |
| Up or down | Adjust volume where supported |
| / | Focus search |
| ? | Show shortcuts |

## Configure a private cloud library

Use a dedicated Supabase project and a private R2 bucket. The settings below require account access. The repository contains no live credentials. Pages can also host a browser-local library with all three cloud settings left empty. Changing origins, including moving from localhost to a custom domain, creates a separate browser library.

### 1. Supabase Auth and PostgreSQL

1. Create a Supabase project. In Auth settings, disable **Allow new users to sign up** and anonymous sign-ins. Enable email and password sign-in for existing users. Create your user from the dashboard with a confirmed email and strong password. The local [Auth configuration](supabase/config.toml) disables signup for CLI development. Hosted settings must be set on the hosted project separately. See [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration).
2. In the SQL editor of the new project, run [the migration](supabase/migrations/20261222075208_personal_library.sql) once as the project administrator. It creates eleven tables, owner-scoped foreign keys, indexes, timestamp triggers, policies and two invoker functions for atomic song metadata and playlist writes. The script expects a clean schema. Review existing object names before using any existing database.
3. Copy your confirmed user's UUID from Auth. Replace the placeholder and run the following in the administrative SQL editor.

```sql
insert into public.profiles (user_id, display_name)
values ('YOUR_AUTH_USER_UUID'::uuid, 'Your name');
```

4. Only provision approved users. Client privileges allow reading and renaming one's own profile. They do not allow self-provisioning. The profile foreign key gates other writes. Ownership uses the signed-in user ID and composite foreign keys prevent cross-account references. The Worker independently checks the token and profile. See [Supabase Data API grants and RLS](https://supabase.com/docs/guides/api/securing-your-api).
5. Confirm the Data API exposes the public schema. Copy the project URL and **publishable** key beginning with `sb_publishable_`. Set the Auth site URL to the intended HTTPS frontend when deploying. Verify an unapproved test account cannot open the library. Review Supabase Advisors before production.

Deleting an Auth user or profile cascades through their database records. It does not remove separate R2 objects. To retire an account, first remove owned files while authorized, revoke active sessions, and handle any remaining objects with administrative bucket access.

### 2. Cloudflare R2 and Worker

1. Create a private R2 bucket, for example `echoverse-private`. Leave the public development URL and public bucket domains disabled. No R2 access key is needed by the app. Wrangler binds the bucket as `MUSIC`.
2. Update [worker/wrangler.jsonc](worker/wrangler.jsonc) with that bucket name, your Supabase project URL without a trailing slash, its publishable key and the exact allowed frontend origins. Separate origins with commas. Do not include paths or trailing slashes. A Pages project at `https://OWNER.github.io/REPO/` has origin `https://OWNER.github.io`. Prefer a dedicated origin such as `https://music.alwx.tech` to isolate browser storage.
3. Generate at least 32 random bytes in a password manager for `STREAM_SECRET`. Put it only in a Cloudflare Worker secret. For local Worker development, copy [worker/.dev.vars.example](worker/.dev.vars.example) to `worker/.dev.vars` and fill in the values there. Do not commit that file. The local Worker uses emulated R2 by default. Pair it with a **separate test Supabase project** to avoid production rows referencing local objects.
4. Validate and run locally from the project root.

```sh
pnpm exec wrangler deploy --dry-run --config worker/wrangler.jsonc --outdir ../.artifacts/worker
pnpm exec wrangler dev --config worker/wrangler.jsonc
```

5. **Only when you authorize publishing**, sign into Cloudflare, set the secret at the prompt and deploy. A first-time secret setup may prompt to create the named Worker. Confirm the binding and secret in the dashboard. See [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/) and [R2 Worker bindings](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/).

```sh
pnpm exec wrangler login
pnpm exec wrangler secret put STREAM_SECRET --config worker/wrangler.jsonc
pnpm exec wrangler deploy --config worker/wrangler.jsonc
```

The Worker accepts paths of the form `/{uuid}/audio` or `/{uuid}/cover`. Authenticated PUT, POST and DELETE requests use the verified Supabase user ID for the bucket namespace. PUT checks length, MIME type and file signatures and streams bytes into R2. Covers are normalized to JPEG in the client and limited to 5 MB by the Worker. POST returns a 15-minute signed URL for a single object. GET and HEAD verify the signature and expiry and support single byte ranges, including suffixes and HTTP 416 errors. Treat a signed URL as a temporary bearer credential. Avoid recording query strings in logs. Signing out clears local content, but an already issued link can work until expiry unless its object is deleted or the signing secret is rotated.

### 3. Frontend variables

Copy [.env.example](.env.example) to `.env.local`. Restart Vite after changes. Configure all three cloud values together. For a local Worker use its reported loopback URL.

| Name | Value |
| --- | --- |
| VITE_SUPABASE_URL | Supabase project URL |
| VITE_SUPABASE_PUBLISHABLE_KEY | Public project key |
| VITE_WORKER_URL | HTTPS Worker origin in production |
| VITE_BASE_PATH | `/` or `/REPO/` with both slashes |

All Vite variables are public. Keep service-role keys, Worker secrets, database passwords and R2 credentials out of the frontend and GitHub repository. A public Pages visitor can read the app shell. The private data boundary consists of Auth, profile approval, RLS and Worker authorization.

Sign in, upload a disposable song and verify its metadata and cover, seeking, playlist membership, offline download, logout cleanup and deletion. In a second account verify that the first account's rows and objects cannot be addressed. No hosted integration has been tested here.

## GitHub Pages and music.alwx.tech

[The workflow](.github/workflows/pages.yml) checks pull requests and deploys successful pushes to main. It publishes the static frontend, including the public release under `public/music/`. Browser imports are never added to the repo by the player.

1. When authorized, push the project including `pnpm-lock.yaml` to a GitHub repository. Under **Settings → Pages** choose GitHub Actions as the source. Configure repository Actions variables using the names above, and protect the github-pages environment if desired. See [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
2. The workflow reads the Pages base path from GitHub. A repository site uses `/REPO/` and a custom domain uses `/`. The optional `VITE_BASE_PATH` variable overrides detection. Hash routing preserves deep links without rewrite rules. Validate the Pages origin in the Worker allowlist if using cloud mode.
3. Run **Echoverse Pages** from main with the publish option checked to redeploy after a domain change. Set the repository variable `ENABLE_PAGES_DEPLOY=false` to disable automatic publishing on pushes.
4. When authorized to use the domain, verify domain ownership with GitHub, set **music.alwx.tech** as the Pages custom domain, then point the `music` DNS CNAME at `OWNER.github.io` without a repository path. Follow [GitHub's custom-domain instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site). Enable **Enforce HTTPS** after the certificate is issued. Rebuild for `/`, update Auth site URL and allow only the intended Worker origins. No CNAME file is required for this Actions deployment.

## Mobile installation and offline use

Use HTTPS in production. For local desktop verification run `pnpm build` followed by `pnpm preview`. The production service worker caches the static shell including fonts, icons, and lazy chunks. The development server does not enable that service worker. A waiting update offers a reload prompt. Wait for a track to finish before reloading.

- [iPhone and iPad](https://support.apple.com/guide/iphone/iphea86e5236/ios) — Open Safari, tap Share and Add to Home Screen, enable Open as Web App if offered, then Add.
- [Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en) — Open the site in Chrome, use the menu to install the app or add it to the home screen.
- Launch online first and sign in within the installed app. Select Download for each desired track. A separate browser or installation may have its own storage. Test in airplane mode before travel. Browser quotas, eviction or an expired login can require reconnecting. Downloads are private to the browser profile and are not encrypted separately. Use a trusted device. Sign out while connected to remove this account's IndexedDB data.
- Press Play before locking the screen or switching apps. Background audio, automatic next track and headset commands depend on the OS and browser. See the [test matrix and device checklist](docs/playback-compatibility.md).

## Development and verification

| Command | Purpose |
| --- | --- |
| `pnpm lint` | ESLint across frontend, Worker and tests |
| `pnpm typecheck` | Strict frontend and Worker checks |
| `pnpm test` | Vitest, embedded PostgreSQL ownership tests and emulated R2 requests |
| `pnpm build` | Type checks, static output and service worker in dist |
| `pnpm test:browser` | Playwright using installed Chrome and Edge, after a build in local mode |
| `pnpm test:cloud` | Separate local Chrome build with simulated endpoints for auth, stream renewal, downloads and logout cleanup |

Playback lives in [src/player.ts](src/player.ts). Zustand state and persistence coordination live in [src/store.ts](src/store.ts). [src/lib](src/lib) contains import, SQL API and IndexedDB helpers. Pages and reusable controls live under [src/pages](src/pages) and [src/components](src/components).

The hosted library is loaded on sign-in or reload. Playlist and metadata changes require a connection. Listening events queue locally during outages. Playback position is checkpointed periodically, on pause and when the page is hidden. Concurrent devices can overwrite the last saved queue. R2 and PostgreSQL are separate services. If a deletion is interrupted, retry it and check for orphaned objects or metadata before discarding the original file.
