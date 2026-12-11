# 12 · Live mode: architecture, API and scoring

Live mode turns Spicy Takes into a Kahoot / Mentimeter-style game: **one big screen hosts, everyone plays on their own phone.** A single Node.js server powers every client:

```mermaid
flowchart LR
    subgraph host["Big screen (host)"]
      R["Roku channel: Play with Phones"]
      W["Browser host: /host"]
    end
    subgraph players["Players"]
      P1["Phone"] & P2["Phone"] & P3["Phone"]
    end
    C["Deck creator: /create"]
    S[("Spicy Takes server: Node + Express + ws")]
    DB[("Postgres: decks, vote totals")]
    R -- "HTTPS poll ~1 s + actions" --> S
    W -- WebSocket --> S
    P1 & P2 & P3 -- WebSocket --> S
    C -- HTTPS --> S
    S --> DB
```

| Piece | Where | Notes |
|-------|-------|-------|
| Server | `server/index.js` | HTTP API, WebSocket at `/ws`, static web apps, QR images. Single process. Rooms live in memory and expire after 2 h idle |
| Game engine | `server/game.js` | Pure state machine with no I/O. Unit-tested (`npm test`) |
| Storage | `server/store.js` | Postgres when `DATABASE_URL` is set (Railway). JSON file otherwise (local dev). Holds custom decks and global vote totals |
| Content | `server/content.js` | Built-in decks from `data/opinions.json` (shared with the Roku channel), text checks and a word filter |
| Web apps | `server/public/` | `index.html` join + phone controller · `host.html` big-screen host · `create.html` deck creator. Plain JS, no build step |
| Roku host | `components/LiveTask.*`, `views/Live*View.*` | A Task node polls the server about once a second and sends host actions. The same art and the same coordinates as the rest of the channel |

### Why the Roku polls instead of using WebSockets
BrightScript has no WebSocket client. The Roku sends a quick `POST /api/rooms/:code/state` about every 0.9 s, and the server answers right away. That keeps the TV within about a second of the phones, costs almost nothing, and copes with flaky home Wi-Fi. The server also supports long-polling (`since` + no `wait`) for clients that want it. Browsers use WebSockets.

## Game phases

```mermaid
stateDiagram-v2
    [*] --> lobby
    lobby --> write: start (writing round on)
    lobby --> question: start
    write --> question: everyone wrote / timer / host
    question --> reveal: everyone answered / timer / host
    reveal --> leaderboard: host
    leaderboard --> question: host
    reveal --> podium: host (last take)
    podium --> lobby: play again
    lobby --> closed: host ends
```

- **Timers run on the server.** Clients get `endsAt` plus `serverNow` and count down locally, so phones and TVs stay in sync whatever their clocks say.
- **Writing round:** each player writes 1–3 takes (default 2) within 75 s. Room-written takes are shuffled and interleaved with deck takes, shown as "Written in this room", and never stored.
- **Late joiners** can join mid-game and play from the next take. Disconnected players are dimmed and don't block auto-advance.

## Scoring: "Predict the room"

Each take, every player does two things:
1. **Votes their real opinion** (Agree / Disagree).
2. **Guesses what % of the room agrees** (0–100 slider, steps of 5).

| Points | Rule |
|--------|------|
| Accuracy | `1000 × (1 − |guess − actual| / 50)`, floored at 0. An exact guess is 1000, 25 points off is 500, 50+ off is 0 |
| Speed | Up to +200 for answering early (only when accuracy > 0) |
| Being unpopular | **No points.** It's tracked for the "Most Unpopular" award and the "UNPOPULAR / LONE WOLF" verdicts |

Because your vote never affects your own points, there's no reason to lie. That fixes the incentive problem from the [playtest report](11-playtest-report.md#3-game-design-gaps-the-big-ones). It also scores in every round, including ties and unanimous votes, which fixes the dead-round problem.

**Verdicts:** HIVE MIND (unanimous) · LONE WOLF (one person on the small side, 3+ voters) · UNPOPULAR TAKE (smaller side) · SPLIT DECISION (tie).
**Awards** (one per player, given in order): Most Unpopular · Mind Reader (exact guesses, then closest) · Quick Draw (fastest average) · Mainstream Machine.
**Ties** share a rank on the leaderboard and podium ("Sam & Jo tie for the win!").

## Crowd estimate, now global
Every vote on a built-in or custom-deck take is added to `take_votes`. The reveal shows "Everyone who's played: N% agree". For built-in takes, the editorial seed counts as 50 virtual votes. For custom takes, it shows only after 5+ votes.

## HTTP API

| Method & path | Who | Body / query → response |
|---------------|-----|--------------------------|
| `POST /api/rooms` | host | `{hostType: "roku"\|"web", settings}` → `{code, hostToken, state}` |
| `GET /api/rooms/:code` | anyone | → `{phase, players, joinable}` (join-screen check) |
| `POST /api/rooms/:code/join` | phone | `{name, colorIndex}` → `{playerId, token, state}` |
| `GET\|POST /api/rooms/:code/state` | host/phone | `token, since, wait` → role-specific view (`wait: 0` = answer now) |
| `POST /api/rooms/:code/action` | host/phone | `{token, type, …}`. Host: `start`, `next`, `settings`, `addDeck`, `removeDeck`, `kick`, `again`, `end`. Phone: `answer {vote, predict}`, `write {text}`, `leave` |
| `GET /api/decks` | anyone | Built-in decks |
| `POST /api/decks` | creator | `{title, takes[]}` → `{code, editToken}` |
| `GET /api/decks/:code` | anyone | `x-edit-token` header optional → `{title, takes, canEdit}` |
| `PUT /api/decks/:code` | creator | Needs `x-edit-token` |
| `GET /qr/:code.png` | host | QR for `https://<server>/?room=CODE` |
| `GET /health` | Railway | `{ok, rooms}` |
| `WS /ws` | web clients | Send `{type:"hello", code, token}`, then `{type:"action", id, action:{…}}`. Receive `{type:"state", state}` and `{type:"ack", id, …}` |

**Views are role-specific.** The host view never includes anyone's vote during a question, only who has answered. A phone's view includes only its own answer. A unit test enforces both.

## Safety and limits
- Names max 12 chars, takes 8–120 chars, decks 3–100 takes, up to 12 players per room.
- Word filter on names, takes and deck titles (a short blocklist with leetspeak normalization; "Spicy" is safe). It's a first line of defense, not moderation. **Before public launch**, add a report button on room-written and custom takes, plus a review queue for decks that are shared widely.
- Per-IP rate limits: rooms 20/min, joins 30/min, decks 10/min, actions 120/min.
- All user text is rendered with `textContent` on the web and plain Labels on Roku, so there is no HTML injection.
- Deck edit links carry a secret token in the URL **hash** (never sent to the server in logs or referrers), and it's checked on `PUT`.

## Running it

```bash
npm install
npm start                      # http://localhost:8080   (PORT, DATABASE_URL, PUBLIC_URL optional)
npm test                       # game logic + end-to-end (Roku-style host + 3 WebSocket phones)
python3 tools/web_sim.py http://localhost:8080 out/    # headless browser game: creator, host, 3 phones
node tools/bot_phones.js http://localhost:8080 <roku-console.log> 4   # bots that join whatever room a Roku creates
```

The Roku reads its server address from `data/config.json` (`apiBase`). Point it at the deployed URL before packaging.
