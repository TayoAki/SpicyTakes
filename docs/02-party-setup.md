# 02 · Party setup (who's playing)

**Purpose:** Add 2 to 8 player names using only a remote, as fast as possible.
**Entry:** Home → Party Game. Back from the Deck picker in party mode.
**Exit:** Next → [Deck picker](03-deck-picker.md) · Back → Home.
**Implementation:** `components/views/SetupView.brs`
**Persistence:** Names are saved to the registry (`players`) on every change, so the same group can jump straight in next time.

![Player setup](mockups/02-player-setup.jpg)

## Layout

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Title "Who's playing?" | 220, 90 | 72 px | Archivo Black |
| Subtitle | 220, 190 | 30 px | Poppins Medium, `muted` |
| Tile grid (4 columns × up to 2 rows) | x = 220 + col·380, y = 290 + row·300 | 340 × 260 | `surface` card |
| ↳ Player chip | tile + (110, 36) | 120 circle, name below | Player color, in join order |
| ↳ "Add player" tile | after the last player, hidden at 8 | 340 × 260 | `surface2`. When focused it inverts to white with `ink` text |
| Next button | 220, 920 | 520 × 92 | `primary`. Disabled (35%) below 2 players |
| Hint | 790, 920 | – | Explains what OK does on the focused item |

## States

| State | What shows |
|-------|------------|
| Empty (first run) | Only the "Add player" tile, focused. Hint: "Add at least 2 players to continue." |
| 1 player | Next disabled, same hint |
| 2–7 players | Add tile at the end. Next enabled |
| 8 players | Add tile removed. Grid full |
| Focus on a player | Hint: "OK on a player to rename or remove them." |

## Remote

| Key | Grid | Next button |
|-----|------|-------------|
| LEFT / RIGHT | Move within the row | – |
| UP / DOWN | Move between rows. DOWN from the last row → Next | UP → back to the grid |
| OK | Add tile → keyboard. Player tile → player menu | Continue (if ≥ 2 players) |
| BACK | Home | Home |

## Add / rename: system keyboard

![Keyboard](mockups/02b-add-player-keyboard.jpg)

We use Roku's `StandardKeyboardDialog` (title "Add a player" / "Rename player", hint "Up to 12 characters.", buttons Save / Cancel). It supports voice entry and the mobile-app keyboard for free. The mockup only shows where it sits, since Roku OS draws the real one. Rules applied on Save:

- Trimmed, max 12 characters, empty input is ignored.
- Duplicates get a suffix ("Sam 2").
- After adding, focus moves to the new Add tile, so entering many names is OK → type → Save → OK…

**Player menu** (OK on a player): `StandardMessageDialog` with Rename / Remove / Cancel. Rename reopens the keyboard pre-filled with the name.

## Reference UI

| Reference | What we borrowed | What we changed for TV |
|-----------|------------------|------------------------|
| [PlayStation App: party settings](https://mobbin.com/flows/3a2b825e-bf6e-4714-a086-ad1d36e2b966) <br> <img src="references/setup-playstation-party-settings.jpg" width="240"> | A party is set up in one sheet with a clear player limit and one primary "Start" action | The limit (2–8) is enforced by the grid itself: the Add tile disappears at 8 |
| [PlayStation App: search players keyboard](https://mobbin.com/flows/3a2b825e-bf6e-4714-a086-ad1d36e2b966) <br> <img src="references/setup-playstation-search-keyboard.jpg" width="240"> | Name entry is a focused, single-field moment | Replaced by the Roku system keyboard dialog (remote, voice and phone input) |
| [Airbnb: add more guests](https://mobbin.com/flows/a7d2ac7d-8a44-435b-9fe5-bf0628fdc59d) <br> <img src="references/setup-airbnb-add-guests.jpg" width="240"> | You can always see who's already in, and the primary button stays disabled until the group is valid | Same disabled-until-valid Next button, with the reason spelled out in the hint |
