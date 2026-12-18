# Upload My Footage — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A second way into ReelReady: a client uploads photos and clips into a private-link project, the phone builds a beat-cut short video (≤ 60 s) in a chosen shape and style, the client approves or asks the studio, and a studio dashboard lists every project.

**Architecture:** The existing Cloudflare Worker gains project routes backed by one R2 bucket (project record = `p/<id>/project.json`, each upload = its own object `p/<id>/orig/<itemId>` with metadata, final = `p/<id>/final`). Uploads go in 20 MB parts through R2 multipart so big clips work and resume. The app plans a montage (pure function, tested) and renders it on the phone with the existing canvas + MediaRecorder approach, with music from a small built-in library.

**Tech Stack:** Same as the trial: vanilla JS ES modules, no build step, IndexedDB/localStorage, Canvas 2D, Web Audio, MediaRecorder; Cloudflare Worker + R2; `node --test` + `fake-indexeddb`.

**Spec:** `docs/2026-12-18-upload-footage-design.md`

All paths relative to `REEL APP/`.

## Global Constraints

- No build step; `app/` is served as written (GitHub Pages via `git subtree push --prefix app origin gh-pages`). Bump `CACHE` in `app/sw.js` on every publish.
- iPhone Safari (tab and home-screen) first, Android Chrome second.
- No accounts. A project is reached by its link `…/reelready/?p=<id>`; `<id>` is 32 lowercase hex chars (128-bit, `crypto.getRandomValues`). Every Worker call still sends `X-Access-Code` (= `ACCESS_CODE`).
- Studio routes (`/studio/...`) additionally require header `X-Studio-Code` equal to secret `STUDIO_CODE`; missing/wrong → 401 `{ error: 'Studio code is wrong' }`.
- Statuses, exact strings: `Uploading`, `Ready to edit`, `Draft made`, `Approved`, `Needs studio`.
- Output ≤ 60 s; shapes `vertical` 1080×1920, `square` 1080×1080, `wide` 1920×1080; 30 fps.
- Upload part size 20 MB (last part may be smaller); Worker rejects a part > 25 MB (413) and a final video > 95 MB (413).
- Keys/secrets only via `wrangler secret put`; nothing secret in `app/` or git. The client name "TruSmile" never appears in the repo.
- User-facing copy plain English, no editing jargon.
- **Ruling vs spec:** the design says "project records in Cloudflare D1". This plan keeps records in R2 JSON instead — one storage product, fully testable with an in-memory fake, fine at studio scale (tens–hundreds of projects). Cost if wrong: the studio list gets slow past ~1,000 projects; moving to D1 then touches only `worker/src/projects.js`.

## Review Focus

1. **Upload interrupted** (connection drops, app closed mid-file) → reopening the project resumes from the last finished part; nothing uploads twice. (Test in Task 4.)
2. **Photo or clip the phone can't decode** (HEIC on Android, odd codec) → that item is skipped with "1 file couldn't be used", the video still renders. (Test in Task 5: planner skips items with `bad: true`; Task 7 marks them.)
3. **Too much footage** (40 photos, long clips) → video capped at 60 s, message says how many items were used. (Test in Task 5.)
4. **Client access code used on studio routes** → 401; a client can never list other projects. (Test in Task 1.)
5. **Malformed ids / file names** (`../`, slashes, 2 KB names) → 400 for bad ids, names sanitised to `[\w .-]{1,80}`; no R2 key outside `p/<id>/`. (Tests in Tasks 1 and 3.)

---

## File Structure

- `worker/src/router.js` (new) — `match(method, path)` with `:params`; CORS; access + studio gates.
- `worker/src/projects.js` (new) — project records, uploads, files, final, studio list/delete over R2.
- `worker/src/index.js` (modify) — route table uses `router.js`; existing routes unchanged.
- `worker/test/fakeR2.js` (new), `worker/test/projects.test.js` (new), `worker/test/router.test.js` (new).
- `worker/wrangler.toml` (modify) — `[[r2_buckets]] binding = "FOOTAGE"`, `bucket_name = "reelready-footage"`.
- `app/js/projectsApi.js` (new) — project calls + file URL builder.
- `app/js/lib/uploader.js` (new) — resumable multipart upload of one `File`.
- `app/js/lib/montage.js` (new) — `planMontage` pure planner.
- `app/js/lib/music.js` (new) — track list; `app/music/*.mp3` (owner-approved files).
- `app/js/render/draw.js` (new) — shape-aware `wrapLines`, `drawTitle`, `drawEndCard`, `drawMedia` moved/extracted from `renderer.js` (renderer imports them).
- `app/js/render/montage.js` (new) — `renderMontage`.
- `app/js/screens/home.js` (new), `projects.js` (new), `project.js` (new), `studio.js` (new); `main.js`, `index.html`, `css/app.css` (modify).
- `tests/uploader.test.js`, `tests/montage.test.js`, `tests/music.test.js`, `tests/draw.test.js`, `tests/projectsApi.test.js` (new).

