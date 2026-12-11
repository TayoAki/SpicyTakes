# 01 · Launch and Home

**Purpose:** Get people into a game in one press, and show what the game is about without anyone reading rules.
**Entry:** Channel launch (after the splash), Back from Setup/Settings/How to Play, "Home" on the final screens.
**Exit:** Party Game → [Party setup](02-party-setup.md) · Solo → [Deck picker](03-deck-picker.md) · How to Play → [04](04-how-to-play.md) · Settings → [05](05-settings.md) · Back → exits the channel.
**Implementation:** `components/views/HomeView.brs`

## Splash

`images/splash_fhd.jpg`: wordmark on the plum background, shown for at least 1.2 s (`splash_min_time`). `main.brs` fires the `AppLaunchComplete` beacon once the scene is up, as Roku certification requires.

<img src="../images/splash_hd.jpg" width="640">

## Home

![Home](mockups/01-home.jpg)

### Layout

| Element | Position (x, y) | Size | Style |
|---------|-----------------|------|-------|
| Brand illustration (`brand.png`) | 173, 48 | 555 × 370 | Pepper host + wordmark, untinted |
| Tagline | 150, 420 | 620 × 115, wraps | Poppins Medium 34, `muted` |
| Menu buttons ×4 | 150, 545 + i·110 | 600 × 92 | `UOButton`: first is `primary`, rest `ghost`; font 32 |
| Hero card | 870, 150 | 900 × 700 | `surface`, r = 32 |
| ↳ Mic sticker | +726, +17 | 136 × 123 | `mic.png` |
| ↳ "TODAY'S HOT TAKE" pill | +50, +50 | 270 × 52 | `primary` pill, Poppins Bold 24 in `ink` |
| ↳ Opinion text | +50, +140 | 800 × 330 | Poppins Bold 62, left, vertically centered |
| ↳ Crowd estimate bar | +50, +560 | 800 × 28 | track `disagree`, fill `agree` = crowd % |
| ↳ % labels | +50, +606 | 400 each | `agree` left, `disagree` right |
| Footer hint | 150, 1000 | – | Poppins Medium 26, `dim` |

### Behavior

- Focus starts on **Party Game**.
- The hero rotates through 8 random takes every 6 s, with a rise-and-fade each time. Its numbers are the live crowd estimate (seed blended with votes on this TV), so Home is a preview of the solo reveal.
- The hero is not focusable. It's an attract loop, not a control.

### Remote

| Key | Action |
|-----|--------|
| UP / DOWN | Move focus through the 4 buttons (no wrap) |
| OK | Open the focused item |
| BACK | Exit the channel (Roku default) |

## Reference UI

| Reference | What we borrowed | What we changed for TV |
|-----------|------------------|------------------------|
| [Netflix web home](https://mobbin.com/screens/633eebb6-bb22-427d-bfbd-545a692ab3b3) <br> ![](references/home-netflix-web.jpg) | Big hero with a title block on the left and pill CTAs | The hero holds a sample *take* instead of key art, so the product explains itself |
| [Disney+ web home](https://mobbin.com/screens/5eb73452-8a06-427a-91b2-512081f1b606) <br> ![](references/home-disneyplus-web.jpg) | Rotating hero carousel on a dark canvas | Rotation is automatic (6 s) and not focusable, so the remote never gets lost in a carousel |
| [Apple Games home](https://mobbin.com/screens/34a9baff-df0d-4c35-979d-d407600b785a) <br> <img src="references/home-applegames-ios.jpg" width="260"> | Games framed around "play together", with a strong player-count cue | Party Game is the primary action. Solo is secondary |
