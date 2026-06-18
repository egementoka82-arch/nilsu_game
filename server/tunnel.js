// Sunucuyu başlatır + localtunnel ile internete açar.
// Kullanım: npm run public   (opsiyonel: SUBDOMAIN=ofisoyunu npm run public)
import localtunnel from "localtunnel";
import { get } from "http";
import "./index.js"; // sunucuyu 0.0.0.0:PORT üstünde başlatır

const PORT = process.env.PORT || 3000;

// localtunnel parola ekranı için tünel sahibinin public IP'sini göster
function publicIP() {
  return new Promise((resolve) => {
    get("http://loca.lt/mytunnelpassword", (res) => {
      let d = "";
      res.on("data", (c) => (d += c));
      res.on("end", () => resolve(d.trim()));
    }).on("error", () => resolve(null));
  });
}

async function openTunnel(tries = 0) {
  try {
    const opts = { port: Number(PORT) };
    if (process.env.SUBDOMAIN) opts.subdomain = process.env.SUBDOMAIN;
    const tunnel = await localtunnel(opts);

    console.log("\n  ===========================================");
    console.log("  İNTERNET LİNKİ (her yerden açılır):");
    console.log(`  ${tunnel.url}`);
    console.log("  ===========================================");
    const ip = await publicIP();
    if (ip) {
      console.log("\n  İlk açılışta localtunnel 'Tunnel Password' isteyebilir.");
      console.log(`  Parola = bu makinenin public IP'si:  ${ip}`);
    }
    console.log("\n  Linki ofis grubuna at, herkes telefondan girsin.\n");

    tunnel.on("close", () => {
      console.log("Tünel kapandı, yeniden açılıyor…");
      openTunnel();
    });
    tunnel.on("error", (e) => {
      console.error("Tünel hatası:", e.message);
    });
  } catch (e) {
    if (tries < 5) {
      console.error(`Tünel açılamadı (${e.message}). 3sn sonra tekrar…`);
      setTimeout(() => openTunnel(tries + 1), 3000);
    } else {
      console.error("Tünel açılamadı. Sadece yerel ağ linkini kullan.");
    }
  }
}

// sunucu listen olana kadar küçük gecikme
setTimeout(openTunnel, 1200);
