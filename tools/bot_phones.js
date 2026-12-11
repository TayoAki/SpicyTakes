// Bot phones for testing: watch a file for "[live] room CODE", join N players and play automatically.
const fs = require("fs");
const WebSocket = require("ws");
const [, , base = "http://localhost:8090", logFile, n = "4"] = process.argv;
const NAMES = ["Sam", "Priya", "Jo", "Marcus", "Ana", "Lee"];
const TAKES = ["Cats should be allowed to vote.", "Toast is just bread with a tan.", "Socks are a scam.", "Naps should be mandatory.", "Every party needs karaoke.", "Ketchup is a smoothie.", "Sandals are formal wear.", "Cereal is a soup."];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function findCode() {
  for (;;) {
    const m = fs.existsSync(logFile) && fs.readFileSync(logFile, "utf8").match(/\[live\] room ([A-Z0-9]{4})/);
    if (m) return m[1];
    await sleep(500);
  }
}
(async () => {
  const code = await findCode();
  console.log("joining", code);
  for (let i = 0; i < Number(n); i++) {
    await sleep(900);
    const r = await (await fetch(`${base}/api/rooms/${code}/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: NAMES[i], colorIndex: i * 2 }) })).json();
    const ws = new WebSocket(base.replace("http", "ws") + "/ws");
    let lastQ = -1, wrote = 0;
    ws.on("open", () => ws.send(JSON.stringify({ type: "hello", code, token: r.token })));
    ws.on("message", async (b) => {
      const m = JSON.parse(b);
      if (m.type !== "state") return;
      const s = m.state;
      if (s.phase === "write" && s.myTakes.length < s.writeCount && wrote === s.myTakes.length) {
        wrote++;
        await sleep(1500 + Math.random() * 2500);
        ws.send(JSON.stringify({ type: "action", action: { type: "write", text: TAKES[(i * 2 + wrote) % TAKES.length] } }));
      }
      if (s.phase === "question" && !s.myAnswer && lastQ !== s.round) {
        lastQ = s.round;
        await sleep(2000 + Math.random() * 3500);
        const vote = Math.random() < 0.45 ? "agree" : "disagree";
        ws.send(JSON.stringify({ type: "action", action: { type: "answer", vote, predict: Math.round(Math.random() * 20) * 5 } }));
      }
    });
  }
})();
