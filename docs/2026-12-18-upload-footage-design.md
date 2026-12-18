# ReelReady — "Upload my footage" (design)

## Why
Many clients already have photos and clips (listing walkthroughs, office b-roll, events) but no time to edit.
This lets them turn that footage into a polished social video themselves, while the studio can see every
project and step in when needed. It is the studio's editing service made self-serve, with the studio still in the loop.

## Decisions made by the owner
- It is part of ReelReady, not a separate app: Home offers **Record myself** (existing) or **Upload my footage** (new).
- No accounts (option C): each project is a private link. Whoever has the link can open the project.
  The studio dashboard sees all projects.

## Approaches considered
- A. Cloudflare storage + database, studio adds clients and gives each a personal sign-in link. Private, cheap; studio must add clients.
- B. Supabase/Firebase with email logins. Self sign-up; a second vendor, storage caps.
- C. **Chosen.** No accounts; each project is an unguessable private link. Fastest to build; anyone with a link sees that project; no per-client history across devices.

## What the client sees
1. Home → **Upload my footage** → **New project** (name it, e.g. "12 Oak St listing").
   The project gets a private link; the app remembers it on this phone, and offers "Copy link" to open it elsewhere.
2. **Add photos & clips** from the phone. Progress per file; uploads survive a dropped connection (resume, not restart).
3. Choose **shape** (Vertical 9:16, Square 1:1, Wide 16:9), **style** (the existing 4 styles), **music mood** (or none),
   and a **title** + optional short text lines (e.g. price, address, call to action).
4. **Make my video** → the app builds a draft on the phone (≤ 60 s).
5. Review: drag to reorder, remove items, edit text, switch style/shape/music → **Remake**.
6. **Approve** → the finished video is saved to the project and can be downloaded/shared.
   Or **Ask the studio to edit this** → status changes so the studio sees it.

## How the draft is edited (editor rules)
- Photos: 2–3 s each with a slow push-in/pan (alternating direction), aimed at the image centre.
- Clips: use a 2–4 s section (skip the first 0.5 s of shake); clips keep their own sound muted under music.
- Cuts land on the music's beat (tracks carry a known tempo); first shot holds the title; last shot is an end card
  with the client's name/phone from Settings.
- Same styles, fonts and caption looks as the talking-head reels, so a client's feed stays consistent.

## What the studio sees (dashboard)
- A **Studio** page in the same app, opened with a studio code (separate secret from the client access code).
- All projects, newest first: name, created date, status (Uploading · Ready to edit · Draft made · Approved · Needs studio),
  item count, storage size.
- Open a project: see the uploads, watch the latest approved video, download originals and the final, delete the project.
- The studio can also create a project and send the link to a client (WhatsApp).

## Under the hood
- Uploads and finished videos are stored in Cloudflare R2; project records in Cloudflare D1. All through the existing helper.
- Project id: 128-bit random, in the link. Every request still needs the client access code (existing gate).
- Large clips upload in parts (≈ 20 MB each) so files over 100 MB work and resume after a drop.
- Drafts render on the phone with the existing renderer (extended for photos, music and other shapes).

## Phase 1 (now) / later
- Now: everything above, short videos only (≤ 60 s).
- Later: long-form polished edits (needs the cloud editing server, option C), accounts/self sign-up, posting to socials.

## Goals / non-goals / anti-goals
- Goals: a client goes from camera roll to an approved, on-brand video in under 10 minutes; the studio sees every project.
- Non-goals: accounts, long-form, social posting, a timeline editor.
- Anti-goals: lost uploads; a draft that looks like a slideshow (no motion, no beat); exposing one project in another's link.

## Calls I made (owner can change)
- Music: a small built-in set (≈ 6 tracks, by mood) from a library licensed for commercial use; the owner approves the tracks before launch.
- Projects are kept until the studio deletes them.
- Status names and the 60-second cap above.
- Client name/phone for the end card comes from the existing Settings profile.

## Left to the builder
- Exact beat-matching method (use the track's tempo), photo motion curves, upload part size tuning, dashboard layout.