---

### Task 1: Router with path params, studio gate, CORS

**Files:** Create `worker/src/router.js`, `worker/test/router.test.js`. Modify `worker/src/index.js`.

**Interfaces:**
- Produces: `match(routes, method, pathname) → { handler, params } | null` where route keys look like `'GET /projects/:id'`; `isId(s) → boolean` (`/^[0-9a-f]{32}$/`); `cors(env)` now allows `GET, POST, PUT, DELETE, OPTIONS` and headers `Content-Type, X-Access-Code, X-Studio-Code`. Handlers are called `(request, env, url, params)`.
- `studioOk(request, env)`: `!!env.STUDIO_CODE && request.headers.get('X-Studio-Code') === env.STUDIO_CODE`. `index.js` checks it for any path starting `/studio/` after the access check.

- [ ] **Step 1: failing tests** in `worker/test/router.test.js`:
  - `match` finds `'GET /projects/:id'` for `/projects/abc` with `params.id === 'abc'`; returns `null` for `/projects/abc/extra` and for wrong method.
  - `isId('0123456789abcdef0123456789abcdef') === true`; `isId('../x') === false`; `isId('ABC…')` (uppercase) false.
  - `worker.fetch` on `GET /studio/projects` with correct access code but no studio code → 401, body `{ error: 'Studio code is wrong' }`.
  - Preflight `Access-Control-Allow-Methods` contains `PUT` and `DELETE`; allow-headers contain `X-Studio-Code`.
- [ ] **Step 2:** `npm test` → the new tests FAIL (module missing).
- [ ] **Step 3:** implement `router.js`; switch `index.js` to `match(...)` keeping all existing route keys working (exact keys still match).
- [ ] **Step 4:** `npm test` → all pass, including the existing `worker/test/index.test.js`.
- [ ] **Step 5:** commit `worker: router with params, studio gate`.

### Task 2: Project records in R2

**Files:** Create `worker/test/fakeR2.js`, `worker/src/projects.js`, `worker/test/projects.test.js`. Modify `worker/src/index.js`, `worker/wrangler.toml`.

**Interfaces:**
- `fakeR2()` → object with `put(key, body, {httpMetadata, customMetadata})`, `get(key)` (returns `{ body, size, customMetadata, httpMetadata, text(), json(), arrayBuffer() }` or `null`), `head(key)`, `delete(keys)` (string or array), `list({ prefix, cursor })` → `{ objects:[{key,size,customMetadata,uploaded}], truncated:false }`, `createMultipartUpload(key, opts)` and `resumeMultipartUpload(key, uploadId)` → `{ uploadId, uploadPart(n, body) → {partNumber, etag}, complete(parts), abort() }`. Lives in tests only.
- Project record JSON: `{ id, name, clientName, status, shape, style, music, title, lines:[], order:[itemId], created, updated }` (ISO strings).
- Routes (env binding `env.FOOTAGE`):
  - `POST /projects` `{ name, clientName }` → 201 `{ project }` (status `Uploading`, name trimmed to 80 chars, default `'My project'`).
  - `GET /projects/:id` → `{ project, items:[{ id, name, kind:'photo'|'clip', size, uploaded }], hasFinal:boolean }`; 404 `{ error: 'Project not found' }`.
  - `POST /projects/:id` (update) — accepts only `status` (one of the 5), `shape`, `style`, `music`, `title` (≤ 120), `lines` (≤ 4 × 80), `order` (array of existing item ids); returns `{ project }`. Unknown status → 400.
  - `GET /studio/projects` → `{ projects:[{ ...project, items:count, bytes:sum, hasFinal }] }` newest `created` first.
  - `POST /studio/projects` → same as `POST /projects`.
  - `DELETE /studio/projects/:id` → deletes every key under `p/<id>/`; `{ ok:true }`.
