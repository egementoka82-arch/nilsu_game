# 🟡 Ofis Tahmin Oyunu — Proje Spec'i

> Bir ekibin **aynı anda** giriş yapıp 12 eğlenceli ofis sorusunu yanıtladığı,
> sonunda her şıkkın **toplam oya göre yüzdesini** gösteren web oyunu.
> Bu dosya Claude Code'a verilmek üzere hazırlanmıştır.

---

## 1. Oyun Özeti

- Bir **oda (room)** açılır, herkes aynı odaya **kullanıcı adı** ile katılır.
- Herkes giriş yaptıktan sonra oyun başlar; 12 soru tek tek sorulur.
- Her soruda 3 şık (A / B / C) vardır, kişi birini seçer.
- Herkes bitirince **sonuç ekranı** açılır: her sorunun her şıkkı için
  **% yüzde** ve **oy sayısı** gösterilir (kazanan şık vurgulanır).
- Yüzde = (o şıkka gelen oy / o soruya gelen toplam oy) × 100.

---

## 2. Önerilen Teknik Mimari

İki yol var, ihtiyaca göre seç:

### Yol A — Hızlı prototip (backend yok)
- **Tek HTML / React dosyası** + tarayıcı tabanlı paylaşımlı depolama.
- Aynı uygulamayı açan herkes ortak `submission` kayıtlarını okuyup yazar.
- Gerçek "aynı anda canlı" his sınırlı olur ama oylar toplanır.
- (Bu repoda çalışan prototip bu yolla yapılmıştır — referans al.)

### Yol B — Gerçek çok oyunculu (önerilen final)
- **Frontend:** React + Vite + TypeScript
- **Backend:** Node + Express + **Socket.io** (canlı senkron için)
  - Alternatif: Supabase Realtime (backend yazmadan)
- **Akış:**
  1. Host bir oda kodu oluşturur (örn. `KAHKAHA-42`).
  2. Oyuncular oda kodu + kullanıcı adıyla katılır → lobi.
  3. Host "Başlat"a basınca herkese aynı soru push'lanır.
  4. Oylar `socket` ile sunucuya gider, anlık sayaç güncellenir.
  5. Son soruda sunucu yüzdeleri hesaplar, sonuç ekranını herkese yollar.

---

## 3. Veri Modeli

```ts
type Room = {
  code: string;            // "KAHKAHA-42"
  state: "lobby" | "playing" | "finished";
  currentQuestion: number; // 0..11
  players: string[];       // kullanıcı adları
};

type Submission = {
  username: string;
  answers: Record<number, "A" | "B" | "C">; // soruIndex -> şık
  submittedAt: number;
};

// Sonuç hesaplama çıktısı
type Result = {
  questionIndex: number;
  totalVotes: number;
  options: { key: "A"|"B"|"C"; label: string; votes: number; percent: number }[];
  winnerKey: "A" | "B" | "C";
};
```

### Yüzde hesaplama mantığı
```ts
const total = options.reduce((s, o) => s + o.votes, 0);
options.forEach(o => o.percent = total ? Math.round((o.votes / total) * 100) : 0);
// Yuvarlama sonrası toplam 100 değilse en büyük şıkka farkı ekle (opsiyonel).
```

---

## 4. Sorular (içerik)

> Not: Soru 10'da orijinalde "D-Büşra" yazıyordu; **C-Büşra** olarak düzeltildi.
> Soru 12 bir şaka sorusudur — tüm şıklar "Güven Bey"dir (kasıtlı). 😄

| # | Soru | A | B | C |
|---|------|---|---|---|
| 1 | Ofisin kahkaha departmanı | Hulusi | Cem | Nida |
| 2 | Ofis mesaisini yaşam tarzı yapan | Sakine | Yağmur Tokmak | Ahmet |
| 3 | Çay akışını nakit akışından hızlı yöneten | Özgür | Ersin Hoca | Tufan Bey |
| 4 | Gözünden bir şey kaçmayan | Münire Hanım | Okan | Hakan |
| 5 | En sessiz ama etkili kişi | Selma Hanım | Bekir | Orhan |
| 6 | En sağlıklı bilançosu | Eylül | Yasin | Safiye Hanım |
| 7 | En erkenci kuşu | Aleyna | Oğuz | Enes |
| 8 | En şarjı bitmeyen | Ayşegül | Nilsu | Fadime Abla |
| 9 | Naziklik bakanı | Ali Galip | Anıl | Yağmur Demir |
| 10 | Grip endeksi lideri | Melisa | Cansu | Büşra |
| 11 | "Sanki hep buradaydı" kişisi | Ömer | Deniz | Dilek |
| 12 | En fanatik ve en Sivaslısı | Güven Bey | Yine Güven Bey | Tabii ki Güven Bey |

---

## 5. Ekranlar

1. **Giriş / Lobi** — `BAŞLA` butonu + `KULLANICI ADI` girişi (görseldeki tasarım).
   - Backend'li sürümde: katılan oyuncular listesi canlı görünür.
2. **Soru ekranı** — soru başlığı, 3 pill buton (A/B/C), ilerleme (1/12).
3. **Bekleme** (opsiyonel) — herkesin yanıtlaması bekleniyor.
4. **Sonuç ekranı** — her soru için yüzde barları, kazanan şık vurgulu,
   "Tekrar Oyna" butonu.

---

## 6. Tasarım Tokenları (görsele birebir)

```
Renkler
--pembe-zemin   #F6C9D4   (arka plan)
--krem-panel    #F2EFE6   (orta panel)
--teal-cizgi    #7FD0CC   (panel çerçeve)
--siyah-buton   #1C1A19   (pill butonlar)
--pembe-yazi    #F3B6C6   (buton içi yazı)
--sari-yuz      #F2B84B   (gülen yüzler)
--sari-dolgu    #F8D98C   (yüz dolgusu)

Tipografi
- Display/Buton: yuvarlak, kalın, bubble (Fredoka / Baloo 2), BÜYÜK HARF
- Gövde: aynı aileden daha ince ağırlık

Şekil
- Pill butonlar: border-radius çok yüksek (tam yuvarlak uçlar)
- Panel: hafif yuvarlatılmış köşe, kalın teal kenarlık
- Zemin: kenarlarda dağınık sarı gülen yüzler (sticker hissi)
- Sağ alt köşede küçük "CD♡" imzası
```

---

## 7. Yapılacaklar (Claude Code build adımları)

1. `npm create vite@latest ofis-oyunu -- --template react-ts`
2. Soru verisini `src/data/questions.ts` içine koy.
3. Giriş / Soru / Sonuç ekranlarını component olarak yaz.
4. Tasarım tokenlarını CSS değişkeni olarak uygula, gülen yüz SVG'sini tile et.
5. (Yol B) `server/` altında Express + Socket.io kur; oda, katılım,
   oy ve sonuç event'lerini yaz.
6. Yüzde hesaplama fonksiyonunu test et (toplam oy 0 ise %0 göster).
7. Mobil uyumlu yap; klavye odak görünür olsun.

---

## 8. Erişilebilirlik & Kalite

- Mobil ekranda dikey düzen (görsel telefon formatında).
- Butonlar dokunmatik dostu (min 44px yükseklik).
- Renk kontrastı: siyah buton üzerinde pembe yazı yeterince okunaklı olmalı —
  küçük metinlerde gerekirse daha açık pembe kullan.
- `prefers-reduced-motion` desteklensin.
