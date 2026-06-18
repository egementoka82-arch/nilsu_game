// 20 sahte kullanıcı AYNI ANDA oy verir (20 paralel POST /vote).
// Sonra GET /results -> 20 oy sayıldı mı, yüzdeler 20 üzerinden mi, oy kaybı var mı?
const BASE = process.env.URL || "http://localhost:3000";
const N = 20;
const Q = 12;
const KEYS = ["A", "B", "C"];
const rand = (s) => KEYS[Math.floor(((s * 9301 + 49297) % 233280) / 233280 * 3)]; // deterministik psödo-rastgele

async function main() {
  // temiz başla
  await fetch(BASE + "/reset-votes", { method: "POST" });

  // 20 kullanıcı, her biri 12 soruya cevap; beklenen dağılımı da topla
  const expected = Array.from({ length: Q }, () => ({ A: 0, B: 0, C: 0 }));
  const payloads = [];
  for (let u = 0; u < N; u++) {
    const answers = {};
    for (let i = 0; i < Q; i++) {
      const k = rand(u * 31 + i * 7 + 3);
      answers[i] = k;
      expected[i][k]++;
    }
    payloads.push({ name: "Kullanici" + (u + 1), answers });
  }

  // AYNI ANDA gönder (Promise.all -> paralel)
  const t0 = Date.now();
  const responses = await Promise.all(
    payloads.map((p) =>
      fetch(BASE + "/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p),
      }).then((r) => r.json())
    )
  );
  const ms = Date.now() - t0;
  const okCount = responses.filter((r) => r.ok).length;
  console.log(`20 paralel POST tamam — ${ms}ms, ok=${okCount}/20, son totalVoters=${responses[responses.length - 1].totalVoters}`);

  // sonuçları çek
  const data = await (await fetch(BASE + "/results")).json();
  console.log(`\nGET /results -> voters=${data.voters} (beklenen 20)\n`);

  let allGood = data.voters === N;
  console.log("Soru | sayılan oy | A/B/C (gerçek vs beklenen) | %toplam | durum");
  console.log("-----|-----------|---------------------------|---------|------");
  for (const r of data.perQuestion) {
    const i = r.questionIndex;
    const got = { A: 0, B: 0, C: 0 };
    r.options.forEach((o) => (got[o.key] = o.votes));
    const totalVotes = r.totalVotes;
    const pctSum = r.options.reduce((s, o) => s + o.percent, 0);
    const countMatch = totalVotes === N;
    const distMatch = got.A === expected[i].A && got.B === expected[i].B && got.C === expected[i].C;
    const pctOk = pctSum === 100;
    const ok = countMatch && distMatch && pctOk;
    if (!ok) allGood = false;
    console.log(
      `${String(i + 1).padStart(4)} | ${String(totalVotes).padStart(9)} | ` +
      `A${got.A}/B${got.B}/C${got.C} vs A${expected[i].A}/B${expected[i].B}/C${expected[i].C} | ` +
      `${String(pctSum).padStart(6)}% | ${ok ? "OK" : "HATA"}`
    );
  }

  console.log("\n==============================================");
  console.log(allGood ? "SONUC: TÜM SORULARDA 20 OY SAYILDI, OY KAYBI YOK ✅" : "SONUC: HATA VAR — oy kaybı/yanlış sayım ❌");
  console.log("==============================================");
  process.exit(allGood ? 0 : 1);
}
main().catch((e) => { console.error("test hatası:", e); process.exit(1); });
