// GET /api/results -> KV'deki tüm oyları toplar, her soru için yüzde döndürür.
import { kv } from "@vercel/kv";
import { questions, buildResults } from "../lib/questions.js";

const KEY = "ofis_enleri:submissions";
const Q = questions.length;

export default async function handler(req, res) {
  try {
    const all = (await kv.hgetall(KEY)) || {}; // { isim: { name, answers, at } }
    const counts = questions.map(() => ({ A: 0, B: 0, C: 0 }));
    let voters = 0;
    for (const sub of Object.values(all)) {
      voters++;
      const ans = (sub && sub.answers) || {};
      for (let i = 0; i < Q; i++) {
        const a = ans[i];
        if (a === "A" || a === "B" || a === "C") counts[i][a]++;
      }
    }
    return res.status(200).json({ voters, perQuestion: buildResults(counts) });
  } catch (e) {
    return res.status(500).json({ error: "kv okuma hatası: " + e.message });
  }
}
