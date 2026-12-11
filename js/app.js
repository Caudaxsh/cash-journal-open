// 投資日誌 手機版主程式: 狀態、路由、畫面
import * as store from "./store.js";
import { compute, priceNeeds, BENCH } from "./engine.js";
import { ensurePrices } from "./prices.js";
import { checkPrices, isUSSymbol } from "./pricecheck.js";
import { pdfToLines, parseStatement } from "./parser.js";
import { validate, TYPE_ZH } from "./manual.js";
import * as backup from "./backup.js";
import { lineChart, barChart, donut, donutPick, spark, setChartStyle } from "./charts.js";
import { startI18n, getLang, setLang, locale, L } from "./i18n.js";
startI18n();   // 英文模式 (預設): 把畫面上的中文換成英文

const APP_VERSION = "1.0.0";
const S = { data: null, D: null, error: null, ui: { allTrades: false, allMonths: false, edit: null, tryBrowser: false } };
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sum = a => a.reduce((x, y) => x + y, 0);
const localToday = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) };
const nowStamp = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16).replace("T", " ") };

// ------------------------------------------------------------------ 圖示
const P = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  pie: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15.5 3.6A9 9 0 0 1 20.4 8.5H15.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-6"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/><path d="M9 8h6M9 12h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.1 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  chev: '<path d="M9 18l6-6-6-6"/>',
  upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  share: '<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  xc: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1 0 8z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14-4L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0 0 14 4l2-2"/><path d="M20 20v-5h-5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2"/><circle cx="16.5" cy="14.5" r="1.2"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  scale: '<path d="M12 3v18M8 21h8M5 7h14"/><path d="M5 7l-3 7a3 3 0 0 0 6 0z"/><path d="M19 7l-3 7a3 3 0 0 0 6 0z"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  coins: '<circle cx="9" cy="9" r="6"/><path d="M15.5 9.8A6 6 0 1 1 9.8 15.5"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  iosShare: '<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><rect x="5" y="10" width="14" height="11" rx="2"/>',
  plussq: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  compare: '<path d="M7 4L3 8l4 4M3 8h14"/><path d="M17 12l4 4-4 4M21 16H7"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2.2"/><path d="M3 10h18M9 4v16"/>'
};
const svg = (n, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[n]}</svg>`;
const ic = (n, tone = "terra") => `<span class="ic ${tone}">${svg(n)}</span>`;
const CH = (n, title, tone, more) => `<div class="ch">${ic(n, tone)}<h2>${title}</h2>${more || ""}</div>`;

function mountains(kind = "hero") {
  const pine = (x, y, s) => `<path d="M${x} ${y - 30 * s}l${8 * s} ${12 * s}h${-4 * s}l${10 * s} ${12 * s}h${-28 * s}l${10 * s}${-12 * s}h${-4 * s}z"/><rect x="${x - 1.5 * s}" y="${y - 6 * s}" width="${3 * s}" height="${6 * s}"/>`;
  return `<svg viewBox="0 0 400 140" preserveAspectRatio="xMaxYMid slice" width="100%" height="100%" aria-hidden="true">
    <circle cx="300" cy="44" r="18" style="fill:var(--sun)" opacity=".85"/>
    <path d="M0 96C60 64 110 86 170 64S270 34 330 62S380 54 400 70V140H0Z" style="fill:var(--m1)" opacity=".7"/>
    <path d="M0 112C70 88 120 104 190 86S300 76 350 94S390 92 400 96V140H0Z" style="fill:var(--m2)" opacity=".75"/>
    <path d="M0 128C80 114 150 124 230 112S340 108 400 118V140H0Z" style="fill:var(--m3)" opacity=".9"/>
    <g style="fill:var(--m4)">${kind === "hero" ? pine(350, 124, .8) + pine(370, 128, .6) + pine(330, 128, .55) : pine(60, 128, .8) + pine(80, 132, .6) + pine(340, 126, .75)}</g></svg>`;
}

// ------------------------------------------------------------------ 公司標誌
// 順序: 你自己挑的圖 -> 之前抓到的 (離線也有) -> 向圖片服務查詢 -> 字母。抓不到的永遠退回字母,不會壞掉。
const LOGO_SRC = [s => `https://assets.parqet.com/logos/symbol/${encodeURIComponent(s)}?format=png`, s => `https://financialmodelingprep.com/image-stock/${encodeURIComponent(s)}.png`];
const LOGO_BAD = new Set(), LOGO_OK = new Map();
let logoSaveT = null;
function badge(sym, cls = "", tag = "span") {
  return `<${tag} class="badge ${cls}" data-sym="${esc(sym)}" style="background:${X ? X.HC[sym] || "var(--h6)" : "var(--h6)"}">${esc(sym.replace(/\..*/, "").slice(0, 4))}</${tag}>`;
}
function setLogo(el, url) {
  el.classList.add("logo"); el.style.background = "";
  el.innerHTML = `<img src="${esc(url)}" alt="${esc(el.dataset.sym)} 標誌" referrerpolicy="no-referrer" decoding="async">`;
}
function tryLogo(el, sym, i) {
  if (i >= LOGO_SRC.length) { LOGO_BAD.add(sym); return }
  const url = LOGO_SRC[i](sym), im = new Image();
  im.referrerPolicy = "no-referrer"; im.decoding = "async";
  im.onload = () => {
    if (im.naturalWidth < 16) return tryLogo(el, sym, i + 1);
    LOGO_OK.set(sym, url); setLogo(el, url);
    if (!S.data.logoCache[sym]) cacheLogo(sym, url);
  };
  im.onerror = () => tryLogo(el, sym, i + 1);
  im.src = url;
}
async function cacheLogo(sym, url) {   // 圖片服務允許跨網域讀取時, 存一份在手機裡, 之後離線也看得到
  try {
    const r = await fetch(url, { mode: "cors", referrerPolicy: "no-referrer" }); if (!r.ok) return;
    const b = await r.blob(); if (b.size > 60000 || !b.type.startsWith("image/")) return;
    const data = await new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = rej; f.readAsDataURL(b) });
    S.data.logoCache[sym] = data; clearTimeout(logoSaveT); logoSaveT = setTimeout(() => store.set("logoCache", S.data.logoCache), 800);
  } catch (e) { /* 不允許跨網域就算了 */ }
}
function hydrateLogos(root = document) {
  $$(".badge[data-sym]", root).forEach(el => {
    const sym = el.dataset.sym, own = S.data.logos[sym] || S.data.logoCache[sym];
    if (S.data.logos[sym]) return setLogo(el, S.data.logos[sym]);
    if (sym === MSFT_SYM && !S.data.logos[sym]) return setLogo(el, MS_LOGO_URI);   // MSFT 預設 Microsoft 四色標誌 (列表、首頁、持倉都一致)
    if (sym === GOOG_SYM && !S.data.logos[sym]) return setLogo(el, "assets/goog/google_g.svg");   // GOOG 預設 Google G (與 Google 頁相同)
    if (sym === NVDA_SYM && !S.data.logos[sym]) return setLogo(el, "assets/nvda/nvda_logo.png");   // NVDA 預設綠色眼睛標誌
    if (set().logos !== "1") return;
    if (own) return setLogo(el, own);
    if (LOGO_OK.has(sym)) return setLogo(el, LOGO_OK.get(sym));
    if (!LOGO_BAD.has(sym) && navigator.onLine !== false) tryLogo(el, sym, 0);
  });
}
function logoSheet(sym) {
  const own = S.data.logos[sym], ms = sym === MSFT_SYM && !own, vo = sym === VOO_SYM && !own, nv = sym === NVDA_SYM && !own, go = sym === GOOG_SYM && !own;   // MSFT 預設官方四色標誌; VOO 預設酒紅 ticker 方塊
  openSheet(`${sheetHead(esc(sym) + " 的標誌")}
    <div style="display:flex;justify-content:center;margin:6px 0 16px">${ms ? `<span style="display:block;width:56px;height:56px">${MS_LOGO}</span>` : go ? `<span class="badge logo lg"><img src="assets/goog/google_g.svg" alt="Google 標誌"></span>` : nv ? `<span class="badge logo lg"><img src="assets/nvda/nvda_logo.png" alt="NVDA 標誌"></span>` : vo ? `<span class="voo-tile">${esc(sym)}</span>` : badge(sym, "lg")}</div>
    <p class="sub" style="text-align:center">${own ? "目前使用你挑的圖片。" : ms ? "目前使用 Microsoft 官方四色標誌。" : go ? "目前使用 Google G 標誌。" : nv ? "目前使用 NVIDIA 綠色標誌。" : vo ? "目前使用 VOO 識別方塊。想用 Vanguard 官方標誌的話,可以自己選一張圖。" : set().logos === "1" ? "目前自動抓取,抓不到時顯示字母。" : "目前只顯示字母。"}</p>
    <button class="btn" id="lpick">${svg("upload")}從相簿選擇圖片</button>
    ${own ? `<button class="btn ghost" id="lreset" style="margin-top:10px">${svg("refresh")}${sym === MSFT_SYM ? "改回官方標誌" : sym === VOO_SYM ? "改回識別方塊" : sym === NVDA_SYM ? "改回 NVIDIA 標誌" : sym === GOOG_SYM ? "改回 Google 標誌" : "改回自動"}</button>` : ""}`, (sh, close) => {
    hydrateLogos(sh);
    $("#lpick", sh).onclick = () => {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.style.display = "none"; document.body.appendChild(inp);
      inp.onchange = async () => {
        const f = inp.files[0]; inp.remove(); if (!f) return;
        try {
          const bmp = await createImageBitmap(f), c = document.createElement("canvas"); c.width = c.height = 128;
          const g = c.getContext("2d"), k = Math.min(bmp.width, bmp.height), sx = (bmp.width - k) / 2, sy = (bmp.height - k) / 2;
          g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 128); g.drawImage(bmp, sx, sy, k, k, 0, 0, 128, 128);
          S.data.logos[sym] = c.toDataURL("image/png"); await save("logos"); close(); render(); toast("已更換標誌");
        } catch (e) { toast("這張圖片無法讀取") }
      };
      inp.click();
    };
    const r = $("#lreset", sh); if (r) r.onclick = async () => { delete S.data.logos[sym]; await save("logos"); close(); render(); toast("已改回自動") };
  });
}

