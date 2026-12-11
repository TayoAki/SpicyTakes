# 09 · Solo mode: you vs. the crowd

**Purpose:** One person, no handoffs. Vote on each take and find out whether your opinion is popular or unpopular with the crowd. At the end you get an unpopularity score and a title.
**Flow:** Home → Solo → [Deck picker](03-deck-picker.md) → (Vote → Reveal) × N → Final.
**Implementation:** the same views as party mode with `mode: "solo"`: `VoteView`, `RevealView.buildSolo`, `FinalView.buildSolo`. Logic is in `MainScene.onVoteDone` and `MainScene.showFinal`.

## Where the crowd number comes from

```
crowd% = (seed × 50 + localAgree × 100) / (50 + localVotes)
```

- `seed` is the editorial estimate in `data/opinions.json` (`crowd`).
- Local votes are every vote cast on this TV, in solo or party mode, stored in the registry.
- The seed counts as 50 virtual votes, so a few local votes nudge the number without swinging it.
- The UI always says **"Crowd estimate"**. It is not presented as a global statistic. To show real worldwide numbers, swap `crowdPct()` for a call to a vote-aggregation API (see the root README).

## 9.1 Solo vote

![Solo vote](mockups/12a-solo-vote.jpg)

The same layout as the [party vote](06-round-loop.md#63-secret-vote), but the voter header becomes a deck-colored pill reading "SOLO · YOU VS. THE CROWD". There is no Mind Reader step, and OK goes straight to the reveal.

## 9.2 Crowd reveal

![Solo reveal](mockups/12b-solo-reveal.jpg)

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Take (small) | 150, 120 | 40 | |
| "You said AGREE" | 150, 280 | 32 Medium + 44 Archivo | Side color |
| Side % labels | 150, 360 / right to 1770 | 36 | "DISAGREE 76%" · "24% AGREE" |
| Split bar | 150, 420 | 1620 × 72 | Same animation as party |
| "CROWD ESTIMATE" caption | 150, 506 | 24 | `dim` |
| Verdict | centered, y 600 | **150** | Archivo Black: UNPOPULAR (`disagree`) · POPULAR (`agree`) · DEAD EVEN (`violet`). Rises in after 0.9 s |
| Sub-line | centered, y 790 | 38 | "Only 24% of the crowd agrees with you." / "72% of the crowd is with you." |
| Next take | 710, 900 | 500 × 96 | Label is "See my results" on the last round |

The verdict is shown **after** the crowd bar animates, so the player reads the numbers and makes their own guess first.

## 9.3 Unpopularity score

![Solo final](mockups/12c-solo-final.jpg)

| Unpopular % | Title | Line |
|-------------|-------|------|
| 0–19 | Mainstream Machine | You and the crowd are basically the same person. |
| 20–39 | Pretty Normal, Honestly | A few spicy moments, but you mostly go with the flow. |
| 40–59 | Healthy Skeptic | Half normal, half hot takes. Perfectly balanced. |
| 60–79 | Certified Contrarian | Most people would argue with you. You'd win. |
| 80–100 | Chaos Agent | You disagree with the crowd on principle. Respect. |

Layout: kicker at y 110, a 220 px percentage (rises in), the count line at y 470, then an identity card at 560, 560 (800 × 300) with "YOU ARE A" + title + line. A trophy sticker (128 px) sits on the card's top-right corner. Buttons are the same as the party final.

## Reference UI

| Reference | What we borrowed | What we changed for TV |
|-----------|------------------|------------------------|
| [Ahead: poll with percentages](https://mobbin.com/screens/cc333448-8ef0-4eeb-ad0d-35d6df7ba1bf) <br> <img src="references/reveal-ahead-poll-percent.jpg" width="220"> | Show how everyone else answered right after you commit | One split bar plus a one-word verdict at display size |
| [Brainly: quiz score](https://mobbin.com/screens/589c4de2-57d9-4dbe-8936-382eeb486e0d) <br> <img src="references/final-brainly-score.jpg" width="220"> | Huge headline plus a single score number | The score is an *identity* ("Certified Contrarian"), which is what people screenshot and share |
| [DoorDash Trivia: Nice Try](https://mobbin.com/screens/d3fb479d-6b72-4094-9501-01f9cc094cbd) <br> <img src="references/final-doordash-nicetry.jpg" width="220"> | One-line result on a clean field | Every band has a positive spin. Nobody "loses" solo mode |
