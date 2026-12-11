# 16 · 100-user load test (Dec 11, 2026)

Two simulations of 100 people each, plus real browsers playing at the same time.

| Run | Where | People | Flows |
|---|---|---|---|
| **Live game** (`tools/loadtest.js`) | Production on Railway | 10 hosts · 75 players in 10 rooms · 5 deck makers · 10 visitors | Rooms of 3–12 players, takes written by players, custom decks, Play again, late joiners, players losing signal and coming back, leavers, AFK voters, bad input, a 13th player trying to join a full room, recap videos |
| **Accounts and scheduling** (`tools/loadtest_accounts.js`) | Local server (run before the move to Better Auth, with a stand-in sign-in) | 10 hosts · 90 guests | Sign in, dashboard, decks saved to the account, schedule and edit a game (all three preview levels), invite pages, calendar file, access rules, open the room, join from the invite page, play, past games, sign out |
| **Real browsers** (`tools/web_sim.py`) | Production, started during the busiest moment | 1 browser host + 3 phones per run, 1–2 runs per pass | The real pages, clicked end to end, including a writing round |

## Final results

**Live game (production, final run, 6.5 minutes)**

| | Result |
|---|---|
| People | 100 (10 hosts, 75 players, 5 deck makers, 10 visitors) |
| Games finished | 12 of 12 (10 rooms, 2 of them played again) |
| Checks | **28 kinds, 0 failing**. Totals include 347 accepted votes, 85 player podiums matching the host's scores, 10 of 10 reconnects back in the game, and 19 invalid votes plus 4 overlong takes correctly refused |
| Requests | 2,590 HTTP requests: p50 73 ms, p95 about 105 ms. Most of that is network time from the test machine, about 65 ms each way |
| Live updates | 596 actions: acknowledged in p50 65 ms, p99 94 ms. 897 host-to-player updates: p50 64 ms, p95 70 ms, worst 102 ms |
| WebSockets | 95 connections, 0 errors, 1 connection closed by the network (the real client reconnects automatically) |
| Game server load | **Peak 0.17 CPU core and 250 MB of memory** for all 100 people |
| Recap videos | 12 of 12 ready. 28–36 s for the first games to finish. **The slowest wait was 99 s**, when 10 games finished within about 2 minutes |
| Recap worker load | Peak 10.7 CPU cores and 3.1 GB of memory (limit 24 and 24) |
| Real browsers | Browser game during the load: no errors |

**Accounts and scheduling (local): 100 people, 1,161 checks, 0 failing**, in about 1 minute.
- **Preview levels:**
  - "Just the time" hid the decks from all 36 guests who were checked.
  - "The decks" showed names without takes to all 27.
  - "Every take" showed every take to all 27.
- **Access rules:**
  - Anonymous visitors got 401 when they tried to edit, open or delete a game.
  - Other signed-in hosts got 404 on someone else's game or deck.
  - The dashboard redirects to sign-in when signed out.
  - Signing out really ends the session.
- **Rooms:** opening the room twice returns the same room, and the room carries the schedule's name and the host's deck.
- **Capacity:** the 13th guest of a full room was turned away.
- **Dashboard:** every game appears in the host's past games.

## What the test found, and what changed

| # | Found | Fix |
|---|---|---|
| 1 | **Rate limits could be bypassed**: the per-IP limiter trusted the first `X-Forwarded-For` entry, which any client can set | The limiter keys on Railway's `X-Real-IP`, which the edge overwrites. A spoofed header is now limited (checked locally: 429 after 10 deck saves) |
| 2 | **Recap queue**: one video at a time, so when 10 games ended together the last host waited **228 s** on the podium | The worker renders **3 games at once** and sends the main recap as soon as it's done, before the 9-second clip. Slowest wait: **74 s**, then 99 s with fewer tabs per game (fix 3) |
| 3 | **One video failed under the heavier settings** (`EAGAIN`: the container ran out of process slots with 3 games × 4 browser tabs). Its retry ran 4 s later into the same crunch | 2 tabs per game. Retries are spaced 10 s and 20 s apart, up to 3 tries, and a retry waits until no other video is rendering. The final run had no failures |
| 4 | **Host lobby rebuilt the whole screen** whenever a player joined, so a host's click could land mid-redraw. In the browser run, the "Players write takes" toggle didn't stick | Only the player list, count and Start button update when people join. The settings area stays put |
| 5 | **Phone write screen** rebuilt the text box after each submitted take, so anything typed during the redraw was lost | What you're typing is kept across redraws, and a rejected take is put back in the box |
| 6 | The first podium update reached phones a moment before the recap entry was attached | The recap entry is attached before the update goes out |

The tests themselves needed a few fixes along the way (a busy-wait, an unquoted CSS selector, a race in the host bot, overflow ordering). None of those were app bugs.

## Notes
- The test machine's outgoing IP changes on every request, so the per-IP limits never triggered against production from here. Locally, with a fixed IP, they trigger after 10 deck saves. A secret header (`LOADTEST_TOKEN`) let the simulation skip the limits. **It is switched off again** (the variable is empty, so the bypass is disabled).
- **Accounts weren't tested against WorkOS itself**, since the keys aren't added yet. The stand-in sign-in uses the same session handling, routes and checks.
- **Next limit to watch:** recap rendering. With 3 games at a time, one worker clears about 3 games every 30–40 s. For much larger events (50+ games ending together), add worker replicas. The volume ties the worker to one replica, so this would mean moving videos to a Railway bucket first. Another option is `FORMATS=Recap` to skip the clip.

## Update: recap videos switched off
After this test, recap videos were replaced by an animated in-browser recap (see [15](15-website-accounts-scheduling.md)). That removes the one part that didn't scale cheaply: every game's recap is ready instantly, with no rendering. The worker is asleep and can be turned back on.

## Running it
```bash
# live game, 100 people (needs LOADTEST_TOKEN set on the server to skip per-IP limits)
node tools/loadtest.js https://YOUR-SERVER out.json --token TOKEN
# accounts + scheduling, 100 people (local: LOADTEST_TOKEN=... npm start)
node tools/loadtest_accounts.js http://localhost:8090 out.json --token TOKEN
# real browsers
python3 tools/web_sim.py https://YOUR-SERVER outdir
```
