# 15 · Website, host accounts, scheduled games and automatic recaps

The server now runs a full website alongside the game. Anyone can still play and host without an account. A **free host account** (Better Auth, email and password, stored in our own database) adds saved decks, scheduled games with an invite page, and a list of past games with their recap videos.

## Pages

| Address | Who | What it does |
|---|---|---|
| `/` | Everyone | Landing page: join by code, host on this computer, make a deck, how it works, ways to play, account sign-up |
| `/?room=CODE`, `/play` | Players | The controller. Works on phones **and computers**. On a computer: **A / D** (or ← →) to vote, **↑ ↓** or **0–9** to set the guess, **Enter** to lock in |
| `/host` | Hosts | Browser host screen for a TV, laptop, projector or video call. Signed-in hosts see **Your decks** in the lobby. Rooms opened from a scheduled game show its name |
| `/create` | Everyone | Deck creator. Signed in: the deck is saved to your account (no edit link needed). Anonymous: same as before, with a private edit link |
| `/login`, `/signup`, `/logout` | Hosts | Email and password sign-in and sign-up (also `/login?signup=1`), and POST-only sign-out. Better Auth serves its API under `/api/auth/*` |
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

## Game recap: animated, in the browser

Recap **videos are switched off** (Dec 11): rendering one MP4 per game doesn't scale cheaply. Instead, every finished game gets an **animated recap page** at `/recap/<16-character id>`. The browser plays it straight from the results, so there's nothing to render, nothing to store and nothing to wait for. It's ready the moment the podium appears.

| Scene | What it shows | Length |
|---|---|---|
| Intro | Game name, date, every player's avatar popping in | 4.2 s |
| One per take | The take. Everyone's avatar drops onto **Disagree** or **Agree**. The split bar fills from 50/50 to the real split, with a gold line at the room's average guess. The verdict stamp slams down, then the closest guess appears | 6.2 s each |
| Awards | The award cards flip in | about 5 s |
| Podium | 3rd, 2nd, then 1st rise, scores count up, confetti, fanfare | 6.2 s |
| End | Replay, Share, Every take, Host a game | stays |

- **Controls:** tap the right side or press → to go forward, tap the left side or press ← to go back. Space or the button pauses. The progress bar works like Instagram stories. It pauses when the tab is hidden.
- **Sound:** off by default; same cues as the game.
- **Reduced motion:** with reduced motion turned on in the device settings, everything appears without animating.
- **Full results:** the page also lists every take (split, average guess, who voted which way) and the final scores.
- **Where it shows up:**
  - **Browser host podium:** a QR code ("Scan to replay the game") and a **▶ Play the recap** button that plays it full screen on the TV or laptop (`?tv=1`).
  - **Roku podium:** the same QR code.
  - **Phones:** **▶ Replay the game**.
  - **Dashboard:** **▶ Replay recap** for every past game.
- **Length:** a 5-take game plays in about 45 seconds.

### Recap videos (off, kept for later)
The Remotion worker (`recap/worker.mjs`, the `recap-worker` service) is still in the repo and on Railway, but it's **asleep**: the service has app sleeping turned on, and the server has `RECAP_WORKER_URL` empty. To bring videos back, set `RECAP_WORKER_URL=http://recap-worker.railway.internal:8080` on the server. The worker renders 3 games at a time (`JOBS=3`, `CONCURRENCY=2`), and the recap page then also offers a download. Remotion still makes the trailers by hand: `cd recap && npx remotion render src/index.jsx Trailer out/trailer.mp4`.

## Railway setup

| Service | Settings |
|---|---|
| `spicy-takes-server` | `DATABASE_URL`, `PUBLIC_URL`, `RECAP_WORKER_URL` (empty = videos off), `RECAP_SECRET`, `WORKOS_COOKIE_PASSWORD` (kept as the account session secret; `BETTER_AUTH_SECRET` takes over if you ever add it) |
| `recap-worker` (asleep) | Root directory `/recap`, Dockerfile, volume `recap-videos` at `/data`, public domain for the video files, `RECAP_SECRET` (the same value as on the server), `CALLBACK_URL` (server URL), `PUBLIC_URL` (worker URL), `CONCURRENCY`, `KEEP_DAYS`, `FORMATS` |

### Accounts (Better Auth)
- Hosts sign up with a name, email and password on `/signup`. No outside service, keys or redirect setup.
- Accounts live in four tables in the same Postgres database: `auth_user`, `auth_session`, `auth_account` (password hashes) and `auth_verification`. The server creates them at startup.
- Sessions last 30 days. Sign-in is limited to 8 tries a minute per IP, sign-up to 5.
- Allowed addresses: `www.playspicytakes.com`, `playspicytakes.com`, the Railway address and `PUBLIC_URL`. Add more with `AUTH_TRUSTED_ORIGINS` (comma-separated).
- **Not yet:** password reset and email verification. Both need an email sender (for example Resend), which means one API key. Until then, a host who forgets their password can't recover the account.

### Domain
`www.playspicytakes.com` is the main address. Squarespace DNS can't point the bare domain at Railway, so `playspicytakes.com` forwards to `www` in Squarespace's domain settings. Once the domain is live, set `PUBLIC_URL=https://www.playspicytakes.com` so QR codes and invite links use it.

## Local development
```bash
# server (accounts use a local SQLite file next to the store when DATABASE_URL isn't set)
RECAP_WORKER_URL=http://localhost:8091 RECAP_SECRET=dev PORT=8090 npm start
# worker using a local Chrome
cd recap && RECAP_SECRET=dev CALLBACK_URL=http://localhost:8090 PUBLIC_URL=http://localhost:8091 PORT=8091 \
  BROWSER_EXECUTABLE=/path/to/chrome node worker.mjs
# full website test: sign in, deck, schedule, invite page, host, 2 phones + 1 keyboard player, recap video, dashboard
python3 tools/site_sim.py http://localhost:8090 out
```

## Data model (Postgres)
`users` (account id, email, name, picture; filled from `auth_user` on sign-in) · `decks.owner_id` · `schedules` (owner, start time, settings and preview as JSON, open room code) · `games` (owner, schedule, room, recap JSON, video status and file links).
