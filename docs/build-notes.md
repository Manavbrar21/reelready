Ruling: git repo initialised in REEL APP/ with docs on main, work on branch reel-app-trial — plan says git init in Task 1 — none.
Task 1: Ruling: added js/lib/ui.js (DOM helpers) and store._reset() for tests — shared by all screens; tiny test hook in prod — none. Phone install check deferred to Task 10 live run (no phone here).
Task 2: Ruling: real iPhone/Android recording check can't run from this Mac session — moved to owner's device test before handing to tester (docs/tester-checklist + device-notes) — if iPhone home-screen recording fails, later tasks still work in Safari tab but install flow changes.
Task 3: Ruling: Worker /broll returns {url} per clip and app/js/api.js findBroll builds the /media?u=&k= src — keeps the Worker unaware of its own public URL — none.
Task 3: Ruling: askClaudeJson extracts the outer {...} so code-fenced JSON still parses — Claude sometimes fences — none.
Task 3: Ruling: live wrangler dev check with real keys deferred to go-live (owner's keys not in this session) — prompt quality unverified until then.
Task 4: Ruling: added 'I have my own script' button (reuses record paste mode) and spokenSeconds() helper with tests — useful for clients with their own lines — none. Manual phone check folded into browser smoke test after Task 9.
Task 6: Ruling: null-clip b-roll test written here (plan put it in Task 8) since buildTimeline owns that filter — test must fail before code — none. buildTimeline takes source-time words and remaps internally.
Task 7: Ruling: reel stored on the take as reel/reelMime and finish screen reads it from storage (not passed in memory) — survives reload — uses phone space. Edit screen transcribes on the fly if take was never checked. Browser render check done in smoke test after Task 9; real phone check at go-live.
Task 8: Ruling: when the person turns b-roll on but the template has brollEvery 0 (Minimal), use a slot every 7 s — the switch is their explicit choice — Minimal gets b-roll if switch left on. /broll caps at 12 segments and falls back to spoken words if Claude fails. If findBroll fails the reel renders without b-roll with a toast.
Task 10: Ruling: Steps 2–3 (owner creates accounts, deploys, live iPhone run) can't be done by me — written as SETUP-FOR-OWNER.md; browser smoke test with mock helper done instead (results in device-notes.md) — real Claude/Whisper/Pexels and iPhone behaviour still unverified.

Final: minor (deferred): Worker [...buf] on large WAV may hit memory — lower cap to ~4 MB
Final: minor (deferred): /media follows redirects and forwards all upstream headers
Final: minor (deferred): access code in query string / no rate limit (fine for one tester)
Final: minor (deferred): 200 with non-JSON body throws SyntaxError not ApiError
Final: minor (deferred): record-screen error boxes can pile up
Final: minor (deferred): up to ~9 b-roll videos loaded at once on iPhone
Final: minor (deferred): 8 Mbps takes + stored reel fill phone storage fast
Final: minor (deferred): config.js WORKER_URL still localhost until go-live
