import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import os from "os";
import { readFileSync, existsSync } from "fs";
import { writeFile } from "fs/promises";
import { questions } from "./questions.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

app.use((req, res, next) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate");
  next();
});
app.use(express.json());
app.use(express.static(join(__dirname, "..", "public"), { etag: false, lastModified: false }));

const PORT = process.env.PORT || 3000;
const Q_COUNT = questions.length;

// ============ SUNUCU TARAFI OYLAMA (ortak depo) ============
// Yetkili durum bellekte (submissions). Sayım, handler içinde SENKRON yapılır
// (read-modify-write arası await yok) -> eşzamanlı isteklerde race YOK.
// Dosyaya yazma async ama sıraya alınır (writeQueue) -> dosya bozulmaz.
const VOTES_FILE = join(__dirname, "..", "votes.json");
// submissions: { nameLower: { name, answers: {0..11:"A"|"B"|"C"}, at } }
let submissions = {};
try {
  if (existsSync(VOTES_FILE)) {
    const raw = JSON.parse(readFileSync(VOTES_FILE, "utf8"));
    if (raw && raw.submissions) submissions = raw.submissions;
  }
} catch (e) {
  console.error("votes.json okunamadı, boş başlanıyor:", e.message);
}

let writeQueue = Promise.resolve();
function persistVotes() {
  const snapshot = JSON.stringify({ submissions }, null, 0);
  writeQueue = writeQueue.then(() => writeFile(VOTES_FILE, snapshot)).catch((e) => console.error("votes yazılamadı:", e.message));
  return writeQueue;
}

function tallyAll() {
  const counts = questions.map(() => ({ A: 0, B: 0, C: 0 }));
  let voters = 0;
  for (const sub of Object.values(submissions)) {
    voters++;
    for (let i = 0; i < Q_COUNT; i++) {
      const a = sub.answers[i];
      if (a === "A" || a === "B" || a === "C") counts[i][a]++;
    }
  }
  return { counts, voters };
}

function resultsPayload() {
  const { counts, voters } = tallyAll();
  const perQuestion = questions.map((q, i) => {
    const c = counts[i];
    const total = c.A + c.B + c.C;
    const options = [
      { key: "A", label: q.A, votes: c.A },
      { key: "B", label: q.B, votes: c.B },
      { key: "C", label: q.C, votes: c.C },
    ].map((o) => ({ ...o, percent: total ? Math.round((o.votes / total) * 100) : 0 }));
    if (total) {
      const diff = 100 - options.reduce((s, o) => s + o.percent, 0);
      if (diff !== 0) options.reduce((a, b) => (b.votes > a.votes ? b : a)).percent += diff;
    }
    let winnerKey = options[0].key;
    for (const o of options) if (o.votes > options.find((x) => x.key === winnerKey).votes) winnerKey = o.key;
    return { questionIndex: i, question: q.q, totalVotes: total, options, winnerKey };
  });
  return { voters, perQuestion };
}

// Oy kaydet. Aynı isim ikinci kez gönderirse mükerrer SAYILMAZ.
app.post("/vote", (req, res) => {
  const body = req.body || {};
  const name = String(body.name || "").trim().slice(0, 40);
  const answers = body.answers || {};
  if (!name) return res.status(400).json({ ok: false, error: "isim gerekli" });

  const clean = {};
  for (let i = 0; i < Q_COUNT; i++) {
    const a = answers[i];
    if (a === "A" || a === "B" || a === "C") clean[i] = a;
  }
  const key = name.toLowerCase();
  const dup = Object.prototype.hasOwnProperty.call(submissions, key);
  // --- KRİTİK BÖLGE: senkron, await yok -> race yok ---
  submissions[key] = { name, answers: clean, at: Date.now() };
  // ----------------------------------------------------
  persistVotes();
  res.json({ ok: true, duplicate: dup, totalVoters: Object.keys(submissions).length });
});

// Tüm oyları topla, yüzde döndür.
app.get("/results", (req, res) => res.json(resultsPayload()));

// Yerel test için Vercel uçlarıyla aynı yollar (/api/*) — frontend bunları çağırır.
// NOT: Bu sadece yerel (npm start). Vercel'de bu istekleri api/vote.js & api/results.js karşılar.
app.post("/api/vote", (req, res) => {
  const body = req.body || {};
  const name = String(body.name || "").trim().slice(0, 40);
  const answers = body.answers || {};
  if (!name) return res.status(400).json({ ok: false, error: "isim gerekli" });
  const clean = {};
  for (let i = 0; i < Q_COUNT; i++) {
    const a = answers[i];
    if (a === "A" || a === "B" || a === "C") clean[i] = a;
  }
  const key = name.toLowerCase();
  const dup = Object.prototype.hasOwnProperty.call(submissions, key);
  submissions[key] = { name, answers: clean, at: Date.now() };
  persistVotes();
  res.json({ ok: true, duplicate: dup, totalVoters: Object.keys(submissions).length });
});
app.get("/api/results", (req, res) => res.json(resultsPayload()));

// (test/yardımcı) tüm oyları sıfırla
app.post("/reset-votes", (req, res) => {
  submissions = {};
  persistVotes();
  res.json({ ok: true });
});

// rooms: code -> room
const rooms = new Map();

function makeCode() {
  const adj = ["KAHKAHA", "CAY", "MESAI", "GRIP", "SARJ", "NAZIK", "SIVAS"];
  let code;
  do {
    const w = adj[Math.floor(Math.random() * adj.length)];
    const n = Math.floor(10 + Math.random() * 90);
    code = `${w}-${n}`;
  } while (rooms.has(code));
  return code;
}

