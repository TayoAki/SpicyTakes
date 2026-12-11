# 04 · How to play

**Purpose:** Teach the whole game in about 10 seconds of reading from the couch.
**Entry:** Home → How to Play. **Exit:** OK or Back → Home.
**Implementation:** `components/views/HowToView.brs`

![How to play](mockups/04-how-to-play.jpg)

## Layout

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Title | 170, 90 | 72 | Archivo Black |
| Step cards ×3 | x = 170 + i·540, y = 230 | 500 × 440 | `surface` |
| ↳ Number circle | +48, +48 | 110 | `primary` / `violet` / `agree`, number in `ink` |
| ↳ Heading | +48, +190 | 42 | Poppins Bold |
| ↳ Body | +48, +256 | 410 × 170, wraps | Poppins Medium 30, `muted` |
| Scoring strip | 170, 710 | 1580 × 150 | `surface2`, "SCORING" kicker in `gold` |
| Got it | 170, 920 | 360 × 92 | `primary`, always focused |

## Copy

1. **Read the take.** A hot take appears on the TV. Someone reads it out loud, dramatically.
2. **Vote in secret.** Pass the remote. Each player picks Agree or Disagree while everyone else looks away.
3. **Be the minority.** The reveal shows who stood where. The smaller side wins the points.

Scoring: **+2** Unpopular take · **+1** Lone wolf (only one on the small side) · **+1** Mind reader (exact guess).

## Reference UI

| Reference | What we borrowed |
|-----------|------------------|
| [Ahead: quiz question](https://mobbin.com/screens/3ae044b2-7679-4952-98a5-f24235fd18d9) <br> <img src="references/vote-ahead-quiz.jpg" width="240"> | Plain, friendly copy with one idea per block and lots of space. We used three numbered cards instead of a long scroll, since TVs can't scroll comfortably |