// ------------------------------------------------------------------ 格式
const set = () => S.data.settings;
const mk = () => set().mask === "1";
const usd = (v, dp = 2) => v == null ? "—" : mk() ? "$•••" : (v < 0 ? "-" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
const money = (v, dp = 2) => v == null ? "—" : mk() ? "•••" : set().cur === "TWD" ? (v < 0 ? "-" : "") + "NT$" + Math.abs(Math.round(v * S.D.fx)).toLocaleString("en-US") : usd(v, dp);
const twd = v => mk() ? "NT$•••" : (v < 0 ? "-" : "") + "NT$" + Math.abs(Math.round(v)).toLocaleString("en-US");
const pct = (v, dp = 2) => v == null ? "—" : (v >= 0 ? "+" : "−") + Math.abs(v * 100).toFixed(dp) + "%";
const ppa = v => (Math.abs(v) * 100).toFixed(2) + " pp";
const pl = (v, text) => `<span class="${v >= 0 ? "up" : "dn"}">${v >= 0 ? "▲" : "▼"} ${text}</span>`;
const plain = v => v == null ? "—" : (v * 100).toFixed(1) + "%";
const num = (v, dp = 4) => v == null ? "—" : (+(+v).toFixed(dp)).toLocaleString("en-US", { maximumFractionDigits: dp });
const pctAxis = v => v === 0 ? "0%" : (v > 0 ? "+" : "−") + Math.abs(v).toFixed(Math.abs(v) < 10 && v % 1 ? 1 : 0) + "%";
const moneyAxis = v => mk() ? "" : set().cur === "TWD" ? (Math.abs(v * S.D.fx) >= 1e6 ? (v * S.D.fx / 1e6).toFixed(1) + "M" : Math.round(v * S.D.fx / 1e3) + "k") : (Math.abs(v) >= 1e3 ? (v < 0 ? "-" : "") + "$" + (Math.abs(v) / 1e3).toFixed(v % 1000 ? 1 : 0) + "k" : (v < 0 ? "-" : "") + "$" + Math.abs(Math.round(v)));
const shortDate = d => d ? (+d.slice(5, 7)) + "/" + (+d.slice(8, 10)) : "—";

const BCOL = { VOO: "var(--c-spy)", "BRK-B": "var(--c-brk)", QQQ: "var(--c-qqq)", "0050.TW": "var(--c-0050)" };
const BNAME = { VOO: "標普500", "BRK-B": "柏克夏", QQQ: "納指100", "0050.TW": "台灣50" };
const BLABEL = { VOO: "VOO", "BRK-B": "BRK-B", QQQ: "QQQ", "0050.TW": "0050" };

// 依目前 D 算出的常用值
let X = null;
function derive() {
  const D = S.D;
  if (!D) { X = null; return }
  const last = D.dates.length - 1, HC = {};
  D.symbols.forEach((s, i) => HC[s] = `var(--h${(i % 6) + 1})`);
  const active = D.holdings.filter(h => h.active).sort((a, b) => b.mv - a.mv);
  const VAL = D.value[last], INV = D.invested[last];
  const avgCashW = (() => { const w = D.value.map((v, i) => v > 0 ? D.cash[i] / v : null).filter(x => x != null); return sum(w) / w.length })();
  const dayChg = last > 0 ? D.value[last] - D.value[last - 1] - (D.invested[last] - D.invested[last - 1]) : 0;
  X = { D, last, HC, active, VAL, INV, M: D.metrics, B: D.benches, avgCashW, dayChg, MAN: D.manual || { pending: [], matched: [], conflicts: [], resolved: [], unrecorded: [] } };
}

// ------------------------------------------------------------------ 時間區間
const RANGES = [["1M", 31], ["3M", 92], ["6M", 183], ["YTD", 0], ["1Y", 366], ["3Y", 1096], ["ALL", 0]];
const RNAME = { "1M": "1月", "3M": "3月", "6M": "6月", YTD: "今年", "1Y": "1年", "3Y": "3年", ALL: "全部" };
const availRanges = () => RANGES.filter(([k, d]) => k === "ALL" || (k === "YTD" ? X.last > 20 : X.D.span_days >= d)).map(r => r[0]);
const curRange = () => availRanges().includes(set().range) ? set().range : "ALL";
function rangeStart() {
  const k = curRange(), D = X.D;
  if (k === "ALL") return 0;
  if (k === "YTD") { const y = D.dates[X.last].slice(0, 4), i = D.dates.findIndex(d => d.slice(0, 4) === y); return Math.max(0, i - 1) }
  const days = RANGES.find(r => r[0] === k)[1], c = new Date(Date.parse(D.dates[X.last]) - days * 864e5).toISOString().slice(0, 10);
  return Math.max(0, D.dates.findIndex(d => d >= c));
}
const rangeChips = () => `<div class="chips" role="group" aria-label="時間區間">${availRanges().map(k => `<button class="chip ${curRange() === k ? "on" : ""}" data-range="${k}">${RNAME[k]}</button>`).join("")}</div>`;
const rebase = (arr, i0) => arr.slice(i0).map(v => (v / arr[i0] - 1) * 100);
const ddOf = arr => { let pk = -1e18; return arr.map(v => { pk = Math.max(pk, v); return (v / pk - 1) * 100 }) };

// ------------------------------------------------------------------ 共用 UI
function toast(msg, ms = 2800) {
  const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
function busy(msg, sub = "") {
  const b = document.createElement("div"); b.className = "busy";
  b.innerHTML = `<div><span class="spin"></span><span>${esc(msg)}<small>${esc(sub)}</small></span></div>`;
  document.body.appendChild(b);
  return { set: (m, s = "") => { b.querySelector("span:last-child").innerHTML = `${esc(m)}<small>${esc(s)}</small>` }, done: () => b.remove() };
}
let sheetClose = null;
function openSheet(html, onMount, { dismissable = true } = {}) {
  if (sheetClose) sheetClose(true);
  const bg = document.createElement("div"); bg.className = "sheet-bg";
  const sh = document.createElement("div"); sh.className = "sheet"; sh.setAttribute("role", "dialog"); sh.setAttribute("aria-modal", "true");
  sh.innerHTML = `<div class="grab"></div>${html}`;
  document.body.append(bg, sh);
  requestAnimationFrame(() => { bg.classList.add("show"); sh.classList.add("show") });
  const close = (instant) => {
    if (sheetClose !== close) return; sheetClose = null;
    if (instant) { bg.remove(); sh.remove(); return }
    bg.classList.remove("show"); sh.classList.remove("show");
    setTimeout(() => { bg.remove(); sh.remove() }, 280);
  };
  sheetClose = close;
  if (dismissable) bg.onclick = () => close();
  $$("[data-close]", sh).forEach(b => b.onclick = () => close());
  if (onMount) onMount(sh, close);
  return close;
}
const sheetHead = (title) => `<h3>${title}<button class="x" data-close aria-label="關閉">${svg("x")}</button></h3>`;

// ------------------------------------------------------------------ 資料存取
const USER_KEYS = new Set(["statements", "book", "journal", "logos"]);
async function save(...keys) {
  const obj = {};
  for (const k of keys) obj[k] = S.data[k];
  if (keys.some(k => USER_KEYS.has(k))) { S.data.meta.changes = (S.data.meta.changes || 0) + 1; obj.meta = S.data.meta }
  await store.setMany(obj);
}
let jTimer = null;
function saveJournalSoon() { clearTimeout(jTimer); jTimer = setTimeout(() => save("journal"), 700) }

async function recompute({ force = false } = {}) {
  const d = S.data, today = localToday();
  if (!Object.keys(d.statements).length) { S.D = null; S.error = null; derive(); return }
  const needs = priceNeeds(d.statements, d.book, today);
  if (!needs) { S.D = null; S.error = "帳本裡找不到任何入金紀錄,請確認第一份月報 (有電匯入金的那份) 已上傳。"; derive(); return }
  let pr;
  try {
    pr = await ensurePrices({ workerUrl: d.settings.worker, needs, cache: d.prices, fetchedAt: d.meta.priceFetchedAt, fetchedFrom: d.meta.priceFrom, today, force });
  } catch (e) {
    S.D = null; S.error = "price:" + e.message; derive(); return;
  }
  if (pr.fetched) { d.prices = pr.prices; d.meta.priceFetchedAt = new Date().toISOString(); d.meta.priceFrom = needs.from; await store.setMany({ prices: d.prices, meta: d.meta }) }
  d.meta.priceWarnings = pr.warnings;
  try {
    S.D = compute({ statements: d.statements, book: d.book, prices: d.prices, today, generated: nowStamp(), priceWarnings: pr.warnings });
    S.error = null;
  } catch (e) { S.D = null; S.error = e.message }
  derive();
}

// ------------------------------------------------------------------ 路由
const TABS = [
  ["home", "總覽", "home"], ["holdings", "持倉", "pie"], ["add", "新增", "plus"], ["analysis", "分析", "chart"], ["journal", "日誌", "book"]
];
function route() {
  const h = (location.hash || "#/home").slice(2).split("/").map(decodeURIComponent);
  return { name: h[0] || "home", arg: h[1] || "" };
}
const go = (path) => { if (location.hash !== "#/" + path) location.hash = "#/" + path; else render() };

function renderTop(title, { back = false, actions = true } = {}) {
  $("#top").className = "top" + (back ? " sub" : "");
  $("#top").innerHTML = `${back ? `<button class="back" data-back aria-label="返回">${svg("back")}<span>返回</span></button>` : ""}<h1>${title}</h1>
    ${actions && S.D ? `<button class="iconbtn" id="mask" aria-label="${mk() ? "顯示金額" : "隱藏金額"}">${svg(mk() ? "eyeoff" : "eye")}</button>` : ""}
    ${actions ? `<button class="iconbtn" id="gear" aria-label="設定">${svg("gear")}</button>` : ""}`;
  const b = $("[data-back]"); if (b) b.onclick = () => history.length > 1 ? history.back() : go("home");
  const m = $("#mask"); if (m) m.onclick = async () => { set().mask = mk() ? "0" : "1"; await save("settings"); render() };
  const g = $("#gear"); if (g) g.onclick = () => go("settings");
}
function renderTabs(cur) {
  const badge = X && X.MAN.conflicts.length;
  $("#tabbar").hidden = !S.D && !Object.keys(S.data.statements).length;
  $("#tabbar").innerHTML = TABS.map(([k, n, i]) => k === "add"
    ? `<button class="tab plus" id="addbtn" aria-label="新增: 上傳月報或手動記一筆"><span>${svg(i)}</span></button>`
    : `<button class="tab ${cur === k ? "on" : ""}" data-tab="${k}" aria-current="${cur === k ? "page" : "false"}">${svg(i)}${n}${k === "journal" && badge ? `<span class="dot">${badge}</span>` : ""}</button>`).join("");
  $$("[data-tab]").forEach(b => b.onclick = () => { go(b.dataset.tab); window.scrollTo(0, 0) });
  $("#addbtn").onclick = addSheet;
}
function renderMeta() {
  const D = S.D;
  $("#meta").innerHTML = D ? `收盤價 ${shortDate(D.last_price_date)} · 月報至 ${shortDate(D.last_statement_end)}${X.MAN.pending.length ? ` · ${X.MAN.pending.length} 筆手動紀錄` : ""}` : "";
}

// Microsoft (MSFT) 持倉詳細頁專屬視覺: 所有樣式在 msft.css, 都以 .msft-detail-page 開頭, 只在這個頁面加上 class
const MSFT_SYM = "MSFT";
// VOO (Vanguard S&P 500 ETF) 持倉詳細頁專屬視覺: 樣式在 voo.css, 都以 .holding-detail--voo 開頭
const VOO_SYM = "VOO";
const vooScope = on => {
  document.documentElement.classList.toggle("voo-on", on); document.body.classList.toggle("holding-detail--voo", on);
  if (on) document.body.dataset.ticker = VOO_SYM; else delete document.body.dataset.ticker;
};
const prettyFund = n => String(n || "").split(" ").map(w => /^(ETF|ETN|S&P|TR)$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()).join(" ");
// NVIDIA (NVDA) 持倉詳細頁專屬視覺: 樣式在 nvda.css, 都以 .nvda-detail-page 開頭
const NVDA_SYM = "NVDA";
// Google (GOOG) 持倉詳細頁專屬視覺 (依素材包參考圖還原): 樣式在 goog.css, 都以 .goog-detail-page 開頭
const GOOG_SYM = "GOOG";
const googScope = on => {
  document.documentElement.classList.toggle("goog-on", on); document.body.classList.toggle("goog-detail-page", on);
  if (on) document.body.dataset.ticker = GOOG_SYM; else if (document.body.dataset.ticker === GOOG_SYM) delete document.body.dataset.ticker;
  const bg = document.querySelector(".goog-bg");
  if (on && !bg) { const d = document.createElement("div"); d.className = "goog-bg"; d.setAttribute("aria-hidden", "true"); document.body.prepend(d) } else if (!on && bg) bg.remove();
};
const nvdaScope = on => {
  document.documentElement.classList.toggle("nvda-on", on); document.body.classList.toggle("nvda-detail-page", on);
  if (on) document.body.dataset.ticker = NVDA_SYM; else if (document.body.dataset.ticker === NVDA_SYM) delete document.body.dataset.ticker;
};
const msftScope = on => { document.documentElement.classList.toggle("msft-on", on); document.body.classList.toggle("msft-detail-page", on) };
// Microsoft 四色標誌: 官方比例 (四個等大方塊、間距為方塊的 1/10) 與官方色票
const MS_LOGO = `<svg viewBox="0 0 23 23" role="img" aria-label="Microsoft"><path fill="#F25022" d="M1 1h10v10H1z"/><path fill="#7FBA00" d="M12 1h10v10H12z"/><path fill="#00A4EF" d="M1 12h10v10H1z"/><path fill="#FFB900" d="M12 12h10v10H12z"/></svg>`;
const MS_LOGO_URI = "data:image/svg+xml;utf8," + encodeURIComponent(MS_LOGO.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '));

function render() {
  msftScope(false); vooScope(false); nvdaScope(false); googScope(false);
  const r = route();
  const views = { home: viewHome, holdings: viewHoldings, stock: viewStock, analysis: viewAnalysis, journal: viewJournal, settings: viewSettings };
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const v = $("#view");
  if (isIOS && !standalone && !S.ui.tryBrowser && !Object.keys(S.data.statements).length) { renderTop("投資日誌", { actions: false }); $("#meta").innerHTML = ""; $("#tabbar").hidden = true; return viewInstall(v) }
  if (r.name === "settings") { renderTop("設定", { back: true, actions: false }); $("#meta").innerHTML = ""; renderTabs(""); return viewSettings(v) }
  if (!Object.keys(S.data.statements).length) { renderTop("投資日誌"); $("#meta").innerHTML = ""; $("#tabbar").hidden = true; return viewWelcome(v) }
  if (!S.D) { renderTop("投資日誌"); $("#meta").innerHTML = ""; renderTabs(""); return viewError(v) }
  const titles = { home: "總覽", holdings: "持倉", analysis: "分析", journal: "日誌" };
  if (r.name === "stock") renderTop(esc(r.arg), { back: true });
  else renderTop(titles[r.name] || "總覽");
  renderMeta(); renderTabs(r.name === "stock" ? "holdings" : r.name);
  if (r.name === "stock" && r.arg === MSFT_SYM && S.D.holdings.some(h => h.sym === MSFT_SYM)) msftScope(true);
  if (r.name === "stock" && r.arg === VOO_SYM && S.D.holdings.some(h => h.sym === VOO_SYM)) vooScope(true);
  if (r.name === "stock" && r.arg === NVDA_SYM && S.D.holdings.some(h => h.sym === NVDA_SYM)) nvdaScope(true);
  if (r.name === "stock" && r.arg === GOOG_SYM && S.D.holdings.some(h => h.sym === GOOG_SYM)) googScope(true);
  (views[r.name] || viewHome)(v, r.arg);
  hydrateLogos(v);
  $$("[data-range]", v).forEach(b => b.onclick = async () => { set().range = b.dataset.range; await save("settings"); render() });
  $$("[data-stock]", v).forEach(b => b.onclick = () => { go("stock/" + encodeURIComponent(b.dataset.stock)); window.scrollTo(0, 0) });
  $$("[data-go]", v).forEach(b => b.onclick = () => { go(b.dataset.go); window.scrollTo(0, 0) });
}

// ------------------------------------------------------------------ 安裝引導 / 首次使用 / 錯誤
function viewInstall(v) {
  v.innerHTML = `<div class="welcome"><div class="art">${mountains("welcome")}</div><h2>先把它加到主畫面</h2>
    <p>資料只會存在這支 iPhone 裡。Safari 分頁和主畫面 App 的資料是<b>分開</b>的,所以請先加到主畫面,之後都從主畫面圖示開啟。</p></div>
    <div class="card"><ol class="steps">
      <li>點 Safari 下方的分享按鈕 ${svg("iosShare")}</li>
      <li>往下滑,選「<b>加入主畫面</b>」${svg("plussq")}</li>
      <li>按「新增」,再從主畫面的「投資日誌」圖示開啟</li></ol></div>
    <button class="btn ghost" id="trybrowser">先在瀏覽器裡看看</button>
    <p class="sub" style="text-align:center;margin-top:10px">在瀏覽器裡上傳的資料不會出現在主畫面 App 裡。</p>`;
  $("#trybrowser").onclick = () => { S.ui.tryBrowser = true; render() };
}
function viewWelcome(v) {
  v.innerHTML = `<div class="welcome"><div class="art">${mountains("welcome")}</div><h2>Cash's<br>Investment Journal</h2>
    <p>上傳 Firstrade 月報,自動整理持倉、報酬、和指數比較。<br>全部在這支手機上計算與保存。</p></div>
    <button class="btn" id="pick">${svg("upload")}選擇月報 PDF</button>
    <p class="sub" style="text-align:center;margin:10px 0 18px">可以一次選多份。從「檔案」App 裡挑。</p>
    <button class="btn ghost" id="restore">${svg("cloud")}從備份還原</button>
    <div class="note" style="margin-top:22px">${svg("lock", 'style="width:20px;height:20px;flex:none;color:var(--sage)"')}<div>月報在手機上解析,不會上傳到任何伺服器。網路只用來抓公開的每日收盤價。</div></div>`;
  $("#pick").onclick = pickPDFs;
  $("#restore").onclick = restoreSheet;
}
function viewError(v) {
  const isPrice = (S.error || "").startsWith("price:");
  const msg = isPrice ? S.error.slice(6) : S.error;
  v.innerHTML = `<div class="card"><div class="ch">${ic("alert", "terra")}<h2>${isPrice ? "抓不到股價" : "還不能計算"}</h2></div>
    <p style="margin:0 0 12px;color:var(--ink)">${esc(msg)}</p>
    ${isPrice ? `<p class="sub">月報已經存好了,只差股價。請確認「設定 → 股價中繼」的網址正確,而且 Cloudflare Worker 已經部署我們的程式。</p>
      <div class="btns"><button class="btn" id="retry">${svg("refresh")}重試</button><button class="btn ghost" data-go="settings">設定</button></div>
      <a class="btn ghost" href="worker-setup.html" style="margin-top:10px;text-decoration:none">一步步教我設定股價中繼</a>`
      : `<button class="btn ghost" data-go="settings">到設定看月報清單</button>`}</div>`;
  const r = $("#retry"); if (r) r.onclick = async () => { const b = busy("抓取股價…"); await recompute({ force: true }); b.done(); render(); if (!S.D) toast("還是抓不到股價") };
}

// ------------------------------------------------------------------ 總覽
function insights() {
  const { M, active, VAL } = X, me = M.me, spy = M.VOO, brk = M["BRK-B"], t50 = M["0050.TW"], eqm = M.equity;
  const ins = [];
  ins.push(L(`帳戶時間加權報酬 <b>${pct(me.twr)}</b>,${me.twr >= spy.twr ? "領先" : "落後"}標普500 <b>${ppa(me.twr - spy.twr)}</b>、${me.twr >= t50.twr ? "領先" : "落後"}0050 <b>${ppa(me.twr - t50.twr)}</b>。`,
    `Time-weighted return of <b>${pct(me.twr)}</b>: ${me.twr >= spy.twr ? "ahead of" : "behind"} the S&P 500 by <b>${ppa(me.twr - spy.twr)}</b> and ${me.twr >= t50.twr ? "ahead of" : "behind"} 0050 by <b>${ppa(me.twr - t50.twr)}</b>.`));
  ins.push(L(`期間平均有 <b>${(X.avgCashW * 100).toFixed(0)}%</b> 閒置現金(目前 ${(X.D.cash[X.last] / VAL * 100).toFixed(0)}%)。${eqm.twr > me.twr ? "現金拖累整體報酬約 " + ppa(eqm.twr - me.twr) + "。" : ""}`,
    `On average <b>${(X.avgCashW * 100).toFixed(0)}%</b> of the account sat in cash (now ${(X.D.cash[X.last] / VAL * 100).toFixed(0)}%).${eqm.twr > me.twr ? " Cash drag on overall return: about " + ppa(eqm.twr - me.twr) + "." : ""}`));
  ins.push(L(`若每次入金都當天買 VOO,現在會是 <b>${money(spy.end_value)}</b>(實際 ${money(VAL)});買 0050 會是 <b>${money(t50.end_value)}</b>;買 BRK-B 會是 ${money(brk.end_value)}。`,
    `Had every deposit gone into VOO on the day it was made, the account would now be worth <b>${money(spy.end_value)}</b> (actual: ${money(VAL)}); into 0050, <b>${money(t50.end_value)}</b>; into BRK-B, ${money(brk.end_value)}.`));
  const sorted = active.slice().sort((a, b) => b.vs.VOO - a.vs.VOO);
  if (sorted.length > 1) ins.push(L(`同日同金額改買 VOO 對照:<b>${sorted[0].sym}</b> 贏最多 (${money(sorted[0].vs.VOO)}),<b>${sorted[sorted.length - 1].sym}</b> ${sorted[sorted.length - 1].vs.VOO < 0 ? "落後最多" : "贏最少"} (${money(sorted[sorted.length - 1].vs.VOO)})。`,
    `Compared with buying VOO on the same days for the same amounts, <b>${sorted[0].sym}</b> came out ahead the most (${money(sorted[0].vs.VOO)}) and <b>${sorted[sorted.length - 1].sym}</b> ${sorted[sorted.length - 1].vs.VOO < 0 ? "lagged the most" : "came out ahead the least"} (${money(sorted[sorted.length - 1].vs.VOO)}).`));
  return ins;
}
function banners() {
  const out = [], { MAN } = X, meta = S.data.meta;
  if (MAN.conflicts.length) out.push(`<button class="banner act" data-go="journal/reconcile">${svg("alert")}<span>${L(`${MAN.conflicts.length} 筆手動紀錄和月報不一致,需要你決定`, `${MAN.conflicts.length} manual ${MAN.conflicts.length === 1 ? "entry differs" : "entries differ"} from the statements — your decision is needed`)}</span>${svg("chev")}</button>`);
  if ((meta.priceWarnings || []).length) out.push(`<button class="banner warn" data-go="settings">${svg("alert")}<span>${esc(meta.priceWarnings[0])}</span>${svg("chev")}</button>`);
  const days = meta.lastBackup ? (Date.now() - Date.parse(meta.lastBackup.at)) / 864e5 : null;
  if (meta.changes > 0 && (days == null || days > 7 || meta.changes >= 3)) out.push(`<button class="banner info" id="bkbanner">${svg("cloud")}<span>${L(meta.lastBackup ? `上次備份 ${Math.floor(days)} 天前,之後有 ${meta.changes} 項變更` : "還沒有備份過", meta.lastBackup ? `Last backup ${Math.floor(days)} ${Math.floor(days) === 1 ? "day" : "days"} ago, ${meta.changes} ${meta.changes === 1 ? "change" : "changes"} since` : "Never backed up")} · ${L("現在備份", "Back up now")}</span>${svg("chev")}</button>`);
  return out.join("");
}
function viewHome(v) {
  const { D, M, VAL, INV, active, HC, B } = X, me = M.me, gain = VAL - INV;
  const cmpRows = [["me", "我的帳戶", "var(--c-me)", me.twr], ...B.map(b => [b, BNAME[b], BCOL[b], M[b].twr])];
  const mx = Math.max(...cmpRows.map(r => Math.abs(r[3])), 0.01);
  const cmp = cmpRows.map(([k, n, c, t]) => {
    const w = Math.abs(t) / mx * 50;
    return `<div class="cmp-row ${k === "me" ? "me" : ""}"><span>${n}</span><div class="bar"><i style="background:${c};${t >= 0 ? `left:50%;width:${w}%` : `right:50%;width:${w}%`}"></i><i style="left:50%;width:1px;background:var(--line2)"></i></div><span class="v ${t >= 0 ? "up" : "dn"}">${pct(t, 1)}</span></div>`;
  }).join("");
  const cashV = D.cash[X.last];
  v.innerHTML = `${banners()}
  <div class="card hero"><div class="art">${mountains()}</div>
    <div class="lbl">總資產 <button class="eye" id="eye2" aria-label="${mk() ? "顯示金額" : "隱藏金額"}">${svg(mk() ? "eyeoff" : "eye")}</button></div>
    <div class="big">${money(VAL)}</div>
    <div class="row"><div><small>總損益</small>${pl(gain, money(Math.abs(gain)) + " · " + pct(gain / INV, 1))}</div>
      <div><small>${shortDate(D.last_price_date)} 單日</small>${pl(X.dayChg, money(Math.abs(X.dayChg)))}</div></div>
    ${rangeChips()}<div id="hc"></div></div>
  <div class="grid2" style="margin-bottom:14px">
    <div class="stat"><small>累計入金</small><b>${money(INV)}</b><span>${D.wires.length} 筆電匯</span></div>
    <div class="stat"><small>年化報酬 XIRR</small><b>${me.xirr == null ? "—" : pct(me.xirr, 1)}</b><span>VOO ${M.VOO.xirr == null ? "—" : pct(M.VOO.xirr, 1)}</span></div>
    <div class="stat" data-go="holdings/cash" role="button" style="cursor:pointer"><small>現金</small><b>${money(cashV)}</b><span>占 ${(cashV / VAL * 100).toFixed(0)}%</span></div>
    <div class="stat"><small>最大回檔</small><b>${pct(me.mdd, 1)}</b><span>標普 ${pct(M.VOO.mdd, 1)}</span></div></div>
  <div class="card">${CH("pie", "持倉比例", "sage")}
    <div class="allochead"><div class="seg sm" id="allocmode"><button data-m="cost">本金成本</button><button data-m="mv">市價</button></div>
      <label class="inccash"><input type="checkbox" id="inccash" ${set().incCash !== "0" ? "checked" : ""}> 含現金</label></div>
    <div id="alloc"></div></div>
  <div class="card">${CH("pie", "持倉", "sage", `<button class="more" data-go="holdings">全部</button>`)}
    <div class="list">${active.map(h => holdRow(h)).join("")}</div></div>
  <div class="card">${CH("scale", "和指數比", "gold", `<button class="more" data-go="analysis/returns">看圖表</button>`)}
    <p class="sub">時間加權報酬 (TWR),排除入金時點的影響。全部期間。</p>${cmp}
    <p class="sub" style="margin:8px 0 0">${L(`${me.twr >= M.VOO.twr ? "領先" : "落後"}標普500 <b style="color:var(--ink)">${ppa(me.twr - M.VOO.twr)}</b>`, `${me.twr >= M.VOO.twr ? "Ahead of" : "Behind"} the S&P 500 by <b style="color:var(--ink)">${ppa(me.twr - M.VOO.twr)}</b>`)}</p></div>
  <div class="card">${CH("bulb", "重點觀察", "gold")}<ul class="ins">${insights().map(i => `<li>${i}</li>`).join("")}</ul></div>`;
  drawAlloc();
  $$("#allocmode button").forEach(b => b.onclick = () => { S.ui.allocMode = b.dataset.m; S.ui.allocSel = null; drawAlloc() });
  $("#inccash").onchange = async e => { set().incCash = e.target.checked ? "1" : "0"; await save("settings"); render() };
  $("#eye2").onclick = async () => { set().mask = mk() ? "0" : "1"; await save("settings"); render() };
  const bk = $("#bkbanner"); if (bk) bk.onclick = backupSheet;
  const i0 = rangeStart();
  lineChart($("#hc"), { id: "home", dates: D.dates.slice(i0), yFmt: moneyAxis, tipFmt: v => money(v), height: 180, title: "資產走勢",
    series: [{ key: "v", name: "總資產", color: "var(--c-me)", vals: D.value.slice(i0), width: 2.2, area: true },
      { key: "i", name: "累計入金", color: "var(--muted)", vals: D.invested.slice(i0), width: 1.3, dash: "4 3" }] });
}
// 首頁持倉比例: 一個圓盤, 上方切換「本金成本 / 市價」, 可勾選含現金; 點某一塊顏色看細節, 被選的那塊突出、其他變淡
function drawAlloc() {
  const { D, active, HC } = X, inc = set().incCash !== "0", mode = S.ui.allocMode === "mv" ? "mv" : "cost", cashV = Math.max(0, D.cash[X.last]);
  $$("#allocmode button").forEach(b => b.classList.toggle("on", b.dataset.m === mode));
  const val = h => mode === "mv" ? h.mv : h.avg_cost * h.shares;
  const items = active.map(h => ({ key: h.sym, name: h.sym, value: val(h), color: HC[h.sym], h })).filter(i => i.value > 0);
  if (inc && cashV > 0) items.push({ key: "CASH", name: "現金", value: cashV, color: "var(--c-cash)" });
  const tot = sum(items.map(i => i.value)) || 1, costAll = sum(active.map(h => h.avg_cost * h.shares)), mvAll = sum(active.map(h => h.mv));
  const sel = items.find(i => i.key === S.ui.allocSel) || null; if (!sel) S.ui.allocSel = null;
  const ct = sel ? sel.name : mode === "mv" ? "總市價" : "總成本", cb = sel ? ((sel.value / tot * 100).toFixed(1) + "%") : money(tot, 0);
  const g = donutPick(items.map(i => ({ key: i.key, name: i.name, value: i.value, color: i.color })), { sel: sel ? sel.key : null, top: esc(ct), bottom: cb });
  const row = (k, v) => `<div class="kv2"><span>${k}</span><span>${v}</span></div>`;
  let det = `<p class="sub" style="text-align:center;margin:6px 0 0">點圓盤上的顏色看細節${inc ? "" : " · 目前不含現金"}</p>`;
  if (sel) {
    const h = sel.h, share = (sel.value / tot * 100).toFixed(1) + "%", base = inc ? cashV : 0;
    det = `<div class="adet"><div class="adh"><span class="dot" style="background:${sel.color}"></span><b>${esc(sel.name)}</b><button class="x" id="allocclr" aria-label="關閉">✕</button></div>` + (h
      ? row("總成本", money(h.avg_cost * h.shares)) + row("目前市值", money(h.mv)) + row("未實現損益", pl(h.unreal, money(Math.abs(h.unreal)) + " · " + pct(h.unreal_pct, 1))) + row("持有 / 均價", `${num(h.shares)} 股 · ${usd(h.avg_cost)}`) + row("收盤價", usd(h.price))
        + row(mode === "mv" ? "佔市價比例" : "佔成本比例", share) + row(mode === "mv" ? "佔成本比例" : "佔市價比例", ((mode === "mv" ? h.avg_cost * h.shares / ((costAll + base) || 1) : h.mv / ((mvAll + base) || 1)) * 100).toFixed(1) + "%")
      : row("現金餘額", money(cashV)) + row("佔比", share)) + `</div>`;
  }
  const box = $("#alloc"); box.innerHTML = g + det;
  $$(".seg-p", box).forEach(el => { const f = () => { S.ui.allocSel = S.ui.allocSel === el.dataset.k ? null : el.dataset.k; drawAlloc() }; el.onclick = f; el.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); f() } } });
  const x = $("#allocclr", box); if (x) x.onclick = () => { S.ui.allocSel = null; drawAlloc() };
}
function holdRow(h) {
  const { HC, VAL } = X, w = h.mv / VAL;
  return `<button class="li" data-stock="${esc(h.sym)}">${badge(h.sym)}
    <span class="main"><span class="t"><span>${esc(h.sym)}</span>${h.lots.some(l => l.src === "manual") ? '<span class="tag man">手動</span>' : ""}</span><span class="s">${num(h.shares)} 股 · ${(w * 100).toFixed(1)}%</span>
      <span class="wbar"><i style="width:${Math.min(100, w * 100 / Math.max(...X.active.map(a => a.mv / VAL)) )}%;background:${HC[h.sym]}"></i></span></span>
    <span class="r"><b>${money(h.mv)}</b><small class="${h.unreal >= 0 ? "up" : "dn"}">${pct(h.unreal_pct, 1)}</small></span>${svg("chev", 'class="chev"')}</button>`;
}

