# Reel App Trial (Option A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An installable web app where a client-facing professional gets an AI script, records takes with a teleprompter on the front camera, and gets an auto-edited 1080×1920 reel plus caption — all on his phone.

**Architecture:** Static HTML/CSS/JS (ES modules, no build step) served from GitHub Pages as a PWA; takes and data live in the phone's IndexedDB. One Cloudflare Worker holds the API keys and exposes script/topics/caption (Claude), transcribe (Workers AI Whisper), broll (Pexels) and a media proxy. Rendering happens on the phone: the take plays into a canvas where captions, title card, zooms and b-roll are drawn, and canvas + audio are recorded with MediaRecorder.

**Tech Stack:** Vanilla JS ES modules, IndexedDB, getUserMedia, MediaRecorder, Canvas 2D, Web Audio; Cloudflare Workers + Workers AI + Wrangler; Claude API; Pexels API; tests with Node's built-in runner (`node --test`) + `fake-indexeddb` (dev only).

**Spec:** `REEL APP/docs/2026-12-17-reel-app-design.md`

All paths below are relative to `REEL APP/`.

## Global Constraints

- No build step: files in `app/` are served exactly as written (GitHub Pages root = `app/`).
- Targets: iPhone Safari 16+ (incl. home-screen mode) first, Android Chrome current second.
- Output reel: vertical 1080×1920, 30 fps, MP4 where `MediaRecorder.isTypeSupported` allows, else WebM.
- Script length 30–45 s spoken; 3 hook options per script; 3–4 templates.
- Nothing stored on any server. Videos leave the phone only when the user shares them; only compressed audio goes to `/transcribe`.
- API keys only as Cloudflare secrets (`ANTHROPIC_API_KEY`, `PEXELS_API_KEY`, `ACCESS_CODE`); never in `app/` or git.
- Running cost ~$0/month apart from Claude API usage. Claude model constant: `claude-sonnet-5-5`.
- App placeholder name "ReelReady"; all user-facing copy plain English, no editing jargon (no "timeline", "layer", "keyframe").
- Every call to the Worker sends header `X-Access-Code`; Worker answers 401 without a match.

## Review Focus

1. **Camera/mic permission denied or no front camera** → friendly message with "Try again" button, never a blank screen. (Test in Task 2.)
2. **Take with little or no speech** (empty transcript) → score 0, whole take kept, no captions, render still completes. (Tests in Tasks 5 and 6.)
3. **Phone storage full** (IndexedDB `QuotaExceededError` on saving a take) → "Your phone is out of space — delete old takes" and the take isn't silently lost. (Test in Task 1.)
4. **Helper unreachable or wrong access code** → `ApiError` with a plain message ("Can't reach the server" / "Access code is wrong"); screens show it with retry. (Test in Task 3.)
5. **No b-roll found for a slot** (Pexels empty/failed) → that slot shows the talking head instead; render never fails because of b-roll. (Test in Task 8.)

Manual check for backgrounding (screen locks or app switched during recording/render) lives in Tasks 2 and 7.

---

## File Structure

```
app/
  index.html               shell, screen containers, loads js/main.js
  manifest.webmanifest     PWA manifest (standalone, portrait, icons)
  sw.js                    caches app shell for offline start
  icons/icon-192.png, icon-512.png, apple-touch-icon.png
  css/app.css
  js/main.js               screen router: show(screenName, params)
  js/config.js             WORKER_URL, STUDIO_WHATSAPP, STUDIO_EMAIL
  js/store.js              IndexedDB wrapper
  js/api.js                Worker client + ApiError
  js/screens/setup.js script.js record.js takes.js edit.js finish.js
  js/lib/teleprompter.js   scroll position math
  js/lib/camera.js         openFrontCamera(), cameraErrorMessage()
  js/lib/wav.js            take → 16 kHz mono WAV
  js/lib/takescore.js      scoreTake(), pickBest()
  js/lib/cutlist.js        buildKeepRanges(), remapWords()
  js/lib/captions.js       chunkCaptions()
  js/lib/brollplan.js      planBroll()
  js/lib/timeline.js       buildTimeline()
  js/lib/share.js          buildShareText(), feedbackLink(), shareOrDownload()
  js/render/renderer.js    renderReel(), pickMimeType()
  js/templates/index.js    TEMPLATES
worker/
  wrangler.toml
  src/index.js             router, CORS, access check
  src/claude.js            askClaudeJson()
  src/prompts.js           prompt builders
  src/media.js             transcribe(), broll(), proxy()
  test/*.test.js
tests/                     node tests for app/js/lib, store, api
package.json               "test": "node --test tests/ worker/test/"
```

