// 從 Yahoo Finance 抓 data/tickers.txt 裡所有代號的每日收盤價, 寫成 data/prices.json (格式同 Cloudflare Worker 的 /hist)。
// 某個代號抓不到時沿用舊資料; 全部都抓不到才算失敗。
import fs from "fs";

const FROM = process.env.PRICES_FROM || "2023-01-01";
const BASES = (process.env.YAHOO_BASES || "https://query1.finance.yahoo.com,https://query2.finance.yahoo.com").split(",");
const OUT = "data/prices.json";
const syms = fs.readFileSync("data/tickers.txt", "utf8").split("\n").map(s => s.trim()).filter(s => s && !s.startsWith("#"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const r4 = v => Math.round(v * 1e4) / 1e4;

async function one(sym) {
  const p1 = Math.floor(Date.parse(FROM + "T00:00:00Z") / 1000), p2 = Math.floor(Date.now() / 1000) + 2 * 86400;
  let last = "unknown";
  for (let attempt = 0; attempt < 3; attempt++) {
    for (const base of BASES) {
      try {
        const r = await fetch(`${base}/v8/finance/chart/${encodeURIComponent(sym)}?period1=${p1}&period2=${p2}&interval=1d&events=div%2Csplits`, { headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15", "Accept": "application/json" } });
        if (!r.ok) { last = "HTTP " + r.status; continue }
        const res = (await r.json()).chart.result[0], off = res.meta.gmtoffset || 0;
        const day = t => new Date((t + off) * 1000).toISOString().slice(0, 10);
        const q = res.indicators.quote[0].close, a = ((res.indicators.adjclose || [{}])[0].adjclose) || q;
        const d = [], c = [], ad = [];
        (res.timestamp || []).forEach((t, i) => { if (q[i] == null) return; d.push(day(t)); c.push(r4(q[i])); ad.push(r4(a[i] == null ? q[i] : a[i])) });
        const s = Object.values((res.events && res.events.splits) || {}).map(v => ({ d: day(v.date), r: v.numerator / v.denominator })).sort((x, y) => x.d < y.d ? -1 : 1);
        if (!d.length) { last = "沒有資料"; continue }
        return { d, c, a: ad, s };
      } catch (e) { last = String(e).slice(0, 120) }
    }
    await sleep(1500 * (attempt + 1));
  }
  return { error: last };
}

let old = {};
try { old = JSON.parse(fs.readFileSync(OUT, "utf8")).prices || {} } catch (e) {}
const prices = {}, failed = [];
for (const s of syms) {
  const v = await one(s);
  if (v.error) { failed.push(s + " (" + v.error + ")"); if (old[s]) prices[s] = old[s]; }
  else prices[s] = v;
  await sleep(300);
}
const ok = syms.length - failed.length;
console.log(`成功 ${ok}/${syms.length}`, failed.length ? "失敗: " + failed.join(", ") : "");
if (!ok) { console.error("全部都抓不到, 不更新檔案"); process.exit(1) }
fs.writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString(), from: FROM, prices }));
console.log("寫入", OUT, Math.round(fs.statSync(OUT).size / 1024), "KB");
