# 11 · Playtest report: simulated games and the gaps to fill

**What was run:** the actual channel package, in the [brs-engine](https://github.com/lvcabral/brs-engine) Roku simulator (SceneGraph support, v2.7.3), driven by scripted remote presses over ECP, with a screenshot after each step. Scoring balance was then stress-tested with 20,000 simulated rounds per group size.

| Session | Setup | Result |
|---------|-------|--------|
| Party game | 4 players, 8 rounds, Everyday + Food, Mind Reader on | Completed with no runtime errors |
| Solo game | Settings → 5 takes, Back mid-game → Keep playing | Completed |
| Stress test | 8 players with long names (9–11 letters), remove + rename, 7-vs-1 round, quit | Completed. Found the color and rename bugs |
| Relaunch | Restarted the simulator with saved data | Players, decks, settings and votes all came back |
| Monte Carlo | 2–8 players × 20,000 rounds, votes drawn from each take's crowd % | See [§3](#3-game-design-gaps-the-big-ones) |

The simulator is close to a Roku but is not one. Treat this as a strong pre-check: timing, fonts and system dialogs still need a check on real hardware.

---

## 1 · Bugs found and already fixed

| # | Bug | Cause | Fix (in `dist/SpicyTakes.zip`) |
|---|-----|-------|------------------------------|
| 1 | **Every screen after Home was invisible** (it still took input) | One fade animation was reused across screens. Its interpolator stayed bound to the old view, so each new view stayed at opacity 0 | `MainScene.go()` creates a fresh fade per view and removes the previous one |
| 2 | Home tagline cut off ("The party game where the …") | Label box 90 px tall, needed about 110 | 120 px tall |
| 3 | Deck description cut off ("small talk. The …") | 140 px box for 3 lines | 170 px |
| 4 | Solo title description cut off ("Perfectly …") | 80 px box for 2 lines | 110 px |
| 5 | Confetti crossed the headline and the big score | Random placement over the whole top area | Confetti kept to the side margins |

| Before (bug 1) | After |
|---|---|
| ![](playtest/bug-blank-setup.jpg) | ![](playtest/fixed-decks.jpg) |

## 2 · Bugs found, not fixed yet

| # | Bug | Evidence | Suggested fix | Effort |
|---|-----|----------|---------------|--------|
| B1 | **Player colors are tied to list position.** Removing Christopher repainted everyone (Alexandria went from teal to orange) | ![](playtest/colors-before.jpg) ![](playtest/colors-after-remove.jpg) | Save `{name, colorIndex}` per player and give a new player the first unused color | S |
| B2 | **Ties are ranked as if they weren't.** On the scoreboard (1-1-1 shown as 2nd, 3rd, 4th) and the podium (Priya and Jo both 5 pts, shown 2nd and 3rd). A tie for first still says "X is the most unpopular!" | ![](playtest/party-final-ties.jpg) | Use competition ranking (1, 2, 2, 4). Shared podium step. Headline "Sam & Priya tie for most unpopular!" | S |
| B3 | **One player can win several awards** (Sam got Certified Contrarian and Mind Reader) | same screenshot | Hand out awards greedily, skipping players who already have one. Fall back to the next best | S |
| B4 | **Rename put new text in front of the old name** ("XX" + "Alexandria") | ![](playtest/rename-prefix.jpg) | The cursor starts at position 0. Start Rename with an empty field and show the old name in the message line. Check on hardware | S |
| B5 | Names over 12 characters are cut silently after Save | – | Set the keyboard's `maxTextLength` (via its `textEditBox`) to 12 so it stops input | XS |
| B6 | The final screen shows only the top 3. With 8 players, 5 people never see where they finished | ![](playtest/party-final-ties.jpg) | Add a compact "Full standings" strip, or put a Scores button next to Play again | M |
| B7 | **Takes repeat across games.** Every game reshuffles the whole pool, so "Play again" can deal the same takes | `MainScene.startGame` | Store the IDs of seen takes in the registry and deal unseen ones first | S |
| B8 | The manifest declares `supports_input_launch=1`, but nothing handles `roInputEvent` | `manifest`, `main.brs` | Remove it, or handle input/deep links. It can fail Roku certification as is | XS |

## 3 · Game design gaps (the big ones)

Results from `tools/balance_sim.py` (20,000 rounds per group size, votes drawn from each take's crowd %):

| Players | Rounds where nobody gets the unpopular bonus | Ties | Unanimous | Lone wolf among scoring rounds |
|---|---|---|---|---|
| 2 | **100%** | 43% | 57% | 0% |
| 3 | 35% | 0% | 35% | **100%** |
| 4 | **53%** | 28% | 24% | **100%** |
| 5 | 17% | 0% | 17% | 43% |
| 6 | 34% | 22% | 12% | 42% |
| 7 | 9% | 0% | 9% | 24% |
| 8 | 24% | 18% | 7% | 23% |

The 4-player game played out exactly like this: rounds 1 and 8 were split decisions, 2 and 7 were hive mind, and every unpopular round was a 3-vs-1 lone wolf.

| # | Gap | Why it matters | Recommendation |
|---|-----|----------------|----------------|
| **D1** | **2-player games can never score "unpopular"** | Setup allows 2 players, but every round is a tie or unanimous. Only Mind Reader points exist | Require 3+ players for Party, or add a 2-player variant (e.g. "Predict your partner": each person guesses the other's vote) |
| **D2** | **Even-sized groups stall.** At 4 players, more than half the rounds give nobody the unpopular bonus | Long stretches with no scoring kill party energy | **Crowd tiebreak**: on a tie or unanimous vote, anyone who voted against the crowd estimate gets +1 ("Against the world"). It uses data the game already has, and it makes unanimous rounds interesting too |
| **D3** | **The scoring rewards lying.** Points go to the smaller side, so players who catch on will vote for whatever they think others won't pick, not what they believe | It breaks the premise ("unpopular *opinions*"), and once a group sees it, the game turns into a guessing game | Pick one: **(a) Hot Seat**: one player gives their real opinion; everyone else predicts it, plus the group split. Points for reading people, none for lying. **(b) Defend it**: after the reveal, the minority gets 30 s to argue; the majority votes whether anyone was persuaded, and the unpopular points depend on it. (a) fixes the incentive, (b) adds the debate this genre is known for |
| **D4** | **No debate moment.** The flow goes reveal → scoreboard with no prompt to argue | Arguing is the fun of hot-take games, and right now it only happens if the group starts it | A "Defend your take" beat on the reveal: a 30 s timer, the minority's names large, and Skip / Done buttons |
| D5 | **Lone wolf means nothing at 3–4 players.** It applies to 100% of scoring rounds | It's a constant +1, not a bonus | Only apply it at 5+ players, or replace it with "Bold take": a bonus when your side is also against the crowd estimate |
| D6 | **Mind Reader is about as valuable as being unpopular.** A sensible guess hits 29–44% of the time, worth about 0.38 points per player per round, versus about 0.35 from unpopular takes at 4 players | Guessing competes with the main mechanic | Halve its weight (alternate rounds), or make it "guess within ±0 = +1, but only if you were in the minority" |
| D7 | **Fixed voting order.** Player 1 always votes first and is implicitly the reader | Same rhythm every round. No reader role | Rotate the starting player each round, and show "Reader: Jo" on the take screen |

## 4 · Pacing and remote-ergonomics gaps

| # | Gap | Measured | Recommendation |
|---|-----|----------|----------------|
| P1 | **Lots of remote passing** | 3 players: 24 handoffs per 8-round game. 8 players: **64**. About 20–47 button presses per round | **Phone voting** (QR code → web page → room code) for simultaneous secret votes, with pass-the-remote as the offline fallback. This is the single biggest upgrade |
| P2 | Mind Reader adds 2–3 presses per player per round | Roughly +40% presses | Default it **off** for 6+ players, or offer a "Quick game" preset |
| P3 | Adding a player takes 8+ presses plus typing (OK → type → Down ×4 → OK on Save) | ![](playtest/keyboard-save.jpg) | Add a "Quick start: Player 1–4" option, keep using the saved roster (persistence works), and suggest the last group's names |
| P4 | 8 rounds is the same for 3 and 8 players | At 8 players a game takes about 15 minutes of voting | Default rounds by group size (3–4 players: 10, 5–6: 8, 7–8: 6) |
| P5 | No way to skip a dud take | – | Add "Skip this take" (Options ✱ key) on the take screen |

## 5 · UX and visual gaps

| # | Gap | Evidence | Recommendation |
|---|-----|----------|----------------|
| U1 | **The players who scored aren't highlighted** on the reveal. All chips look the same | ![](playtest/eight-reveal.jpg) | Gold ring and a "+2" or "+3" badge on the chips of scoring players |
| U2 | **A near 50/50 split is labeled POPULAR** (52%) | ![](playtest/solo-coinflip.jpg) | Add a "COIN FLIP" verdict for 45–55% |
| U3 | Solo has no stakes between rounds | – | A running "against the crowd" streak, a best score saved across sessions, and a "Daily Take" |
| U4 | The quit dialog's "Scores will be lost" is misleading in solo | ![](playtest/quit-dialog.jpg) | Mode-specific copy |
| U5 | The Home focus ring touches the tagline | ![](playtest/fixed-home.jpg) | Move the menu down 10 px |
| U6 | No audio at all | – | Short sounds for lock-in, reveal and fanfare, plus a mute setting |
| U7 | Custom labels aren't read by Roku's Audio Guide | – | Set accessibility text on key controls, and test with Audio Guide on |

## 6 · Content gaps

| # | Gap | Recommendation |
|---|-----|----------------|
| C1 | 80 takes, 16 per deck. With 2 decks and 8 rounds, the deck pool is used up after about 4 games | Aim for 60+ takes per deck before launch, and add seen-take tracking (B7) |
| C2 | Crowd numbers are editorial seeds. Device votes only change them on that TV | A small vote-count API (POST vote / GET totals), called from a `Task` node |
| C3 | "Extra Spicy" has no content rating, and there's no family filter | Rating per deck, plus a "Family mode" setting that hides spicy decks |
| C4 | English only | Pull strings into a translation file before content grows |

## 7 · Before the Channel Store

- Run on real hardware: a low-end Roku Express and a 4K device. Check frame rate during the reveal animations and the system dialogs.
- Fix B8 (input launch), and add store artwork and a privacy statement (names and votes stay on the device).
- Add crash and event analytics if you want playtest data from real living rooms.

---

## Recommended order

1. **Design decisions first** (they change screens): D3 core mechanic (Hot Seat vs. Defend it), D1 2-player rule, D2 crowd tiebreak.
2. **Quick bug pass**: B1–B5, B7, B8, U1, U2 (about a day of work).
3. **Pacing**: P2, P4, P5, then explore P1 (phone voting) as the v1.1 headline feature.
4. **Content**: C1 and C3 before any public release.
