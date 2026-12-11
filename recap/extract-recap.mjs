// Reads an explicitly exported SPICY_RECAP log entry from the Roku debug console.
import fs from 'node:fs';
import {summarize} from './src/results.mjs';
const [input,output]=process.argv.slice(2);
if(!input||!output){console.error('Usage: node extract-recap.mjs console.log game.json');process.exit(1);}
const marker='SPICY_RECAP ';
const line=fs.readFileSync(input,'utf8').split(/\r?\n/).reverse().find(s=>s.includes(marker));
if(!line)throw Error('No SPICY_RECAP export found. Press * on the party results screen while recording the console.');
const game=JSON.parse(line.slice(line.indexOf(marker)+marker.length));
summarize(game);
fs.writeFileSync(output,JSON.stringify(game,null,2)+'\n',{flag:'wx'});
console.log('Saved a validated recap with '+game.players.length+' players and '+game.rounds.length+' rounds.');
