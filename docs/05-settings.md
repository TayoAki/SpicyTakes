# 05 · Settings

**Purpose:** A few game options, changed with LEFT/RIGHT and saved immediately.
**Entry:** Home → Settings. **Exit:** Back → Home.
**Implementation:** `components/views/SettingsView.brs` · **Persistence:** registry key `settings`

![Settings](mockups/05-settings.jpg)

## Options

| Row | Values | Default | Effect |
|-----|--------|---------|--------|
| Takes per game | 5 · 8 · 10 · 15 · 20 | 8 | Rounds per game (capped by the takes in the chosen decks) |
| Mind Reader bonus | On / Off | On | Adds the "how many agree?" guess after each vote (+1 for an exact guess) |
| Show crowd estimate in party mode | On / Off | Off | Adds "Crowd estimate: N% agree" under the party reveal |
| Reset crowd history | Press OK → "Done" | – | Clears the votes stored on this TV. Seed estimates are kept |

## Layout

| Element | Position | Size | Style |
|---------|----------|------|-------|
| Title / hint | 260, 110 / 260, 210 | 72 / 28 | |
| Row ×4 | 260, 300 + i·170 | 1400 × 140 | `surface`, title 38 Bold, help 26 Medium `muted` |
| ↳ Value | +1080 | 240 wide, centered | Poppins Bold 38, `gold` |
| ↳ Chevrons | +1030 and +1322 | 48 | `chev_left/right.png`, hidden on the Reset row |
| Focus | row −12 px | – | White `ring_card` |

## Remote

UP/DOWN moves between rows. LEFT/RIGHT changes the value (no wrap on Takes, toggle on On/Off). OK acts like RIGHT, or runs Reset. BACK returns Home, and everything is already saved.

## Reference UI

| Reference | What we borrowed | What we changed for TV |
|-----------|------------------|------------------------|
| [Once: film settings](https://mobbin.com/flows/00ccf998-3a1f-40dd-9cfd-570d15f8ddde) and [PlayStation App: party settings](https://mobbin.com/flows/3a2b825e-bf6e-4714-a086-ad1d36e2b966) <br> <img src="references/setup-playstation-party-settings.jpg" width="240"> | A list of large rows, each with a label, a short explanation and its current value on the right | Values change in place with LEFT/RIGHT. No sub-screens and no toggles that need a pointer |
