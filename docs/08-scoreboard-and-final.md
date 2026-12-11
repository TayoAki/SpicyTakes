# 08 · Scoreboard and final results (party)

**Implementation:** `components/views/ScoreView.brs`, `components/views/FinalView.brs` (`buildParty`). Data is built in `MainScene.showScores()` and `MainScene.showFinal()`.

---

## 8.1 Scoreboard (between rounds)

**Entry:** Reveal → OK. **Exit:** OK → next [take](06-round-loop.md), or final results after the last round. Back → quit dialog.

![Scoreboard](mockups/10-scoreboard.jpg)

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Trophy sticker | 138, 72 | 106 | `trophy.png`, left of the title |
| Title / subtitle | 260, 70 / 260, 168 | 72 / 30 | "Scoreboard" · "After round 3 of 8" |
| Next round | 1260, 80 | 400 × 92 | `primary`, focused. Label becomes "Final results" after the last round |
| Rows (up to 8) | 260, 240 + i·94 | 1400 × 84 | `surface` (`rr16`). The leader row uses `surface2` with a `gold` ring |
| ↳ Rank | +30 | 60 wide | Archivo Black 40, `muted` |
| ↳ Chip + name | +120 / +210 | 60 / Bold 38 | |
| ↳ Round delta | +1000 | 120 × 48 | `gold` pill "+3", only when points were earned |
| ↳ Total | right-aligned at +1360 | Archivo Black 48 | |

Rows are sorted by score (stable for ties) and stagger in 0.06 s apart, so movement up the board stands out.

## 8.2 Final results

**Entry:** after the last round. **Exit:** Play again (same players and decks, new shuffle) or Home. Back → Home.

![Final](mockups/11-final-party.jpg)

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Confetti | side margins only (x 40–460 and 1440–1860) | 14 × 28 rects, 41 pieces | Brand colors, 75% opacity, static. Never crosses the headline |
| "GAME OVER" / headline | centered, 60 / 104 | 30 / 64 | "Priya is the most unpopular!" |
| Podium 2 · 1 · 3 | x 570 · 840 · 1110, base y 650 | 250 wide, heights 180 · 250 · 130 | 1st is `gold` with `ink` text and a trophy sticker, others `surface2`. Rises in order 3 → 2 → 1 |
| ↳ Chip above each column | column x + 65, top − 180 | 120 | Name below |
| Award cards (0–3) | centered row, y 680 | 500 × 220 each | `surface`. Title in `gold`, chip + name + stat |
| Buttons | 610 / 970, y 940 | 340 × 92 | Play again (`primary`, focused), Home (`ghost`) |

### Awards

| Award | Most… | Example stat |
|-------|-------|--------------|
| Certified Contrarian | Rounds on the minority side | "5 unpopular takes" |
| Mind Reader | Exact guesses | "3 exact guesses" |
| Mainstream Machine | Rounds with the majority (or unanimous) | "7 times with the majority" |

An award is only shown if someone scored at least 1 in it, so the row centers itself.

### Remote

LEFT/RIGHT switch between Play again and Home. OK activates the focused one.

## Reference UI

| Reference | What we borrowed | What we changed for TV |
|-----------|------------------|------------------------|
| [Sweatcoin: club leaderboard](https://mobbin.com/screens/fb5005f6-a445-4483-a1ec-8ddd13eeddfc) <br> <img src="references/score-sweatcoin-leaderboard.jpg" width="220"> | The leader gets a hero treatment above a simple ranked list | The leader row gets a gold ring. The full podium is saved for the final screen |
| [Cal AI: group leaderboard](https://mobbin.com/screens/8f408b55-d7b9-4b7a-91f5-40c404edccae) <br> <img src="references/score-calai-leaderboard.jpg" width="220"> | Rank · avatar · name · score in one tidy row | Added a "+N this round" pill, so the scoreboard explains itself |
| [WHOOP: strain leaderboard](https://mobbin.com/screens/d17578a2-9ec1-415f-9ef2-b6c4bc9adc30) <br> <img src="references/score-whoop-leaderboard.jpg" width="220"> | Dark-mode ranking with colored avatar rings and a highlighted number | Score is right-aligned in Archivo Black so totals scan in one column |
| [LinkedIn Games: Wend complete](https://mobbin.com/screens/a083ebd1-ecfa-4798-a454-cc5164e9b493) <br> <img src="references/final-linkedin-wend.jpg" width="220"> | Confetti, a celebratory headline and a personal stat ("Quick Learner!") | Awards give every player a chance at a title, not just the winner |
| [BitePal: goal complete](https://mobbin.com/screens/b72074d3-9a06-4b05-91ed-0c8d5b354b46) <br> <img src="references/final-bitepal-confetti.jpg" width="220"> | Full-screen confetti on a saturated background with one big number | Confetti is static rectangles (cheap on low-end Roku hardware) |
