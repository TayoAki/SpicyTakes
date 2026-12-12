# Spicy Takes: UI and flow specification

Spicy Takes is a party game in the spirit of "Unpopular Opinions" apps. It has three ways to play:

- **Play with Phones** (main mode, Kahoot/Mentimeter-style): the Roku or any browser is the big screen, everyone joins on their phone with a code or QR, votes their real opinion and **predicts how the room voted**. Players can write takes live, and anyone can build decks on the web. See docs 12–13.
- **Pass the Remote** (offline): one remote passed around, secret votes, and the smaller side scores.
- **Solo**: you against the crowd estimate.

This folder documents every screen flow. Each flow doc covers the purpose, a rendered mockup of our screen, a layout spec with exact coordinates, remote-control mapping, states, the Mobbin reference UI that informed it, and the source file that implements it.

## Flow map

```mermaid
flowchart LR
    Launch[Splash] --> Home
    Home -->|Party Game| Setup[Player setup]
    Home -->|Solo| Decks
    Home -->|How to Play| HowTo
    Home -->|Settings| Settings
    Setup --> Decks[Deck picker]
    Decks -->|party| Take[The take]
    Take --> Handoff[Pass the remote]
    Handoff --> Vote[Secret vote]
    Vote -->|Mind Reader on| Guess[Guess agree count]
    Guess --> NextVoter{More voters?}
    Vote -->|Mind Reader off| NextVoter
    NextVoter -->|yes| Handoff
    NextVoter -->|no| Reveal
    Reveal --> Score[Scoreboard]
    Score -->|more rounds| Take
    Score -->|last round| Final[Final results]
    Decks -->|solo| SoloVote[Solo vote]
    SoloVote --> SoloReveal[Crowd reveal]
    SoloReveal -->|more rounds| SoloVote
    SoloReveal -->|last round| SoloFinal[Unpopularity score]
    Final -->|Play again| Take
    Final -->|Home| Home
    SoloFinal --> Home
```

## Documents

| # | Flow | Screens | Implementation |
|---|------|---------|----------------|
| 00 | [Design system](00-design-system.md) | Tokens, type, focus, safe areas | `components/common/Utils.brs`, `components/widgets/*` |
| 01 | [Launch and Home](01-launch-and-home.md) | Splash, Home | `HomeView` |
| 02 | [Party setup](02-party-setup.md) | Player grid, keyboard, player menu | `SetupView` |
| 03 | [Deck picker](03-deck-picker.md) | Deck selection | `DeckView` |
| 04 | [How to play](04-how-to-play.md) | Rules | `HowToView` |
| 05 | [Settings](05-settings.md) | Options | `SettingsView` |
| 06 | [Round loop](06-round-loop.md) | The take, handoff, vote, mind-reader guess | `TakeView`, `HandoffView`, `VoteView` |
| 07 | [Reveal and scoring](07-reveal-and-scoring.md) | Verdict screen, scoring rules | `RevealView`, `MainScene.showReveal` |
| 08 | [Scoreboard and final results](08-scoreboard-and-final.md) | Scoreboard, podium, awards | `ScoreView`, `FinalView` |
| 09 | [Solo mode](09-solo-mode.md) | Solo vote, crowd reveal, unpopularity score | `VoteView`, `RevealView`, `FinalView` (mode `solo`) |
| 10 | [Back key and dialogs](10-back-and-dialogs.md) | Quit dialog, navigation rules | `MainScene.onKeyEvent` |
| 11 | [Playtest report](11-playtest-report.md) | Simulated games, bugs, design and pacing gaps | `tools/sim_drive.py`, `tools/balance_sim.py` |
| 12 | [Live mode: architecture, API, scoring](12-live-architecture.md) | Server, Roku polling, WebSocket API, Predict-the-room scoring, safety | `server/`, `components/LiveTask.*` |
| 13 | [Live mode screens](13-live-screens.md) | Phone controller, Roku and browser hosts, deck creator (with Kahoot/Mentimeter references) | `server/public/`, `views/Live*View.*` |
| 14 | [Motion, sound and recap videos](14-motion-and-recaps.md) | Motion kit across Roku, web host and phones, plus Remotion recaps from real games | `recap/`, `art/motion-kit/` |
| 15 | [Website, accounts, scheduling, auto recaps](15-website-accounts-scheduling.md) | Landing, dashboard, scheduled games with invite pages, WorkOS AuthKit, recap worker | `server/site.js`, `server/auth.js`, `server/recaps.js`, `recap/worker.mjs` |
| 16 | [100-user load test](16-load-test.md) | Results, what broke, what changed | `tools/loadtest.js`, `tools/loadtest_accounts.js` |
| 17 | [Pitch rounds](17-pitch-rounds.md) | Dealt takes, prep, slides, before/after votes, swing scoring, Q&A | `server/pitchgame.js`, `server/pitch.js`, `public/host-pitch.js`, `public/phone-pitch.js` |
| 18 | [Story Rounds](18-story-rounds.md) | Vote, a 2-minute animated story defending the take, vote again | `server/storygame.js`, `server/public/story-player.js`, `tools/stories/` |
| 19 | [AI players](19-ai-players.md) | Up to 4 server-side players with Easy / Medium / Sharp skill | `server/bots.js` |

## Game rules in one paragraph

2 to 8 players share one remote. Each round, the TV shows a take from the chosen decks. The remote is passed around; each player votes privately (LEFT = Disagree, RIGHT = Agree) and, if Mind Reader is on, guesses how many players agree. The reveal shows who stood where. Players on the smaller side get **+2**. If you were the *only* one on the smaller side (3+ players), you get **+1** more (Lone wolf). An exact Mind Reader guess is **+1**. Ties and unanimous votes give no unpopular bonus. Most points after the last round is "the most unpopular".

## About the references

Mobbin's library covers iOS and web, not TV. The references show the patterns we borrowed (poll result bars, trivia answer tiles, leaderboards, celebration screens, streaming-app home layouts). Each doc explains how that pattern was adapted for a 10-foot, remote-only screen. Reference images are in `references/`, and every one links back to its screen on Mobbin. One search came up empty: Mobbin had no "pass the device to the next player" screen, so the handoff screen is designed from first principles (see flow 06).

Screens in `mockups/` are **captures of the running channel** (illustrated edition) from the brs-engine Roku simulator. They are not captures from a physical Roku. The source artwork is in `../art/` (see [Illustrations](00-design-system.md#illustrations)). The v1 placeholder renders can be regenerated with `tools/mockups_v1.py`.
