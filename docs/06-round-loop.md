# 06 · Round loop: the take → handoff → secret vote → guess

This is the heart of party mode and repeats every round. The main design problem: **one remote, one shared screen, secret votes.** We solve it with a privacy handoff screen between voters and a vote screen that never shows earlier votes.

```mermaid
sequenceDiagram
    participant Room
    participant TV
    TV->>Room: THE TAKE (everyone reads)
    loop each player
        TV->>Room: Pass the remote to NAME (privacy screen)
        Room->>TV: NAME presses OK
        TV->>Room: NAME'S SECRET VOTE (LEFT/RIGHT, OK)
        opt Mind Reader on
            TV->>Room: How many agree? (LEFT/RIGHT, OK)
        end
    end
    TV->>Room: Reveal
```

**Implementation:** `TakeView.brs`, `HandoffView.brs`, `VoteView.brs`. State lives in `MainScene.brs` (`startRound`, `showHandoff`, `showVote`, `onVoteDone`).

---

## 6.1 The take

![The take](mockups/06-the-take.jpg)

| Element | Position | Size | Style |
|---------|----------|------|-------|
| "ROUND 3 OF 8" | 150, 80 | 30 | Poppins Bold, `muted` |
| Deck pill | 1470, 70 | 300 × 56 | Deck color, deck name in caps, `ink` |
| Card | 210, 180 | 1500 × 560 | `surface`. Enters with a 50 px rise and fade |
| ↳ "THE TAKE" | centered, +56 | 28 | `primary` |
| ↳ Opinion | +90, +110 | 1320 × 400 | Poppins Bold **80**, centered, wraps, in curly quotes |
| Instruction | centered, 790 | 34 | "Read it out loud. Then pass the remote for secret votes." |
| Start secret vote | 660, 880 | 600 × 96 | `primary`, focused |

OK starts the handoff for player 1. Back opens the [quit dialog](10-back-and-dialogs.md).

## 6.2 Handoff (privacy screen)

![Handoff](mockups/07-handoff.jpg)

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Progress text | 150, 80 | 30 | "ROUND 3 OF 8 · VOTE 2 OF 5" |
| Progress dots | right-aligned to 1770, y 84 | 28 each, 44 pitch | Done = `agree`, current = player color, upcoming = `surface2` |
| Avatar | centered, y 170 | 260 | Player color with initial |
| Secret ballot sticker | 1014, 343 | 125 | `secret_ballot.png`, overlapping the badge |
| "Pass the remote to" | centered, y 470 | 44 | Medium, `muted` |
| Player name | centered, y 530 | **130** | Archivo Black, player color |
| "Everyone else: eyes off the screen." | centered, y 730 | 34 | `muted` |
| Confirm | 610, 880 | 700 × 96 | `primary`: "I'm Priya, show my vote" |

Why it works: the screen shows **no vote information**, so it's safe for the room to see. The button names the player, so the wrong person is less likely to press it. The huge colored name is readable across the room, so people know who to hand the remote to.

> **Reference gap:** Mobbin had no "pass the device to the next player" screen (the search returned phone-number entry screens). This screen follows the identity pattern below plus standard pass-and-play conventions.

## 6.3 Secret vote

| Empty (on arrival) | After choosing a side (LEFT shown) |
|---|---|
| ![](mockups/08a-vote-empty.jpg) | ![](mockups/08b-vote-agree.jpg) |

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Voter header | 150, 56 | chip 72 + label 34 | "PRIYA'S SECRET VOTE" in the player color |
| Round | right-aligned to 1770, y 80 | 30 | `muted` |
| Take card | 210, 170 | 1500 × 400 | Opinion in Poppins Bold 64 |
| DISAGREE | 340, 650 | 580 × 170 | Starts `ghost`. Becomes `disagree` + focus ring when chosen. Thumbs-down sticker (`vote_disagree.png`, 110 px) at the left |
| AGREE | 1000, 650 | 580 × 170 | Starts `ghost`. Becomes `agree` + focus ring when chosen. Thumbs-up sticker (`vote_agree.png`, 110 px) at the left |
| Hint | centered, y 900 | 30 | "LEFT Disagree · RIGHT Agree · OK Lock it in" |

**Rules:**
- **Nothing is pre-selected.** OK does nothing until LEFT or RIGHT has been pressed. This avoids accidental votes and keeps the screen from hinting at a default.
- The unchosen side dims to 50%, so the choice reads clearly even from the side of the room.
- LEFT always means Disagree and RIGHT always means Agree, so players can vote without looking at the labels.

## 6.4 Mind Reader guess (optional)

![Guess](mockups/08c-mind-reader-guess.jpg)

Shown after OK when **Mind Reader bonus** is on. It replaces the two buttons and keeps the take card visible.

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Question | centered, y 620 | 40 | "How many of the 5 players agree? (count yourself)" |
| Number box | 810, 690 | 300 × 180 | `surface2`, number in Archivo Black 120 `gold` |
| Chevrons | 700 / 1156, y 748 | 64 | White |
| Hint | centered, y 920 | 28 | "LEFT / RIGHT to change · OK to lock in · BACK to change your vote" |

The range is 0 to N players, starting at ⌊N/2⌋. BACK returns to the vote step without leaving the round.

## Reference UI

| Reference | What we borrowed | What we changed for TV |
|-----------|------------------|------------------------|
| [DoorDash Trivia: question](https://mobbin.com/screens/93cde890-77e3-4cc9-b52e-4519bef6591c) <br> <img src="references/vote-doordash-trivia.jpg" width="220"> | Question on a raised card. Big, flat answer tiles underneath | Two answers mapped to LEFT/RIGHT, so voting is one press plus OK |
| [DoorDash Trivia: answer selected](https://mobbin.com/screens/8cfb8b73-bdb4-4ccf-b5d6-d1566182e8f4) <br> <img src="references/vote-doordash-trivia-selected.jpg" width="220"> | The chosen answer gets a thick white outline | Same outline (our focus ring) plus a fill in the side color and dimming of the other side |
| [Ahead: quiz](https://mobbin.com/screens/3ae044b2-7679-4952-98a5-f24235fd18d9) <br> <img src="references/vote-ahead-quiz.jpg" width="220"> | Question-first layout with a small category kicker and progress at the top | Round counter and deck pill in the top corners |
| [Tolan: Alex & Sam question](https://mobbin.com/screens/b6416543-ef87-439c-8be2-3a38935ac372) <br> <img src="references/handoff-tolan-two-players.jpg" width="220"> | Names shown big at the top so it's obvious whose turn it is | On the handoff, the name *is* the screen: 130 px in the player color |
