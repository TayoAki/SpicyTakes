# 13 · Live mode screens: phone, big-screen hosts, deck creator

All screenshots below are from **simulated games**: the Roku channel running in the brs-engine simulator with bot phones, and the web apps running in headless Chrome with three phones. They aren't hand-made mockups.

## Join flow

| Step | Phone | Host (TV or browser) |
|------|-------|----------------------|
| 1 | Scan the QR or open the site and type the 4-letter code | Shows the QR, the site address and the code |
| 2 | Pick a name (max 12) and a color (12 options, unique per room) | The name pops into the lobby |
| 3 | "You're in!" waiting card | Host starts when 2+ players have joined |

<img src="live/phone-join.jpg" width="230"> <img src="live/phone-lobby.jpg" width="230">

![Roku lobby](live/roku-lobby.jpg)

**Roku lobby** (`LiveLobbyView`): QR at 150,90 (360 px) · code at 120 px in `gold` · players as 90 px chips, 6 per row · a "This game" card with decks and rules · three buttons: **Start game** (disabled under 2 players), **Players write takes: On/Off**, and **Add deck code** (opens the Roku keyboard).

![Web host lobby](live/web-host-lobby.jpg)

**Browser host lobby** (`/host`): the same content plus full settings: deck toggles, deck code field, takes (5–15), timer (15–60 s) and the writing round toggle. Clicking a player removes them. **Enter** starts the game. The 1920×1080 stage scales to any window, so a laptop on a TV via HDMI or a smart-TV browser works as the big screen.

## Writing round (optional)

<img src="live/phone-write.jpg" width="230">

![Roku writing round](live/roku-write.jpg)

Phones get a textarea (120 chars) with a counter, "Submit (2 left)", and a sealed-envelope confirmation. The host shows the countdown dial, "X of Y takes written", and players' chips lighting up as they finish. It ends when everyone has written, after 75 s, or when the host presses OK.

## A take

| Phone: vote | Phone: chosen + guess | Phone: locked |
|---|---|---|
| <img src="live/phone-vote.jpg" width="220"> | <img src="live/phone-vote-chosen.jpg" width="220"> | <img src="live/phone-locked.jpg" width="220"> |

Phone controller, top to bottom:
1. Your badge, name and score, plus a timer bar.
2. The take (so people with poor sightlines can read it).
3. **1 · What do you really think?** Big Disagree / Agree buttons with the thumb stickers. The chosen side gets a cream outline and the other dims.
4. **2 · Read the room: what % agrees?** A 72 px gold percentage and a slider (0–100, step 5) labeled Nobody / Half / Everyone.
5. **Lock it in.** It stays disabled until a side is chosen, and answers can't be changed once locked.

![Roku question](live/roku-question.jpg)

**Big screen during a take:** "TAKE 1 OF 5" with a deck pill ("Written in this room" for player takes) · the take at 76 px with the mic sticker · the countdown dial · "3 of 4 locked in" · player chips that light up when locked (who answered, never what) · **End voting** (OK / Enter).

## Reveal

![Roku reveal](live/roku-reveal.jpg)
![Web reveal](live/web-host-reveal.jpg)

- The split bar animates from both ends. A **gold line** marks the room's average guess, so everyone can see how well the room read itself.
- **Verdict** stamps in large: HIVE MIND / LONE WOLF / UNPOPULAR TAKE / SPLIT DECISION.
- An info card shows the room's guess, the best reader ("Best read: Sam · perfect!"), the global crowd estimate, and "Written by someone in this room" for player takes.
- A per-player table shows vote, guess and points, sorted by points.

<img src="live/phone-result.jpg" width="230">

The phone shows **+1,123**, "The room: 33% agree. You guessed 30% (3 off).", an "Your take was UNPOPULAR. Respect." line when you were in the minority, and your rank.

## Leaderboard and podium

![Roku leaderboard](live/roku-leaderboard.jpg)
![Roku podium](live/roku-podium.jpg)
![Web podium](live/web-host-podium.jpg)

<img src="live/phone-podium.jpg" width="230">

The podium headline is "Jo reads the room best!" (or "Sam & Jo tie for the win!"), with up to 4 award cards, one per player, and **Play again** (same room, same players, back to the lobby) or **Home / New room**.

## Deck creator (`/create`)

<img src="live/creator-edit.jpg" width="420"> <img src="live/creator.jpg" width="420">

- A title, then a numbered list of takes with 120-character counters and × to remove. "+ Add a take" and idea chips help people get started.
- **Save deck** gives you a 6-character **deck code** and a private **edit link** (the secret is in the `#edit=` hash). Opening a deck without the edit link offers "Save as my own copy".
- To play it: **Add deck code** on the Roku lobby (keyboard dialog) or the deck code field on the web host. Custom decks mix with built-in decks.

## Reference UI

| Reference | What we borrowed | What we changed |
|-----------|------------------|-----------------|
| [Kahoot!: joining with a PIN](https://mobbin.com/flows/62537fdd-0bc9-408c-b39f-fa6b2ed55cf0) <br> <img src="references/live-kahoot-join-pin.jpg" width="200"> <img src="references/live-kahoot-nickname.jpg" width="200"> | A one-field PIN screen and a nickname step, with the host's screen as the source of the code | Code, name and color on one screen. A QR link pre-fills the code, so most people only type a name |
| [Kahoot!: help, where to find the PIN or QR](https://mobbin.com/flows/7cd8e7c3-6777-4a7d-be01-99d88871d749) <br> <img src="references/live-kahoot-help-pin-qr.jpg" width="200"> | The host screen shows both a big PIN and a QR | Same pairing on the TV and web lobby, plus the site address for people who'd rather type |
| [Kahoot!: true/false result](https://mobbin.com/screens/f1b8b048-fef6-42fa-b2b5-007772c8f906) <br> <img src="references/live-kahoot-truefalse-result.jpg" width="200"> | Two giant colored answer blocks and a big "+930" points moment | Our two blocks are Disagree / Agree with sticker art. Points are "+1,123" with how far off your guess was |
| [Kahoot!: answer feedback](https://mobbin.com/screens/f2ffc16e-c565-4eb7-88dd-737c079039ac) <br> <img src="references/live-kahoot-answer-correct.jpg" width="200"> | Immediate per-player feedback on the phone, while the big screen tells the room's story | There's no "correct" answer. Feedback is how well you read the room, plus an "unpopular" badge |
| [Kahoot!: question creator](https://mobbin.com/screens/f4bc3527-1ea4-4aaa-a1d0-53bf01bd1faf) <br> <img src="references/live-kahoot-creator-question.jpg" width="200"> | Building your own content in a simple list editor | A take is just one line, so the creator is a fast numbered list with idea chips instead of a slide editor |
| [Canva Live: QR and code banner](https://mobbin.com/screens/30b80009-3b2c-42e7-888e-a1585e954bb5) <br> <img src="references/live-canva-qr-join-banner.jpg" width="380"> | Mentimeter-style "scan the QR or visit the site and enter the code" join banner on a presentation screen | We used it for the lobby layout: QR left, address and code right |