- Bad `:id` (fails `isId`) on any route → 400 `{ error: 'Bad project link' }`.

- [ ] **Step 1: failing tests** (`projects.test.js`, env `{ ACCESS_CODE:'a', STUDIO_CODE:'s', FOOTAGE: fakeR2() }`):
  - create → 201, `id` matches `/^[0-9a-f]{32}$/`, status `'Uploading'`.
  - get unknown id → 404; get `'..%2Fx'` → 400.
  - update `{ status:'Needs studio', title:'12 Oak St' }` → saved; update `{ status:'Done' }` → 400; update `{ order:['nope'] }` → 400.
  - studio list returns two created projects newest first, each with `items:0`, `hasFinal:false`.
  - studio delete removes all keys with prefix `p/<id>/` (assert `list({prefix})` empty).
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS (whole suite).
- [ ] **Step 5:** add to `wrangler.toml`:
  ```toml
  [[r2_buckets]]
  binding = "FOOTAGE"
  bucket_name = "reelready-footage"
  ```
  and `STUDIO_CODE` to the secrets comment. Commit `worker: projects in R2`.

### Task 3: Uploads, file streaming, final video

**Files:** Modify `worker/src/projects.js`, `worker/src/index.js`, `worker/test/projects.test.js`.

**Interfaces:**
- `POST /projects/:id/uploads` `{ name, size, type }` → `{ itemId, uploadId, partSize: 20971520 }`. `kind` = `photo` if type starts `image/`, `clip` if `video/`, else 400 `{ error: 'Only photos and videos can be added' }`. Name sanitised: replace chars outside `[\w .-]` with `_`, cut to 80. `itemId` = 16 hex chars. Key `p/<id>/orig/<itemId>`, customMetadata `{ name, kind, type }`.
- `PUT /projects/:id/uploads/:itemId/:part?uploadId=…` raw body → `{ part, etag }`; body > 25 MB → 413.
- `POST /projects/:id/uploads/:itemId/complete` `{ uploadId, parts:[{ part, etag }] }` → `{ item }`; appends `itemId` to `project.order`; sets status `Ready to edit` if it was `Uploading`.
- `GET /projects/:id/files/:itemId` and `GET /projects/:id/final` → streams the object with its `Content-Type`, `Content-Length`, `Accept-Ranges: bytes`, and honours a single `Range: bytes=a-b` header (206) — Safari `<video>` needs ranges. Access code may come as `?k=` (existing rule) so `<img>/<video src>` work.
- `PUT /projects/:id/final` raw mp4/webm body (≤ 95 MB) → `{ ok:true }`, status `Approved`.
- `DELETE /projects/:id/files/:itemId` → removes the object and its id from `order`.

- [ ] **Step 1: failing tests:**
  - full upload: create project → start upload `{name:'../../a b?.mov', size:10, type:'video/quicktime'}` → item name `'.._.._a b_.mov'` and key under `p/<id>/orig/`; put part 1 → complete → `GET /projects/:id` lists 1 clip, status `'Ready to edit'`, `order` has the itemId.
  - type `application/pdf` → 400 with the exact message.
  - `GET files/:itemId` with `Range: bytes=0-3` → 206, `Content-Range: bytes 0-3/<size>`, 4 bytes.
  - `PUT final` → `hasFinal:true`, status `'Approved'`; a 96 MB body (`new Uint8Array(96*2**20)`) → 413.
  - bad `itemId` (`'x/y'`) → 400.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement (fake R2 `get(key, { range:{offset,length} })` support added to `fakeR2.js`). **Step 4:** PASS.
- [ ] **Step 5:** commit `worker: resumable uploads, ranged files, final video`.

### Task 4: App project API + resumable uploader

**Files:** Create `app/js/projectsApi.js`, `app/js/lib/uploader.js`, `tests/projectsApi.test.js`, `tests/uploader.test.js`. Modify `app/js/api.js` (export its internal `call` as `callJson(path, { method, body, raw, contentType, timeoutMs, headers })`, defaulting to POST — existing exports unchanged).

