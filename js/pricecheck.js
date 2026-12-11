// 股價資料檢查: 該有收盤價的交易日 (排除週末與美股休市日) 卻沒有價格 -> 回報錯誤。
import { tradingDays, lastExpectedTradingDay, isTradingDay, hoursSinceClose } from "./marketdays.js";

// 收盤後多久內「只缺最新一天」只算還沒出來 (資料來源通常收盤後數小時才有), 超過才算錯誤
export const GRACE_HOURS = 8;

// 只檢查美股掛牌的代號 (台股 .TW 與匯率 =X 的休市日曆不同, 不在這裡檢查)
export const isUSSymbol = s => /^[A-Z]{1,5}(-[A-Z])?$/.test(s);

/**
 * prices: { SYM: { d: [日期], c: [收盤], s: [{d, r}] } }
 * targets: [{ sym, from }]  這檔要從哪天開始檢查
 * 回傳 { last, rows: [{ sym, from, missing: [日期], latestMissing, odd: [{d, ret}] }], problems, checkedDays }
 */
export function checkPrices({ prices, targets, ignore = [], now = new Date() }) {
  const last = lastExpectedTradingDay(now), ign = new Set(ignore), rows = [], since = hoursSinceClose(last, now), waiting = since < GRACE_HOURS;
  let checkedDays = 0;
  for (const { sym, from } of targets) {
    const v = prices[sym], have = new Map();
    if (v && Array.isArray(v.d)) v.d.forEach((d, i) => { const c = v.c[i]; if (c != null && isFinite(c) && c > 0) have.set(d, c) });
    const days = from <= last ? tradingDays(from, last) : [];
    checkedDays = Math.max(checkedDays, days.length);
    const missing = days.filter(d => !have.has(d) && !ign.has(d));
    const splitDays = new Set(((v && v.s) || []).map(x => x.d));
    const odd = [];
    if (v && Array.isArray(v.d)) for (let i = 1; i < v.d.length; i++) {
      const a = v.c[i - 1], b = v.c[i];
      if (a > 0 && b > 0 && v.d[i] >= from && !splitDays.has(v.d[i]) && Math.abs(b / a - 1) > 0.35) odd.push({ d: v.d[i], ret: b / a - 1 });
    }
    // 沒有任何資料 / 最新交易日沒價格 -> 最嚴重
    const pending = waiting && have.size > 0 && missing.length === 1 && missing[0] === last && !odd.length;   // 只缺最新一天, 而且收盤沒多久
    rows.push({ sym, from, hasData: have.size > 0, missing, latestMissing: missing.includes(last), pending, odd, lastDate: v && v.d && v.d.length ? v.d[v.d.length - 1] : null });
  }
  const problems = rows.filter(r => !r.pending && (r.missing.length || r.odd.length || !r.hasData)), soft = rows.filter(r => r.pending);
  return { last, rows, problems, soft, since, checkedDays };
}
export { isTradingDay };
