// 中英文切換。程式裡的介面文字原本是中文 (來源語言); 英文模式下, 在畫面上把中文換成英文。
// - 預設英文; 設定裡可切回中文。語言記在 localStorage (啟動時馬上可用) 與設定裡 (備份會一起帶走)。
// - 英文模式: 以 MutationObserver 監看畫面, 新出現/變動的文字、屬性 (aria-label、placeholder、title、alt) 都會即時換成英文。
// - 使用者自己輸入的內容 (筆記、備註) 放在 data-notr 底下, 不會被翻譯。
import { PHRASES } from "./i18n-en.js";

const CJK = /[㐀-鿿　-〿＀-￯]/;
const KEY = "pf-lang";
let LANG = "en";
try { const v = localStorage.getItem(KEY); if (v === "zh" || v === "en") LANG = v } catch (e) { /* 私密瀏覽 */ }
export const getLang = () => LANG;
export const isEn = () => LANG === "en";
/** 需要換語序的句子: 中文用 zh, 英文用 en (en 不含中文, 不會再被翻譯) */
export const L = (zh, en) => LANG === "en" ? en : zh;
export function setLang(l) { LANG = l === "zh" ? "zh" : "en"; try { localStorage.setItem(KEY, LANG) } catch (e) { /* 略過 */ } }
export const locale = () => LANG === "zh" ? "zh-TW" : "en-US";

