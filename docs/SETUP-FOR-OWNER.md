# Putting ReelReady live — setup for the studio

About 30–45 minutes, one time. You need: a GitHub account, a Cloudflare account (free),
a Claude API key (console.anthropic.com), and a Pexels API key (pexels.com/api, free).

Never paste keys into chat, email, or any file in this folder. They only go into
Cloudflare, typed in the Terminal steps below.

---

## 1. Put the helper server on Cloudflare (keeps your keys secret)

In Terminal, inside the `REEL APP` folder:

```bash
cd worker
npx wrangler login
```

A browser opens: log in to Cloudflare and click **Allow**.

Now add the three secrets. Each command asks you to type (paste) the value:

```bash
npx wrangler secret put ANTHROPIC_API_KEY
```

```bash
npx wrangler secret put PEXELS_API_KEY
```

```bash
npx wrangler secret put ACCESS_CODE
```

The ACCESS_CODE is a password you make up (e.g. `yyc-reels-2027`). You give it to your
tester separately. Anyone without it can't use your AI credit.

Publish the helper:

```bash
npx wrangler deploy
```

It prints an address like `https://reelready-helper.<your-name>.workers.dev`. Copy it.

## 2. Put the app on GitHub Pages

1. On github.com create a new **private or public** repository, e.g. `reelready`.
2. In Terminal, in the `REEL APP` folder (replace the address with yours):

```bash
git switch main && git merge reel-app-trial
```

```bash
git remote add origin https://github.com/<you>/reelready.git && git push -u origin main
```

3. On GitHub: repository → **Settings → Pages → Source: GitHub Actions**.
   Wait ~1 minute; **Actions** tab shows a green tick. Your app address is
   `https://<you>.github.io/reelready/`.

## 3. Connect the two

1. Open `app/js/config.js` and set:
   - `WORKER_URL` = the workers.dev address from step 1 (no slash at the end)
   - `STUDIO_WHATSAPP` = your WhatsApp number with country code, e.g. `+1 403 555 0100`
   - `STUDIO_EMAIL` = backup email for feedback
2. Open `worker/wrangler.toml` and set `ALLOWED_ORIGIN = "https://<you>.github.io"`.
3. Publish both again:

```bash
cd worker && npx wrangler deploy && cd ..
```

```bash
git commit -am "go live settings" && git push
```

## 4. Test it yourself on your iPhone first

Follow `docs/tester-checklist.md` on your own phone. Write anything odd in
`docs/device-notes.md`. Only then send the link to your tester.

## Costs to expect

- GitHub Pages, Cloudflare Worker, speech-to-text, Pexels: free at trial use.
- Claude: a few cents per script / caption / b-roll search, billed to your Anthropic account.
  Set a monthly limit in the Anthropic console (e.g. $10) to be safe.

## If something breaks

- "Access code is wrong" → the code typed in the app's Settings (⚙︎) doesn't match ACCESS_CODE.
- "Can't reach the server" → check WORKER_URL in config.js and that `wrangler deploy` worked.
- Captions/b-roll fail but scripts work → check the Pexels key; Workers AI must be enabled on
  your Cloudflare account (it is by default).
