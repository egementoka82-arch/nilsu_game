// 10 oyuncu ilk soruya oy verir, yüzdeleri doğrula.
import { io } from "socket.io-client";

const URL = process.env.URL || "http://localhost:3000";
// dağıtım: A=5, B=3, C=2  -> beklenen %50 / %30 / %20
const VOTES = ["A", "A", "A", "A", "A", "B", "B", "B", "C", "C"];

const c = (n) => io(URL, { forceNew: true, transports: ["websocket"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const host = c();
let code, lastTally;

host.on("host:created", ({ code: k }) => (code = k));
host.on("tally", ({ qi, tally }) => { if (qi === 0) lastTally = tally; });
host.on("results", (list) => {
  const r = list[0];
  console.log(`\nSoru 1: ${r.question}`);
  console.log(`Toplam oy: ${r.totalVotes}  (beklenen 11 = host+10)`);
  for (const o of r.options) console.log(`  ${o.key} ${o.label.padEnd(14)} ${o.votes} oy  → %${o.percent}`);
  console.log(`Kazanan: ${r.winnerKey}`);
  const sum = r.options.reduce((s, o) => s + o.percent, 0);
  console.log(`Yüzde toplamı: ${sum}% (100 olmalı)`);
  process.exit(0);
});

async function run() {
  host.emit("host:create");
  await wait(400);
  host.emit("player:join", { code, name: "Host" }); // host oy vermez
  await wait(200);

  const players = [];
  for (let i = 0; i < 10; i++) {
    const p = c();
    players.push(p);
    p.emit("player:join", { code, name: "Oyuncu" + (i + 1) });
  }
  await wait(700);

  host.emit("host:start");
  await wait(500);

  // 10 oyuncu AYNI ANDA ilk soruya oy verir: A=5, B=3, C=2
  players.forEach((p, i) => p.emit("player:vote", { qi: 0, key: VOTES[i] }));
  await wait(800);

  console.log("Canlı tally q1 (sonuç öncesi):", JSON.stringify(lastTally));
  console.log("Beklenen: A=5 (%50), B=3 (%30), C=2 (%20)");

  // sona kadar ilerlet (12 soru) -> results
  for (let i = 0; i < 12; i++) { host.emit("host:next"); await wait(120); }
}
run();
