// Plays a full live game through the real server API (host + WebSocket phones) and saves the recap JSON.
// Usage: node tools/play_demo_game.js <server-url> <out.json>
const fs = require("fs");
const WebSocket = require("ws");
const [, , base = "http://localhost:8090", out = "recap-game.json"] = process.argv;
const P = [["Maya", "disco"], ["Leo", "pickle"], ["Priya", "gamepad"], ["Sam", "egg"], ["Jo", "popcorn"]];
const api = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return r.json(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const room = await api("POST", "/api/rooms", { hostType: "web", settings: { rounds: 5, timer: 30, decks: ["food", "classic"] } });
  const host = (a) => api("POST", `/api/rooms/${room.code}/action`, { token: room.hostToken, ...a });
  const phones = [];
  for (const [i, [name, avatar]] of P.entries()) {
    const j = await api("POST", `/api/rooms/${room.code}/join`, { name, avatar, colorIndex: i * 2 });
    const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws");
    const ph = { ws, i, last: -1 };
    ws.on("open", () => ws.send(JSON.stringify({ type: "hello", code: room.code, token: j.token })));
    ws.on("message", async (b) => {
      const m = JSON.parse(b); if (m.type !== "state") return;
      const s = m.state;
      if (s.phase === "question" && !s.myAnswer && ph.last !== s.round) {
        ph.last = s.round;
        await sleep(400 + i * 350 + Math.random() * 600);
        // personalities: Maya contrarian, Leo mainstream, others mixed; guesses scattered around 40%
        const vote = i === 0 ? (s.round % 2 ? "agree" : "disagree") : i === 1 ? "disagree" : Math.random() < 0.4 ? "agree" : "disagree";
        const predict = [20, 25, 40, 35, 60][i] + (s.round % 3) * 5;
        ws.send(JSON.stringify({ type: "action", action: { type: "answer", vote, predict } }));
      }
    });
    phones.push(ph);
  }
  await sleep(800);
  await host({ type: "start" });
  for (let r = 0; r < 5; r++) {
    for (let t = 0; t < 40; t++) { const s = await api("POST", `/api/rooms/${room.code}/state`, { token: room.hostToken, wait: 0 }); if (s.phase === "reveal") break; await sleep(300); }
    await host({ type: "next" });
    if (r < 4) await host({ type: "next" });
  }
  await sleep(300);
  const recap = await (await fetch(`${base}/api/rooms/${room.code}/recap?token=${room.hostToken}`)).json();
  recap.demo = true; // bot players: label the video as a demo game
  fs.writeFileSync(out, JSON.stringify(recap, null, 2));
  const fin = await api("POST", `/api/rooms/${room.code}/state`, { token: room.hostToken, wait: 0 });
  if (fin.recapVideo) console.log("recap page", fin.recapVideo.page);
  console.log("room", room.code, "players", recap.players.map((p) => `${p.name} ${p.score}`).join(", "));
  phones.forEach((p) => p.ws.close());
  process.exit(0);
})();
