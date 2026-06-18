// POST /api/vote  -> oyu Vercel KV'ye kaydeder.
// Mükerrer isim kontrolü ATOMİK: hsetnx (alan yoksa yazar) -> eşzamanlı yazımda
// aynı isim iki kez sayılmaz, oy kaybı/race olmaz.
// KV bağlantısı KV_REST_API_URL / KV_REST_API_TOKEN env'lerinden gelir (Vercel paneli).
import { kv } from "@vercel/kv";
import { questions } from "../lib/questions.js";

const KEY = "ofis_enleri:submissions"; // Redis hash: field=isim(küçük), value=cevaplar
const Q = questions.length;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST gerekli" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body || {};

  const name = String(body.name || "").trim().slice(0, 40);
  const answers = body.answers || {};
  if (!name) return res.status(400).json({ ok: false, error: "isim gerekli" });

  const clean = {};
  for (let i = 0; i < Q; i++) {
    const a = answers[i];
    if (a === "A" || a === "B" || a === "C") clean[i] = a;
  }

  const field = name.toLowerCase();
  try {
    // hsetnx: alan zaten varsa 0 döner (yazmaz) -> mükerrer engellenir, atomik
    const set = await kv.hsetnx(KEY, field, { name, answers: clean, at: Date.now() });
    const totalVoters = await kv.hlen(KEY);
    return res.status(200).json({ ok: true, duplicate: set === 0, totalVoters });
  } catch (e) {
    return res.status(500).json({ ok: false, error: "kv yazma hatası: " + e.message });
  }
}
