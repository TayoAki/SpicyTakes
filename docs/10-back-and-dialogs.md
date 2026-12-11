# 10 · Back key and dialogs

**Implementation:** `MainScene.onKeyEvent`, `MainScene.showQuitDialog`. Views return `false` for keys they don't use, so Back bubbles up to the scene, which decides what to do based on the current view.

## Back key map

| Current screen | Back does |
|----------------|-----------|
| Home | Exits the channel (Roku default) |
| Setup · Settings · How to Play · Final results | Home (settings and players are already saved) |
| Deck picker | Setup (party) or Home (solo) |
| Mind Reader guess | Returns to the vote step (handled inside `VoteView`) |
| Take · Handoff · Vote · Reveal · Scoreboard | Opens the **quit dialog** |

## Quit dialog

![Quit dialog](mockups/13-quit-dialog.jpg)

Roku `StandardMessageDialog` (drawn by Roku OS, so it matches the system look and works with screen readers):

- **Title:** Quit this game?
- **Message:** Scores for this game will be lost.
- **Buttons:** Keep playing (default focus) · Quit to home

Back on the dialog works like "Keep playing". When the dialog closes, focus goes back to the current view.

## Other system dialogs

| Dialog | Where | Type |
|--------|-------|------|
| Add / rename player | Setup | `StandardKeyboardDialog` |
| Player menu (Rename / Remove / Cancel) | Setup | `StandardMessageDialog` |

When one dialog opens another (Rename opens the keyboard), the close handler checks that no newer dialog is showing before it takes focus back. Without that check, the keyboard would lose focus.

> Standard dialogs need Roku OS 10 or later, which covers every currently supported Roku device.
