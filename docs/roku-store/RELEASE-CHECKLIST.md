# Roku release 1.0.00002

## Fixed in this build

- All 12 phone players fit on the scoreboard and reveal. Results include a Full standings view for every player.
- Equal scores receive competition ranks (1, 1, 3); equal podium ranks have equal height. Headlines acknowledge shared winners.
- Two-player Pass the Remote games always use Mind Reader scoring, even if the saved preference is off. The setup, reveal, help and website explain this rule.
- Saved name-only rosters migrate to name/color records. Removing or renaming a player preserves the others' colors. The name keyboard enforces 12 characters; rename starts empty and duplicate suffixes stay within the limit.
- Offline games deal unseen takes first, then the least recently played takes once a deck is exhausted. Only displayed takes enter the bounded on-device history.
- Removed the unsupported input-launch manifest declaration. Home waits for its intro animation, render visibility and local images before firing AppLaunchComplete; the background image is checked too.
- Custom buttons use roAudioGuide announcements, which respect the device's global Screen Reader setting. This is not a claim of completed accessibility certification.
- Server rejects browser-only Story/Pitch settings for Roku rooms. Store text documents the Roku features and distinguishes phone prediction scoring from remote minority scoring.
- Privacy/support pages disclose saved guest recaps, link-based public access, aggregate votes, on-device history, retention and how guests can request removal. Recaps do not automatically expire; the policy now says so. No existing games or votes were deleted.

## Build and checks

```sh
npm ci
npm test
npm run test:roku
npm run package:roku
npm audit
```

The build validates BrightScript, checks literal package resource references, creates a fresh deterministic ZIP, verifies its payload byte-for-byte, and rejects files larger than 4,000,000 bytes. Output is replaced only after validation succeeds.

Outputs: `dist/SpicyTakes.zip` and `dist/SpicyTakes-build.json` (version, size, file count, SHA-256). The ZIP contains only manifest/source/components/images/fonts/data/sounds; no server, accounts, test harnesses or development dependencies are included.

Verification performed during preparation:

- All 31 server tests passed, including the new Roku mode guard and the existing HTTP host / WebSocket phone full game.
- BrightScript runtime regressions passed for rankings, title-safe geometry for 2–12 players, name/color migration, two-player scoring and take history.
- BrightScript compiler validation passed with no diagnostics.
- Simulator rendering checked 12-player scoreboard/reveal, tied podium, full standings and player setup. A five-round two-player game completed from a legacy saved roster with Mind Reader disabled in preferences; the required guess step still appeared and both players scored 5 points. A five-round Solo game also completed without runtime errors. Simulator artifacts are kept outside the release ZIP.
- Dependency audit reported zero vulnerabilities, including development tools. Dev tools are pinned; an override updates the old source-map decoder dependency.

## Remaining submission steps

1. Deploy the server changes so the live `/privacy`, `/support` and `/rules` pages and Roku mode guards match this source. Installing the Roku ZIP does not deploy these pages.
2. Verify the developer email and link a physical Roku device; the portal required both before package upload at review time.
3. Sideload this ZIP and test on multiple physical Roku models, including a lower-performance model and a 4K model. Check launch beacon timing, text, keyboard/voice entry, Back behavior, network failure/recovery, all 12 players, Screen Reader and sound. Simulator screenshots do not replace hardware tests.
4. If the portal requires an encrypted `.pkg`, generate it with the Roku Development Application Installer using the publisher's signing key. Preserve that key for updates. This repository ZIP is a sideload package, not a signed `.pkg`.
5. Upload the final artifact with version 1.0.00002 and the appropriate minimum OS (the app uses StandardKeyboardDialog/StandardMessageDialog, requiring OS 10+). Run Roku Static Analysis and any applicable behavior tests, fix reported errors, then submit for review.

References: [Roku publishing guide](https://developer.roku.com/dev/docs/channel-publishing-guide), [certification criteria](https://developer.roku.com/dev/docs/certification), [StandardKeyboardDialog](https://developer.roku.com/dev/docs/standard-keyboard-dialog), [launch beacons](https://developer.roku.com/dev/docs/ifsgnodedict), [Screen Reader](https://developer.roku.com/dev/docs/ifaudioguide).