// ---- 詞句表 (長的先比對) ----
const MAP = new Map(PHRASES);
const KEYS = [...MAP.keys()].sort((a, b) => b.length - a.length);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RX = new RegExp(KEYS.map(esc).join("|"), "g");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = { "，": ", ", "。": ". ", "、": ", ", "：": ": ", "；": "; ", "！": "! ", "？": "? ", "（": " (", "）": ") ", "「": "“", "」": "”", "『": "“", "』": "”", "～": "~", "．": ".", "　": " " };
const PUNCT = /[，。、：；！？（）「」『』～．　]/g;
// 整段比對的特殊格式 (含數字或需要換語序的)
const PATTERNS = [
  [/(\d{4}) 年 (\d{1,2}) 月/g, (_, y, m) => `${MON[+m - 1]} ${y}`],
  [/^(\d{1,2})月$/, (_, m) => MON[+m - 1]],
  [/(\d+) 天前/g, "$1 days ago"],
  [/(\d+) 檔股價資料有問題/g, "$1 with price-data problems"], [/缺 1 個交易日/g, "Missing 1 trading day"], [/(\d+) 檔(?!股價資料有問題)/g, "$1 holdings"],
  [/(\d+) 筆手動紀錄/g, "$1 manual entries"],
  [/(\d+) 筆電匯/g, "$1 wires"],
  [/(\d+) 筆股息/g, "$1 dividends"],
  [/(\d+) 筆買賣/g, "$1 trades"],
  [/(\d+) 份月報/g, "$1 statements"],
  [/(\d+) 個月/g, "$1 months"],
  [/(\d+) 個交易日/g, "$1 trading days"],
  [/(\d+)\s*天/g, "$1 days"],
];
// 含數字的固定格式 (先於詞句表處理, 避免被拆開); 單數/複數依數字處理
const P = (n, one, many) => (+String(n).replace(/,/g, "") === 1 ? one : many);
const PRE = [
  [/(\d[\d,.]*) 股(?= [·@]|$)/g, (_, n) => `${n} ${P(n, "share", "shares")}`],
  [/買進 (?=\d)/g, "Bought "], [/賣出 (?=\d)/g, "Sold "],
  [/(\d+) 天前首次買進/g, (_, n) => `${n} ${P(n, "day", "days")} since first purchase`],
  [/\/ (\d+) 筆/g, (_, n) => `/ ${n} ${P(n, "trade", "trades")}`],
  [/顯示全部 (\d+) 筆/g, (_, n) => `Show all ${n} ${P(n, "trade", "trades")}`],
  [/(\d+) 筆買賣/g, (_, n) => `${n} ${P(n, "trade", "trades")}`], [/(\d+) 筆手動紀錄/g, (_, n) => `${n} manual ${P(n, "entry", "entries")}`],
  [/(\d+) 筆股息/g, (_, n) => `${n} ${P(n, "dividend", "dividends")}`], [/(\d+) 筆電匯/g, (_, n) => `${n} ${P(n, "wire", "wires")}`],
  [/(?<!\d)(?<!最近 )(\d+) 筆(?!手動紀錄|股息|買賣|電匯|需要你決定|已滿)/g, (_, n) => `${n} ${P(n, "entry", "entries")}`],
  [/(\d+) 檔股價資料有問題/g, (_, n) => +n === 1 ? "1 holding has a price-data issue" : `${n} holdings have price-data issues`],
  [/(\d+) 檔(?!股價資料有問題)/g, (_, n) => `${n} ${P(n, "holding", "holdings")}`], [/(\d+) 項變更/g, (_, n) => `${n} ${P(n, "change", "changes")}`], [/(\d+) 項(?!變更)/g, (_, n) => `${n} ${P(n, "change", "changes")}`],
  [/(\d+) 份月報/g, (_, n) => `${n} ${P(n, "statement", "statements")}`], [/(\d+) 份/g, (_, n) => `${n} ${P(n, "statement", "statements")}`],
  [/缺 (\d+) 個交易日/g, (_, n) => `Missing ${n} trading ${P(n, "day", "days")}`], [/(\d+) 個交易日/g, (_, n) => `${n} trading ${P(n, "day", "days")}`], [/(\d+) 個月/g, (_, n) => `${n} ${P(n, "month", "months")}`],
  [/(\d+)\s*天前/g, (_, n) => `${n} ${P(n, "day", "days")} ago`], [/(?<!\d)(?<!已滿 |買後 )(\d+)\s*天(?!贏|內)/g, (_, n) => `${n} ${P(n, "day", "days")}`],
  [/占 ([\d.]+%)/g, "$1 of account"], [/現 ([\d.]+%)/g, "now $1"], [/收盤價 (\d{1,2}\/\d{1,2})/g, "Prices as of $1 close"],
];
// 整句 (引擎/股價更新產生的訊息, 需要換語序)
const SENT = [
  [/^買(VOO|BRK-B|QQQ|0050)$/, (_, s) => `${s} swap`],
  [/^現金對不上 \(差 (-?[\d.]+)\),可能有交易沒讀到$/, (_, d) => `Cash doesn’t reconcile (off by $${d}); some trades may not have been read`],
  [/^加入手動紀錄後現金最低變成 \$(-?[\d.]+), 可能漏記了入金$/, (_, d) => `After adding manual entries, cash drops as low as $${d} — a deposit may be missing`],
  [/^有 (\d+) 筆手動紀錄和月報不一致, 請到「記錄」選擇哪個正確$/, (_, n) => `${n} manual ${P(n, "entry differs", "entries differ")} from the statements — please choose the correct version under Journal`],
  [/^手動紀錄 (\S+) 格式錯誤已略過: (.*)$/, (_, id, e) => `Manual entry ${id} skipped (invalid format): ${e}`],
  [/^月報不連續: (\S+) 之後直到 (\S+) 缺少月報, 這段期間的交易可能漏掉$/, (_, a, b) => `Statement gap: no statement covers ${a} through ${b}, so trades in that period may be missing`],
  [/^抓不到股價 \((.*)\), 而且 (.*) 沒有舊資料可用$/, (_, e, s) => `Couldn’t fetch prices (${e}), and there is no saved data for ${s}`],
  [/^股價更新失敗 \((.*)\), 使用 (.*) 的資料$/, (_, e, d) => `Price update failed (${e}); using data from ${d}`],
  [/^抓不到 (\S+) 的股價 \((.*)\)$/, (_, s, e) => `Couldn’t fetch prices for ${s} (${e})`],
  [/^(\S+) 股價更新失敗 \((.*)\), 使用舊資料$/, (_, s, e) => `${s} price update failed (${e}); using saved data`],
];
const EXACT = { "月報": "Statements", "資料": "Data", "目前": "Current" };
const RANGE_CHIP = { "1月": "1M", "3月": "3M", "6月": "6M", "今年": "YTD", "1年": "1Y", "全部": "All", "3年": "3Y" };