Shared types (JSDoc):
- `Word = {word: string, start: number, end: number}` (seconds)
- `Range = {start: number, end: number}` (seconds, source take time)
- `Profile = {name, niche, city, accessCode}`
- `Script = {id, topic, hooks: string[3], hook: string, body: string, createdAt}`
- `Take = {id, scriptId, blob, mimeType, durationSec, createdAt, words?: Word[], score?: number}`
- `Clip = {id, src, duration}` (src is a Worker `/media?u=` URL) or `null`

---

### Task 1: Installable shell + phone storage

**Files:**
- Create: `app/index.html`, `app/manifest.webmanifest`, `app/sw.js`, `app/icons/*`, `app/css/app.css`, `app/js/main.js`, `app/js/config.js`, `app/js/store.js`, `package.json`, `.gitignore`
- Test: `tests/manifest.test.js`, `tests/store.test.js`

**Interfaces:**
- Produces: `show(name: 'setup'|'script'|'record'|'takes'|'edit'|'finish', params?: object): void` in `main.js`; each screen module exports `render(root: HTMLElement, params): void`.
- Produces (`store.js`): `getProfile(): Promise<Profile|null>`, `saveProfile(p)`, `saveScript(s)`, `getScript(id)`, `listScripts()`, `saveTake(t)`, `getTake(id)`, `listTakes(scriptId): Promise<Take[]>` (newest first), `updateTake(id, patch)`, `deleteTake(id)`. Storage errors are thrown as `StoreError {code: 'FULL'|'OTHER', message}`.

- [ ] **Step 1:** `git init` in `REEL APP/`; `npm init -y`; `npm i -D fake-indexeddb`; set `"type": "module"` and the test script above; `.gitignore` has `node_modules/`, `.dev.vars`, `.wrangler/`.
- [ ] **Step 2: Write failing tests**
  - `manifest.test.js`: parsed manifest has `display === 'standalone'`, `orientation === 'portrait'`, `start_url === './'`, an icon with `sizes === '512x512'`.
  - `store.test.js` (import `fake-indexeddb/auto`): profile round-trips; `listTakes('s1')` returns only s1 takes newest first; `updateTake` merges a patch; `deleteTake` removes; when the underlying `put` throws `DOMException('...', 'QuotaExceededError')`, `saveTake` rejects with `code === 'FULL'` and message `"Your phone is out of space — delete old takes and try again."`.
- [ ] **Step 3:** Run `npm test` → FAIL (files missing).
- [ ] **Step 4:** Implement. `index.html` includes `apple-mobile-web-app-capable`, `apple-touch-icon`, `viewport-fit=cover`; registers `sw.js` (cache-first for app shell, network for Worker calls). DB name `reelready`, version 1, stores `profile`, `scripts`, `takes` (index `scriptId`). Router hides all screens and calls the module's `render`. On start: no profile → `setup`, else → `script`.
- [ ] **Step 5:** `npm test` → PASS. Serve `app/` locally (`npx serve app`), open on phone via LAN, Add to Home Screen → opens full screen with icon.
- [ ] **Step 6:** Commit `"app shell, PWA install, phone storage"`.

### Task 2: Record screen with teleprompter (build first — biggest iPhone risk)

**Files:**
- Create: `app/js/screens/record.js`, `app/js/lib/teleprompter.js`, `app/js/lib/camera.js`
- Test: `tests/teleprompter.test.js`, `tests/camera.test.js`

**Interfaces:**
- Consumes: `saveTake`, `listTakes`, `getScript` (Task 1).
- Produces: `positionAt(elapsedSec: number, wpm: number, totalWords: number, totalHeightPx: number): number`; `openFrontCamera(): Promise<MediaStream>`; `cameraErrorMessage(errName: string): string`. Record screen params `{scriptId}`; if script missing, shows a textarea "Paste your script" so this task can be tested before Task 4.

