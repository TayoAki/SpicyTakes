# 15 · Website, host accounts, scheduled games and automatic recaps

The server now runs a full website alongside the game. Anyone can still play and host without an account. A **free host account** (WorkOS AuthKit) adds saved decks, scheduled games with an invite page, and a list of past games with their recap videos.

## Pages

| Address | Who | What it does |
|---|---|---|
| `/` | Everyone | Landing page: join by code, host on this computer, make a deck, how it works, ways to play, account sign-up |
| `/?room=CODE`, `/play` | Players | The controller. Works on phones **and computers**. On a computer: **A / D** (or ← →) to vote, **↑ ↓** or **0–9** to set the guess, **Enter** to lock in |
| `/host` | Hosts | Browser host screen for a TV, laptop, projector or video call. Signed-in hosts see **Your decks** in the lobby. Rooms opened from a scheduled game show its name |
| `/create` | Everyone | Deck creator. Signed in: the deck is saved to your account (no edit link needed). Anonymous: same as before, with a private edit link |
| `/login`, `/callback`, `/logout` | Hosts | AuthKit sign-in and sign-up (`/login?signup=1`), and POST-only sign-out |
| `/dashboard` | Signed in | Coming up (scheduled games: open the room, invite page, edit), your decks (edit, delete), past games (recap, download, retry a failed video) |
| `/schedule`, `/schedule?id=ID` | Signed in | Schedule or edit a game: name, date and time (in your time zone), note for guests, built-in decks, your decks, any deck by code, takes per game, timer, player-written takes, and **what guests see beforehand** |
| `/g/ID` | Everyone | The invite page. See below |
| `/recap/ID` | Anyone with the link | Recap page: the video (or a "rendering" spinner that updates by itself), download, 9-second clip, share, podium, awards, and every take with its split |

## Scheduled games: seeing the options in advance

When scheduling, the host picks one of three previews for guests:

| Setting | Guests see |
|---|---|
| **Just the time** | Name, host, time in *their* time zone, countdown, rounds and timer, the host's note. The decks are a surprise |
| **The decks** (default) | All of the above, plus which decks are in the game and how many takes each |
| **Every take** | All of the above, plus every take, expandable by deck |

**The host always sees every take** on the invite page, so they can check the whole game ahead of time.

The invite page also has:
- **Share invite link**, using the phone's share sheet or the clipboard.
- **Add to Google Calendar**, and an **.ics file** for Apple and Outlook calendars, with a 10-minute reminder.
- A countdown that turns into **"The room is open: Join the game"** once the host opens the room. The page checks for this every 10 seconds near start time.

Link previews in group chats show the game name and time. The host can open the room early. Opening it again returns to the same room while it's still running.

Scheduled games are hosted from the **browser host** (any computer, which can be plugged into a TV). The Roku app still creates its own rooms and can add any account deck by its code.

## Automatic recap videos

```
podium ─▶ server saves the game ─▶ POST worker /render ─▶ Remotion renders Recap (25 s) + Social (9 s) + poster
                                                            │
host / phones / Roku ◀─ room update ◀─ POST server /internal/recaps/:id (status, file links)
```

- Every finished game gets a recap page right away: `/recap/<16-character random id>`.
- **Status shows up everywhere**:
  - The browser host podium shows "Making your recap video…", then a QR code.
  - The **Roku podium** shows the same box in the top-right corner, and then the QR code.
  - Phones show "Making your recap video…", then a **Watch your recap video** button.
  - The dashboard tags each game as queued, rendering, ready or failed, with a retry button.
- **Worker service** (`recap/worker.mjs`, Docker image with Chrome Headless Shell):
  - Renders one game at a time.
  - Keeps its queue on the volume, so a restart doesn't lose jobs.
  - Retries a failed render once.
  - Serves the files at `/videos/…` and deletes them after `KEEP_DAYS` (30).
- **Timing:** about 75–85 s per game here on 2 CPU cores, for both videos and the poster. On Railway, speed depends on the worker's CPU allowance (`CONCURRENCY=3`).
- **Privacy:** recap links are unguessable and marked noindex. They contain first names and votes, like the podium itself. Videos are deleted after 30 days, while the results stay on the recap page.

## Railway setup

| Service | Settings |
|---|---|
| `spicy-takes-server` | `DATABASE_URL`, `PUBLIC_URL`, `RECAP_WORKER_URL=http://recap-worker.railway.internal:8080`, `RECAP_SECRET`, `WORKOS_COOKIE_PASSWORD`. **To add:** `WORKOS_API_KEY`, `WORKOS_CLIENT_ID` |
| `recap-worker` | Root directory `/recap`, Dockerfile, volume `recap-videos` at `/data`, public domain for the video files, `RECAP_SECRET` (the same value as on the server), `CALLBACK_URL` (server URL), `PUBLIC_URL` (worker URL), `CONCURRENCY`, `KEEP_DAYS`, `FORMATS` |

### Turning on accounts (WorkOS)
1. In the WorkOS dashboard, open your application, go to **Redirects**, and add:
   - Redirect URI: `https://spicy-takes-server-production.up.railway.app/callback`
   - Sign-in endpoint (initiate login URL): `https://spicy-takes-server-production.up.railway.app/login`
   - Sign-out redirect: `https://spicy-takes-server-production.up.railway.app/`
2. In Railway, on `spicy-takes-server`, add the variables `WORKOS_API_KEY` (starts with `sk_`) and `WORKOS_CLIENT_ID` (starts with `client_`).
3. Railway redeploys the server. The server log line then says `accounts WorkOS`, and the site shows **Sign in** and **Create account**.

Until then, the site works without accounts: the sign-in buttons are hidden and `/login` explains that accounts aren't on yet.

## Local development
```bash
# server with a stand-in sign-in form (refused when NODE_ENV=production)
DEV_AUTH=1 RECAP_WORKER_URL=http://localhost:8091 RECAP_SECRET=dev PORT=8090 npm start
# worker using a local Chrome
cd recap && RECAP_SECRET=dev CALLBACK_URL=http://localhost:8090 PUBLIC_URL=http://localhost:8091 PORT=8091 \
  BROWSER_EXECUTABLE=/path/to/chrome node worker.mjs
# full website test: sign in, deck, schedule, invite page, host, 2 phones + 1 keyboard player, recap video, dashboard
python3 tools/site_sim.py http://localhost:8090 out --dev-login
```

## Data model (Postgres)
`users` (WorkOS user id, email, name, picture) · `decks.owner_id` · `schedules` (owner, start time, settings and preview as JSON, open room code) · `games` (owner, schedule, room, recap JSON, video status and file links).
