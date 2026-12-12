# 18 · Story Rounds

**The idea:** everyone votes on a built-in take, a ~2-minute animated story defending it plays on the big screen, then everyone votes again. The reveal shows the room before and after, and who changed their mind.

Turn it on in the TV lobby with **🎬 Story rounds**. Story rounds replace pitch rounds and the writing round (one special mode at a time). The game uses only takes that have a story, from the chosen decks first. Each take takes about 3 minutes, so 3–5 takes is a good game.

## How a story round plays

| Step | Big screen | Phones |
|---|---|---|
| 1. Vote | The take, a countdown | Agree / Disagree, then **"After the story, what % will agree?"** |
| 2. Story | The animated story with narration (Enter skips) | "Story time: watch the TV" |
| 3. Vote again | "Vote again", 20 s | The same two buttons, one tap, with a reminder of your first vote |
| 4. Reveal | Usual split and verdict, plus **Before the story 33% → after 67%**, MIND CHANGER / ROOM HELD / BACKFIRED, and who switched | Points, plus before → after |

**Scoring:** the usual Predict-the-room points, but your guess is scored against the vote **after** the story. Predicting how persuasive the story is becomes the game. Only people who voted the first time vote again.

## How the stories are made (`tools/stories/`)

Built the way [family-migration-story](https://github.com/f/family-migration-story) builds its narrated films: each stage leaves a file the next reads, and nothing is rendered during a game.

1. **Research** (`scripts.py`, `research`): every fact has a source and a grade: documented, likely, your story, guess. The narration's wording follows the grade ("a study found…" vs "likely" vs "I'd bet").
2. **Formula** (`formula`): each script follows the **Emotional Joke Formula** (Londale Jr): *Emotion + Context = Logic + Supporting Evidence*, made funny through one of three structures: an **uncommon emotion**, **exaggeration** (A², B², C²) or **misdirection** (reasons X, Y, Z instead of the expected A, B, C). A disagreeable view needs agreeable-and-ridiculous logic. Plus **zooming out** to another angle and **misplaced priorities**.
3. **Scenes:** open → the feeling → the logic → *picture this* → the evidence → *meanwhile…* (the zoom-out, like the original's "meanwhile, on the other side of the family") → the objection, voiced by a second speaker ("the skeptic") → the ask.
4. **Narration** (`build.py`): every line voiced locally with [Piper](https://github.com/rhasspy/piper) using public-domain voices (**norman** narrates, **kristin** is the skeptic), joined into one MP3 with timed pauses, loudness-normalised. Output: `server/public/stories/<take-id>.mp3` and `server/stories/<take-id>.json` (scenes, line timings, research, formula).
5. **Checks:** `build.py` flags stories outside 95–150 s, fact lines without a sourced finding, and "likely"/"guess" lines that aren't hedged. `check_audio.py` listens back with local speech recognition (faster-whisper) and flags lines that don't match the script, like the original's voice-over check.

```bash
pip install piper-tts faster-whisper
python3 tools/stories/build.py            # all stories (downloads the two voices once)
WHISPER_MODEL=small.en python3 tools/stories/check_audio.py
```

**The player** (`server/public/story-player.js`): the clock drives the picture (synced to the server), the narration follows it, so a reloaded TV picks up mid-story and a blocked autoplay still shows everything (with a "Tap for sound" button). Scene backgrounds, a big emoji or sticker, karaoke-style captions, source chips with grades on fact lines, a speech bubble for the skeptic, a wipe for *meanwhile*, a progress bar.

## The first eight stories

| Take | Structure | Evidence |
|---|---|---|
| Cold showers beat hot showers. | Uncommon emotion (joy) | Dutch cold-shower trial, 29% less sick leave (documented) |
| Cereal is a soup. | Uncommon emotion (certainty) | Battle Creek, 1894 (documented); a bread substitute (likely) |
| Laugh tracks made sitcoms funnier. | Misdirection | Charley Douglass and the laff box (documented); 1974 study (likely) |
| Movie theaters should allow talking. | Exaggeration | Early film audiences talked; etiquette slides (documented) |
| Retiring early sounds boring. | Uncommon emotion (dread) | "Mental Retirement" study (likely) |
| Couples shouldn't have to share a bed. | Misdirection | AASM sleep-divorce survey (documented) |
| Kids' menus should be banned. | Exaggeration | Prohibition-era origins (likely); 1921 Waldorf-Astoria menu (documented) |
| Turbulence makes flying more fun. | Uncommon emotion (excitement) | FAA injury data, seatbelts (documented); planes built for it (likely) |

**Adding more:** add an entry to `scripts.py` for a built-in take (its `id` from `data/opinions.json`), run `build.py` and `check_audio.py`, and commit the MP3 and JSON. With `OPENROUTER_API_KEY` set, the AI deck pipeline (doc 17) can draft the research and outline for a new story to edit by hand.