// public soru (cevap anahtarı yok, hepsi şık zaten)
const publicQuestions = questions.map((q, i) => ({
  index: i,
  q: q.q,
  options: [
    { key: "A", label: q.A },
    { key: "B", label: q.B },
    { key: "C", label: q.C },
  ],
}));

function lobbyPayload(room) {
  return {
    code: room.code,
    state: room.state,
    players: [...room.players.values()].map((p) => p.name),
    total: room.players.size,
  };
}

function tally(room, qi) {
  const counts = { A: 0, B: 0, C: 0 };
  let voted = 0;
  for (const p of room.players.values()) {
    const a = p.answers[qi];
    if (a) {
      counts[a]++;
      voted++;
    }
  }
  return { counts, voted, total: room.players.size };
}

function computeResults(room) {
  return publicQuestions.map((pq) => {
    const { counts } = tally(room, pq.index);
    const totalVotes = counts.A + counts.B + counts.C;
    const options = pq.options.map((o) => ({
      key: o.key,
      label: o.label,
      votes: counts[o.key],
      percent: totalVotes ? Math.round((counts[o.key] / totalVotes) * 100) : 0,
    }));
    // yuvarlama düzeltme: toplam 100 olsun
    if (totalVotes) {
      const diff = 100 - options.reduce((s, o) => s + o.percent, 0);
      if (diff !== 0) {
        const top = options.reduce((a, b) => (b.votes > a.votes ? b : a));
        top.percent += diff;
      }
    }
    let winnerKey = options[0].key;
    for (const o of options) if (o.votes > options.find((x) => x.key === winnerKey).votes) winnerKey = o.key;
    return { questionIndex: pq.index, question: pq.q, totalVotes, options, winnerKey };
  });
}

function emitQuestion(room) {
  const pq = publicQuestions[room.currentQuestion];
  io.to(room.code).emit("question", {
    question: pq,
    index: room.currentQuestion,
    count: Q_COUNT,
    tally: tally(room, room.currentQuestion),
  });
}

io.on("connection", (socket) => {
  socket.data.roomCode = null;
  socket.data.isHost = false;

  socket.on("host:create", () => {
    const code = makeCode();
    const room = {
      code,
      hostId: socket.id,
      state: "lobby",
      currentQuestion: 0,
      players: new Map(),
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    socket.data.isHost = true;
    socket.emit("host:created", { code });
    socket.emit("lobby", lobbyPayload(room));
  });

  socket.on("player:join", ({ code, name }) => {
    code = (code || "").trim().toUpperCase();
    name = (name || "").trim().slice(0, 20);
    const room = rooms.get(code);
    if (!room) return socket.emit("errorMsg", "Oda bulunamadı.");
    if (!name) return socket.emit("errorMsg", "Kullanıcı adı gerekli.");
    if ([...room.players.values()].some((p) => p.name.toLowerCase() === name.toLowerCase()))
      return socket.emit("errorMsg", "Bu isim alınmış.");

    socket.join(code);
    socket.data.roomCode = code;
    room.players.set(socket.id, { name, answers: {} });
    socket.emit("joined", { code, name, state: room.state });
    io.to(code).emit("lobby", lobbyPayload(room));

    if (room.state === "playing") emitQuestion(room);
    if (room.state === "finished") socket.emit("results", computeResults(room));
  });

  socket.on("host:start", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id) return;
    if (room.players.size === 0) return socket.emit("errorMsg", "En az 1 oyuncu gerekli.");
    room.state = "playing";
    room.currentQuestion = 0;
    io.to(room.code).emit("started");
    emitQuestion(room);
  });

  socket.on("player:vote", ({ qi, key }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.state !== "playing") return;
    const p = room.players.get(socket.id);
    if (!p) return;
    if (qi !== room.currentQuestion) return;
    if (!["A", "B", "C"].includes(key)) return;
    p.answers[qi] = key;
    io.to(room.code).emit("tally", { qi, tally: tally(room, qi) });
  });

  socket.on("host:next", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id || room.state !== "playing") return;
    if (room.currentQuestion >= Q_COUNT - 1) {
      room.state = "finished";
      io.to(room.code).emit("results", computeResults(room));
    } else {
      room.currentQuestion++;
      emitQuestion(room);
    }
  });

  socket.on("host:restart", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id) return;
    room.state = "lobby";
    room.currentQuestion = 0;
    for (const p of room.players.values()) p.answers = {};
    io.to(room.code).emit("lobby", lobbyPayload(room));
    io.to(room.code).emit("reset");
  });

  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    if (room.hostId === socket.id) {
      io.to(room.code).emit("errorMsg", "Host ayrıldı, oda kapandı.");
      io.to(room.code).emit("roomClosed");
      rooms.delete(room.code);
      return;
    }
    if (room.players.delete(socket.id)) {
      io.to(room.code).emit("lobby", lobbyPayload(room));
      if (room.state === "playing")
        io.to(room.code).emit("tally", { qi: room.currentQuestion, tally: tally(room, room.currentQuestion) });
    }
  });
});

function localIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family === "IPv4" && !ni.internal) out.push(ni.address);
    }
  }
  return out;
}

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`\n  Ofis Tahmin Oyunu çalışıyor`);
  console.log(`  Yerel:    http://localhost:${PORT}`);
  for (const ip of localIPs()) console.log(`  Ağ:       http://${ip}:${PORT}   (aynı wifi'deki telefonlar buraya girer)`);
  console.log("");
});
