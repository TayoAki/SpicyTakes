# 17 · Pitch rounds (Pitch Mode, Phase 1)

A host turns on **🎤 Pitch rounds** in the browser-host lobby. Presenters are dealt an unpopular take, prep while everyone else plays quick normal rounds, then each defends their take live with slides. The room votes before and after each pitch: presenters score on the swing, the audience on predicting it. The plan behind it is the "Spicy Takes Pitch Mode plan" doc. This page is what shipped.

## Flow

| Phase | Big screen | Presenter's phone | Audience phones |
|---|---|---|---|
| Lobby | Pitch settings: presenters 1–6, prep 1–5 min, pitch 1–5 min, Q&A off/30/60/90 s, Hot seat | "I'd rather not pitch" | Same |
| `deal` (5 s) | Cards fly to each presenter's avatar | Their take, the share of people who agree, one **Swap** within 20 s | "Dealing the takes…" |
| Prep, alongside normal `question` / `reveal` / `leaderboard` rounds | A "Pitches next" banner with the prep timer and who's ready | Ready-made slides with speaker notes, or **✏️ Make it mine**: best reason, story and tone, then new slides. **I'm ready** | Quick normal rounds (presenters are skipped, so rounds don't wait for them) |
| `prep-wait` | Shown only if the normal takes run out before prep ends | Same prep screen | "Presenters are prepping" |
| `pitch-vote` (30 s) | Presenter, take, "x of y voted" | "You're up!" with their first slide | Agree / Disagree, then **what % will agree after the pitch?** |
| `pitch` (1–5 min) | Full-screen slide, slide count, timer, floating reactions, question count. Host ← → also moves slides | Remote: slide, speaker note, Back / Next, thumbnails, **I'm done: go to Q&A** | 🔥 😂 🙄 👏 reactions, send a question or rebuttal, upvote |
| `qa` (optional) | The picked question (most upvoted by default) and the next five | Tap a question to put it on screen | Questions and upvotes |
| `pitch-vote2` (25 s) | "Did they change your mind?" | Waiting | Same buttons, with their first vote preselected |
| `swing` | Before and after bars, a verdict stamp (MIND CHANGER, ROOM HELD, BACKFIRED, NO VOTES), the swing, points, who switched | Their points | Their prediction points, and "You changed your mind" |
| `leaderboard` → next presenter, or `podium` | "After pitch 1 of 2" | | |

Presenters can't vote on their own pitch. A phase ends early once everyone eligible has voted. **Hot seat** skips prep and Make it mine: the pitches start right after the deal, with ready-made slides.

## Scoring

Only people who voted both times count.

- **Swing** = after-vote % on the presenter's side minus the before-vote %. The presenter's side is always Agree, because dealt takes are unpopular.
- **6 or more voters:** the presenter scores swing × 50, minimum 0.
- **Fewer than 6 voters:** the presenter scores 400 per net mind changed, and the reveal shows a head count.
- **Audience:** 1,000 points for guessing the after-vote % exactly, falling to 0 at 50 points off. No speed bonus.
- **Friend guard:** a voter who has switched toward the presenter in every pitch round so far (2 or more rounds) counts half. Before-votes are never shown to anyone.
- **Awards:** pitch awards come first. They are Silver Tongue 🎤, Devil's Advocate 😈, Open Mind 🔄, Brick Wall 🧱, Fortune Teller 🔮 and Hot Seat 🔥. The classic awards follow, up to 6 in total.

## Slides

- **Ready-made:** 58 decks, one for every take with crowd support under 50%. Each has 6 slides (title, statement, three reasons, story, objection with comeback, closing ask) plus speaker notes. The source text is in `tools/pitch_content.py`. Run `python3 tools/make_pitch_decks.py` to rebuild `server/pitch_decks.json`.
- **Make it mine:**
  - With `OPENROUTER_API_KEY` set on the server, an AI model writes the slides through OpenRouter. The default model is `~anthropic/claude-sonnet-latest`, which always points at the newest Claude Sonnet; set `PITCH_MODEL` to use another OpenRouter model ID.
  - `ANTHROPIC_API_KEY` also works, calling Anthropic directly; OpenRouter is used when both are set.
  - The reply must use a fixed schema, has a 20-second timeout, and goes through the word filter.
  - Without a key, or if anything fails (an error, a timeout, or a reply that fails the checks), a template merges the answers into the ready-made deck: your reason first, your story, and tone-specific framing lines.
  - The server's startup log line shows `pitch AI openrouter` once the key is in place.
- Slides are HTML (`ST.slide()` in `common.js`). The big screen and the phone use the same renderer at different sizes, and nothing is rendered to video.

## Recap

Pitch rounds appear in the animated recap as a swing scene: the verdict stamp, before and after bars, and who switched. The full-results list labels them 🎤.

## Limits in Phase 1

- **Browser host only.** The Roku host doesn't offer pitch rounds yet; that's Phase 3.
- **Pitch rounds replace the writing round** in the same game.
- **Defend your own** (players bring their own takes) and **uploads** are Phases 2 and 3.

## Tests

- `server/test/pitch.test.js` covers dealing, skipping, swaps, Make it mine, a full round with Q&A and small-room scoring, big-room scoring, a backfire, and the friend guard.
- `tools/pitch_sim.py BASE OUT` plays a full game in real browsers (host plus 4 phones, 2 presenters, one using Make it mine and one swapping) and screenshots every screen, including the recap's pitch scene.
