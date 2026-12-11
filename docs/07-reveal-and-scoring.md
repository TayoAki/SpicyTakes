# 07 · Reveal and scoring (party)

**Purpose:** The payoff moment. Show the split, who stood where, and who scored, with a beat of suspense.
**Entry:** After the last voter in a round. **Exit:** OK → [Scoreboard](08-scoreboard-and-final.md). Back → quit dialog.
**Implementation:** `components/views/RevealView.brs` (`buildParty`), scoring in `MainScene.brs` (`showReveal`).

![Reveal](mockups/09-reveal-party.jpg)

## Scoring rules

| Outcome | Condition | Points |
|---------|-----------|--------|
| **Unpopular take** | You voted with the strictly smaller side | +2 |
| **Lone wolf** | You were the *only* one on the smaller side, with 3+ players | +1 (on top of the +2) |
| **Mind reader** | Your guess equals the number of Agree votes | +1 |
| Split decision | Agree = Disagree | No unpopular bonus |
| Hive mind | Everyone on one side | No unpopular bonus |

Every vote is also added to the on-device crowd history (`votes` in the registry). That history feeds the solo crowd estimate.

## Layout

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Round / "THE VERDICT" | 150, 70 / right to 1770 | 30 | `muted` / `primary` |
| Take (small) | 150, 120 | 1620 × 120 | Poppins Bold 40 |
| Side labels | 150, 270 / right to 1770 | 44 | "DISAGREE 4" (`disagree`) · "1 AGREE" (`agree`) |
| Split bar | 150, 340 | 1620 × 72 | Track `surface2`. Pink grows from the left, teal from the right (1.0 s, 0.3 s delay) |
| Voter chips | under each side, from y 450 | 96, 4 per row, 200 pitch | Player color + name |
| Verdict banner | 150, 770 | 1180 × 200 | `gold` for unpopular, `violet` for tie or hive mind. Rises in after 1.1 s, once the bars finish |
| ↳ Headline | +50, +28 | 56 | Archivo Black, `ink`: "UNPOPULAR TAKE!", "SPLIT DECISION", "HIVE MIND" |
| ↳ Detail | +50, +112 | 28 | Who scored, lone wolf callout, "Mind reader +1: …" |
| Crowd line (optional) | 150, 1000 | 26 | "Crowd estimate: 52% agree" (Settings → Show crowd estimate) |
| See scores | 1390, 822 | 380 × 96 | `primary`, focused |

**Timing:** card content appears with the 0.25 s view fade, then the bars grow for about 1 s, then the banner lands. The pause before the banner gives the room time to react before the points appear.

## Copy variants

| Case | Headline | Detail |
|------|----------|--------|
| Minority of 2+ | UNPOPULAR TAKE! | "Sam & Priya +2 for siding with the minority." |
| Minority of 1 (3+ players) | UNPOPULAR TAKE! | "Priya is a lone wolf: +3 total." |
| Tie | SPLIT DECISION | "A perfect tie. No unpopular bonus this round." |
| Unanimous | HIVE MIND | "Everyone agreed. Nobody's unpopular this round." |

## Reference UI

| Reference | What we borrowed | What we changed for TV |
|-----------|------------------|------------------------|
| [Ahead: poll with percentages](https://mobbin.com/screens/cc333448-8ef0-4eeb-ad0d-35d6df7ba1bf) <br> <img src="references/reveal-ahead-poll-percent.jpg" width="220"> | Percent bars shown right after you answer, with your own choice outlined | Two options become one split bar, readable from across the room |
| [Commons: weekly poll](https://mobbin.com/screens/e02907d9-cea5-4b7d-b625-eb99e88f2796) <br> <img src="references/reveal-commons-poll.jpg" width="220"> | Bold poll card with big percentages and voter avatars | Avatars are grouped under the side each person picked, so the room sees who stood where |
| [Clubhouse: live poll](https://mobbin.com/screens/e1a4b640-360a-477d-9c34-85359e60de87) <br> <img src="references/reveal-clubhouse-poll-people.jpg" width="220"> | Teal/blue two-option poll bars next to the people in the room | Kept the two-color split. The colors are locked to Agree and Disagree throughout the game |
| [Runna: community poll](https://mobbin.com/screens/f58936cf-dce7-4a62-b91e-c6a9dec14ad2) <br> <img src="references/reveal-runna-poll.jpg" width="220"> | Clear winner emphasis and total vote count | We call out the *loser* (the minority) instead, since that's how this game scores |
