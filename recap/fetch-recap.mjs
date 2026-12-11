// Downloads the recap data for a finished live game from the Spicy Takes server.
// Usage: node fetch-recap.mjs <server-url> <ROOM> <host-or-player-token> game.json
// (Or use the "Recap data" button on the browser host's podium and pass that file to --props.)
import fs from 'node:fs';
import {summarize} from './src/results.mjs';
const [base, room, token, out] = process.argv.slice(2);
if (!base || !room || !token || !out) { console.error('Usage: node fetch-recap.mjs <server-url> <ROOM> <token> game.json'); process.exit(1); }
const r = await fetch(`${base.replace(/\/$/, '')}/api/rooms/${room}/recap?token=${encodeURIComponent(token)}`);
const data = await r.json();
if (!r.ok) throw Error(data.error || `HTTP ${r.status}`);
summarize(data);
fs.writeFileSync(out, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
console.log(`Saved a validated live recap: ${data.players.length} players, ${data.rounds.length} takes.`);
