// Two input formats:
//  - mode "live": exported by the Spicy Takes server (Play with Phones, Predict-the-room scoring).
//    Scores and ranks come from the server; best read = most exact guesses of the room's agree %.
//  - otherwise: the pass-the-remote export (SPICY_RECAP), scored here with the minority rules.
export function summarize(game) {
  if (game && Array.isArray(game.rounds)) game = { ...game, rounds: game.rounds.filter((r) => r.type !== "pitch") }; // videos cover normal rounds only
  if (game && game.mode === 'live') return summarizeLive(game);
  return summarizeRemote(game);
}

function summarizeLive(game) {
  if (!Array.isArray(game.players) || !game.players.length || !Array.isArray(game.rounds) || !game.rounds.length) throw Error('Supply players and completed rounds.');
  const players = new Map(game.players.map((p) => [p.id, { ...p, reads: 0, errSum: 0, n: 0 }]));
  const rounds = game.rounds.map(({ take, votes, verdict }) => {
    const audience = (votes || []).filter((v) => players.has(v.id) && ['agree', 'disagree'].includes(v.choice));
    const total = audience.length, yes = audience.filter((v) => v.choice === 'agree').length, no = total - yes;
    const minority = yes && no && yes !== no ? (yes < no ? 'agree' : 'disagree') : null;
    const loner = minority && Math.min(yes, no) === 1 && total >= 3 ? audience.find((v) => v.choice === minority).id : null;
    for (const v of audience) {
      const p = players.get(v.id);
      if (Number.isInteger(v.error)) { p.errSum += v.error; p.n++; if (v.error === 0) p.reads++; }
    }
    return { take, yes, no, total, loner, minority, verdict };
  }).filter((r) => r.total);
  if (!rounds.length) throw Error('No completed votes in this game.');
  const featured = [...rounds].sort((a, b) => Number(Boolean(b.minority)) - Number(Boolean(a.minority)) || (Math.min(a.yes, a.no) / a.total - Math.min(b.yes, b.no) / b.total))[0];
  const podium = [...players.values()].sort((a, b) => b.score - a.score);
  const best = Math.max(...podium.map((p) => p.reads));
  let readers = podium.filter((p) => best && p.reads === best).map((p) => p.name);
  let closestAvg = null;
  if (!best) {
    const avg = (p) => (p.n ? p.errSum / p.n : 999);
    const top = [...players.values()].sort((a, b) => avg(a) - avg(b))[0];
    readers = [top.name]; closestAvg = Math.round(avg(top));
  }
  const loneRound = rounds.find((r) => r.loner);
  return { demo: Boolean(game.demo), live: true, featured, podium, reads: best, readers, closestAvg,
    loner: loneRound ? players.get(loneRound.loner).name : null, loneTake: loneRound?.take };
}

function summarizeRemote(game) {
  if (!Array.isArray(game.players) || !game.players.length || !Array.isArray(game.rounds) || !game.rounds.length) throw Error('Supply players and completed rounds.');
  const players=new Map();
  for(const {id,name} of game.players){
    if(!id||!name||players.has(id))throw Error('Each player needs a unique ID and a display name.');
    players.set(id,{id,name,score:0,reads:0,lone:0});
  }
  const rounds = game.rounds.map(({take,votes})=>{
    if(!take||!Array.isArray(votes))throw Error('Each round needs a take and a vote array.');
    const seen=new Set();
    const audience=votes.filter(v=>v.role!=='presenter');
    for(const v of audience){
      if(seen.has(v.id)||!players.has(v.id)||!['agree','disagree'].includes(v.choice))throw Error('Invalid or duplicate audience vote.');
      seen.add(v.id);
    }
    const total=audience.length, yes=audience.filter(v=>v.choice==='agree').length,no=total-yes;
    const minority=yes&&no&&yes!==no?(yes<no?'agree':'disagree'):null;
    const loner=minority&&Math.min(yes,no)===1&&total>=3?audience.find(v=>v.choice===minority).id:null;
    for(const v of audience) {
      const p=players.get(v.id);
      if(v.choice===minority)p.score+=2;
      if(v.id===loner){p.lone++;p.score++;}
      if(Number.isInteger(v.guess)&&v.guess===yes){p.reads++;p.score++;}
    }
    return {take,yes,no,total,loner,minority};
  }).filter(r=>r.total);
  if(!rounds.length)throw Error('No completed audience ballots.');
  const featured=[...rounds].sort((a,b)=>Number(Boolean(b.minority))-Number(Boolean(a.minority))||(Math.min(a.yes,a.no)/a.total-Math.min(b.yes,b.no)/b.total))[0];
  const podium=[...players.values()].sort((a,b)=>b.score-a.score);
  const best=Math.max(...podium.map(p=>p.reads));
  const loneRound=rounds.find(r=>r.loner);
  return {demo:Boolean(game.demo),featured,podium,reads:best,readers:podium.filter(p=>best&&p.reads===best).map(p=>p.name),loner:loneRound?players.get(loneRound.loner).name:null,loneTake:loneRound?.take};
}
