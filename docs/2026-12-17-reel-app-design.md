# Reel App (working name "ReelReady") — Design, Trial Version

Date: 2026-12-17 · Status: draft for approval

## Why
Small business owners and professionals (realtor, mortgage broker, accountant,
dentist, anyone client-facing) know they should post reels but freeze at two
points: "what do I say?" and "I can't edit." The app removes both: it writes the
script, prompts them while they record on their phone, and edits the reel for
them. It grows out of what the studio already does by hand for clients
(e.g. the talking-head reels made for clinic clients).

## Who the trial is for
One person the owner knows, using it free, giving feedback. Then the owner's own
clients. Public launch only after that. So: it must work end to end on his phone,
but it does not need sign-up, payments, or scale yet.

## Goals (trial)
1. Installable web page: opened from a link, "Add to Home Screen", looks and
   feels like an app (full screen, own icon). Hosted free on GitHub Pages.
2. **Script:** pick niche + city once; type a topic or tap "Give me ideas";
   get 3 hook options and a 30–45 s script; edit any line.
3. **Record:** front camera, script scrolling over the preview (speed slider,
   tap to pause, mirror toggle). Script is never in the recording. Unlimited
   takes, all kept on the phone. App marks the "best take" (fewest misses vs the
   script, fewest long pauses); he can override.
4. **Edit (automatic):** choose one of 3–4 templates. App cuts long silences,
   adds bold word-by-word captions, a hook title card in the first ~2 s, and
   stock b-roll matched to what he says. He can replace any b-roll clip with
   footage from his camera roll, or turn b-roll off.
5. **Finish:** download/share the vertical 1080×1920 MP4, plus a caption,
   hashtags and a posting tip written for his niche and city (copy button).
6. **Backup:** "Send raw take to studio" — shares the raw take so the studio can
   edit by hand if the auto edit isn't good enough.
7. **Feedback:** a "Tell us what to fix" button (opens WhatsApp/email to owner).

## Non-goals (trial)
- No accounts, login, payments, or cloud storage of videos.
- No direct posting to Instagram/Facebook/TikTok (needs Meta/TikTok app review;
  start that paperwork separately before public launch).
- No analytics, content calendar, native App Store app.

## Anti-goals (would make it a failure even if it "works")
- He has to learn editing concepts (timelines, layers, keyframes).
- His videos leave his phone without him choosing to share them.
- The finished reel looks cheap next to the studio's hand-made reels.
- It costs real money per month before anyone pays for it.

## Approaches considered
- **A. Static web app + tiny helper server, edit happens on the phone** — chosen
  for the trial. ~$0/month, fully self-serve, same product that would go public.
  Trade-off: render on the phone is slower and templates simpler than hand edits.
- **B. App records, studio edits by hand** — highest quality day one but not the
  product; kept as the "send raw take to studio" backup button.
- **C. Cloud render server** — fastest, most polished auto edits; paid server and
  upkeep. Planned for after the trial.

## How it's built (builder's calls, stated)
- **Front end:** plain HTML/CSS/JavaScript, no build step, so it can be dropped
  into a GitHub repo and served by GitHub Pages. PWA manifest + service worker so
  it installs to the home screen and the shell works offline.
- **Storage:** takes, scripts, settings in the phone's own browser storage
  (IndexedDB). Nothing kept on any server.
- **Recording:** browser camera API (getUserMedia, front camera, 1080×1920
  target) + MediaRecorder. Teleprompter is a normal page layer over the camera
  preview, so it's never recorded.
- **Helper server:** one Cloudflare Worker (free tier) with three endpoints. It
  holds the API keys so they're never in the public page:
  - `/script` and `/caption` → Claude API (a Claude Sonnet/Haiku 5.5 model) for
    hooks, scripts, captions, hashtags.
  - `/transcribe` → speech-to-text with word timings (Cloudflare Workers AI
    Whisper, free tier) for captions, silence cuts and best-take scoring.
  - `/broll` → Pexels video search (free API key), keywords picked by Claude
    from the transcript.
  A simple shared access code stops strangers from using the helper.
- **Rendering:** on the phone, in real time: the take plays into a hidden canvas
  where captions, title card and b-roll are drawn, and the canvas + audio are
  recorded to MP4. A 40 s reel takes ~40–60 s to render. (Switching this to a
  cloud server is option C.)
- **Templates:** each template is a small settings file (fonts, caption style
  and position, colours, title card style, b-roll frequency, zoom punch-ins).
  First set based on the studio's talking-head recipe. Adding a template = adding
  one file.

## Costs (trial)
GitHub Pages, Cloudflare Worker, Workers AI free tier, Pexels: free. Claude API:
cents per script/caption, paid on the owner's Anthropic account.

## Owner needs to provide / do
- A GitHub account to host it (or I set up the folder and he uploads it).
- A Cloudflare account (free), an Anthropic API key, a Pexels API key — pasted
  into Cloudflare's settings by him, never into chat or code.
- Studio logo/colours if templates should carry the studio brand.

## Open / left to the builder
- Exact template looks (first draft from the studio's talking-head recipe; refine with the
  tester's feedback).
- iPhone Safari limits (camera + recording in home-screen mode) must be tested
  on a real iPhone early; Android Chrome second.
- App name and icon (placeholder "ReelReady" until the owner picks one).
- Send only the audio (compressed) to `/transcribe`, not the video, to stay
  under upload limits and keep it fast.
- Stock b-roll drawn into the canvas must be same-origin or CORS-enabled; if
  Pexels files aren't, the Worker streams them through.
- If on-phone rendering proves too slow or unreliable on the tester's phone,
  that's the trigger to bring option C forward.

## Later (not this version)
Option C cloud rendering; accounts and payments; direct posting to IG/FB/TikTok
with SEO/caption research; content calendar; analytics; native app.
