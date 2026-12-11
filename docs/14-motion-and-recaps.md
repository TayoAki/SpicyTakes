# 14 · Motion, sound and recap videos

The **Spicy Takes motion kit** (pepper host poses, avatars, award and verdict art, phone-state art, sound cues, a Remotion project) is merged into all three clients. The kit was built on the pass-the-remote edition, so its Roku files were **ported by hand** instead of copied over, which kept the later bug fixes and the live mode. Source art lives in `art/motion-kit/` and `art/motion-kit/Motion-Atlas.jpg` shows everything at a glance.

## Where each piece shows up

| Moment | Roku (pass the remote) | Roku (play with phones) | Browser host | Phone |
|--------|------------------------|-------------------------|--------------|-------|
| Home | Pepper host changes pose with each sample take and bounces | Same | – | – |
| Joining | New badge pops (scale, overshoot, settle) | Avatar badge pops in and a lock-in cue plays for each phone | Avatar chips and a lock-in cue | Avatar picker (8), join and waiting art |
| Lobby QR | – | QR inside the frame art plus a Scan Me sticker | Same | – |
| Voting | Lock-in cue per vote | Countdown dial art (mint ring, ≤10 s) that pulses gold on 5…1, a lock-in cue per phone, thinking or shushing host | Ring pulses on 5…1, lock-in cue per phone, host poses | Timer bar pulses on 5…1. Lock-in sound and vibration. Sealed envelope with the wax seal stamping down |
| Reveal | Verdict stamp slams onto the banner as the drumroll ends | Stamp + host reaction (shocked / shrug / thinking). Zero votes shows NO VOTES with the deflated host | Same, CSS animation | Verdict stamp, points count up, "▲ 2 places" from round 2, stamp sound and vibration |
| Scoreboard | Rows slide from their previous rank to the new one | Same, using the server's order | Same (row slide animation) and rank badges 1–3 | – |
| Podium | Falling confetti behind the content, fanfare, award art, avatars | Same | Avatars, rank badges, award art, fanfare, **Recap data** button | Rank badge (1–3) or deflated host, award art, fanfare for the top 3 |

**Sound:** the four cues (`lock-in`, `drumroll`, `stamp-hit`, `fanfare`) ship in `sounds/` for the Roku (low-latency `roAudioResource`) and `server/public/sound/` for the web. On phones, sound is **off until you tap the toggle** (browser rules and courtesy). The browser host defaults to on. Vibration and all motion respect *reduced motion* settings.

| Roku reveal | Roku podium |
|---|---|
| ![](motion/roku-reveal.jpg) | ![](motion/roku-podium.jpg) |

| Web reveal | Web podium |
|---|---|
| ![](motion/web-reveal.jpg) | ![](motion/web-podium.jpg) |

<img src="motion/phone-waiting.jpg" width="200"> <img src="motion/phone-sealed.jpg" width="200"> <img src="motion/phone-result.jpg" width="200"> <img src="motion/phone-podium.jpg" width="200">

## Changes made while merging

- **The kit's Roku files would have brought back old bugs.** As shipped, they undo the fade fix (every screen after Home invisible), the Home tagline and solo-text cut-offs, and the confetti placement. The motion was ported onto the current files instead.
- **`dial-10.png` was the same image as `dial-0.png`** (an empty ring), so the countdown would start empty. It's been replaced with a full mint ring.
- **Avatars** had wide transparent margins and looked tiny in chips. The game copies are trimmed to the artwork. The originals are untouched in `art/motion-kit/`.
- **QR codes** are now generated black-on-white with the standard 4-module quiet zone, so they sit correctly in the frame's white square.
- **Package size:** the Roku channel stays at about 3.3 MB (icons and the wordmark were palette-reduced with no visible change).
- The kit's **countdown preview screen** (star key on Home) isn't included. Its dial now runs in the real live rounds, using the server deadline.
- **Web identity** is live: favicon, home-screen icons, `site.webmanifest` and a 1200×630 link preview. The join page fills in the real site address so previews work in group chats.

## Recap videos (Remotion)

The Remotion project is in `recap/`. It renders **Recap** (25 s portrait), **Social** (9 s portrait), **Trailer** / **TrailerVertical** (33 s), **Intro** and **Reveal**.

![Recap frames](motion/recap-frames.jpg)

It now reads **two input formats**:

| Format | Comes from | Scoring used |
|--------|-----------|--------------|
| `mode: "live"` | The server: `GET /api/rooms/:code/recap?token=…` after the podium (host or player token), or the **Recap data** button on the browser host | Server scores and ranks (Predict the room). Best read = most exact guesses, else the closest average guess. Avatars appear on the podium |
| pass-the-remote | `SPICY_RECAP` line printed when you press ✱ on the Roku podium with the debug console attached (port 8085) | Minority rules, as in the kit |

```bash
cd recap && npm ci
# live game: download the recap data, then render
node fetch-recap.mjs https://spicy-takes-server-production.up.railway.app ROOM TOKEN game.json
npx remotion render src/index.jsx Recap out/recap.mp4 --props=game.json
npx remotion render src/index.jsx Social out/social.mp4 --props=game.json
# pass-the-remote game
node extract-recap.mjs roku-console.log game.json && npx remotion render src/index.jsx Recap out/recap.mp4 --props=game.json
```

`recap/live-game.json` is a real game played through the server by five scripted players (marked `demo: true`, so the video shows a DEMO GAME label). The trailers now describe phone play ("Vote on your phone", "Guess the split", "Grab your phones").

**The recap contains everyone's names and votes.** It's only available with a token from that room, and only after the game ends. Share the rendered video, not the raw file.

### Automatic recaps (done)
This now runs automatically: see [15 · Website, accounts, scheduling](15-website-accounts-scheduling.md). The original plan follows.

Rendering works headless (about 30 s for the 25 s recap on 2 CPU cores here). To make recaps automatic: when a room reaches the podium, queue a render job keyed by room code, upload the MP4 to storage (a Railway volume or bucket), then show a QR or link on the podium and phones. That needs a separate worker service with Chromium. Remotion is free for individuals and teams of up to 3 people. Larger companies need a company license, and automated renders on the Automators plan cost $0.01 each with a $100/month minimum.

## Not adopted from the kit: pitch mode
The kit includes a plan for a different game, where a presenter pitches their own take, the audience asks questions, and votes before and after decide the score. It's kept as [`proposal-pitch-mode.md`](proposal-pitch-mode.md). It would be a separate mode with its own screens and scoring. The current live game keeps the Predict-the-room rules.
