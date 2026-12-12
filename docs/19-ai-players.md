# 19 · AI players

The host adds up to **4 AI players** from the TV lobby (**🤖 + AI player**) and sets their skill (**Easy / Medium / Sharp**). They join with a name (Robo Rita, Chip, Pixel, Data Dan, Sparky, Byte), an avatar and a 🤖 tag, and play from the server: no phone needed. Remove one by clicking its name, like any player.

**Fair play:** an AI player sees only the take, never anyone's votes.
- **Its opinion:** it agrees with the probability of the take's crowd estimate (built-in takes have one). For takes without one (custom decks, room-written takes) it asks the AI model (`AI_MODEL`, Jev Router by default) for an estimate when `OPENROUTER_API_KEY` is set, otherwise assumes 50%.
- **Its guess:** the same estimate plus noise: Easy ±30, Medium ±18, Sharp ±8 points, rounded to 5. So a Sharp bot is a strong reader of the crowd, but your room can still beat it, because it doesn't know *your* friends.
- **Timing:** it answers somewhere between 2.5 seconds and just over half the timer, so it doesn't spoil the countdown.
- **Story rounds and pitch rounds:** it votes before and after; it can be talked round (switches toward the take 35% / 25% / 15% of the time by skill). It never presents in pitch rounds, asks no questions, and doesn't write takes in the writing round (the round doesn't wait for it).

Code: `server/bots.js` (a listener on each room's state changes schedules each bot's move once per phase), lobby button in `public/host.html`, test in `server/test/bots.test.js`.