- [ ] **Step 1: Write failing tests**
  - `positionAt(0,140,140,1000) === 0`; `positionAt(30,140,140,1000) === 500`; `positionAt(999,140,140,1000) === 1000` (clamped); `totalWords 0` → `0`.
  - `cameraErrorMessage('NotAllowedError')` contains `"allow camera"`; `'NotFoundError'` contains `"front camera"`; unknown → `"Something went wrong opening the camera"`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Camera: `getUserMedia({video:{facingMode:'user', width:{ideal:1080}, height:{ideal:1920}}, audio:{echoCancellation:true, noiseSuppression:true}})`. Preview `<video playsinline muted>` mirrored by CSS only, with a "Mirror" toggle (default on, saved in localStorage); the recording itself is never mirrored. Prompter = semi-transparent text panel over the top third, large font, scrolls by `positionAt` on rAF while recording; speed slider 100–200 wpm (default 140, saved in localStorage); tap prompter to pause/resume scroll; 3-2-1 countdown before record. MediaRecorder mimeType: first supported of `video/mp4`, `video/webm;codecs=vp9,opus`, `video/webm`. Stop → `saveTake` (catch `StoreError` FULL and show its message), toast "Take N saved", stay ready for next take. "Done" → `show('takes',{scriptId})`. On `visibilitychange` hidden while recording: stop and save what was recorded. Error → `cameraErrorMessage` + "Try again" button.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Manual iPhone check (home-screen mode) and Android:** camera opens, prompter scrolls and pauses, 3 takes save, takes play back with sound, locking the phone mid-take keeps a partial take. Record results in `docs/device-notes.md`. If iPhone home-screen mode can't record, stop and report before continuing.
- [ ] **Step 6:** Commit `"record screen with teleprompter"`.

### Task 3: Helper server (Worker) — scripts, topics, captions

**Files:**
- Create: `worker/wrangler.toml`, `worker/src/index.js`, `worker/src/claude.js`, `worker/src/prompts.js`, `app/js/api.js`
- Test: `worker/test/index.test.js`, `tests/api.test.js`

**Interfaces:**
- Worker: `export default { fetch(request, env) }`. Routes (all POST JSON, CORS for `env.ALLOWED_ORIGIN`, OPTIONS preflight):
  - `/topics {niche, city}` → `{topics: string[5]}`
  - `/script {niche, city, topic}` → `{hooks: string[3], body: string}` (body 75–110 words ≈ 30–45 s; spoken, no stage directions, no hashtags)
  - `/caption {niche, city, transcript}` → `{caption: string, hashtags: string[] (8–15), tip: string}`
- `askClaudeJson(env, system: string, user: string): Promise<object>` — calls Messages API with `MODEL='claude-sonnet-5-5'`, asks for JSON only, parses; parse failure → throws `UpstreamError`.
- `api.js`: `class ApiError extends Error {status}`; `suggestTopics(p)`, `generateScript({niche,city,topic})`, `writeCaption({niche,city,transcript})`, `transcribe(wavBlob): Promise<Word[]>`, `findBroll(segments: string[]): Promise<(Clip|null)[]>` — all read `accessCode` from profile and send `X-Access-Code`.

- [ ] **Step 1: Write failing tests** (mock `globalThis.fetch` for Anthropic)
  - Missing/wrong `X-Access-Code` → 401 `{error:"Access code is wrong"}`.
  - `/script` with mocked Claude JSON returns `hooks.length === 3` and `body` string; Claude returning non-JSON → 502 `{error}`.
  - Unknown route → 404; OPTIONS → 204 with `Access-Control-Allow-Headers` including `X-Access-Code`.
  - `api.test.js`: 401 → `ApiError` message `"Access code is wrong — check it in Settings."`; fetch rejects (offline) → `"Can't reach the server. Check your internet and try again."`; 5xx → `"The server had a problem. Please try again."`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Prompts in `prompts.js` are tuned for short-form talking-head reels: hook in first sentence, one idea, local references to `city`, ends with a simple call to action ("DM me 'HOME'" style), plain spoken language, and stay clear of financial/legal promises for mortgage/accounting niches.
