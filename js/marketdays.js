// 美股交易日曆 (NYSE): 週末與休市日不會有收盤價, 檢查股價時要排除。
// 休市日由規則算出 (不用每年維護): 元旦、馬丁路德金日、總統日、耶穌受難日、陣亡將士紀念日、六月節、獨立日、勞動節、感恩節、聖誕節。
// 注意: 哥倫布日與退伍軍人節雖然是美國聯邦假日, 但股市照常開, 所以不會被排除。
// 臨時休市 (例如國殤日) 無法事先算出, 列在 SPECIAL_CLOSURES; 之後遇到新的, 在畫面上按「忽略」或補進這裡。

const pad = n => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;                 // m: 1-12
const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=日
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

const SPECIAL_CLOSURES = new Set(["2025-01-09"]);   // 卡特國殤日

function nthWeekday(y, m, wd, n) { const first = dow(y, m, 1); return 1 + ((wd - first + 7) % 7) + (n - 1) * 7 }
function lastWeekday(y, m, wd) { const last = dim(y, m), ld = dow(y, m, last); return last - ((ld - wd + 7) % 7) }
function easter(y) {   // 匿名格里曆演算法
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}
function addDaysISO(s, n) { const t = new Date(s + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10) }
// 固定日期的假日: 落在週六 -> 前一個週五休市; 落在週日 -> 後一個週一休市 (元旦落在週六時例外, 前一年最後一天照常開市)
function observed(y, m, d, noSatShift = false) {
  const w = dow(y, m, d), s = iso(y, m, d);
  if (w === 6) return noSatShift ? null : addDaysISO(s, -1);
  if (w === 0) return addDaysISO(s, 1);
  return s;
}

const cache = new Map();
export function nyseHolidays(year) {
  if (cache.has(year)) return cache.get(year);
  const H = new Set();
  const add = s => { if (s) H.add(s) };
  add(observed(year, 1, 1, true));
  add(iso(year, 1, nthWeekday(year, 1, 1, 3)));                         // 馬丁路德金日: 一月第 3 個週一
  add(iso(year, 2, nthWeekday(year, 2, 1, 3)));                         // 總統日: 二月第 3 個週一
  const [em, ed] = easter(year); add(addDaysISO(iso(year, em, ed), -2)); // 耶穌受難日
  add(iso(year, 5, lastWeekday(year, 5, 1)));                           // 陣亡將士紀念日: 五月最後一個週一
  if (year >= 2022) add(observed(year, 6, 19));                         // 六月節
  add(observed(year, 7, 4));                                            // 獨立日
  add(iso(year, 9, nthWeekday(year, 9, 1, 1)));                         // 勞動節: 九月第 1 個週一
  add(iso(year, 11, nthWeekday(year, 11, 4, 4)));                       // 感恩節: 十一月第 4 個週四
  add(observed(year, 12, 25));                                          // 聖誕節
  for (const s of SPECIAL_CLOSURES) if (s.startsWith(String(year))) H.add(s);
  cache.set(year, H);
  return H;
}
export function isTradingDay(s) {
  const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10), w = dow(y, m, d);
  if (w === 0 || w === 6) return false;
  return !nyseHolidays(y).has(s);
}
export function tradingDays(from, to) {
  const out = []; for (let s = from; s <= to; s = addDaysISO(s, 1)) if (isTradingDay(s)) out.push(s);
  return out;
}
export function prevTradingDay(s) { let t = addDaysISO(s, -1); while (!isTradingDay(t)) t = addDaysISO(t, -1); return t }

/** 某個交易日的收盤時間 (美東 16:00) 到現在過了幾小時 (會處理夏令/冬令時間) */
export function hoursSinceClose(day, now = new Date()) {
  const [y, m, d] = day.split("-").map(Number);
  for (const off of [5, 4]) {   // 冬令 UTC-5 / 夏令 UTC-4
    const t = new Date(Date.UTC(y, m - 1, d, 16 + off));
    const h = +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", hourCycle: "h23" }).format(t);
    if (h === 16) return (now - t) / 36e5;
  }
  return Infinity;
}

/** 目前「應該已經有收盤價」的最近一個交易日: 以美東時間為準, 收盤後 2 小時 (18:00) 才算, 避免剛收盤資料還沒出來就誤報。 */
export function lastExpectedTradingDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const g = t => parts.find(p => p.type === t).value;
  let day = `${g("year")}-${g("month")}-${g("day")}`;
  if (+g("hour") < 18) day = addDaysISO(day, -1);
  while (!isTradingDay(day)) day = addDaysISO(day, -1);
  return day;
}
