// Soru verisi — hem api/vote hem api/results bunu paylaşır.
// Şıklar (A/B/C) ve oy mantığı sabit; sadece soru metni güncel.
export const questions = [
  { q: "Ofisin kahkaha departmanı", A: "Hulusi", B: "Cem", C: "Nida" },
  { q: "Ofis mesaiyisini yaşam tarzı yapan", A: "Sakine", B: "Yağmur Tokmak", C: "Ahmet" },
  { q: "Ofiste çay akışını nakit akışından hızlı yöneten", A: "Özgür", B: "Ersin Hoca", C: "Tufan Bey" },
  { q: "Ofiste en gözünden bir şey kaçmayan", A: "Münire Hanım", B: "Okan", C: "Hakan" },
  { q: "Ofisin en sessiz ama etkili kişisi", A: "Selma Hanım", B: "Bekir", C: "Orhan" },
  { q: "Ofisin en sağlıklı bilançosu", A: "Eylül", B: "Yasin", C: "Safiye Hanım" },
  { q: "Ofisin en erkenci kuşu", A: "Aleyna", B: "Oğuz", C: "Enes" },
  { q: "Ofiste en şarjı bitmeyen", A: "Ayşegül", B: "Nilsu", C: "Fadime Abla" },
  { q: "Ofisin naziklik bakanı", A: "Ali Galip", B: "Anıl", C: "Yağmur Demir" },
  { q: "Ofisin grip endeksi lideri", A: "Melisa", B: "Cansu", C: "Büşra" },
  { q: 'Ofisin "Sanki hep buradaydı" kişisi', A: "Ömer", B: "Deniz", C: "Dilek" },
  { q: "Ofisin en fanatik ve en Sivaslısı", A: "Güven Bey", B: "Yine Güven Bey", C: "Tabii ki Güven Bey" },
];

// Yüzde hesabı — tek yerden, her iki taraf da kullansın.
export function buildResults(counts) {
  return questions.map((q, i) => {
    const c = counts[i] || { A: 0, B: 0, C: 0 };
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
}
