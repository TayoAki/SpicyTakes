# 03 · Deck picker

**Purpose:** Let the group choose the flavor of takes before starting. Multi-select.
**Entry:** Setup → Next (party) · Home → Solo (solo).
**Exit:** Start → party: [The take](06-round-loop.md) / solo: [Solo vote](09-solo-mode.md) · Back → Setup (party) or Home (solo).
**Implementation:** `components/views/DeckView.brs` · **Data:** `data/opinions.json` (`decks[]`, `opinions[]`)
**Persistence:** The last selection is saved (`decks`). The default is Everyday + Food.

![Deck picker](mockups/03-deck-picker.jpg)

## Decks shipped

| id | Name | Color | Takes |
|----|------|-------|-------|
| classic | Everyday Takes | `#FF5A36` | 16 |
| food | Food Fights | `#FFD23F` | 16 |
| pop | Pop Culture & Tech | `#8B6CFF` | 16 |
| life | Life & Work | `#2ED3A6` | 16 |
| spicy | Extra Spicy | `#FF3D7F` | 16 |

Each opinion has a `crowd` seed (0–100, the editorial estimate of the % who agree). Add decks or takes by editing the JSON. Tiles size themselves to the deck list.

## Layout

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Title / subtitle | 150, 90 / 150, 190 | 72 / 30 | Subtitle shows the mode ("Party: 5 players" or "Solo: you vs. the crowd") |
| Deck tile ×5 | x = 150 + i·330, y = 300 | 300 × 460 | `surface` card |
| ↳ Count badge | +32, +36 | 140 × 44 | Deck color pill, "16 TAKES" |
| ↳ Check circle | +212, +28 | 60 | Deck color with a check when selected, `surface2` when not |
| ↳ Deck illustration | +31, +88 | 238 × 156 | `deck_<id>.png` |
| ↳ Name | +28, +236 | 248 × 124, wraps to 2 lines, bottom-aligned | Poppins Bold 30 |
| ↳ Description | +28, +362 | 248 × 96, 2 lines max | Poppins Medium 23, `muted` |
| Selected ring | tile bounds | – | 6 px ring in the deck's color |
| Focus ring | tile −14 px | – | 6 px white ring, outside the selected ring |
| Start button | 150, 900 | 560 × 92 | `primary`, label "Start (N takes)", where N = min(rounds setting, takes available) |

Selected (colored ring) and focused (white ring) are drawn separately, so a tile can be both and still read clearly.

## Remote

| Key | Tiles | Start |
|-----|-------|-------|
| LEFT / RIGHT | Move between decks | – |
| DOWN | → Start | – |
| UP | – | → tiles |
| OK | Toggle the deck | Start (disabled if no deck is selected) |

## Reference UI

| Reference | What we borrowed | What we changed for TV |
|-----------|------------------|------------------------|
| [Apple Games: browse categories](https://mobbin.com/screens/b099e603-8205-48d1-a6e7-630e545fe5f4) <br> <img src="references/deck-applegames-categories.jpg" width="240"> | Each category is a color-coded tile you can recognize at a glance | Five tiles in one row (no scrolling) so the D-pad only needs LEFT/RIGHT |
| [corner: personalize, pick at least 3](https://mobbin.com/screens/a5321a48-4bca-4431-9ca5-702db29f571c) <br> <img src="references/deck-corner-personalize.jpg" width="240"> | Multi-select tiles with a minimum-selection rule | Minimum is 1. The Start label shows the take count live |
| [Imprint: what do you want to focus on](https://mobbin.com/screens/b5b866aa-6793-4f97-9de5-49606134dcce) <br> <img src="references/deck-imprint-focus.jpg" width="240"> | Selected state shown as a tinted, outlined card, plus a single Continue button below | Outline uses the deck color. A separate white ring marks remote focus |
