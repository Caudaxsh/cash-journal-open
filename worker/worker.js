/**
 * 股價中繼 (Cloudflare Worker)
 * 手機網頁不能直接連 Yahoo (瀏覽器跨網域限制), 所以由這個 Worker 代為查詢每日收盤價並轉成網頁要的格式。
 * 只轉發公開行情: 看得到的只有「股票代號」與你的 IP, 看不到股數、金額或任何個人資料。
 *
 *   GET /                              -> {"ok":true}  (健康檢查)
 *   GET /hist?s=NVDA,VOO&from=2025-06-01
 *       -> {"NVDA":{"d":[日期],"c":[收盤],"a":[還原收盤],"s":[{"d":日期,"r":倍數}]}, ...}
 *
 * 設定 (選填): 在 Worker 的 Settings -> Variables 新增 ALLOWED_ORIGINS,
 *   例如 https://你的網頁.pages.dev  (多個用逗號分隔)。沒設就接受任何來源 (只是公開行情, 風險低, 但建議之後設定)。
 */
const SYM = /^[A-Za-z0-9.\-=^]{1,12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_SYMS = 12;
const HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];

function cors(req, env) {
  const origin = req.headers.get("Origin");
  const allow = (env && env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  if (allow.length && origin && !allow.includes(origin)) return null;
  return { "Access-Control-Allow-Origin": allow.length ? origin : "*", "Vary": "Origin",
           "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
}
const json = (obj, status, h) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...h } });

async function fetchOne(sym, from) {
  const p1 = Math.floor(Date.parse(from + "T00:00:00Z") / 1000);
  const p2 = Math.floor(Date.now() / 1000) + 2 * 86400;
  let last = "unknown";
  for (const host of HOSTS) {
    try {
      const u = `https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?period1=${p1}&period2=${p2}&interval=1d&events=div%2Csplits`;
      const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" }, cf: { cacheTtl: 21600, cacheEverything: true } });
      if (!r.ok) { last = "HTTP " + r.status; continue; }
      const res = (await r.json()).chart.result[0];
      const off = res.meta.gmtoffset || 0;
      const day = t => new Date((t + off) * 1000).toISOString().slice(0, 10);
      const q = res.indicators.quote[0].close, a = ((res.indicators.adjclose || [{}])[0].adjclose) || q;
      const d = [], c = [], ad = [];
      (res.timestamp || []).forEach((t, i) => { if (q[i] == null) return; d.push(day(t)); c.push(q[i]); ad.push(a[i] == null ? q[i] : a[i]) });
      const s = Object.values((res.events && res.events.splits) || {}).map(v => ({ d: day(v.date), r: v.numerator / v.denominator })).sort((x, y) => x.d < y.d ? -1 : 1);
      if (!d.length) { last = "沒有資料"; continue; }
      return { d, c, a: ad, s };
    } catch (e) { last = String(e).slice(0, 120) }
  }
  return { error: last };
}

export default {
  async fetch(req, env) {
    const h = cors(req, env);
    if (!h) return json({ error: "origin not allowed" }, 403, {});
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405, h);
    const url = new URL(req.url);
    if (url.pathname === "/") return json({ ok: true }, 200, h);
    if (url.pathname !== "/hist") return json({ error: "not found" }, 404, h);
    const syms = [...new Set((url.searchParams.get("s") || "").split(",").map(s => s.trim()).filter(Boolean))];
    const from = url.searchParams.get("from") || "";
    if (!syms.length || syms.length > MAX_SYMS || !syms.every(s => SYM.test(s))) return json({ error: "bad symbols" }, 400, h);
    if (!DATE.test(from) || isNaN(Date.parse(from))) return json({ error: "bad from date (YYYY-MM-DD)" }, 400, h);
    const out = {};
    await Promise.all(syms.map(async s => { out[s] = await fetchOne(s, from) }));
    return json(out, 200, h);
  }
};