**Interfaces:**
- `projectsApi.js`: `createProject({ name, clientName })`, `getProject(id)`, `updateProject(id, patch)`, `startUpload(id, { name, size, type })`, `putPart(id, itemId, part, uploadId, blob)`, `completeUpload(id, itemId, uploadId, parts)`, `removeItem(id, itemId)`, `uploadFinal(id, blob)`, `fileUrl(id, itemId)` / `finalUrl(id)` (`WORKER_URL + path + '?k=' + accessCode`, async), studio: `studioList(code)`, `studioCreate(code, body)`, `studioDelete(code, id)` (send `X-Studio-Code`). 401 on studio calls → `ApiError(401, 'Studio code is wrong.')`.
- `uploader.js`: `uploadFile(projectId, file, { onProgress, store = localStorage, api = projectsApi }) → item`. Resume record key `up:<projectId>:<file.name>:<file.size>:<file.lastModified>` = `{ itemId, uploadId, done:[{part,etag}] }`; skips parts in `done`; deletes the record after `completeUpload`. Retries a failed part up to 3 times (1 s, 3 s backoff — injectable `sleep`), then throws `ApiError` with the last message.
- Local project list: `rememberProject({ id, name })`, `myProjects() → [{id,name}]` in `localStorage['myProjects']` (newest first, no duplicates) — in `projectsApi.js`.

- [ ] **Step 1: failing tests** (fake `api` object counting calls; fake `store` = Map-backed):
  - a 45 MB fake file (`{ name, size, lastModified, type, slice(a,b) }`) uploads as 3 parts (20, 20, 5 MB) and calls `completeUpload` with parts 1..3 in order.
  - if `putPart` for part 2 throws 4 times, `uploadFile` rejects; a second `uploadFile` call with the same file reuses the same `uploadId` and sends only parts 2 and 3.
  - `onProgress` last value is `1`.
  - `myProjects()` after remembering A, B, A → `[A, B]`.
  - studio 401 message is `'Studio code is wrong.'`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS (whole suite, including old `api.test.js`).
- [ ] **Step 5:** commit `app: project api and resumable uploader`.

### Task 5: Montage planner and music list

**Files:** Create `app/js/lib/montage.js`, `app/js/lib/music.js`, `tests/montage.test.js`, `tests/music.test.js`.

**Interfaces:**
- `music.js`: `TRACKS = [{ id, name, mood, bpm, file, seconds }]` (starts empty until the owner approves tracks — Task 9), `NO_MUSIC = { id:'none', name:'No music', bpm:100 }`, `trackById(id)` → track or `NO_MUSIC`.
- `montage.js`: `planMontage(items, { bpm = 100, maxSec = 60, endCard = 2.5 }) → { shots, duration, used, skipped }`
  - `items`: `[{ id, kind:'photo'|'clip', duration?, bad? }]` in client order.
  - `beat = 60 / bpm`. Photo shot = 4 beats, clamped to 2–3 s by taking 4, 6 or 8 beats (first count in that list that lands in [2,3]; if none, 2.5 s). Clip shot = 6 beats clamped to [2, 4] s and to `duration - 0.5`; clips shorter than 1.5 s are skipped. `srcStart` for clips = `min(0.5, duration - shotLen)`.
  - Shots laid end to end from 0; stop adding when the next shot would pass `maxSec - endCard`. Then one `{ kind:'end', start, end:start+endCard }` shot.
  - Each media shot gets `motion`: photos alternate `'in'`, `'out'`, `'left'`, `'right'` (i % 4); clips alternate `'in'`/`'none'`.
  - First media shot has `title: true`.
  - `used` = media shots count; `skipped` = ids that were bad, too short, or cut off by the cap.
- [ ] **Step 1: failing tests:**
  - 3 photos at 120 bpm → shot lengths `[2, 2, 2]` (4 beats = 2 s), starts `[0, 2, 4]`, end card `6–8.5`, `duration 8.5`.
  - photo at 90 bpm → 4 beats = 2.67 s (in range) → `2.6667` (±0.001).
  - clip `duration 10` at 100 bpm → 6 beats = 3.6 s, `srcStart 0.5`; clip `duration 2.2` → length `1.7`, `srcStart 0.5`; clip `duration 1.2` → skipped.
  - item `{ bad:true }` → skipped, others still planned.
  - 40 photos at 120 bpm → last media shot ends ≤ 57.5, `duration` ≤ 60, `used + skipped.length === 40`.
  - motions for 5 photos: `['in','out','left','right','in']`; only first media shot has `title:true`.
  - `trackById('zzz')` → `NO_MUSIC`; every `TRACKS` entry has `bpm` between 60 and 180 and a `file` under `music/`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS. **Step 5:** commit `app: montage planner and music list`.

