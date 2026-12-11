# 00 · Design system (10-foot UI)

The channel is authored at **1920×1080 (FHD)** (`ui_resolutions=fhd` in the manifest). Roku scales it for HD TVs. Everything is driven by the five-way pad plus OK and Back. There is no pointer and no touch.

## Principles

1. **Readable from the couch.** Body text is never below 26 px, and opinion text is 60 to 80 px. Each screen has one main message.
2. **One focus, always visible.** Exactly one element is focused, shown with a 6 px white ring, a 5% scale-up and (for ghost buttons) inverted fill.
3. **Secrecy by default.** Vote screens show nothing about earlier votes. Selection needs an explicit LEFT/RIGHT press, and nothing is pre-selected.
4. **Every screen answers "what do I press?"** with a footer hint or a single focused button.

## Safe areas

| Area | Rect (x, y, w, h) | Rule |
|------|-------------------|------|
| Action safe | 96, 54, 1728, 972 | Nothing interactive outside |
| Title safe (target) | 150, 60, 1620, 960 | All text and buttons. Main column is x = 150 to 1770 |

## Color tokens (`UO_Theme()`)

| Token | Hex | Use |
|-------|-----|-----|
| `bg` | `#240C20` | Scene background, under the illustrated stage `images/bg.jpg` (dark center, art at the edges) |
| `surface` | `#391D36` | Cards, rows, tiles |
| `surface2` | `#53304E` | Ghost buttons, empty tiles, bar track |
| `primary` | `#FF7948` | Primary buttons (with `ink` text), kickers |
| `agree` | `#82E0A9` | Agree side everywhere |
| `disagree` | `#FF6690` | Disagree side everywhere |
| `gold` | `#FFCC54` | Points, winners, values in settings |
| `violet` | `#BB95FF` | Neutral outcomes (tie, hive mind) |
| `text` / `muted` / `dim` | `#FFF1D6` (cream) / `#E8CAD7` / `#C9AAC2` | Text hierarchy |
| `ink` | `#250E23` | Text on light or colored fills, including primary and disagree buttons |

Agree is always teal and on the **right**; Disagree is always pink and on the **left**. This matches the remote: LEFT = Disagree, RIGHT = Agree.

Player colors (assigned in join order): `#FF5A36 #2ED3A6 #FFD23F #8B6CFF #FF3D7F #3DB2FF #A6E22E #FF9F1C`.

## Typography

Fonts ship inside the package (`fonts/`, SIL OFL 1.1).

| Role | Font | Sizes |
|------|------|-------|
| Display (logo, titles, big numbers, verdicts) | Archivo Black | 44 / 56 / 64 / 72 / 120–220 |
| Emphasis (opinion text, names, buttons) | Poppins Bold | 30 – 80 |
| Body / hints | Poppins Medium | 26 – 44 |

## Components

| Component | File | Notes |
|-----------|------|-------|
| `UOButton` | `components/widgets/UOButton.*` | Pill (9-patch `pill.9.png`, r = 40). Styles: `primary`, `ghost`, `agree`, `disagree`, `gold`. Fields: `isFocused`, `isEnabled` (35% opacity when off), `fontSize`. Focus adds `ring_pill.9.png` at −12 px and scale 1.05 |
| `PlayerChip` | `components/widgets/PlayerChip.*` | Tinted circle with the initial in Archivo Black and an optional name below |
| Panels | `UO_Panel()` | White 9-patch rounded rects tinted with `blendColor`: `rr32` cards, `rr16` pills/rows |
| Rings | `ring_card.9.png`, `ring_sel.9.png` | Focus ring (white) vs. selected ring (deck color) |

Rounded corners use 9-patch PNGs tinted at runtime, so one white asset covers every color.

## Illustrations

Sticker-style illustrations with transparent backgrounds, shipped at in-game size in `images/`. Masters (large PNGs) and editable SVGs for the interface shapes are in `art/masters/`, and `art/Art-Preview.jpg` shows them together.

| Asset | Size in `images/` | Where it appears |
|-------|-------------------|------------------|
| `brand.png` (pepper host + wordmark) | 555 × 370 | Home, top left. Also baked into the channel icons and splash |
| `bg.jpg` (stage) | 1920 × 1080 | Behind every screen. Keep text in the dark center, since the corners are busy |
| `mic.png` | 170 × 154 | Home hero card and the take card, top right |
| `deck_classic/food/pop/life/spicy.png` | 312 × 204 | Deck tiles (boxing speech bubbles, flaming pizza, cassette, coffee mug, pepper) |
| `secret_ballot.png` | 208 × 208 | Handoff, tucked against the player badge |
| `vote_agree.png` / `vote_disagree.png` | 208 × 208 | Inside the AGREE / DISAGREE buttons |
| `trophy.png` | 208 × 208 | Scoreboard title, 1st-place podium step, solo result card |
| `circle.png` | 256 × 256 | Player badges (stamped edge) |

Illustrations are drawn with `UO_Icon(…, "0xFFFFFFFF")`, so they are never tinted. Only the white interface shapes (panels, rings, badges) take a `blendColor`.

## Motion

| Motion | Spec | Where |
|--------|------|-------|
| View change | 0.25 s fade-in | `MainScene.go()` |
| Enter | 0.45 s fade + 20–40 px rise, outCubic | Cards, banners, rows (`UO_Enter`) |
| Stagger | 0.06 s per row | Scoreboard |
| Result bars | 1.0 s grow, outCubic, 0.3 s delay | Reveal |

## Mobbin references for the overall look

| Reference | What we took |
|-----------|--------------|
| [Netflix web home](https://mobbin.com/screens/633eebb6-bb22-427d-bfbd-545a692ab3b3) <br> ![](references/home-netflix-web.jpg) | Dark, full-bleed canvas with one large hero card and a strong left-aligned title. Pill buttons with high-contrast primary |
| [DoorDash Trivia](https://mobbin.com/screens/93cde890-77e3-4cc9-b52e-4519bef6591c) <br> <img src="references/vote-doordash-trivia.jpg" width="240"> | Saturated deep-purple game canvas, white focus outline on the selected tile, big bold question text |
