// 離線快取: App 本體 (程式、PDF 讀取元件、圖示) 先用快取開啟, 背景再更新。
// 股價中繼 (另一個網域) 不經過這裡, 你的資料存在 IndexedDB 也不經過這裡。
const VERSION = "20261211132826";
const SHELL = ["./", "index.html", "manifest.webmanifest", "js/app.js", "js/engine.js", "js/manual.js", "js/parser.js", "js/prices.js",
  "js/store.js", "js/backup.js", "js/charts.js", "js/marketdays.js", "js/i18n.js", "js/i18n-en.js", "js/pricecheck.js", "vendor/pdfjs/pdf.min.mjs", "vendor/pdfjs/pdf.worker.min.mjs",
  "msft.css", "voo.css", "nvda.css", "goog.css", "assets/nvda/nvda_hq_photo.webp", "assets/nvda/nvda_logo.png", "assets/goog/campus.webp", "assets/goog/google_g.svg", "assets/goog/gemini_star.svg", "assets/goog/icon_chart.svg", "assets/goog/icon_layers.svg", "assets/goog/icon_growth.svg", "assets/goog/icon_coins.svg", "assets/goog/add_button.svg", "assets/goog/bg_waves.webp", "assets/nvda/02_voyager_canopy_detail.svg", "assets/nvda/03_glass_light_ribbons.svg", "assets/nvda/04_footer_pcb_lines.svg", "assets/nvda/05_microchip_line_icon.svg", "assets/nvda/icon_growth.svg", "assets/nvda/icon_signal.svg", "assets/nvda/icon_layers.svg", "assets/nvda/icon_chip.svg", "assets/voo/voo_wave_main.png", "assets/voo/voo_orbit_arc.png", "assets/voo/voo_index_globe.png", "assets/msft/orbit_subtle.png", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())) });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.includes("/data/")) {   // 每日股價檔: 網路優先, 離線才用上次的
    e.respondWith(fetch(e.request).then(r => { if (r.ok) caches.open(VERSION).then(c => c.put(e.request, r.clone())); return r }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(h => h || new Response("{}", { status: 503 }))));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r }).catch(() => null);
    return hit || (await net) || new Response("離線中", { status: 503 });
  }));
});