export function tr(str, el) {
  if (LANG !== "en" || !str || !CJK.test(str)) return str;
  if (el && el.closest && el.closest(".chip[data-range]") && RANGE_CHIP[str.trim()]) return RANGE_CHIP[str.trim()];
  { const k = str.trim(); if (EXACT[k] && el && el.closest && el.closest(".kv2,.ch,.sec,label,h4")) return str.replace(k, EXACT[k]); if (k === "至今" && el && el.classList && el.classList.contains("sub")) return "YTD" }
  { const k = str.trim(); for (const [re, fn] of SENT) { const m = k.match(re); if (m) return fn(...m) } }
  let s = str;
  for (const [re, fn] of PRE) s = s.replace(re, fn);
  s = s.replace(RX, (m, off, whole) => {
    let en = MAP.get(m); const prev = whole[off - 1] || "", next = whole[off + m.length] || "";
    if (en && /^[A-Za-z(“]/.test(en) && /[A-Za-z0-9)%$]/.test(prev)) en = " " + en;
    if (en && /[A-Za-z.)!?”]$/.test(en) && !/ v$/.test(en) && /[A-Za-z0-9($]/.test(next)) en += " ";
    return en;
  });
  if (CJK.test(s)) for (const [re, fn] of PATTERNS) s = s.replace(re, fn);   // 剩下的 (含數字的) 再用格式處理
  if (PUNCT.test(s)) s = s.replace(PUNCT, c => FULL[c] || c);
  return s.replace(/ {2,}/g, " ").replace(/\( /g, "(").replace(/ ([,.;:)])/g, "$1");
}

// ---- 畫面翻譯 ----
const ATTRS = ["aria-label", "placeholder", "title", "alt"];
const skip = n => { const p = n.nodeType === 3 ? n.parentElement : n; return !p || !!p.closest("[data-notr],textarea,script,style,[contenteditable]") };
// 連字號是換行點: "2025-11-01"、"BRK-B"、"60-day" 會在 "-" 處被拆成兩行。換成「不換行連字號」(U+2011) 就不會被拆開。
const NBH = s => s.replace(/(?<=[A-Za-z0-9])-(?=[A-Za-z0-9])/g, "\u2011");
const HY = /[A-Za-z0-9]-[A-Za-z0-9]/;
function doText(n) {
  const v = n.nodeValue; if (skip(n)) return;
  let t = CJK.test(v) ? tr(v, n.parentElement) : v;
  if (HY.test(t)) t = NBH(t);
  if (t !== v) n.nodeValue = t;
}
function doEl(e) {
  if (e.nodeType !== 1 || e.closest("[data-notr]")) return;
  for (const a of ATTRS) { const v = e.getAttribute(a); if (v && CJK.test(v)) { const t = tr(v, e); if (t !== v) e.setAttribute(a, t) } }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1 && root.nodeType !== 9) return;
  const r = root.nodeType === 9 ? root.documentElement : root;
  doEl(r);
  const it = document.createTreeWalker(r, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = it.nextNode(); n; n = it.nextNode()) n.nodeType === 3 ? doText(n) : doEl(n);
}
let obs = null;
export function startI18n() {
  document.documentElement.lang = LANG === "zh" ? "zh-Hant" : "en";
  if (LANG === "zh") { document.title = document.title === "Investment Journal" ? "投資日誌" : document.title; return }
  if (LANG !== "en") return;
  const run = () => {
    walk(document); if (CJK.test(document.title)) document.title = tr(document.title);
    obs = new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === "childList") m.addedNodes.forEach(walk);
        else if (m.type === "characterData") doText(m.target);
        else if (m.type === "attributes") doEl(m.target);
      }
      if (CJK.test(document.title)) document.title = tr(document.title);
    });
    obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
  // 原生對話框 (confirm / prompt / alert) 不在畫面上, 另外包起來翻譯
  const nc = window.confirm.bind(window), np = window.prompt.bind(window), na = window.alert.bind(window);
  window.confirm = m => nc(tr(String(m)));
  window.prompt = (m, d) => np(tr(String(m)), d);
  window.alert = m => na(tr(String(m)));
}