### Task 6: Shape-aware drawing + montage renderer

**Files:** Create `app/js/render/draw.js`, `app/js/render/montage.js`, `tests/draw.test.js`. Modify `app/js/render/renderer.js` (import `wrapLines`, `drawTitle` from `draw.js`; reel output unchanged).

**Interfaces:**
- `SHAPES = { vertical:{w:1080,h:1920}, square:{w:1080,h:1080}, wide:{w:1920,h:1080} }`; `shapeSize(name)` → size, default vertical.
- `drawTitle(ctx, text, tpl, w, h)` (box at `h*0.16` for vertical, `h*0.1` otherwise; width `w-120`); `drawLines(ctx, lines, tpl, w, h, t)` shows text lines one at a time, each for an equal share of the video, in the caption style, lower third; `drawEndCard(ctx, { name, phone }, tpl, w, h)` — title-coloured full panel, name large, phone below.
- `motionRect(motion, p, srcW, srcH, w, h) → { sx, sy, sw, sh }`: cover-crop of the source into `w×h`, then `'in'` zooms 1.0→1.12, `'out'` 1.12→1.0, `'left'`/`'right'` pan 6% of width at scale 1.08, `'none'` static, with `p` in [0,1].
- `renderMontage({ plan, sources, template, shape, music, title, lines, endCard, audioCtx, onProgress, signal }) → { blob, mimeType }`: `sources[itemId]` is an `ImageBitmap` (photo) or a ready `<video>` (clip, muted); music `AudioBuffer` (or null) started once at 0, faded out over the last 1 s; draws each frame with `requestAnimationFrame` driven by `audioCtx.currentTime` (or `performance.now()` when no music); same abort-on-hidden and `keepAwake` rules as `renderReel`; uses `pickMimeType`.
- [ ] **Step 1: failing tests** (`draw.test.js`, pure maths only):
  - `shapeSize('square')` → `{w:1080,h:1080}`; `shapeSize('x')` → vertical.
  - `motionRect('none', 0, 4000, 3000, 1080, 1920)` crops a 1687.5×3000 window centred (`sx` 1156.25, `sy` 0).
  - `'in'` at p=1 has `sw` = none's `sw` / 1.12; `'out'` at p=0 equals `'in'` at p=1.
  - `'left'` at p=0 and p=1 differ in `sx` by 6% of the cropped width; `sy` unchanged.
- [ ] **Step 2:** FAIL. **Step 3:** implement `draw.js`, refactor `renderer.js` imports, write `montage.js`. **Step 4:** PASS (all old renderer tests too).
- [ ] **Step 5: manual check** — local preview (`reel-app` launch config), in DevTools console build a plan from 3 test JPEGs + 1 test MP4 via `planMontage`, call `renderMontage` for each shape; Expected: each finishes, output plays, duration within 0.3 s of `plan.duration`, title on first shot, end card last.
- [ ] **Step 6:** commit `app: montage renderer, shared drawing`.

### Task 7: Client screens

**Files:** Create `app/js/screens/home.js`, `projects.js`, `project.js`. Modify `app/js/main.js` (SCREENS + start), `app/index.html` (sections `screen-home`, `screen-projects`, `screen-project`, `screen-studio`), `app/css/app.css`, `app/js/screens/script.js` (back button to home).

**Interfaces / behaviour:**
- `start()`: no profile → `setup`. URL `?studio` → `studio`. URL `?p=<id>` (valid) → `rememberProject` then `project {id}`. Else → `home`.
- `home`: two big cards **Record myself** (→ `script`) and **Upload my footage** (→ `projects`); settings icon.
- `projects`: list `myProjects()` (tap → `project`), **New project** (name input → `createProject` with `clientName = profile.name` → remember → open).
- `project {id}`: sections in order:
  1. Header with name + status chip + **Copy link** (`location.origin + location.pathname + '?p=' + id`).
  2. **Add photos & videos** — `<input type=file multiple accept="image/*,video/*">`; each file a row with progress bar via `uploadFile`; failures show the `ApiError` message + **Retry**. Thumbnails from `fileUrl`.
  3. Choices: shape (3 buttons), style (4 template chips), music (`TRACKS` + No music, with a ▶ preview), title input, up to 4 text-line inputs. Saved with `updateProject` on change (debounced 600 ms).
  4. **Make my video** → loads sources (photos: `fetch(fileUrl)` → `createImageBitmap`; clips: `<video>` from `fileUrl`, `loadedmetadata` within 10 s else `bad:true`), `planMontage`, `renderMontage`; shows progress; result preview `<video>` + "Used N of M" note when anything skipped ("1 file couldn't be used").
  5. Review: list in `order` with ↑/↓ and ✕ (✕ calls `removeItem`); **Remake**.
  6. **Approve & save** → `uploadFinal` → `updateProject {status:'Approved'}` → `shareOrDownload(blob, '<name>.mp4')`. **Ask the studio to edit this** → status `Needs studio`, toast "The studio has been told."