// ------------------------------------------------------------------ 持倉
function viewHoldings(v) {
  const { D, active, HC, VAL } = X, sold = D.holdings.filter(h => !h.active), cashV = D.cash[X.last];
  const totU = sum(active.map(h => h.unreal)), totPL = sum(D.holdings.map(h => h.total_pl)), mvTot = sum(active.map(h => h.mv));
  const items = [...active.map(h => ({ name: h.sym, value: h.mv, color: HC[h.sym] })), { name: "現金", value: cashV, color: "var(--c-cash)" }];
  v.innerHTML = `<div class="grid2" style="margin-bottom:14px">
    <div class="stat"><small>股票市值</small><b>${money(mvTot)}</b><span>${active.length} 檔</span></div>
    <div class="stat"><small>未實現損益</small><b class="${totU >= 0 ? "up" : "dn"}">${money(totU)}</b><span>${L(`含已實現與股息 ${money(totPL)}`, `Total ${money(totPL)} incl. realized & dividends`)}</span></div></div>
  <div class="card">${CH("pie", "資產配置", "sage", `<button class="more" id="plan">配置試算</button>`)}
    <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div style="flex:none;margin:0 auto">${donut(items, "總資產", money(VAL, 0), 150)}</div>
    <div style="flex:1;min-width:170px">${items.map(it => `<div class="kv2"><span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${it.color};margin-right:6px"></span>${esc(it.name)}</span><span>${(it.value / VAL * 100).toFixed(1)}%</span></div>`).join("")}</div></div></div>
  <div class="card">${CH("layers", "目前持倉", "terra")}<p class="sub">價格為 ${D.last_price_date} 收盤。點一檔看買賣點與每一筆的表現。</p>
    <div class="list">${active.map(holdRow).join("")}
      <div class="li"><span class="badge" style="background:var(--c-cash);color:var(--ink2)">$</span><span class="main"><span class="t">現金</span><span class="s">${(cashV / VAL * 100).toFixed(1)}%</span></span><span class="r"><b>${money(cashV)}</b></span></div></div></div>
  ${sold.length ? `<div class="card">${CH("flag", "已出清", "gold")}<div class="list">${sold.map(h => `<button class="li" data-stock="${esc(h.sym)}">${badge(h.sym)}<span class="main"><span class="t">${esc(h.sym)}</span><span class="s">已實現 ${money(h.realized)} · 股息 ${money(h.div_net)}</span></span><span class="r"><b>${pl(h.total_pl, money(Math.abs(h.total_pl)))}</b></span>${svg("chev", 'class="chev"')}</button>`).join("")}</div></div>` : ""}
  ${cashCard()}
  <div class="card">${CH("activity", "持倉組成變化", "slate")}${rangeChips()}<div id="hstack"></div></div>`;
  $("#plan").onclick = planSheet;
  drawCash();
  const i0 = rangeStart();
  const ser = [...active, ...sold].map(h => ({ key: h.sym, name: h.sym, color: HC[h.sym], vals: D.mv[h.sym].slice(i0) }));
  ser.push({ key: "CASH", name: "現金", color: "var(--c-cash)", vals: D.cash.slice(i0) });
  lineChart($("#hstack"), { id: "hstack", title: "持倉組成變化", dates: D.dates.slice(i0), stack: true, series: ser, yFmt: moneyAxis, tipFmt: v => money(v), height: 210 });
}
// ------------------------------------------------------------------ 現金水位
function cashRange() {
  const { D } = X, i0 = rangeStart(), c0 = i0 > 0 ? D.cash[i0] : 0, c1 = D.cash[X.last], seg = D.cash.slice(i0);
  const led = D.cash_ledger.filter(e => i0 === 0 || e.date > D.dates[i0]).slice().reverse();
  const deps = led.filter(e => e.type === "wire");
  return { i0, c0, c1, d: c1 - c0, lo: Math.min(...seg, c0), hi: Math.max(...seg, c0), led, dep: { n: deps.length, sum: sum(deps.map(e => e.delta)) } };
}
function cashCard() {
  const R = cashRange(), sg = v => (v >= 0 ? "+" : "−") + money(Math.abs(v)), cls = v => v >= 0 ? "up" : "dn";
  const label = e => e.type === "buy" ? `買進 ${e.sym} ${num(e.qty)} 股` : e.type === "sell" ? `賣出 ${e.sym} ${num(e.qty)} 股` : e.type === "div" ? `${e.sym} 股息` : e.type === "int" ? "利息" : e.type === "wire" ? "電匯入金" : "出金";
  const shown = S.ui.allCash ? R.led : R.led.slice(0, 12);
  return `<div class="card" id="cashcard">${CH("coins", "現金水位", "gold")}
    <div class="cashhead"><div><small>期初</small><b>${money(R.c0)}</b></div><span class="arrow" aria-hidden="true">→</span><div><small>期末</small><b>${money(R.c1)}</b></div><div class="${cls(R.d)}"><small>變化</small><b>${sg(R.d)}</b></div></div>
    ${rangeChips()}<div id="cashchart"></div>
    <p class="sub" style="margin:4px 0 2px">${L(`區間最低 ${money(R.lo)} · 最高 ${money(R.hi)}`, `Range low ${money(R.lo)} · high ${money(R.hi)}`)}</p>
    <p class="sub" style="margin:0 0 8px">${R.dep.n ? L(`圖上綠點 = 入金: 這段期間入金 ${R.dep.n} 次, 共 ${money(R.dep.sum)}`, `Green dots = deposits: ${R.dep.n} ${R.dep.n === 1 ? "deposit" : "deposits"} in this range, ${money(R.dep.sum)} in total`) : L("這段期間沒有入金", "No deposits in this range")}</p>
    <div class="sec" style="margin-top:6px">現金流水</div>
    <div class="list">${shown.length ? shown.map(e => `<div class="li"><span class="main"><span class="t"><span>${e.date}</span>${e.src === "manual" ? '<span class="tag man">手動</span>' : ""}</span><span class="s">${label(e)}</span></span><span class="r"><b class="${cls(e.delta)}">${sg(e.delta)}</b><small style="color:var(--muted)">${money(e.before)} → ${money(e.after)}</small></span></div>`).join("") : '<p class="sub">這段期間沒有現金異動</p>'}</div>
    ${R.led.length > 12 ? `<button class="btn ghost sm" id="morecash" style="margin-top:8px">${S.ui.allCash ? "只看最近 12 筆" : "顯示全部異動"}</button>` : ""}</div>`;
}
function drawCash() {
  const { D } = X, R = cashRange(), host = $("#cashchart"); if (!host) return;
  const dts = D.dates.slice(R.i0), byDay = new Map(), notes = {};
  for (const e of R.led) {   // 區間內的入金 / 出金 (同一天的合併), 並把每天的現金異動放進拖曳提示
    const i = dts.findIndex(d => d >= e.date); if (i < 0) continue;
    notes[i] = (notes[i] ? notes[i] + "<br>" : "") + (e.type === "buy" ? "買進 " + e.sym : e.type === "sell" ? "賣出 " + e.sym : e.type === "div" ? e.sym + " 股息" : e.type === "int" ? "利息" : e.type === "wire" ? "電匯入金" : "出金") + " " + (e.delta >= 0 ? "+" : "−") + money(Math.abs(e.delta));
    if (e.type === "wire" || e.type === "withdraw") { const m = byDay.get(i) || { i, v: D.cash[R.i0 + i], delta: 0, type: e.type }; m.delta += e.delta; m.type = m.delta >= 0 ? "wire" : "withdraw"; byDay.set(i, m) }
  }
  const markers = [...byDay.values()].map(m => ({ i: m.i, v: m.v, type: m.type, label: (m.delta >= 0 ? "+" : "−") + money(Math.abs(m.delta), 0) }));
  lineChart(host, { id: "cash", title: "現金水位", dates: dts, yFmt: moneyAxis, tipFmt: v => money(v), height: 170, floor: 0, markers, notes,
    series: [{ key: "cash", name: "現金", color: "var(--c-brk)", vals: D.cash.slice(R.i0), width: 2, area: true }] });
  const m = $("#morecash"); if (m) m.onclick = () => { S.ui.allCash = !S.ui.allCash; render() };  if (/\/cash$/.test(location.hash) && !S.ui.cashSeen) { S.ui.cashSeen = true; setTimeout(() => $("#cashcard")?.scrollIntoView({ block: "start" }), 60) } else if (!/\/cash$/.test(location.hash)) S.ui.cashSeen = false;
}
function planSheet() {
  const { active, VAL, D, INV } = X, cashV = D.cash[X.last], J = S.data.journal;
  const defT = {}; active.forEach(h => defT[h.sym] = Math.round(h.mv / VAL * 100)); defT.CASH = Math.max(0, 100 - sum(Object.values(defT)));
  const tg = Object.assign({}, defT, J.targets || {});
  const avgM = Math.round(INV / Math.max(1, D.monthly.length));
  const rows = [...active.map(h => [h.sym, h.mv]), ["CASH", cashV]];
  openSheet(`${sheetHead("配置試算")}<p class="sub">輸入目標比重,算出下一筆資金該買哪裡。</p>
    ${rows.map(([k, mv]) => `<div class="kv2"><span>${k === "CASH" ? "現金" : esc(k)} <small style="color:var(--muted)">現 ${(mv / VAL * 100).toFixed(1)}%</small></span><span><input type="number" inputmode="decimal" data-k="${esc(k)}" value="${tg[k] ?? 0}" style="width:70px;text-align:right;border:1px solid var(--line2);border-radius:9px;padding:6px 8px;background:var(--card);color:var(--ink)" aria-label="${esc(k)} 目標比重"> %</span></div>`).join("")}
    <div class="kv2"><span>目標合計</span><span id="tsum"></span></div>
    <label class="field" style="margin-top:12px"><span>這次要投入 (USD)</span><input type="number" inputmode="decimal" id="contrib" value="${avgM}"><small>預設 = 平均每月入金</small></label>
    <div id="planout"></div>`, sh => {
    const calc = () => {
      const t = {}; $$("[data-k]", sh).forEach(i => t[i.dataset.k] = +i.value || 0);
      J.targets = t; saveJournalSoon();
      const ts = sum(Object.values(t)); $("#tsum", sh).innerHTML = `<span class="${ts === 100 ? "ok" : "bad"}">${ts}%</span>`;
      const c = +$("#contrib", sh).value || 0, T = VAL + c;
      if (ts !== 100) { $("#planout", sh).innerHTML = `<div class="banner warn">${svg("alert")}<span>目標合計需為 100%</span></div>`; return }
      const need = active.map(h => ({ h, n: Math.max(0, t[h.sym] / 100 * T - h.mv) })), ns = sum(need.map(x => x.n));
      const keep = Math.max(0, t.CASH / 100 * T - cashV), invest = Math.max(0, Math.min(c, c - keep)), sc = ns > 0 ? Math.min(1, invest / ns) : 0;
      const buys = need.map(x => ({ h: x.h, amt: x.n * sc })).filter(x => x.amt > 0.5), left = c - sum(buys.map(r => r.amt));
      $("#planout", sh).innerHTML = c <= 0 ? "" : buys.length ? `<div class="card flat">${buys.map(r => `<div class="kv2"><span><b style="color:var(--ink)">${esc(r.h.sym)}</b></span><span>${usd(r.amt)} ≈ ${(r.amt / r.h.price).toFixed(2)} 股</span></div>`).join("")}<div class="kv2"><span>留作現金</span><span>${usd(left)}</span></div></div>` : `<p class="sub">目前配置已達目標。</p>`;
    };
    $$("input", sh).forEach(i => i.addEventListener("input", calc)); calc();
  });
}

// ------------------------------------------------------------------ 個股
function viewStock(v, sym) {
  const { D, VAL } = X, h = D.holdings.find(x => x.sym === sym);
  if (!h) { v.innerHTML = `<div class="card"><p>找不到 ${esc(sym)}</p></div>`; return }
  const fb = D.dates.findIndex(d => d >= h.first_buy), J = S.data.journal;
  const pxs = h.px.filter(x => x != null), lastPx = pxs[pxs.length - 1], prevPx = pxs[pxs.length - 2];
  const dchg = prevPx ? lastPx / prevPx - 1 : null;
  const MS = h.sym === MSFT_SYM;   // Microsoft 專屬視覺 (只影響這一檔)
  const VO = h.sym === VOO_SYM;    // VOO 專屬視覺 (只影響這一檔)
  const NV = h.sym === NVDA_SYM;   // NVIDIA 專屬視覺 (只影響這一檔)
  const GO = h.sym === GOOG_SYM;   // Google 專屬視覺 (只影響這一檔)
  const heroHTML = MS
    ? `<div class="msft-orbit-box" aria-hidden="true"><img class="msft-orbit-decoration" src="assets/msft/orbit_subtle.png" alt="" decoding="async" draggable="false"></div>
    <div class="card hero msft-hero"><button type="button" class="msft-brand" id="logobtn" aria-label="更換標誌">${S.data.logos[h.sym] ? `<img class="msft-mark" src="${esc(S.data.logos[h.sym])}" alt="Microsoft">` : MS_LOGO}<span class="msft-name"><b>Microsoft</b><span>${esc(h.sym)}</span></span></button>
      <div class="big">${usd(h.price)}</div>
      <div class="row"><div><small>${shortDate(D.last_price_date)} 收盤</small>${dchg == null ? "—" : pl(dchg, pct(dchg))}</div>
        ${h.active ? `<div><small>均價</small><span style="color:var(--ink)">${usd(h.avg_cost)}</span></div>` : `<div><small>狀態</small>已出清</div>`}</div></div>`
    : VO
    ? `<div class="voo-decor" aria-hidden="true"><img class="voo-wave" src="assets/voo/voo_wave_main.png" alt="" decoding="async" draggable="false"><img class="voo-orbit" src="assets/voo/voo_orbit_arc.png" alt="" decoding="async" draggable="false"></div>
    <div class="card hero voo-hero"><button type="button" class="voo-brand" id="logobtn" aria-label="更換標誌">${S.data.logos[h.sym] ? `<img class="voo-mark" src="${esc(S.data.logos[h.sym])}" alt="VOO">` : `<span class="voo-tile">${esc(h.sym)}</span>`}<span class="voo-name"><b>${esc(h.sym)}</b><span>${esc(prettyFund(h.name))}</span></span></button>
      <div class="big">${usd(h.price)}</div>
      <div class="row"><div><small>${shortDate(D.last_price_date)} 收盤</small>${dchg == null ? "—" : pl(dchg, pct(dchg))}</div>
        ${h.active ? `<div><small>均價</small><span style="color:var(--ink)">${usd(h.avg_cost)}</span></div>` : `<div><small>狀態</small>已出清</div>`}</div></div>`
    : GO
    ? `<div class="goog-decor" aria-hidden="true"><img class="goog-gemini" src="assets/goog/gemini_star.svg" alt="" decoding="async" draggable="false"></div>
    <div class="card hero goog-hero"><img class="goog-campus" src="assets/goog/campus.webp" alt="" aria-hidden="true" decoding="async" draggable="false">
      <button type="button" class="goog-brand" id="logobtn" aria-label="更換標誌">${S.data.logos[h.sym] ? `<img class="goog-mark" src="${esc(S.data.logos[h.sym])}" alt="Google">` : `<img class="goog-g" src="assets/goog/google_g.svg" alt="Google">`}<span class="goog-name"><b>Google</b><span>${esc(h.sym)}</span></span></button>
      <div class="big">${usd(h.price)}</div>
      <div class="row goog-row"><span>${shortDate(D.last_price_date)} 收盤</span>${dchg == null ? "—" : pl(dchg, pct(dchg))}${h.active ? `<i class="gsep"></i><span class="gavg" title="平均成本">${usd(h.avg_cost)}</span>` : `<i class="gsep"></i><span class="gavg">已出清</span>`}</div></div>`
    : NV
    ? `<div class="nvda-decor" aria-hidden="true"><img class="nvda-bg-ribbons" src="assets/nvda/03_glass_light_ribbons.svg" alt="" decoding="async" draggable="false"></div>
    <div class="card hero nvda-hero">
      <button type="button" class="nvda-brand" id="logobtn" aria-label="更換標誌">${badge(h.sym)}<span class="nvda-name"><b>${esc(String(h.name || h.sym).split(" ")[0])}</b><span>${esc(h.sym)}</span></span></button>
      <div class="nvda-pricerow"><div class="big">${usd(h.price)}</div><img class="nvda-hq-illustration" src="assets/nvda/nvda_hq_photo.webp" alt="" aria-hidden="true" decoding="async" draggable="false"></div>
      <div class="row"><div><small>${shortDate(D.last_price_date)} 收盤</small>${dchg == null ? "—" : pl(dchg, pct(dchg))}</div>
        ${h.active ? `<div><small>均價</small><span style="color:var(--ink)">${usd(h.avg_cost)}</span></div>` : `<div><small>狀態</small>已出清</div>`}</div></div>`
    : `<div class="card hero" style="padding-bottom:16px"><div class="lbl"><button class="badge sm" data-sym="${esc(h.sym)}" id="logobtn" aria-label="更換標誌" style="background:${X.HC[h.sym]}">${esc(h.sym.replace(/\..*/, "").slice(0, 4))}</button>${esc(h.name)}</div>
      <div class="big">${usd(h.price)}</div>
      <div class="row"><div><small>${shortDate(D.last_price_date)} 收盤</small>${dchg == null ? "—" : pl(dchg, pct(dchg))}</div>
        ${h.active ? `<div><small>均價</small><span style="color:var(--ink)">${usd(h.avg_cost)}</span></div>` : `<div><small>狀態</small>已出清</div>`}</div></div>`;
  const SR_CHIPS = `<div class="chips" id="srange" role="group" aria-label="時間區間">${SR.map(([k, n]) => `<button class="chip" data-sr="${k}">${n}</button>`).join("")}</div>`;
  const chartSub = MS
    ? `<span class="msft-legend"><span class="buy">▲</span> 買進 <span class="sell">▼</span> 賣出,虛線為平均成本。按住圖表拖曳看每天的價格,兩指捏合可縮放時間範圍。</span>`
    : NV
    ? `<span class="nvda-legend"><span class="buy">▲</span> 買進 <span class="sell">▼</span> 賣出,虛線為平均成本。按住圖表拖曳看每天的價格,兩指捏合可縮放時間範圍。</span>`
    : GO
    ? `<span class="goog-legend"><span class="buy">▲</span> 買進 <span class="sell">▼</span> 賣出,虛線為平均成本。按住圖表拖曳看每天的價格,兩指捏合可縮放時間範圍。</span>`
    : VO
    ? `<span class="voo-legend"><span class="buy">▲</span> 買進 <span class="sell">▼</span> 賣出,虛線為平均成本。按住圖表拖曳看每天的價格,兩指捏合可縮放時間範圍。</span>`
    : "▲ 買進 ▼ 賣出,虛線為平均成本。按住圖表拖曳看每天的價格,兩指捏合可縮放時間範圍。";
  v.innerHTML = `${heroHTML}
    <div class="card">${CH("chart", "股價與買賣點", "terra")}<p class="sub">${chartSub}</p>${SR_CHIPS}<div id="sc"></div></div>
    <div class="grid2" style="margin-bottom:14px">
      <div class="stat"><small>持有股數</small><b>${num(h.shares)}</b><span>${h.hold_days} 天前首次買進</span></div>
      <div class="stat"><small>市值</small><b>${money(h.mv)}</b><span>${h.active ? (h.mv / VAL * 100).toFixed(1) + "% 帳戶" : "已出清"}</span></div>
      <div class="stat"><small>未實現損益</small><b class="${h.unreal >= 0 ? "up" : "dn"}">${h.active ? money(h.unreal) : "—"}</b><span>${h.active ? pct(h.unreal_pct, 1) : ""}</span></div>
      <div class="stat"><small>總損益</small><b class="${h.total_pl >= 0 ? "up" : "dn"}">${money(h.total_pl)}</b><span>含已實現、股息</span></div>
      <div class="stat"><small>股息 (淨額)</small><b>${money(h.div_net)}</b><span>預扣稅 ${money(h.wh)}</span></div>
      <div class="stat"><small>年化 XIRR</small><b>${h.xirr == null ? "—" : pct(h.xirr, 1)}</b><span>${h.xirr == null ? "持有未滿 120 天" : "考慮買賣時點"}</span></div></div>
    <div class="card${VO ? " voo-globe-card" : NV ? " nvda-canopy-card" : ""}">${VO ? `<img class="voo-globe" src="assets/voo/voo_index_globe.png" alt="" aria-hidden="true" decoding="async" draggable="false">` : NV ? `<img class="nvda-canopy" src="assets/nvda/02_voyager_canopy_detail.svg" alt="" aria-hidden="true" decoding="async" draggable="false">` : ""}${CH("compare", "如果改買指數", "gold")}<p class="sub">把這檔的每一筆買賣與股息,同一天改成買賣指數,現在會差多少。</p>
      ${X.B.map(b => `<div class="kv2"><span>${BNAME[b]}</span><span>${pl(h.vs[b], money(Math.abs(h.vs[b])))}</span></div>`).join("")}
      <p class="sub" style="margin:8px 0 0">▲ = 這檔比指數多賺。</p></div>
    <div class="card">${CH("layers", "每一筆買進", "slate")}<div class="list">${h.lots.slice().reverse().map(l => `<div class="li"><span class="main"><span class="t"><span>${l.date}</span>${l.src === "manual" ? '<span class="tag man">手動</span>' : ""}</span><span class="s">${num(l.qty)} 股 @ ${usd(l.price)} · 成本 ${usd(l.cost)}</span></span><span class="r"><b class="${l.pl >= 0 ? "up" : "dn"}">${pct(l.pl_pct, 1)}</b><small style="color:var(--muted)">${usd(l.pl)}</small></span></div>`).join("")}</div></div>
    <div class="card${NV ? " nvda-chip-card" : ""}">${NV ? `<img class="nvda-chip" src="assets/nvda/05_microchip_line_icon.svg" alt="" aria-hidden="true" decoding="async" draggable="false">` : ""}${CH("pen", "投資理由 / 賣出條件", "gold")}<textarea class="full" id="snote" placeholder="為什麼買?什麼情況會賣?" aria-label="投資理由">${esc(J.stock[h.sym] || "")}</textarea></div>`;
  if (GO) {
    const ci = $(".ch .ic", v); if (ci) { ci.classList.add("goog-chart-ic"); ci.innerHTML = `<img src="assets/goog/icon_chart.svg" alt="" aria-hidden="true" draggable="false">` }
    const si = ["assets/goog/icon_layers.svg", "assets/goog/gemini_star.svg", "assets/goog/icon_growth.svg", "assets/goog/icon_coins.svg"];
    $$(".grid2 .stat", v).slice(0, 4).forEach((el, i) => { el.insertAdjacentHTML("beforeend", `<img class="goog-sicon" src="${si[i]}" alt="" aria-hidden="true" decoding="async" draggable="false">`); if (i === 2 && h.active && h.unreal >= 0) el.classList.add("goog-gain") });
  }
  if (NV) {
    ["assets/nvda/icon_growth.svg", "assets/nvda/icon_signal.svg", "assets/nvda/icon_layers.svg", "assets/nvda/icon_chip.svg"].forEach((src, i) => { const ic = $$(".ch .ic", v)[i]; if (ic) ic.innerHTML = `<img src="${src}" alt="" aria-hidden="true" draggable="false">` });
    v.insertAdjacentHTML("beforeend", `<img class="nvda-bg-pcb" src="assets/nvda/04_footer_pcb_lines.svg" alt="" aria-hidden="true" decoding="async" draggable="false">`);
  }
  $("#logobtn").onclick = () => logoSheet(h.sym);
  $("#snote").addEventListener("input", e => { J.stock[h.sym] = e.target.value; saveJournalSoon() });
  stockChart(h, { MS, VO, NV, GO });
}
// ------------------------------------------------------------------ 個股股價圖: 區間 (1個月~3年) + 兩指縮放
const SR = [["1M", "1個月", 30], ["3M", "3個月", 91], ["6M", "半年", 182], ["1Y", "一年", 365], ["3Y", "三年", 1096]];
function stockChart(h, { MS, VO, NV, GO }) {
  const host = $("#sc"), pxs = S.data.prices[h.sym];
  const fd = [], fc = [];
  if (pxs && pxs.d) pxs.d.forEach((d, i) => { const c = pxs.c[i]; if (c != null && isFinite(c) && c > 0) { fd.push(d); fc.push(c) } });
  const n = fd.length;
  if (n < 2) { host.innerHTML = `<p class="sub">還沒有這檔的股價資料。</p>`; return }
  const last = fd[n - 1], idxFrom = day => { const i = fd.findIndex(d => d >= day); return i < 0 ? n - 1 : i };
  const addD = (day, k) => new Date(Date.parse(day + "T00:00:00Z") + k * 864e5).toISOString().slice(0, 10);
  const st = (S.ui.stockWin && S.ui.stockWin.sym === h.sym) ? S.ui.stockWin : (S.ui.stockWin = { sym: h.sym, k: SR.some(r => r[0] === set().stockRange) ? set().stockRange : "1Y" });
  const chips = $$("#srange .chip");
  const win = () => {   // 目前顯示的區間 (索引)
    if (st.k === "custom") { let b = n - 1; while (b > 0 && fd[b] > st.b) b--; return [Math.min(idxFrom(st.a), b - 1), b] }
    const days = SR.find(r => r[0] === st.k)[2]; return [Math.min(idxFrom(addD(last, -days)), n - 2), n - 1];
  };
  const draw = () => {
    const [a, b] = win(), dates = fd.slice(a, b + 1), vals = fc.slice(a, b + 1), notes = {}, markers = [];
    chips.forEach(c => c.classList.toggle("on", c.dataset.sr === st.k));
    for (const e of h.events) {
      if (e.date < dates[0] || e.date > dates[dates.length - 1]) continue;
      const i = dates.findIndex(d => d >= e.date); if (i < 0) continue;
      markers.push({ i, v: vals[i], type: e.type });
      notes[i] = (notes[i] ? notes[i] + "<br>" : "") + (e.type === "buy" ? "買進 " : "賣出 ") + num(e.qty) + " 股 @ " + usd(e.price);
    }
    lineChart(host, { id: "sc_" + h.sym, theme: MS ? "msft" : VO ? "voo" : NV ? "nvda" : GO ? "goog" : undefined, title: h.sym + " 股價與買賣點", dates, yFmt: v => "$" + v.toFixed(v < 20 ? 2 : 0), tipFmt: v => usd(v), markers, notes, height: 220,
      series: [{ key: "px", name: h.sym, color: "var(--c-me)", vals, width: 2, area: true }],
      refs: h.active ? [{ value: h.avg_cost, label: "均價 " + usd(h.avg_cost), color: "var(--muted)" }] : [] });
  };
  chips.forEach(c => c.onclick = () => { st.k = c.dataset.sr; set().stockRange = st.k; save("settings"); draw() });
  draw();

  // 兩指捏合縮放 / 拖移時間範圍 (一根手指仍然是拖曳看每天的價格)
  const MINLEN = 12; let pz = null, raf = 0, lastPinch = 0;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), midx = t => (t[0].clientX + t[1].clientX) / 2;
  const frac = mx => { const r = host.getBoundingClientRect(); return Math.min(1, Math.max(0, (mx - r.left - 44) / Math.max(1, r.width - 54))) };
  const stop = e => { e.stopPropagation(); if (e.cancelable) e.preventDefault() };
  host.addEventListener("gesturestart", e => e.preventDefault());
  host.addEventListener("touchstart", e => {
    if (e.touches.length === 2) { stop(e); const [a, b] = win(); pz = { d0: dist(e.touches), a, b, len: b - a + 1, anchor: a + frac(midx(e.touches)) * (b - a) }; lastPinch = Date.now() }
  }, { capture: true, passive: false });
  host.addEventListener("touchmove", e => {
    if (!pz || e.touches.length < 2) return;
    stop(e); lastPinch = Date.now();
    const scale = dist(e.touches) / Math.max(1, pz.d0), len = Math.round(Math.min(n, Math.max(MINLEN, pz.len / Math.max(.2, scale))));
    let a = Math.round(pz.anchor - frac(midx(e.touches)) * (len - 1)); a = Math.max(0, Math.min(n - len, a));
    st.k = "custom"; st.a = fd[a]; st.b = fd[a + len - 1];
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw() });
  }, { capture: true, passive: false });
  const end = e => { if (pz) { if (e.touches.length < 2) { pz = null; lastPinch = Date.now() } stop(e) } else if (Date.now() - lastPinch < 450) stop(e) };   // 放開手指時別誤判成「雙擊放大」
  host.addEventListener("touchend", end, { capture: true, passive: false });
  host.addEventListener("touchcancel", end, { capture: true, passive: false });
}


// ------------------------------------------------------------------ 分析
function viewAnalysis(v, sub) {
  sub = ["returns", "yearly", "risk"].includes(sub) ? sub : "returns";
  v.innerHTML = `<div class="seg" role="tablist">${[["returns", "報酬"], ["yearly", "年度"], ["risk", "風險"]].map(([k, n]) => `<button role="tab" class="${sub === k ? "on" : ""}" data-go="analysis/${k}">${n}</button>`).join("")}</div><div id="asub"></div>`;
  ({ returns: anReturns, yearly: anYearly, risk: anRisk })[sub]($("#asub"));
}
function anReturns(v) {
  const { D, M, B, VAL, INV } = X;
  const rows = [["me", "我的帳戶", "var(--c-me)"], ...B.map(b => [b, BNAME[b], BCOL[b]])];
  const invT = D.invested_twd[X.last], valT = VAL * D.fx, gT = valT - invT, gInv = (VAL - INV) * D.fx, gFx = gT - gInv;
  v.innerHTML = `<div class="card">${CH("trend", "累積報酬", "terra")}<p class="sub">時間加權,區間起點 = 0%。0050 已換算成美元。</p>${rangeChips()}<div id="c1"></div></div>
  <div class="card">${CH("table", "績效對比", "slate")}
    ${rows.map(([k, n, c]) => { const m = M[k]; return `<div style="padding:10px 0;border-bottom:.5px solid var(--line)"><div style="display:flex;align-items:center;gap:8px;font-weight:650;color:var(--ink)"><span style="width:9px;height:9px;border-radius:50%;background:${c}"></span>${n}<span style="margin-left:auto" class="${m.twr >= 0 ? "up" : "dn"}">${pct(m.twr)}</span></div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;color:var(--muted);margin-top:3px;font-variant-numeric:tabular-nums"><span>XIRR ${m.xirr == null ? "—" : pct(m.xirr, 1)}</span><span>波動 ${plain(m.vol)}</span><span>回檔 ${pct(m.mdd, 1)}</span><span>Beta ${m.beta == null ? "—" : m.beta.toFixed(2)}</span>${k !== "me" ? `<span>改買 ${pl(m.end_value - VAL, money(Math.abs(m.end_value - VAL), 0))}</span>` : ""}</div></div>` }).join("")}
    <p class="sub" style="margin:10px 0 0">${L(`「改買」= 每次入金當天全額買該指數,現在比你多 (▲) 或少 (▼)。XIRR 期間僅 ${D.span_days} 天,年化數字波動大。`, `“Index swap” shows how much more (▲) or less (▼) the index would be worth today if every deposit had been invested in it on the day it was made. The XIRR period is only ${D.span_days} days, so annualized figures are volatile.`)}</p></div>
  <div class="card">${CH("coins", "同樣的錢改買指數", "gold")}<p class="sub">每筆入金當天全額買進該標的 (含股息再投入)。</p><div id="c2"></div></div>
  <div class="card">${CH("globe", "從台幣看", "slate")}<p class="sub">台幣總損益 = 投資損益 + 匯率損益。</p>
    <div class="grid2"><div class="stat"><small>投入成本</small><b>${twd(invT)}</b></div><div class="stat"><small>目前市值</small><b>${twd(valT)}</b></div>
    <div class="stat"><small>投資損益</small><b class="${gInv >= 0 ? "up" : "dn"}">${twd(gInv)}</b></div><div class="stat"><small>匯率損益</small><b class="${gFx >= 0 ? "up" : "dn"}">${twd(gFx)}</b></div></div>
    <div class="kv2" style="margin-top:8px"><span>台幣總損益</span><span>${pl(gT, twd(Math.abs(gT)))}</span></div></div>`;
  const i0 = rangeStart(), dates = D.dates.slice(i0);
  lineChart($("#c1"), { id: "c1", title: "累積報酬比較", dates, yFmt: pctAxis, tipFmt: v => pct(v / 100), base: 0, height: 240,
    series: [{ key: "me", name: "我", color: "var(--c-me)", vals: rebase(D.twr, i0), width: 2.8, area: true },
      { key: "eq", name: "股票部位", color: "var(--c-me)", vals: rebase(D.equity_twr, i0), width: 1.3, dash: "4 3" },
      ...B.map(b => ({ key: b, name: BNAME[b], color: BCOL[b], vals: rebase(D.bench_idx[b], i0), width: 1.6 }))] });
  lineChart($("#c2"), { id: "c2", title: "同樣的錢改買指數", dates, yFmt: moneyAxis, tipFmt: v => money(v), height: 220,
    series: [{ key: "me", name: "實際", color: "var(--c-me)", vals: D.value.slice(i0), width: 2.8 },
      { key: "inv", name: "入金", color: "var(--muted)", vals: D.invested.slice(i0), dash: "4 3", width: 1.3 },
      ...B.map(b => ({ key: b, name: "買" + BLABEL[b], color: BCOL[b], vals: D.mirror[b].slice(i0), width: 1.5 }))] });
}
function anYearly(v) {
  const { D, B } = X, mo = D.monthly, yrs = D.yearly, it = D.income_total, netDiv = it.div + it.int - it.wh;
  const shownM = (S.ui.allMonths ? mo : mo.slice(-12)).slice().reverse();
  v.innerHTML = `<div class="card">${CH("calendar", "年度成績單", "terra")}<div id="c8"></div>
    ${yrs.slice().reverse().map(y => `<div style="padding:10px 0;border-bottom:.5px solid var(--line)"><div style="display:flex;font-weight:650;color:var(--ink)">${y.year}${y.partial ? " <span class='sub' style='margin:0 0 0 6px'>至今</span>" : ""}${y.year === yrs[0].year ? ` <span class='sub' style='margin:0 0 0 6px'>自 ${D.dates[0]} 起算,非整年</span>` : ""}<span style="margin-left:auto" class="${y.me >= 0 ? "up" : "dn"}">${pct(y.me)}</span></div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12.5px;color:var(--muted);font-variant-numeric:tabular-nums">${B.map(b => `<span>${BLABEL[b]} ${pct(y[b], 1)}</span>`).join("")}</div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12.5px;color:var(--muted)"><span>${y.partial ? "目前" : "年底"} ${money(y.end_value, 0)}</span><span>入金 ${money(y.flow, 0)}</span><span>股息利息 ${money(y.income)}</span></div></div>`).join("")}</div>
  <div class="card">${CH("chart", "每月報酬", "sage")}<div id="c5"></div>
    <div class="list" style="margin-top:6px">${shownM.map(m => `<div class="li" style="min-height:48px"><span class="main"><span class="t">${m.month.replace("-", " 年 ")} 月</span><span class="s">標普 ${pct(m.VOO, 1)}${m.flow ? " · 入金 " + money(m.flow, 0) : ""}</span></span><span class="r"><b class="${m.me >= 0 ? "up" : "dn"}">${pct(m.me, 1)}</b><small style="color:var(--muted)">${m.me - m.VOO >= 0 ? "+" : "−"}${ppa(m.me - m.VOO)}</small></span></div>`).join("")}</div>
    ${mo.length > 12 ? `<button class="btn ghost sm" id="moreM" style="margin-top:8px">${S.ui.allMonths ? "只看最近 12 個月" : `顯示全部 ${mo.length} 個月`}</button>` : ""}</div>
  <div class="card">${CH("coins", "股息與利息", "sage")}<p class="sub">${L(`累計淨收入 ${usd(netDiv)},預扣稅 ${usd(it.wh)} (${(it.wh / Math.max(1e-9, it.div + it.int) * 100).toFixed(0)}%)。`, `Net income to date ${usd(netDiv)}; withholding tax ${usd(it.wh)} (${(it.wh / Math.max(1e-9, it.div + it.int) * 100).toFixed(0)}% of gross).`)}</p>
    <div class="list">${D.income.slice(-12).reverse().map(m => `<div class="kv2"><span>${m.month}</span><span>${usd(m.div + m.int - m.wh)} <small style="color:var(--muted);font-weight:500">稅 ${usd(m.wh)}</small></span></div>`).join("")}</div></div>
  <div class="card">${CH("wallet", "入金紀錄", "gold")}${D.wires.slice().reverse().map(w => `<div class="kv2"><span>${w.date}</span><span>${usd(w.amount)}</span></div>`).join("")}</div>`;
  const ser = arr => [{ key: "me", name: "我", color: "var(--c-me)", vals: arr.map(m => m.me) }, ...B.map(b => ({ key: b, name: BNAME[b], color: BCOL[b], vals: arr.map(m => m[b]) }))];
  barChart($("#c8"), { id: "c8", title: "年度報酬", cats: yrs.map(y => y.year), yFmt: v => (v * 100).toFixed(0) + "%", tipFmt: v => pct(v), height: 180, series: ser(yrs) });
  barChart($("#c5"), { id: "c5", title: "每月報酬", cats: mo.map(m => m.month), catFmt: c => (+c.slice(5)) + "月", yFmt: v => (v * 100).toFixed(0) + "%", tipFmt: v => pct(v), height: 180, series: ser(mo).filter(s => ["me", "VOO"].includes(s.key)) });
  const mm = $("#moreM"); if (mm) mm.onclick = () => { S.ui.allMonths = !S.ui.allMonths; render() };
}
function anRisk(v) {
  const { D, M, B, active, VAL } = X;
  const rows = [["me", "我的帳戶", "var(--c-me)"], ["equity", "股票部位", "var(--c-me)"], ...B.map(b => [b, BNAME[b], BCOL[b]])];
  const top = active[0], wsum = sum(active.map(h => (h.mv / VAL) ** 2)) + (D.cash[X.last] / VAL) ** 2;
  const TECH = ["MSFT", "NVDA", "ORCL", "QQQ", "AAPL", "GOOGL", "GOOG", "AMZN", "META", "AVGO", "TSLA", "AMD"];
  const techW = sum(active.filter(h => TECH.includes(h.sym)).map(h => h.mv)) / VAL, estate = VAL / 60000;
  v.innerHTML = `<div class="card">${CH("shield", "回檔幅度", "slate")}<p class="sub">距離前一個高點跌了多少。</p>${rangeChips()}<div id="c7"></div></div>
  <div class="card">${CH("activity", "風險指標", "slate")}<p class="sub">${L(`每日報酬計算,約 ${D.dates.length} 個交易日。Beta、相關係數對象為標普500。`, `Based on daily returns over about ${D.dates.length} trading days. Beta and correlation are measured against the S&P 500.`)}</p>
    ${rows.map(([k, n, c]) => { const m = M[k]; return `<div style="padding:9px 0;border-bottom:.5px solid var(--line)"><div style="display:flex;align-items:center;gap:8px;font-weight:650;color:var(--ink)"><span style="width:9px;height:9px;border-radius:50%;background:${c};${k === "equity" ? "opacity:.5" : ""}"></span>${n}</div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;color:var(--muted);font-variant-numeric:tabular-nums"><span>年化波動 ${plain(m.vol)}</span><span>最大回檔 ${pct(m.mdd, 1)}</span><span>Beta ${m.beta == null ? "—" : m.beta.toFixed(2)}</span><span>相關 ${m.corr == null ? "—" : m.corr.toFixed(2)}</span></div></div>` }).join("")}</div>
  <div class="card">${CH("pie", "集中度", "terra")}
    <div class="kv2"><span>最大持股</span><span>${top ? esc(top.sym) + " " + (top.mv / VAL * 100).toFixed(1) + "%" : "—"}</span></div>
    <div class="kv2"><span>個股 + 科技 ETF</span><span>${(techW * 100).toFixed(1)}%</span></div>
    <div class="kv2"><span>有效持股數 (含現金)</span><span>${(1 / wsum).toFixed(1)}</span></div>
    <div class="kv2"><span>現金比重</span><span>${(D.cash[X.last] / VAL * 100).toFixed(1)}%</span></div>
    <p class="sub" style="margin:8px 0 0">VOO 本身以大型科技股為主要權重,和 MSFT、NVDA、ORCL 的曝險會重疊。</p></div>
  <div class="card">${CH("globe", "匯率", "slate")}
    <div class="kv2"><span>USD/TWD</span><span>${D.fx.toFixed(3)}</span></div>
    <div class="kv2"><span>帳戶台幣市值</span><span>${twd(VAL * D.fx)}</span></div>
    <div class="kv2"><span>台幣升值 5%</span><span>${twd(VAL * D.fx * .95)}</span></div>
    <div class="kv2"><span>台幣貶值 5%</span><span>${twd(VAL * D.fx * 1.05)}</span></div></div>
  <div class="card">${CH("alert", "美國遺產稅門檻", "terra")}<p class="sub">非美國居民持有美國資產超過約 US$60,000 可能涉及美國遺產稅。一般性提醒,非稅務意見。</p>
    <div class="meter"><i style="width:${Math.min(100, estate * 100)}%"></i></div><div class="kv2"><span>目前 ${usd(VAL, 0)}</span><span>${(estate * 100).toFixed(1)}% / $60,000</span></div></div>`;
  const i0 = rangeStart(), dd = a => ddOf(a.slice(i0));
  lineChart($("#c7"), { id: "c7", title: "回檔幅度", dates: D.dates.slice(i0), yFmt: v => v.toFixed(0) + "%", tipFmt: v => v.toFixed(1) + "%", base: 0, height: 210,
    series: [{ key: "me", name: "我", color: "var(--c-me)", vals: dd(D.twr), width: 2.4 }, ...B.map(b => ({ key: b, name: BNAME[b], color: BCOL[b], vals: dd(D.bench_idx[b]), width: 1.4 }))] });
}

// ------------------------------------------------------------------ 日誌
const tkey = t => `${t.date}|${t.sym}|${t.side}|${t.price.toFixed(2)}|${t.amount.toFixed(2)}`;
const TAGS = ["好決策", "壞決策", "運氣好", "運氣差", "待觀察"];
const FIELD_ZH = { date: "日期", sym: "代號", qty: "股數", price: "成交價", amount: "金額", wh: "預扣稅" };
const typeTag = t => `<span class="tag ${t === "sell" || t === "withdraw" ? "sell" : t === "buy" || t === "wire" ? "buy" : "man"}">${TYPE_ZH[t] || t}</span>`;
const fval = (k, v) => v == null ? "—" : k === "qty" ? num(v) : (k === "date" || k === "sym") ? esc(v) : usd(v);

function priceTargets() {
  const { D, active } = X, t = [], seen = new Set();
  for (const h of active) if (isUSSymbol(h.sym) && h.first_buy) { t.push({ sym: h.sym, from: h.first_buy }); seen.add(h.sym) }
  for (const b of D.benches) if (isUSSymbol(b) && !seen.has(b)) t.push({ sym: b, from: D.dates[0] });
  return t;
}
const priceReport = () => checkPrices({ prices: S.data.prices, targets: priceTargets(), ignore: S.data.journal.ignoreDays || [] });
const md = d => d.slice(5).replace("-", "/");
function viewJournal(v, sub) {
  const C = X.MAN.conflicts.length, PR = priceReport(), PN = PR.problems.length;
  sub = ["reconcile", "trades", "rules", "prices"].includes(sub) ? sub : (C ? "reconcile" : PN ? "prices" : "trades");
  const warn = PN && sub !== "prices" ? `<button class="banner warn" data-go="journal/prices">${svg("alert")}<span>${L(`股價資料有問題: ${PR.problems.slice(0, 4).map(r => r.sym).join("、")}${PN > 4 ? " 等" : ""}${PR.problems.some(r => r.latestMissing) ? ` 沒有 ${md(PR.last)} 的收盤價` : " 缺少部分交易日的股價"},點這裡看詳情`, `Price data issue: ${PR.problems.slice(0, 4).map(r => r.sym).join(", ")}${PN > 4 ? " and others" : ""} ${PR.problems.some(r => r.latestMissing) ? `${PR.problems.slice(0, 4).length > 1 ? "are" : "is"} missing the ${md(PR.last)} close` : `${PR.problems.slice(0, 4).length > 1 ? "have" : "has"} missing prices on some trading days`}. Tap for details.`)}</span></button>` : "";
  v.innerHTML = `${warn}<div class="seg" role="tablist">${[["trades", "交易復盤"], ["reconcile", "對帳" + (C ? ` (${C})` : "")], ["rules", "原則"], ["prices", "股價" + (PN ? ` (${PN})` : "")]].map(([k, n]) => `<button role="tab" class="${sub === k ? "on" : ""}" data-go="journal/${k}">${n}</button>`).join("")}</div><div id="jsub"></div>`;
  ({ trades: jTrades, reconcile: jReconcile, rules: jRules, prices: jPrices })[sub]($("#jsub"), PR);
}
function jPrices(v, PR) {
  const J = S.data.journal, fetched = S.data.meta.priceFetchedAt;
  const bad = PR.problems, allMissing = [...new Set(bad.flatMap(r => r.missing))].sort();
  const stamp = fetched ? new Date(fetched).toLocaleString(locale(), { hour12: false, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
  const soft = PR.soft || [], hrs = Math.floor(PR.since || 0);
  const softCard = !bad.length && soft.length ? `<div class="card">${CH("calendar", L("資料還沒出來", "Prices not published yet"), "gold")}<p style="margin:0 0 8px;color:var(--ink)">${L(`${PR.last} 已收盤約 ${hrs} 小時, ${soft.map(r => r.sym).join("、")} 的收盤價資料來源還沒有。`, `The ${PR.last} session closed about ${hrs} ${hrs === 1 ? "hour" : "hours"} ago, and the price source doesn’t have a closing price for ${soft.map(r => r.sym).join(", ")} yet.`)}</p><p class="sub" style="margin:0">${L("資料來源通常在收盤後數小時才會補上; 超過 8 小時還沒有, 這裡才會變成紅色警示。稍後按「重新抓取股價」再試一次。", "The source usually publishes a closing price several hours after the close. This turns into a red warning only if it is still missing after 8 hours. Try “Refetch prices” again later.")}</p><button class="btn ghost" id="prefetch" style="margin-top:10px">${svg("refresh")}${L("重新抓取股價", "Refetch prices")}</button></div>` : "";
  const head0 = bad.length
    ? `<div class="card">${CH("alert", `${bad.length} 檔股價資料有問題`, "terra")}<p style="margin:0 0 10px;color:var(--neg);font-weight:600">${bad.some(r => r.latestMissing) ? L(`最新交易日 ${PR.last} 沒有抓到 ${bad.filter(r => r.latestMissing).map(r => r.sym).join("、")} 的收盤價。`, `No closing price was found for ${bad.filter(r => r.latestMissing).map(r => r.sym).join(", ")} on the latest trading day, ${PR.last}.`) : "歷史資料裡有交易日沒有價格。"}</p>
        <p class="sub" style="margin-top:0">已排除週末與美股休市日 (含耶穌受難日)。這些日子理論上都該有收盤價, 沒抓到會讓報酬與損益不準。先按「重新抓取」; 還是缺的話, 通常是股價來源暫時沒資料或股價中繼 (Cloudflare Worker) 有問題。</p>
        <button class="btn" id="prefetch">${svg("refresh")}重新抓取股價</button></div>`
    : `<div class="card">${CH("chart", "股價資料完整", "sage")}<p style="margin:0 0 6px;color:var(--ink)">已檢查到 ${PR.last} (最近一個該有收盤價的美股交易日), 沒有缺漏。</p>
        <p class="sub" style="margin:0">已排除週末與美股休市日 (含耶穌受難日)。最近一次抓取: ${stamp}。</p>
        <button class="btn ghost" id="prefetch" style="margin-top:10px">${svg("refresh")}重新抓取股價</button></div>`;
  const head = softCard || head0;
  const rows = PR.rows.map(r => {
    const issue = r.pending ? L("等待最新收盤價", "Waiting for latest close") : !r.hasData ? "完全沒有股價資料" : r.latestMissing ? `缺最新交易日 ${md(PR.last)}` : r.missing.length ? `缺 ${r.missing.length} 個交易日` : r.odd.length ? "價格有異常波動" : "";
    return `<div class="kv2"><span><b style="color:var(--ink)">${esc(r.sym)}</b> <small style="color:var(--muted)">自 ${md(r.from)} 起</small></span><span class="${r.pending ? "" : issue ? "dn" : "up"}"${r.pending ? ' style="color:var(--warn-ink)"' : ""}>${issue || "✓ 完整 (最新 " + (r.lastDate ? md(r.lastDate) : "—") + ")"}</span></div>`;
  }).join("");
  const detail = bad.map(r => `<div style="padding:8px 0;border-top:.5px solid var(--line)"><b style="color:var(--ink)">${esc(r.sym)}</b>
      ${r.missing.length ? `<div class="sub" style="margin:2px 0 0">缺少的交易日 (${r.missing.length}): ${r.missing.slice(-8).map(md).join("、")}${r.missing.length > 8 ? " …" : ""}</div>` : ""}
      ${r.odd.length ? `<div class="sub" style="margin:2px 0 0">單日價格變動超過 35% (請對照券商確認): ${r.odd.slice(0, 4).map(o => `${md(o.d)} ${pct(o.ret, 0)}`).join("、")}</div>` : ""}</div>`).join("");
  const ign = allMissing.length ? `<div class="card">${CH("calendar", "當天其實休市?", "gold")}<p class="sub" style="margin-top:0">遇到臨時休市 (例如國殤日) 時, 沒有價格是正常的。可以把那天標成「已知休市」, 之後就不再提醒。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${allMissing.slice(-12).map(d => `<button class="btn ghost sm" data-ign="${d}">${d} 忽略</button>`).join("")}</div></div>` : "";
  const ignored = (J.ignoreDays || []).length ? `<p class="sub" style="text-align:center">已忽略的日期: ${J.ignoreDays.map(md).join("、")} <button class="more" id="ignclr">全部取消</button></p>` : "";
  v.innerHTML = `${head}${bad.length ? `<div class="card">${CH("layers", "哪些有問題", "slate")}${detail}</div>` : ""}${ign}
    <div class="card">${CH("table", "檢查範圍", "slate")}<div class="list">${rows}</div>
      <p class="sub" style="margin:8px 0 0">美股代號從第一次買進 (指數比較用的從帳戶起始日) 檢查到最近一個交易日。台股 0050 與匯率的休市日曆不同, 不在這裡檢查。</p></div>${ignored}`;
  $("#prefetch").onclick = async () => { const b = busy("抓取股價…"); await recompute({ force: true }); b.done(); render(); toast("已重新抓取") };
  $$("[data-ign]", v).forEach(el => el.onclick = async () => { (J.ignoreDays = J.ignoreDays || []).push(el.dataset.ign); await save("journal"); render() });
  const c = $("#ignclr", v); if (c) c.onclick = async () => { J.ignoreDays = []; await save("journal"); render() };
}
function jTrades(v) {
  const { D, HC } = X, J = S.data.journal;
  const trades = D.trades.slice().sort((a, b) => b.date.localeCompare(a.date)), buys = trades.filter(t => t.side === "buy"), sells = trades.filter(t => t.side === "sell");
  const ranks = buys.map(t => t.rank60).filter(x => x != null), f90 = buys.filter(t => t.fwd["90"]), beat = buys.filter(t => t.ret != null && t.ret > t.b.VOO);
  const shown = S.ui.allTrades ? trades : trades.slice(0, 30);
  v.innerHTML = `<div class="grid2" style="margin-bottom:14px">
    <div class="stat"><small>平均買入位置</small><b>${ranks.length ? (sum(ranks) / ranks.length * 100).toFixed(0) + "%" : "—"}</b><span>近 60 日區間,越高越像追高</span></div>
    <div class="stat"><small>買後至今贏 VOO</small><b>${buys.length ? (beat.length / buys.length * 100).toFixed(0) + "%" : "—"}</b><span>${beat.length} / ${buys.length} 筆</span></div>
    <div class="stat"><small>買後 90 天贏 VOO</small><b>${f90.length ? (f90.filter(t => t.fwd["90"].sym > t.fwd["90"].VOO).length / f90.length * 100).toFixed(0) + "%" : "—"}</b><span>${f90.length} 筆已滿 90 天</span></div>
    <div class="stat"><small>賣出後又上漲</small><b>${sells.length ? (sells.filter(t => t.ret > 0).length / sells.length * 100).toFixed(0) + "%" : "—"}</b><span>越高代表越常賣太早</span></div></div>
  <div class="card">${CH("book", "每一筆買賣", "slate")}<p class="sub">「至今」買進 = 買後報酬;賣出 = 賣出後股價變化 (▲ 代表賣早了)。標籤和筆記會自動存起來。</p>
    ${shown.map(t => { const k = tkey(t), rel = t.ret == null ? null : t.ret - t.b.VOO, f9 = t.fwd["90"]; return `<div class="trade" data-k="${esc(k)}">
      <div class="h"><span class="dot" style="width:9px;height:9px;border-radius:50%;background:${HC[t.sym]}"></span><b>${esc(t.sym)}</b>${typeTag(t.side)}${t.src === "manual" ? '<span class="tag man">手動</span>' : ""}<span class="amt">${usd(t.amount)}</span></div>
      <div class="m"><span>${t.date}</span><span>${num(t.qty)} 股 @ ${usd(t.price)}</span>${t.side === "buy" && t.rank60 != null ? `<span>買入位置 ${(t.rank60 * 100).toFixed(0)}%</span>` : ""}</div>
      <div class="m"><span>至今 ${t.ret == null ? "—" : pl(t.ret, pct(t.ret, 1))}</span><span>同期標普 ${pct(t.b.VOO, 1)}</span>${rel == null ? "" : `<span>差 ${pl(rel, ppa(rel))}</span>`}${f9 ? `<span>90天 ${pct(f9.sym, 1)} vs ${pct(f9.VOO, 1)}</span>` : ""}</div>
      <div class="tagrow">${TAGS.map(x => `<button class="${J.tags[k] === x ? "on" : ""}" data-tag="${x}">${x}</button>`).join("")}</div>
      <input class="nt" value="${esc(J.notes[k] || "")}" placeholder="當時為什麼這樣做?" aria-label="筆記"></div>` }).join("")}
    ${trades.length > 30 ? `<button class="btn ghost sm" id="moreT" style="margin-top:10px">${S.ui.allTrades ? "只看最近 30 筆" : `顯示全部 ${trades.length} 筆`}</button>` : ""}</div>`;
  $$(".trade", v).forEach(el => {
    const k = el.dataset.k;
    $$("[data-tag]", el).forEach(b => b.onclick = () => { J.tags[k] = J.tags[k] === b.dataset.tag ? "" : b.dataset.tag; $$("[data-tag]", el).forEach(x => x.classList.toggle("on", J.tags[k] === x.dataset.tag)); saveJournalSoon() });
    $(".nt", el).oninput = e => { J.notes[k] = e.target.value; saveJournalSoon() };
  });
  const mt = $("#moreT"); if (mt) mt.onclick = () => { S.ui.allTrades = !S.ui.allTrades; render() };
}
function jRules(v) {
  const J = S.data.journal;
  v.innerHTML = `<div class="card">${CH("flag", "我的投資原則", "terra")}<p class="sub">從錯誤歸納出的規則,例如「單一個股不超過 15%」。</p><textarea class="full" id="rules" placeholder="1. …" aria-label="投資原則">${esc(J.rules)}</textarea></div>
  <div class="card">${CH("calendar", "年度檢討", "gold")}<p class="sub">每年底寫一段:做對了什麼、錯在哪、明年的規則。</p>
    ${X.D.yearly.slice().reverse().map(y => `<label class="field"><span>${y.year}${y.partial ? " (進行中)" : ""} · 我 ${pct(y.me, 1)} / 標普 ${pct(y.VOO, 1)}</span><textarea class="full" data-yr="${y.year}" aria-label="${y.year} 年度檢討">${esc(J.years[y.year] || "")}</textarea></label>`).join("")}</div>`;
  $("#rules").oninput = e => { J.rules = e.target.value; saveJournalSoon() };
  $$("[data-yr]", v).forEach(t => t.oninput = () => { J.years[t.dataset.yr] = t.value; saveJournalSoon() });
}
function sideHTML(title, view, fields, other) {
  if (!view) return `<div class="side"><h4>${title}</h4><div class="empty">月報裡找不到這一筆<br><small>前後 4 天內沒有同類型、同代號的交易</small></div></div>`;
  const keys = ["date", "sym", "qty", "price", "amount", "wh"].filter(k => view[k] != null || (other && other[k] != null));
  return `<div class="side"><h4>${title}</h4>${keys.map(k => `<div class="kv ${fields.includes(k) ? "df" : ""}"><span>${FIELD_ZH[k]}</span><span>${fval(k, view[k])}</span></div>`).join("")}</div>`;
}
function jReconcile(v) {
  const { MAN } = X, C = MAN.conflicts, U = MAN.unrecorded, P2 = MAN.pending;
  const done = [...MAN.matched.map(x => ({ st: "matched", ...x })), ...MAN.resolved.map(x => ({ st: "resolved", ...x }))];
  const row = m => `<span class="main"><span class="t">${typeTag(m.type)}<span>${esc(m.sym || "")} ${m.date}</span></span><span class="s">${m.qty != null ? num(m.qty) + " 股 @ " + usd(m.price) + " · " : ""}${usd(m.amount)}${m.wh ? " · 稅 " + usd(m.wh) : ""}</span></span>`;
  v.innerHTML = `<button class="btn line" id="addman" style="margin-bottom:14px">${svg("pen")}手動記一筆</button>
  ${C.length ? `<div class="sec">需要你決定 · ${C.length} 筆</div><p class="sub" style="margin:0 4px 10px">新月報涵蓋了你手動記的日期,但對不上。黃色是不一樣的地方。選定的會被採用,另一個被覆蓋;之後可以改回。</p>
    ${C.map(c => `<div class="cmp" data-cid="${esc(c.id)}"><div class="cmp-h">${typeTag(c.manual.type)}<span>${esc(c.manual.sym || "")} ${c.manual.date}</span>${c.note ? `<small data-notr>「${esc(c.note)}」</small>` : ""}<small>${c.kind === "diff" ? "不一樣:" + c.fields.map(f => FIELD_ZH[f]).join("、") : "月報裡沒有這筆"}</small></div>
      ${sideHTML("你手動輸入的", c.manual, c.fields, c.statement)}${sideHTML(c.kind === "diff" ? "月報 · " + c.stmt : "月報", c.statement, c.fields, c.manual)}
      <div class="btns" style="margin-top:4px"><button class="btn ghost" data-res="manual">${c.kind === "diff" ? "用我的" : L("保留 (月報漏列)", "Keep mine")}</button><button class="btn" data-res="statement">${c.kind === "diff" ? L("用月報 (建議)", "Use statement") : "刪除我的"}</button></div></div>`).join("")}` : ""}
  ${U.length ? `<div class="card">${CH("info", "月報有、你沒記的", "gold")}<p class="sub">這些月份你有手動記帳,但這幾筆只出現在月報。月報本來就會計入,不用做任何事。</p>
    <div class="list">${U.map(u => `<div class="li">${row(u.statement)}</div>`).join("")}</div><button class="btn ghost sm" id="ack" style="margin-top:8px">知道了</button></div>` : ""}
  <div class="card">${CH("calendar", "待月報確認", "gold")}<p class="sub">${L(`晚於最新月報 (${X.D.last_statement_end}) 的手動紀錄,已計入持倉與現金。下一份月報上傳後會逐筆比對。`, `Manual entries dated after the latest statement (${X.D.last_statement_end}) are included in holdings and cash. They will be matched one by one once the next statement is uploaded.`)}</p>
    ${P2.length ? `<div class="list">${P2.map(p => `<div class="li">${row(p.manual)}<span class="r" style="display:flex;gap:6px"><button class="iconbtn" style="width:36px;height:36px;box-shadow:none;background:var(--sunk)" data-ed="${esc(p.id)}" aria-label="修改">${svg("pen")}</button><button class="iconbtn" style="width:36px;height:36px;box-shadow:none;background:var(--sunk)" data-del="${esc(p.id)}" aria-label="刪除">${svg("trash")}</button></span></div>`).join("")}</div>` : `<p class="sub" style="margin:0">目前沒有。</p>`}</div>
  ${done.length ? `<div class="card"><details class="more"><summary>已核對紀錄 · ${done.length} 筆</summary><div class="list">${done.map(d => `<div class="li">${row(d.manual)}<span class="r"><small>${d.st === "matched" ? '<span class="ok">✓ 一致</span>' : d.choice === "manual" ? (d.statement ? "用我的" : "保留") : "用月報"}</small>${d.st === "resolved" ? `<button class="btn ghost sm" data-un="${esc(d.id)}" style="margin-top:4px;padding:4px 10px;min-height:28px">改回</button>` : ""}</span></div>`).join("")}</div></details></div>` : ""}`;
  $("#addman").onclick = () => manualSheet();
  $$("[data-res]", v).forEach(b => b.onclick = () => {
    const c = C.find(x => x.id === b.closest(".cmp").dataset.cid);
    mutateBook(m => m.id === c.id && Object.assign(m, { resolution: b.dataset.res, override_of: c.uid || null, resolved_at: nowStamp() }), b.dataset.res === "manual" ? "已採用你的版本" : "已採用月報");
  });
  $$("[data-un]", v).forEach(b => b.onclick = () => mutateBook(m => { if (m.id === b.dataset.un) { delete m.resolution; delete m.override_of; delete m.resolved_at } }, "已改回待決定"));
  $$("[data-del]", v).forEach(b => b.onclick = () => { if (confirm("刪除這筆手動紀錄?")) { S.data.book.entries = S.data.book.entries.filter(m => m.id !== b.dataset.del); commitBook("已刪除") } });
  $$("[data-ed]", v).forEach(b => b.onclick = () => { const m = S.data.book.entries.find(x => x.id === b.dataset.ed); if (m) manualSheet(m) });
  const ack = $("#ack"); if (ack) ack.onclick = () => { S.data.book.acked = [...new Set([...(S.data.book.acked || []), ...U.map(u => u.uid)])]; commitBook("好的") };
}
async function commitBook(msg) {
  const b = busy("重新計算…");
  await save("book"); await recompute(); b.done(); render(); if (msg) toast(msg);
}
function mutateBook(fn, msg) { S.data.book.entries.forEach(fn); commitBook(msg) }

// ------------------------------------------------------------------ 新增: 上傳月報 / 手動記一筆
function addSheet() {
  openSheet(`${sheetHead("新增")}
    <button class="action" id="a-pdf">${ic("upload", "terra")}<span><b>上傳月報 PDF</b><small>從「檔案」App 選,可一次多份</small></span></button>
    <button class="action" id="a-man">${ic("pen", "gold")}<span><b>手動記一筆</b><small>月報還沒出來的買賣、入金、股息</small></span></button>`, (sh, close) => {
    $("#a-pdf", sh).onclick = () => { close(); pickPDFs() };
    $("#a-man", sh).onclick = () => { close(); setTimeout(() => manualSheet(), 300) };
  });
}
function pickPDFs() {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = "application/pdf,.pdf"; inp.multiple = true; inp.style.display = "none";
  document.body.appendChild(inp);
  inp.onchange = () => { const f = [...inp.files]; inp.remove(); if (f.length) uploadFlow(f) };
  inp.click();
}
let pdfjsP = null;
async function pdfjs() {
  if (!pdfjsP) pdfjsP = import("../vendor/pdfjs/pdf.min.mjs").then(m => { m.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href; return m });
  return pdfjsP;
}
function quickCheck(s) {
  const n = (s.trades || []).reduce((a, t) => a + (t.side === "buy" ? -t.amount : t.amount), 0)
    + sum((s.divs || []).map(d => d.gross - d.wh)) + sum((s.ints || []).map(i => i.amount - i.wh)) + sum((s.funds || []).map(f => f.amount));
  if (s.open_cash == null || s.close_cash == null) return { ok: false, msg: "找不到期初/期末現金" };
  const diff = Math.round((s.open_cash + n - s.close_cash) * 100) / 100;
  return Math.abs(diff) <= 0.05 ? { ok: true } : { ok: false, msg: `現金對不上 (差 ${diff.toFixed(2)}),可能有交易沒讀到` };
}
async function uploadFlow(files) {
  const items = files.map(f => ({ f, st: "wait" }));
  const draw = sh => {
    $("#uplist", sh).innerHTML = items.map(it => `<div class="up-item"><span class="st">${it.st === "wait" ? '<span class="spin"></span>' : it.st === "ok" ? `<span class="ok">${svg("check")}</span>` : it.st === "warn" ? `<span style="color:var(--gold)">${svg("alert")}</span>` : `<span class="bad">${svg("xc")}</span>`}</span>
      <span><b>${it.s && it.s.start ? `${it.s.start} ~ ${it.s.end}` : esc(it.f.name)}</b><small>${it.msg ? esc(it.msg) : esc(it.f.name)}</small></span></div>`).join("");
    const good = items.filter(i => i.st === "ok" || i.st === "warn");
    const btn = $("#upsave", sh);
    btn.disabled = items.some(i => i.st === "wait") || !good.length;
    btn.textContent = good.length ? `存入 ${good.length} 份月報` : "沒有可以存入的月報";
  };
  openSheet(`${sheetHead("讀取月報")}<p class="sub">在手機上解析,不會上傳到任何地方。</p><div class="card" style="padding:4px 14px" id="uplist"></div><button class="btn" id="upsave" disabled>讀取中…</button>`, async (sh, close) => {
    draw(sh);
    $("#upsave", sh).onclick = async () => {
      const good = items.filter(i => i.st === "ok" || i.st === "warn");
      for (const it of good) S.data.statements[it.s.start + "|" + it.s.end] = it.s;
      close();
      const b = busy("存檔並重新計算…", "第一次會抓取所有股價,約 5–20 秒");
      await save("statements"); await store.requestPersist(); await recompute();
      b.done(); go("home"); render();
      if (S.D) toast(`已存入 ${good.length} 份月報` + (X.MAN.conflicts.length ? ` · ${X.MAN.conflicts.length} 筆需要你決定` : ""), 3500);
      if (S.D && X.MAN.conflicts.length) go("journal/reconcile");
    };
    let lib;
    try { lib = await pdfjs() } catch (e) { items.forEach(i => { i.st = "bad"; i.msg = "PDF 讀取元件載入失敗: " + e.message }); draw(sh); return }
    for (const it of items) {
      try {
        const lines = await pdfToLines(lib, new Uint8Array(await it.f.arrayBuffer()));
        const s = parseStatement(lines, it.f.name);
        it.s = s;
        if (!s.start) { it.st = "bad"; it.msg = "看起來不是 Firstrade 月報 (找不到對帳期間)"; }
        else {
          const qc = quickCheck(s), dup = S.data.statements[s.start + "|" + s.end];
          const parts = [`${s.trades.length} 筆買賣`, `${s.divs.length} 筆股息`, `${s.funds.length} 筆電匯`, `持股 ${s.holdings.length} 檔`];
          it.st = qc.ok && !(s.warn || []).length ? "ok" : "warn";
          it.msg = (qc.ok ? "對帳吻合 · " : qc.msg + " · ") + parts.join(" · ") + (dup ? " · 會取代之前上傳的同一份" : "") + ((s.warn || []).length ? " · " + s.warn.join(";") : "");
        }
      } catch (e) { it.st = "bad"; it.msg = "無法讀取: " + (e.message || e) }
      draw(sh);
    }
  });
}
function manualSheet(edit) {
  const m = Object.assign({ type: "buy", date: localToday() }, edit || {});
  const syms = [...new Set([...(X ? X.D.holdings.map(h => h.sym) : [])])];
  const html = () => {
    const t = m.type, trade = t === "buy" || t === "sell";
    return `${sheetHead(edit ? "修改手動紀錄" : "手動記一筆")}
    <div class="seg sm" id="mt">${["buy", "sell", "wire", "withdraw", "div"].map(k => `<button data-v="${k}" class="${t === k ? "on" : ""}">${TYPE_ZH[k]}</button>`).join("")}</div>
    <label class="field"><span>日期</span><input type="date" id="f-date" value="${esc(m.date)}" max="${localToday()}"></label>
    ${trade || t === "div" ? `<label class="field"><span>股票代號</span><input type="text" id="f-sym" list="symlist" value="${esc(m.sym || "")}" placeholder="NVDA" autocapitalize="characters" autocomplete="off" spellcheck="false"><datalist id="symlist">${syms.map(s => `<option value="${esc(s)}">`).join("")}</datalist></label>` : ""}
    ${trade ? `<div class="row2"><label class="field"><span>股數</span><input type="number" inputmode="decimal" id="f-qty" value="${m.qty ?? ""}"></label><label class="field"><span>成交價 (USD)</span><input type="number" inputmode="decimal" id="f-price" value="${m.price ?? ""}"></label></div>` : ""}
    <label class="field"><span>${t === "div" ? "股息總額 (稅前)" : t === "buy" ? "實際付出金額" : t === "sell" ? "實際收到金額" : "金額"} (USD)</span><input type="number" inputmode="decimal" id="f-amount" value="${m.amount ?? ""}" ${trade ? 'placeholder="留空 = 股數 × 價格"' : ""}>${trade ? "<small>有手續費時填月報上的實際金額,之後對帳才不會跳出差異。</small>" : ""}</label>
    ${t === "div" ? `<label class="field"><span>預扣稅 (USD)</span><input type="number" inputmode="decimal" id="f-wh" value="${m.wh ?? ""}" placeholder="通常是 30%"></label>` : ""}
    <label class="field"><span>備註 (選填)</span><input type="text" id="f-note" value="${esc(m.note || "")}" maxlength="500"></label>
    <div id="ferr"></div><button class="btn" id="fsave">${edit ? "儲存修改" : "加入紀錄"}</button>`;
  };
  openSheet(html(), function mount(sh, close) {
    const read = () => {
      const g = id => { const el = $("#" + id, sh); return el ? el.value.trim() : undefined };
      m.date = g("f-date") || m.date; m.note = g("f-note") ?? m.note;
      if (g("f-sym") !== undefined) m.sym = g("f-sym").toUpperCase();
      for (const k of ["qty", "price", "amount", "wh"]) { const x = g("f-" + k); if (x !== undefined) m[k] = x === "" ? null : +x }
    };
    $$("#mt button", sh).forEach(b => b.onclick = () => { read(); m.type = b.dataset.v; sh.innerHTML = `<div class="grab"></div>${html()}`; $$("[data-close]", sh).forEach(x => x.onclick = () => close()); mount(sh, close) });
    $("#fsave", sh).onclick = async () => {
      read();
      let v;
      try { v = validate(m, localToday()) } catch (e) { $("#ferr", sh).innerHTML = `<div class="banner warn">${svg("alert")}<span>${esc(e.message)}</span></div>`; return }
      const book = S.data.book;
      if (edit) {
        const i = book.entries.findIndex(x => x.id === edit.id);
        book.entries[i] = Object.assign(v, { id: edit.id, created: edit.created, base: edit.base, source: edit.source || "manual", edited: nowStamp() });
      } else {
        book.entries.push(Object.assign(v, { id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: nowStamp(), base: X ? X.D.last_statement_end : null, source: "manual" }));
      }
      close(); await commitBook(edit ? "已更新" : "已加入,計入持倉與現金");
    };
  });
}

// ------------------------------------------------------------------ 備份與還原
function backupPayload() {
  const d = S.data, st = d.settings;
  return { app: "cash-journal", v: 1, created: new Date().toISOString(), statements: d.statements, book: d.book, journal: d.journal, logos: d.logos,
    settings: { cur: st.cur, mask: st.mask, ud: st.ud, theme: st.theme, worker: st.worker, range: st.range, incCash: st.incCash, lang: st.lang } };
}
function backupSheet() {
  const meta = S.data.meta, first = !meta.passVerifier;
  openSheet(`${sheetHead("加密備份")}
    <p class="sub">${first ? "第一次備份:請設定一組備份密碼。<b style='color:var(--ink)'>忘記密碼就無法還原</b>,建議存在 iPhone 的「密碼」App。" : "輸入你的備份密碼。"}</p>
    <form id="bkf" autocomplete="on" onsubmit="return false">
      <input type="text" name="username" value="投資日誌備份" autocomplete="username" hidden>
      <label class="field"><span>備份密碼</span><input type="password" id="p1" autocomplete="${first ? "new-password" : "current-password"}" minlength="6" required></label>
      ${first ? `<label class="field"><span>再輸入一次</span><input type="password" id="p2" autocomplete="new-password" required></label>` : ""}
      <div id="perr"></div><button class="btn" id="bkgo">${svg("share")}建立備份並分享</button></form>
    ${first ? "" : `<button class="btn ghost sm" id="newpass" style="margin-top:10px">改用新密碼</button>`}
    <p class="sub" style="margin-top:14px">接著會出現分享選單:選「<b style="color:var(--ink)">儲存到檔案</b>」,存進 iCloud Drive 的固定資料夾 (例如「投資日誌備份」)。</p>`, (sh, close) => {
    const err = m => $("#perr", sh).innerHTML = `<div class="banner warn">${svg("alert")}<span>${esc(m)}</span></div>`;
    const np = $("#newpass", sh); if (np) np.onclick = () => { if (confirm("改用新密碼後,舊的備份檔仍然要用舊密碼還原。確定?")) { delete S.data.meta.passVerifier; close(); setTimeout(backupSheet, 300) } };
    $("#bkgo", sh).onclick = async () => {
      const p1 = $("#p1", sh).value;
      if (p1.length < 6) return err("密碼至少 6 個字");
      if (first && p1 !== $("#p2", sh).value) return err("兩次輸入的密碼不一樣");
      const b = busy("加密中…");
      try {
        if (!first) { const v = await backupEncCheck(p1); if (!v) { b.done(); return err("和上次的備份密碼不一樣。若要換密碼,按「改用新密碼」。") } }
        else S.data.meta.passVerifier = await backup.passVerifier(p1);
        const text = await backup.encryptBackup(backupPayload(), p1);
        const d = localToday(), name = `投資日誌備份-${d}.json`;
        b.done();
        const r = await backup.shareFile(text, name);
        if (r === "cancelled") { await store.set("meta", S.data.meta); return toast("已取消,沒有備份") }
        S.data.meta.lastBackup = { at: new Date().toISOString(), name, size: text.length, statements: Object.keys(S.data.statements).length };
        S.data.meta.changes = 0; await store.set("meta", S.data.meta);
        close(); render(); toast("備份完成");
      } catch (e) { b.done(); err("備份失敗: " + e.message) }
    };
  });
}
async function backupEncCheck(p) { const v = S.data.meta.passVerifier; return (await backup.passVerifier(p, v.salt)).hash === v.hash }
function restoreSheet() {
  let text = null;
  openSheet(`${sheetHead("從備份還原")}<p class="sub">選擇之前存的備份檔 (.json),輸入備份密碼。</p>
    <button class="btn ghost" id="rpick">${svg("doc")}選擇備份檔</button><p class="sub" id="rname" style="margin:8px 0 12px"></p>
    <label class="field"><span>備份密碼</span><input type="password" id="rp" autocomplete="current-password"></label>
    <div id="rerr"></div><div id="rsum"></div><button class="btn" id="rgo" disabled>解密並預覽</button>`, (sh, close) => {
    const err = m => $("#rerr", sh).innerHTML = `<div class="banner warn">${svg("alert")}<span>${esc(m)}</span></div>`;
    $("#rpick", sh).onclick = () => {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".json,application/json,text/plain"; inp.style.display = "none"; document.body.appendChild(inp);
      inp.onchange = async () => { const f = inp.files[0]; inp.remove(); if (!f) return; text = await f.text(); $("#rname", sh).textContent = f.name; $("#rgo", sh).disabled = false };
      inp.click();
    };
    $("#rgo", sh).onclick = async () => {
      const pass = $("#rp", sh).value, b = busy("解密中…");
      let p; try { p = await backup.decryptBackup(text, pass) } catch (e) { b.done(); return err(e.message) }
      b.done();
      const s = backup.summarize(p), had = Object.keys(S.data.statements).length;
      $("#rsum", sh).innerHTML = `<div class="card flat"><div class="kv2"><span>備份時間</span><span>${esc((s.created || "").slice(0, 16).replace("T", " "))}</span></div><div class="kv2"><span>月報</span><span>${s.statements} 份 (${s.first || "—"} ~ ${s.last || "—"})</span></div><div class="kv2"><span>手動紀錄</span><span>${s.manual} 筆</span></div><div class="kv2"><span>筆記 / 標籤</span><span>${s.notes} / ${s.tags}</span></div></div>
        ${had ? `<div class="banner warn">${svg("alert")}<span>還原會取代這支手機上目前的資料 (${had} 份月報)。</span></div>` : ""}`;
      const btn = $("#rgo", sh); btn.textContent = "確定還原"; btn.onclick = async () => {
        const bb = busy("還原中…");
        Object.assign(S.data, { statements: p.statements || {}, book: p.book || { entries: [], acked: [] }, journal: Object.assign({ notes: {}, tags: {}, years: {}, stock: {}, targets: null, rules: "" }, p.journal || {}) });
        S.data.logos = p.logos || {};
        Object.assign(S.data.settings, p.settings || {});
        S.data.meta.passVerifier = await backup.passVerifier(pass);
        S.data.meta.changes = 0; S.data.meta.lastBackup = { at: p.created, name: "(從備份還原)", size: text.length, statements: s.statements };
        await store.setMany({ statements: S.data.statements, book: S.data.book, journal: S.data.journal, logos: S.data.logos, settings: S.data.settings, meta: S.data.meta });
        await store.requestPersist(); await recompute();
        bb.done(); close(); S.ui.tryBrowser = true; go("home"); render(); toast("已還原");
      };
    };
  });
}

// ------------------------------------------------------------------ 設定
async function viewSettings(v) {
  const d = S.data, st = d.settings, meta = d.meta, J = d.journal;
  const stmts = Object.values(d.statements).sort((a, b) => b.start.localeCompare(a.start));
  const recon = S.D ? Object.fromEntries(S.D.recon.map(r => [r.start + "|" + r.end, r])) : {};
  const notesN = Object.values(J.notes).filter(Boolean).length + Object.values(J.stock).filter(Boolean).length + Object.values(J.years).filter(Boolean).length + (J.rules ? 1 : 0);
  const seg = (key, opts) => `<div class="seg sm" data-set="${key}">${opts.map(([v2, n]) => `<button data-v="${v2}" class="${st[key] === v2 ? "on" : ""}">${n}</button>`).join("")}</div>`;
  const lb = meta.lastBackup, ago = lb ? Math.floor((Date.now() - Date.parse(lb.at)) / 864e5) : null;
  v.innerHTML = `<div class="sec">資料與備份</div>
  <div class="card"><div class="ch">${ic("shield", "sage")}<h2>這支手機上的資料</h2></div>
    <div class="kv2"><span>月報</span><span>${L(`${stmts.length} 份${stmts.length ? ` (${stmts[stmts.length - 1].start} ~ ${stmts[0].end})` : ""}`, `${stmts.length} ${stmts.length === 1 ? "statement" : "statements"}${stmts.length ? `<br><small style="font-weight:500;color:var(--muted)">${stmts[stmts.length - 1].start} – ${stmts[0].end}</small>` : ""}`)}</span></div>
    <div class="kv2"><span>手動紀錄</span><span>${d.book.entries.length} 筆</span></div>
    <div class="kv2"><span>筆記 / 標籤</span><span>${notesN} / ${Object.values(J.tags).filter(Boolean).length}</span></div>
    <div class="kv2"><span>股價更新於</span><span>${meta.priceFetchedAt ? esc(new Date(meta.priceFetchedAt).toLocaleString(locale(), { hour12: false })) : "—"}</span></div>
    <div class="kv2"><span>儲存用量</span><span id="usage">…</span></div>
    <div class="kv2"><span>持久儲存</span><span id="persist">…</span></div>
    <div class="kv2"><span>上次備份</span><span>${lb ? `${ago} 天前 · ${esc(lb.name)}` : "還沒有"}</span></div>
    <div class="kv2"><span>備份後的變更</span><span>${meta.changes || 0} 項</span></div>
    <p class="sub" style="margin:10px 0 12px">資料存在這個 App 的本機儲存裡,iOS 不讓網頁知道實際路徑。<b style="color:var(--ink)">刪除主畫面圖示、清除 Safari 網站資料、換手機</b>都會讓資料消失,所以請定期備份。</p>
    <div class="btns"><button class="btn" id="bk">${svg("share")}備份</button><button class="btn ghost" id="rs">${svg("cloud")}還原</button></div></div>
  <div class="sec">顯示</div>
  <div class="card"><label class="field"><span>幣別</span>${seg("cur", [["USD", "美元"], ["TWD", "台幣"]])}</label>
    <label class="field"><span>金額</span>${seg("mask", [["0", "顯示"], ["1", "隱藏"]])}</label>
    <label class="field"><span>漲跌顏色</span>${seg("ud", [["us", "綠漲紅跌"], ["tw", "紅漲綠跌"]])}</label>
    <label class="field"><span>語言 / Language</span>${(st.lang = getLang(), seg("lang", [["en", "English"], ["zh", "中文"]]))}</label>
    <label class="field"><span>外觀</span>${seg("theme", [["auto", "自動"], ["light", "淺色"], ["dark", "深色"]])}</label>
    <label class="field"><span>圖表風格</span>${seg("chart", [["ink", "水墨"], ["tech", "科技"], ["plain", "簡約"]])}<small>雙擊任何圖表,或按圖表右上角的按鈕,可以全螢幕橫向查看。</small></label>
    <label class="field" style="margin:0"><span>公司標誌</span>${seg("logos", [["1", "自動抓取"], ["0", "只用字母"]])}<small>自動抓取會向第三方圖片服務查詢股票代號 (不含金額與股數)。抓不到的會用字母代替,也可以在個股頁點標誌自己選圖。</small></label></div>
  <div class="sec">月報</div>
  <div class="card" style="padding:6px 16px">${stmts.length ? stmts.map(s => { const r = recon[s.start + "|" + s.end]; return `<div class="li"><span class="main"><span class="t"><span>${s.start} ~ ${s.end}</span></span><span class="s">${r ? (r.ok ? '<span class="ok">✓ 對帳吻合</span>' : '<span class="bad">✗ ' + esc(r.notes.join("; ")) + "</span>") : ""} · ${s.trades.length} 筆買賣</span></span><button class="iconbtn" style="width:36px;height:36px;box-shadow:none;background:var(--sunk)" data-delst="${esc(s.start + "|" + s.end)}" aria-label="刪除這份月報">${svg("trash")}</button></div>` }).join("") : `<p class="sub" style="margin:10px 0">還沒有月報。</p>`}
    <button class="btn line" id="addpdf" style="margin:10px 0">${svg("upload")}上傳月報</button></div>
  <div class="sec">股價</div>
  <div class="card"><label class="field"><span>股價中繼網址 (Cloudflare Worker)</span><input type="url" id="worker" value="${esc(st.worker)}" autocapitalize="off" spellcheck="false" inputmode="url"><small>只用來抓公開的每日收盤價,不會送出任何持倉或金額。</small></label>
    ${(meta.priceWarnings || []).map(w => `<div class="banner warn">${svg("alert")}<span>${esc(w)}</span></div>`).join("")}
    <button class="btn ghost" id="refresh">${svg("refresh")}立即更新股價</button></div>
  <div class="sec">其他</div>
  <div class="card"><button class="btn ghost" id="impj" style="margin-bottom:10px">${svg("doc")}${L("匯入電腦版筆記 (journal.json)", "Import desktop notes")}</button>
    <details class="more"><summary>計算方式</summary><ul class="ins">
      <li><b>資料</b>: 買賣、電匯、股息、利息、預扣稅取自月報;股價為 Yahoo Finance 每日收盤價,股票分割自動調整。</li>
      <li><b>最新月報之後</b>的交易來自你的手動紀錄;月報出來後以月報為準,除非你在對帳時選擇保留自己的版本。</li>
      <li><b>TWR</b> 排除入金時點,適合和指數比較;<b>XIRR</b> 考慮入金時點,是你實際賺到的年化報酬。</li>
      <li><b>標普500</b> VOO、<b>柏克夏</b> BRK-B、<b>納指100</b> QQQ 皆用還原股價;<b>0050</b> 用 0050.TW 還原股價並按每日匯率換算成美元。</li>
      <li>成本採平均成本法,和報稅用的 1099-B 方法可能不同。</li></ul></details></div>
  <div class="card"><button class="btn danger" id="wipe">${svg("trash")}清除這支手機上的所有資料</button></div>
  <p class="sub" style="text-align:center">投資日誌 v${APP_VERSION}</p>`;
  store.storageInfo().then(i => {
    const u = $("#usage"), p = $("#persist"); if (!u) return;
    u.textContent = i.usage != null ? (i.usage / 1048576).toFixed(1) + " MB" : "—";
    p.innerHTML = i.persisted === true ? '<span class="ok">已取得</span>' : i.persisted === false ? "未取得 (iOS 決定)" : "—";
  });
  $$("[data-set]", v).forEach(g => $$("button", g).forEach(b => b.onclick = async () => { st[g.dataset.set] = b.dataset.v; if (g.dataset.set === "lang") { setLang(b.dataset.v); await save("settings"); location.reload(); return } await save("settings"); applyTheme(); render() }));
  $("#bk").onclick = () => S.D || Object.keys(d.statements).length ? backupSheet() : toast("還沒有資料可以備份");
  $("#rs").onclick = restoreSheet;
  $("#addpdf").onclick = pickPDFs;
  $("#worker").onchange = async e => { st.worker = e.target.value.trim(); await save("settings"); toast("已儲存") };
  $("#refresh").onclick = async () => { const b = busy("更新股價…"); await recompute({ force: true }); b.done(); render(); toast(S.D && !(d.meta.priceWarnings || []).length ? "股價已更新" : "更新失敗,詳見提示") };
  $$("[data-delst]", v).forEach(b => b.onclick = async () => { if (!confirm(`刪除 ${b.dataset.delst.replace("|", " ~ ")} 這份月報?`)) return; delete d.statements[b.dataset.delst]; const bb = busy("重新計算…"); await save("statements"); await recompute(); bb.done(); render() });
  $("#impj").onclick = () => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".json,application/json"; inp.style.display = "none"; document.body.appendChild(inp);
    inp.onchange = async () => {
      const f = inp.files[0]; inp.remove(); if (!f) return;
      try { const x = JSON.parse(await f.text()); for (const k of ["notes", "tags", "years", "stock"]) Object.assign(J[k], x[k] || {}); if (x.rules) J.rules = x.rules; if (x.targets) J.targets = x.targets; await save("journal"); toast("已匯入筆記") }
      catch (e) { toast("檔案格式不正確") }
    };
    inp.click();
  };
  $("#wipe").onclick = async () => {
    const ans = prompt("這會刪除這支手機上所有月報、手動紀錄、筆記。輸入「刪除」確認:");
    if (!["刪除", "DELETE"].includes((ans || "").trim().toUpperCase())) return;
    await store.clearAll(); LOGO_OK.clear(); S.data = await store.loadAll(); S.D = null; derive(); go("home"); render(); toast("已清除");
  };
}

// ------------------------------------------------------------------ 啟動
function applyTheme() {
  const t = set().theme;
  if (t === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.dataset.theme = t;
  document.body.dataset.ud = set().ud;
  setChartStyle(set().chart);
}
// 切到背景時遮住畫面 (App 切換器的預覽不會露出金額)
document.addEventListener("visibilitychange", () => document.body.classList.toggle("away", document.hidden));
window.addEventListener("pagehide", () => document.body.classList.add("away"));
window.addEventListener("pageshow", () => document.body.classList.remove("away"));
window.addEventListener("hashchange", () => { if (sheetClose) sheetClose(true); render() });
let rw = window.innerWidth;
window.addEventListener("resize", () => { if (Math.abs(window.innerWidth - rw) > 40) { rw = window.innerWidth; render() } });

(async function boot() {
  try { S.data = await store.loadAll() }
  catch (e) { $("#view").innerHTML = `<div class="card"><h2>無法開啟本機資料庫</h2><p>${esc(e.message)}</p><p class="sub">如果開啟了「私密瀏覽」,請改用一般模式。</p></div>`; return }
  applyTheme();
  if (Object.keys(S.data.statements).length) {
    const b = busy("計算中…");
    await recompute(); b.done();
  }
  render();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
