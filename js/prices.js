import { locale } from "./i18n.js";
// 每日收盤價: 優先讀網站上由 GitHub 每天自動更新的 data/prices.json; 清單沒有的代號才透過 Cloudflare Worker 向 Yahoo 查詢 (手機瀏覽器不能直接連 Yahoo)。
// 每次都抓完整區間, 不做增量: Yahoo 的「還原收盤價」在每次配息後會整段重新調整, 只補新日期會讓前後基準不一致。
// 資料量很小 (十幾檔 x 一年多), Worker 端也有 6 小時快取。

const MAX_PER_CALL = 12;

/** 讀網站上由 GitHub 每天自動更新的 data/prices.json (同網域, 不需要任何中繼)。讀不到回傳 null。 */
async function fetchStatic(symbols, from, timeoutMs = 15000, need = from) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`data/prices.json?t=${Date.now()}`, { signal: ctl.signal, cache: "no-store" });
    if (!r.ok) return null;
    const j = await r.json(), all = j && j.prices || {}, out = {}, errors = {};
    for (const s of symbols) {
      const v = all[s];
      if (v && Array.isArray(v.d) && v.d.length && v.d[0] <= need) out[s] = { d: v.d, c: v.c, a: v.a, s: v.s || [] };
      else errors[s] = v && v.d && v.d.length ? "自動更新的資料起始日太晚" : "不在自動更新的代號清單";
    }
    return { prices: out, errors, generated: j.generated || null };
  } catch (e) { return null } finally { clearTimeout(timer) }
}

/** 先讀 GitHub 自動更新的檔案; 清單裡沒有的代號才退回 Cloudflare Worker (有設定的話)。 */
export async function fetchDaily(workerUrl, symbols, from, opts = {}) {
  const st = await fetchStatic(symbols, from, 15000, opts.need || from);
  if (st && !Object.keys(st.errors).length) return { prices: st.prices, errors: {}, generated: st.generated };
  const need = st ? Object.keys(st.errors) : symbols;
  let w = null, werr = null;
  if (workerUrl) { try { w = await fetchWorker(workerUrl, need, from, opts) } catch (e) { werr = e } }
  if (!st && !w) throw werr || new Error("讀不到自動更新的股價 (網站上的 data/prices.json), 也沒有設定股價中繼");
  const prices = Object.assign({}, st ? st.prices : {}, w ? w.prices : {}), errors = {};
  for (const sy of symbols) if (!prices[sy]) errors[sy] = (w && w.errors[sy]) || (st && st.errors[sy]) || (werr && werr.message) || "沒有資料";
  return { prices, errors, generated: st ? st.generated : null };
}

export async function fetchWorker(workerUrl, symbols, from, { timeoutMs = 20000 } = {}) {
  if (!workerUrl) throw new Error("還沒有設定股價中繼網址");
  const base = workerUrl.replace(/\/+$/, "");
  const out = {}, errors = {};
  for (let i = 0; i < symbols.length; i += MAX_PER_CALL) {
    const chunk = symbols.slice(i, i + MAX_PER_CALL);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
    let j;
    try {
      const r = await fetch(`${base}/hist?s=${encodeURIComponent(chunk.join(","))}&from=${from}`, { signal: ctl.signal, cache: "no-store" });
      if (!r.ok) throw new Error(`股價中繼回應 ${r.status}`);
      j = await r.json();
    } catch (e) {
      throw new Error(e.name === "AbortError" ? "連線逾時" : (e.message || "無法連線到股價中繼"));
    } finally { clearTimeout(timer) }
    for (const s of chunk) {
      const v = j[s];
      if (v && Array.isArray(v.d) && v.d.length) out[s] = { d: v.d, c: v.c, a: v.a, s: v.s || [] };
      else errors[s] = (v && v.error) || "沒有資料";
    }
  }
  return { prices: out, errors };
}

/**
 * 需要的話更新股價。回傳 { prices, warnings, fetched }
 * - force=false 時, 同一天 (本機日期) 只抓一次
 * - 抓不到的代號沿用上次的資料並加上警告; 從來沒抓過的代號才算失敗
 */
export async function ensurePrices({ workerUrl, needs, cache, fetchedAt, fetchedFrom, today, force }) {
  const need = needs.need || needs.from;
  const have = s => cache[s] && cache[s].d && cache[s].d.length && cache[s].d[0] <= need;
  const missing = needs.symbols.filter(s => !have(s));
  const fresh = fetchedAt && fetchedAt.slice(0, 10) === today;
  const shallow = !fetchedFrom || fetchedFrom > needs.from;   // 上次抓得比現在需要的短 (例如剛加了 3 年圖表), 要重抓一次
  if (!force && fresh && !missing.length && !shallow) return { prices: cache, warnings: [], fetched: false };
  const warnings = [];
  let res;
  try { res = await fetchDaily(workerUrl, needs.symbols, needs.from, { need }) }
  catch (e) {
    if (missing.length) throw new Error(`抓不到股價 (${e.message}), 而且 ${missing.join(", ")} 沒有舊資料可用`);
    return { prices: cache, warnings: [`股價更新失敗 (${e.message}), 使用 ${fetchedAt ? new Date(fetchedAt).toLocaleString(locale(), { hour12: false, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "上次"} 的資料`], fetched: false, failed: true };
  }
  const merged = Object.assign({}, cache);
  for (const s of needs.symbols) {
    if (res.prices[s]) merged[s] = res.prices[s];
    else if (have(s)) warnings.push(`${s} 股價更新失敗 (${res.errors[s]}), 使用舊資料`);
    else throw new Error(`抓不到 ${s} 的股價 (${res.errors[s]})`);
  }
  return { prices: merged, warnings, fetched: true };
}