- After a draft renders, status → `Draft made` (unless Approved).
- `unlockAudio()` called inside the **Make my video** / **Remake** tap (iOS rule from the trial).
- [ ] **Step 1:** syntax check `node --check` on every new/changed file; `npm test` PASS.
- [ ] **Step 2: manual check** with the local preview and the real Worker running as `cd worker && npx wrangler dev --local --port 8787 --var ACCESS_CODE:local --var STUDIO_CODE:studio` (local R2 simulation, no cloud); temporarily set `WORKER_URL` in `app/js/config.js` to `http://localhost:8787` and restore the live URL before committing: create project, upload 2 photos + 1 clip, kill the tab mid-upload of the clip, reopen `?p=`, upload resumes; make video in each shape; reorder; approve; studio flag. Expected: every step works, no console errors.
- [ ] **Step 3:** commit `app: upload my footage screens`.

### Task 8: Studio dashboard

**Files:** Create `app/js/screens/studio.js`. Modify `app/css/app.css`.

**Behaviour:** opened by `?studio`. Asks for the studio code once (kept in `sessionStorage['studioCode']`; wrong code → message "Studio code is wrong." and ask again). Shows `studioList`: rows with name, client, created date, status chip (`Needs studio` highlighted, listed first among equal dates is not required — sort stays newest first), items count, size in MB, **Open** (→ `project` screen, which works for the studio too), **Download final** (if `hasFinal`), **Copy link**, **Delete** (confirm dialog naming the project; then `studioDelete`). **New project for a client** (name + client name → `studioCreate` → shows link with **Copy** and **Send on WhatsApp** using `feedbackLink`-style `https://wa.me/?text=` link). Filter chips by status.
- [ ] **Step 1:** `node --check`; `npm test` PASS.
- [ ] **Step 2: manual check** against the same `wrangler dev --local` setup (studio code `studio`): list, filter, open, delete with confirm, new project + copy link. Expected: all work; wrong code refused.
- [ ] **Step 3:** commit `app: studio dashboard`.

### Task 9: Go-live, music, docs

**Files:** Modify `docs/SETUP-FOR-OWNER.md`, `docs/tester-checklist.md`, `README.md`, `app/sw.js`, `app/js/lib/music.js`, add `app/music/*.mp3`. Update the spec's "Under the hood" line to say R2 holds the records (ruling above).

- [ ] **Step 1: music** — propose ~6 tracks (moods: upbeat, chill, luxury, corporate, warm, energetic) from a library whose licence allows commercial use without attribution; list name, mood, bpm, licence link for the owner. **Owner approves before any file is added.** Add approved files (≤ 1.5 MB each, 128 kbps mp3, ≥ 60 s) and fill `TRACKS`; `npm test` (music test checks entries).
- [ ] **Step 2: owner steps** (they run these; secrets typed by them, never pasted in chat):
  1. Cloudflare dashboard → R2 → enable (may ask for a payment method; free tier 10 GB).
  2. `cd worker && npx wrangler r2 bucket create reelready-footage`
  3. `npx wrangler secret put STUDIO_CODE`
  4. `npx wrangler deploy`
- [ ] **Step 3:** live smoke check from the Mac: `curl` `POST /projects` with the owner typing the access code into an env var in their own terminal → 201; `GET /studio/projects` without studio code → 401.
- [ ] **Step 4:** bump `CACHE` in `app/sw.js`; `npm test`; commit; `git push && git subtree push --prefix app origin gh-pages`.
- [ ] **Step 5:** owner tests on iPhone with `docs/tester-checklist.md` "Upload my footage" section (new: upload 5 photos + 2 clips, close app mid-upload and reopen, make vertical + square, approve, studio sees Approved, ask-studio flag shows).