- [ ] **Step 4:** `npm test` → PASS. `cd worker && npx wrangler dev` with `.dev.vars` (owner's keys, git-ignored) → curl `/script` returns a real script.
- [ ] **Step 5:** Commit `"helper server: topics, script, caption"`.

### Task 4: Setup + Script screens

**Files:**
- Create: `app/js/screens/setup.js`, `app/js/screens/script.js`

**Interfaces:**
- Consumes: `saveProfile/getProfile`, `saveScript`, `suggestTopics`, `generateScript`, `ApiError`.
- Produces: script screen → `show('record', {scriptId})`.

- [ ] **Step 1:** Setup screen: name, niche (Realtor, Mortgage Broker, Accountant, Dentist, Other + free text), city, access code → `saveProfile` → `show('script')`. A small gear on the script screen reopens setup.
- [ ] **Step 2:** Script screen: topic box + "Give me ideas" (5 tappable topics) → "Write my script" → 3 hook cards (tap to choose) + editable body (word count shown with "≈ N seconds" at 140 wpm; amber outside 30–45 s) → "Start recording" saves `Script` and goes to record. List of past scripts below. Loading spinner; `ApiError` message + Retry.
- [ ] **Step 3: Manual check** on phone against `wrangler dev` (or deployed Worker): full path setup → ideas → script → record shows that script in prompter (hook + body).
- [ ] **Step 4:** Commit `"setup and script screens"`.

### Task 5: Takes screen — transcribe and pick the best take

**Files:**
- Create: `app/js/screens/takes.js`, `app/js/lib/wav.js`, `app/js/lib/takescore.js`, `worker/src/media.js` (transcribe part)
- Modify: `worker/src/index.js` (route `/transcribe`)
- Test: `tests/wav.test.js`, `tests/takescore.test.js`, `worker/test/media.test.js`

**Interfaces:**
- `encodeWav(samples: Float32Array, sampleRate: number): Blob` (PCM16 mono); `takeToWav(blob: Blob): Promise<Blob>` (decodeAudioData → OfflineAudioContext resample to 16000 mono → encodeWav; browser only, not unit-tested).
- `scoreTake(scriptText: string, words: Word[]): {score: number, coverage: number, longPauses: number}`; `pickBest(takes: Take[]): string|null` (id).
- Worker `/transcribe`: body = WAV bytes, `Content-Type: audio/wav`, max 10 MB (413 above) → runs `env.AI.run('@cf/openai/whisper', {audio: [...bytes]})` → `{words: Word[]}`.

- [ ] **Step 1: Write failing tests**
  - `encodeWav(new Float32Array(16000),16000)` size `=== 44 + 32000`, starts with `"RIFF"`, `"WAVE"`.
  - `scoreTake("Hi I am Sam", words for "hi i am sam")` → `coverage === 1`, `score === 100`; same words with a 2 s gap → `longPauses === 1`, `score === 95`; `words = []` → `{score:0, coverage:0, longPauses:0}`; punctuation and case ignored.
  - `pickBest` returns highest score; tie → newest `createdAt`; takes without score ignored; empty → `null`.
  - Worker: 11 MB body → 413; mocked `env.AI.run` returning `{words:[...]}` passes through.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Scoring: coverage = LCS length of normalized word lists / script word count; long pause = gap > 1.2 s between consecutive words; `score = clamp(round(coverage*100 - 5*longPauses), 0, 100)`. Takes screen: list takes (thumbnail via `<video>` poster frame, length, score badge, "Best" tag), "Check my takes" transcribes unscored takes one at a time with progress and saves `words`/`score` via `updateTake`; play, delete, record more; "Use this take" → `show('edit',{takeId})`.
- [ ] **Step 4:** `npm test` → PASS; manual: 3 real takes get sensible scores, a deliberately flubbed take scores lowest.
- [ ] **Step 5:** Commit `"take scoring and takes screen"`.

### Task 6: Edit logic — silence cuts, captions, templates, timeline

**Files:**
- Create: `app/js/lib/cutlist.js`, `app/js/lib/captions.js`, `app/js/lib/timeline.js`, `app/js/templates/index.js`
- Test: `tests/cutlist.test.js`, `tests/captions.test.js`, `tests/timeline.test.js`, `tests/templates.test.js`

**Interfaces:**
- `buildKeepRanges(words: Word[], duration: number, opts={maxGap:0.35, pad:0.12}): Range[]`
- `remapWords(words: Word[], ranges: Range[]): Word[]` (times on the cut output)
- `chunkCaptions(words: Word[], opts={maxWords:3, maxChars:18}): {text, start, end, words: Word[]}[]` — also breaks after `. , ? !`
- `Template = {id, name, caption:{font, size, color, highlight, stroke, position:'lower'|'center', uppercase}, title:{bg, color, font}, brollEvery: number /*seconds, 0 = none*/, zoomPunch: boolean}`; `TEMPLATES: Template[]` with ids `clean-pro`, `bold-yellow`, `minimal`, `punchy` (bold-yellow follows the studio's talking-head recipe: white uppercase captions, yellow active word, black stroke, lower third).
- `buildTimeline({ranges, words, template, hook, broll: {start,end,clip: Clip|null}[]}): {duration, ranges, captions, title:{text:hook, start:0, end:2.0}, broll: {start,end,clip}[] (null clips removed), zooms: {start,end,scale}[]}` — zooms (scale 1.12) on every other range when `zoomPunch`, never during b-roll.

- [ ] **Step 1: Write failing tests**
  - Words at 0.5–0.9 and 3.0–3.4, duration 5 → ranges `[{0.38,1.02},{2.88,3.52}]`; words 0.5–0.9 and 1.0–1.4 → one merged range; `words=[]` → `[{0, duration}]`.
  - `remapWords` on the two-range case puts the second word at start ≈ 0.76.
  - Six words with a comma after word 2 → chunks of 2, 3, 1 words; a 25-char word stands alone.
  - Every template has all keys; ids unique; 3–4 templates.
  - `buildTimeline` with `words=[]` → `captions=[]`, `duration` = take length; zooms never overlap b-roll windows.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `"cut list, captions, templates, timeline"`.

### Task 7: On-phone renderer + Edit screen

**Files:**
- Create: `app/js/render/renderer.js`, `app/js/screens/edit.js`
- Test: `tests/renderer.test.js`

**Interfaces:**
- `pickMimeType(isSupported: (t:string)=>boolean): string` — order `video/mp4;codecs=avc1,mp4a`, `video/mp4`, `video/webm;codecs=vp9,opus`, `video/webm`.
- `renderReel(take: Take, timeline, template, onProgress: (0..1)=>void, signal?: AbortSignal): Promise<{blob: Blob, mimeType: string}>`.
- Edit screen params `{takeId}`; produces `show('finish', {takeId, reelBlob, mimeType})` (blob passed in memory and also stored on the take as `reel`).

- [ ] **Step 1: Write failing test:** `pickMimeType(t => t==='video/webm')` → `'video/webm'`; all true → `'video/mp4;codecs=avc1,mp4a'`; none → throws `"This phone can't save video from the browser"`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement renderer: canvas 1080×1920; hidden `<video playsinline>` of the take (b-roll videos preloaded the same way, muted, `crossOrigin='anonymous'`); Web Audio `MediaElementSource` → `MediaStreamDestination`; `canvas.captureStream(30)` + audio track → MediaRecorder. For each range: seek, wait `seeked`, `recorder.resume()`, play until `range.end`, `recorder.pause()`. Each frame: draw talking head cover-fit (with zoom scale), or b-roll if inside a b-roll window; title card for 0–2 s; current caption chunk with active word in `highlight`. Progress = output time / duration. Abort or `visibilitychange` hidden → stop, reject with `"Rendering stopped because the app was closed. Tap Make my reel to try again."`.
- [ ] **Step 4:** Edit screen: template picker (4 big preview tiles), "B-roll on/off", "Make my reel" → progress bar → finish. If b-roll is on, run Task 8's planning before render (until Task 8 lands, b-roll off).
- [ ] **Step 5:** `npm test` → PASS. **Manual check** iPhone + Android: 40 s take renders in ≤ ~90 s, audio in sync at the end, captions readable, file plays in Photos/Gallery; locking mid-render shows the message and retry works.
- [ ] **Step 6:** Commit `"on-phone renderer and edit screen"`.

### Task 8: B-roll — automatic stock and own footage

**Files:**
- Create: `app/js/lib/brollplan.js`
- Modify: `worker/src/media.js`, `worker/src/index.js` (routes `/broll`, `GET /media`), `app/js/screens/edit.js`
- Test: `tests/brollplan.test.js`, `worker/test/media.test.js`

**Interfaces:**
- `planBroll(words: Word[] /*output time*/, duration: number, every: number, opts={clipLen:2.0, skipFirst:3.0, skipLast:2.0}): {start, end, text}[]` — `every === 0` → `[]`.
- Worker `/broll {segments: string[]}` → `{clips: (Clip|null)[]}` same length: Claude turns each segment into a 2–4 word visual search; Pexels `videos/search` portrait, pick the file closest to 1080 wide; `src = <worker>/media?u=<encoded pexels file url>`; any failure for one segment → `null`.
- Worker `GET /media?u=` streams the file with CORS headers; only `https://videos.pexels.com/` and `https://player.vimeo.com/` hosts allowed, else 400. (Access code passed as `&k=`, since `<video>` can't send headers.)

- [ ] **Step 1: Write failing tests**
  - `planBroll` 20 s, every 5 → slots starting at 3, 8, 13 (none after 18), each 2 s, `text` = words spoken in window; `every 0` → `[]`.
  - Worker: Pexels mock returning no videos for segment 2 → `clips[1] === null`, others filled; `/media?u=https://evil.com/x.mp4` → 400.
  - `buildTimeline` (Task 6 test file): a slot with `clip:null` is dropped and the talking head shows there.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement.
- [ ] **Step 4:** Edit screen: after "Make my reel" with b-roll on → "Finding b-roll…" → strip of slot thumbnails; tap a slot → "Use my own video" (file picker `accept="video/*"`, clip trimmed to slot length) or "Remove". Own clips use object URLs (same-origin, no proxy).
- [ ] **Step 5:** `npm test` → PASS; manual: stock clips appear on-topic, own clip replaces one, render works with and without b-roll.
- [ ] **Step 6:** Commit `"b-roll: stock search, own footage, proxy"`.

### Task 9: Finish screen — share, caption, studio backup, feedback

**Files:**
- Create: `app/js/screens/finish.js`, `app/js/lib/share.js`
- Test: `tests/share.test.js`

**Interfaces:**
- Consumes: `writeCaption`, take `words`, `config.STUDIO_WHATSAPP`, `config.STUDIO_EMAIL`.
- `buildShareText({caption, hashtags}): string` (caption, blank line, hashtags each prefixed `#`, spaces removed); `feedbackLink(whatsappNumber: string, message: string): string` (`https://wa.me/<digits>?text=<encoded>`); `shareOrDownload(blob, filename, text?): Promise<'shared'|'downloaded'>` (`navigator.canShare({files})` → share, else `<a download>`).

- [ ] **Step 1: Write failing tests:** hashtags `['real estate','#Calgary']` → `#realestate #Calgary`; `feedbackLink('+1 (403) 555-0100','Hi')` → `https://wa.me/14035550100?text=Hi`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement screen: reel player; "Save / Share reel"; caption + hashtags + tip with "Copy caption"; "Send raw take to studio" (shares the raw take file with text `"Raw take from <name> — please edit"`); "Tell us what to fix" (WhatsApp link, email fallback); "Make another" → script screen.
- [ ] **Step 4:** `npm test` → PASS; manual: share sheet offers Instagram/TikTok/Photos on iPhone; caption copies.
- [ ] **Step 5:** Commit `"finish screen: share, caption, studio backup, feedback"`.

### Task 10: Go live for the tester

**Files:**
- Create: `docs/SETUP-FOR-OWNER.md`, `docs/tester-checklist.md`
- Modify: `app/js/config.js` (real Worker URL, studio contacts), `worker/wrangler.toml` (`ALLOWED_ORIGIN`)

- [ ] **Step 1:** Add `.github/workflows/pages.yml` that publishes the `app/` folder to GitHub Pages on every push to `main` (Pages' branch mode can only serve `/` or `/docs`, and `docs/` holds these documents). Write `SETUP-FOR-OWNER.md`: create GitHub repo, push, set Pages source to "GitHub Actions"; `npx wrangler login`; `npx wrangler secret put ANTHROPIC_API_KEY` / `PEXELS_API_KEY` / `ACCESS_CODE` (owner types them; never pasted into chat); `npx wrangler deploy`. Wrangler needs an AI binding `[ai] binding = "AI"`.
- [ ] **Step 2:** Owner follows it; set `config.js` + `ALLOWED_ORIGIN` to the live URLs; redeploy both.
- [ ] **Step 3:** Full run on owner's iPhone from the live link in home-screen mode: setup → script → 3 takes → best take → template + b-roll → reel → share to Instagram drafts → caption copy → feedback link. Then Android if available. Fix anything found before handing over.
- [ ] **Step 4:** `tester-checklist.md`: one-page "how to install and make your first reel" for the friend, with the access code delivered separately.
- [ ] **Step 5:** Commit `"live setup docs and tester guide"`.
