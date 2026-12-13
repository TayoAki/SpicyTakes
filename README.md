# Spicy Takes (Roku channel)

A party game where **hot takes meet the room**. It plays three ways:

- **Play with Phones** (Kahoot/Mentimeter-style): a Roku *or any web browser* is the big screen, players join on their phones with a 4-letter code or QR, vote their real opinion and guess how the room voted. Includes a writing round and a web deck creator. Powered by the server in `server/`.
- **Pass the Remote** (offline, Roku only): secret votes, and the smaller side scores.
- **Solo**: you against the crowd estimate.

- Built with Roku SceneGraph + BrightScript, FHD (1920×1080)
- 1 solo player, 2 to 8 players sharing the remote, or up to 12 players on phones
- 5 decks, 200 original takes (`data/opinions.json`)
- Full UI and flow specs with Mobbin references: **[docs/README.md](docs/README.md)**
- Illustrated edition: pepper-host brand, stage background and sticker art for decks, votes, ballot and trophy (`images/`, masters in `art/`)

## Live server (phones, browser host, deck creator)

```bash
npm install && npm start        # http://localhost:8080  ·  /host = big screen  ·  /create = deck creator
npm test                        # game engine + end-to-end tests
```

Deployed on Railway with Postgres (`DATABASE_URL`). Set `apiBase` in `data/config.json` to the server URL before packaging the Roku channel. Architecture and API: [docs/12-live-architecture.md](docs/12-live-architecture.md).

## Sideload onto a Roku

1. **Enable developer mode** on the Roku: on the remote press `Home ×3, Up ×2, Right, Left, Right, Left, Right`. Note the IP address and set a dev password.
2. Open `http://<roku-ip>` in a browser and log in as `rokudev` with your password.
3. Upload **`dist/SpicyTakes.zip`** and click **Install**. The channel launches right away.

To rebuild the zip after changes (from this folder):

```bash
npm ci
npm run test:roku
npm run package:roku
```

To validate the BrightScript before sideloading (optional):

```bash
npm run validate:roku     # uses bsconfig.json, no package created
```

## Project layout

```
manifest                    channel metadata, icons, splash, ui_resolutions=fhd
source/main.brs             entry point: creates the scene, fires AppLaunchComplete
components/
  MainScene.xml/.brs        navigation, game state, scoring, persistence, quit dialog
  common/Utils.brs          design tokens (UO_Theme), fonts, node helpers, animations
  widgets/UOButton.*        pill button with focus ring
  widgets/PlayerChip.*      colored avatar with initial + name
  views/*View.*             one component per screen (see docs/)
data/opinions.json          decks + takes, each with a crowd seed (% agree)
fonts/                      Archivo Black + Poppins (SIL OFL 1.1)
images/                     9-patch shapes, icons, background, channel art
docs/                       flow specs, mockups, Mobbin references
art/                        master illustrations, motion kit (art/motion-kit), Art-Preview.jpg
recap/                      Remotion project: game recap, social clip, trailers (see docs/14)
sounds/                     Roku sound cues (lock-in, drumroll, stamp-hit, fanfare)
tools/                      data generator, simulator driver, balance sim. make_images.py and mockups_v1.py
                            produce the v1 placeholder art only (written to images_v1/)
```

## How a game is wired

Every view is a `Group` with two fields: `data` (input from `MainScene`) and `action` (output events such as `{type: "done", vote: "agree", guess: 2}`). `MainScene.onAction` routes each action to the next screen and holds all game state, so views stay dumb and easy to restyle. Keys a view doesn't handle bubble up to `MainScene.onKeyEvent`, which owns the Back-key rules.

Persistent data (`roRegistrySection "SpicyTakes"`): `players`, `decks`, `settings`, `votes` (per-take local Agree/Disagree counts).

## Adding content

Add takes to `tools/make_data.py` and run `python3 tools/make_data.py`, or edit `data/opinions.json` directly:

```json
{ "id": "food-17", "deck": "food", "text": "Soup is a valid breakfast.", "crowd": 21 }
```

`crowd` is your estimate of the % of people who agree. On each TV it gets blended with real local votes (see `docs/09-solo-mode.md`).

## Ideas for v2

- **Real crowd stats:** replace `crowdPct()` with a small API (POST each vote, GET the aggregate per take), called from a `Task` node.
- **Phone voting:** a companion web page with a room code would allow true simultaneous secret votes. The handoff flow stays as an offline fallback.
- **Deck store:** more decks fetched from a JSON endpoint, with Roku Pay for premium packs.
- **Sound:** a short sting on the reveal banner (`SoundEffect` node).

## Before submitting to the Roku Channel Store

See [the release checklist](docs/roku-store/RELEASE-CHECKLIST.md). Build `1.0.00002` removes the unsupported input-launch flag, waits for Home rendering before signaling launch, and fixes 12-player results and shared ranks.

`npm run package:roku` validates BrightScript, creates a fresh deterministic ZIP, verifies every payload file, and enforces the 4 MB limit. It writes `dist/SpicyTakes.zip` and `dist/SpicyTakes-build.json`. The ZIP is a sideload artifact; it is not an encrypted `.pkg`. Use the Roku Development Application Installer with your signing key when the submission workflow requires a signed package.

The privacy/support updates are server pages and require deployment of the server changes. They are not deployed by installing the Roku ZIP.

## Simulated playtests

`docs/11-playtest-report.md` documents full games run in the [brs-engine](https://github.com/lvcabral/brs-engine) Roku simulator. To reproduce:

```bash
npm i brs-node                       # simulator with SceneGraph + ECP remote control
python3 tools/sim_drive.py dist/SpicyTakes.zip tools/sim_party_script.json out/
python3 tools/balance_sim.py         # scoring balance by group size
```
