// 手機用 SVG 圖表: 三種風格 (水墨 / 科技 / 簡約)、觸控拖曳看數值、雙擊或按鈕全螢幕橫向查看。
// 顏色一律用 CSS 變數, 自動跟著深色/淺色模式。
let sid = 0;
const hidden = {};   // 每張圖被隱藏的系列 (跨重繪保留)
let STYLE = "ink";
export function setChartStyle(s) { STYLE = ["ink", "tech", "plain"].includes(s) ? s : "ink" }
let ROT = 0;         // 全螢幕時圖表被旋轉的角度 (0 / 90 / 180 / 270), 觸控座標要反推

export function niceTicks(min, max, n = 4) {
  if (max === min) { max += 1; min -= 1 }
  const step0 = (max - min) / (n - 1), mag = Math.pow(10, Math.floor(Math.log10(step0))), r = step0 / mag;
  const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, t = [];
  for (let v = lo; v <= hi + step / 2; v += step) t.push(+v.toFixed(10));
  return t;
}
function xTicks(dates, W, gap = 46) {
  const n = dates.length; if (!n) return [];
  const span = (Date.parse(dates[n - 1]) - Date.parse(dates[0])) / 864e5;
  if (span <= 100) {   // 一個月 / 三個月: 每週一個刻度, 標 月/日
    const wk = [], seen = new Set();
    dates.forEach((d, i) => { const w = Math.floor(Date.parse(d + "T00:00:00Z") / 864e5 / 7 + 0.43); if (!seen.has(w)) { seen.add(w); wk.push({ i, t: (+d.slice(5, 7)) + "/" + (+d.slice(8, 10)) }) } });
    const kk = Math.max(1, Math.ceil(wk.length * gap / W)); return wk.filter((_, j) => j % kk === 0);
  }
  if (n > 400 && span <= 1500) {   // 兩年以上: 每季一個刻度, 一月標年份
    const q = [];
    dates.forEach((d, i) => { const m = +d.slice(5, 7); if (m % 3 === 1 && (i === 0 || dates[i - 1].slice(0, 7) !== d.slice(0, 7))) q.push({ i, t: m === 1 ? d.slice(0, 4) : m + "月" }) });
    const kk = Math.max(1, Math.ceil(q.length * gap / W)); return q.filter((_, j) => j % kk === 0);
  }
  const out = [], long = dates.length > 400;
  dates.forEach((d, i) => {
    const k = long ? d.slice(0, 4) : d.slice(0, 7);
    if (i === 0 || k !== (long ? dates[i - 1].slice(0, 4) : dates[i - 1].slice(0, 7))) out.push({ i, t: long ? k : (+d.slice(5, 7)) + "月" });
  });
  const k = Math.max(1, Math.ceil(out.length * gap / W));
  return out.filter((_, j) => j % k === 0);
}

// ------------------------------------------------------------------ 全螢幕橫向
const EXPAND_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 15v5h-5M20 9V4h-5M4 15v5h5"/></svg>';
const FLIP_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/></svg>';
const CLOSE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/**
 * 全螢幕檢視。手機直拿時把圖表轉 90 度鋪滿螢幕 (即使 iPhone 開了「鎖定直向」也能橫著看);
 * 手機橫拿時直接鋪滿。「翻轉」鈕可以換另一個方向。draw(host, 高度) 負責把圖畫進 host。
 */
export function openFull({ title, draw, onClose }) {
  const ov = document.createElement("div"); ov.className = "fs"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true");
  ov.innerHTML = `<div class="fs-in"><div class="fs-bar"><b class="serif">${title}</b><span class="fs-hint">按住圖表左右拖曳看數值</span>
    <button type="button" class="fs-btn" data-flip aria-label="翻轉方向">${FLIP_ICON}</button><button type="button" class="fs-btn" data-x aria-label="關閉">${CLOSE_ICON}</button></div><div class="fs-body"></div></div>`;
  document.body.appendChild(ov);
  const inn = ov.firstElementChild, body = $1(".fs-body", ov);
  let flip = false, closed = false;
  const layout = () => {
    const W = window.innerWidth, H = window.innerHeight, portrait = H > W;
    inn.style.transformOrigin = "0 0";
    if (portrait) {
      ROT = flip ? 270 : 90; inn.style.width = H + "px"; inn.style.height = W + "px";
      inn.style.transform = flip ? `translateY(${H}px) rotate(-90deg)` : `translateX(${W}px) rotate(90deg)`;
    } else {
      ROT = flip ? 180 : 0; inn.style.width = W + "px"; inn.style.height = H + "px";
      inn.style.transformOrigin = "50% 50%"; inn.style.transform = flip ? "rotate(180deg)" : "none";
    }
    // 螢幕的安全邊距 (瀏海、Home 指示條) 旋轉後要對應到圖表自己的上下左右
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
    document.body.appendChild(probe); const cs = getComputedStyle(probe);
    const sc = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 }; probe.remove();
    const m = ROT === 90 ? { t: sc.r, r: sc.b, b: sc.l, l: sc.t } : ROT === 270 ? { t: sc.l, r: sc.t, b: sc.r, l: sc.b } : ROT === 180 ? { t: sc.b, r: sc.l, b: sc.t, l: sc.r } : sc;
    inn.style.padding = `${Math.max(8, m.t)}px ${Math.max(14, m.r)}px ${Math.max(8, m.b)}px ${Math.max(14, m.l)}px`;
    const innerW = (portrait ? H : W) - Math.max(14, m.l) - Math.max(14, m.r);
    inn.style.boxSizing = "border-box";
    const barH = $1(".fs-bar", ov).offsetHeight;
    const h = Math.max(140, (portrait ? W : H) - Math.max(8, m.t) - Math.max(8, m.b) - barH - 6);
    body.innerHTML = ""; draw(body, h);
    // 圖表上方的圖例列也佔高度: 超出 body 的部分 (會把底部的日期軸擠出畫面) 從圖的高度扣掉再畫一次
    const c = body.firstElementChild, over = c ? c.offsetHeight - body.clientHeight : 0;
    if (over > 0) { body.innerHTML = ""; draw(body, Math.max(120, h - over - 2)) }
  };
  const close = () => { if (closed) return; closed = true; ROT = 0; window.removeEventListener("resize", onResize); document.removeEventListener("keydown", onKey); ov.remove(); if (onClose) onClose() };
  let rt; const onResize = () => { clearTimeout(rt); rt = setTimeout(layout, 120) };
  const onKey = e => { if (e.key === "Escape") close() };
  window.addEventListener("resize", onResize); document.addEventListener("keydown", onKey);
  $1("[data-x]", ov).onclick = close;
  $1("[data-flip]", ov).onclick = () => { flip = !flip; layout() };
  layout();
  return close;
}
const $1 = (s, el) => el.querySelector(s);

/** 圖表上方一列: 圖例 + 放大鈕; 並加上雙擊放大 */
function head(wrap, holder, o, kind, redraw) {
  const h = document.createElement("div"); h.className = "chart-head";
  const hid = hidden[o.id] = hidden[o.id] || {};
  const leg = document.createElement("div"); leg.className = "legend";
  if (o.series.length >= 2) {
    for (const s of o.series) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lg" + (hid[s.key] ? " off" : "");
      b.innerHTML = `<i style="background:${s.color}"></i>${s.name}`;
      b.setAttribute("aria-pressed", hid[s.key] ? "false" : "true");
      b.onclick = () => { hid[s.key] = !hid[s.key]; redraw() };
      leg.appendChild(b);
    }
  } else leg.innerHTML = `<span class="chart-hint">${o.full ? "" : "雙擊圖表可橫向放大"}</span>`;
  h.appendChild(leg);
  const open = () => openFull({ title: o.title || "圖表", draw: (host, hh) => kind(host, { ...o, full: true, height: hh }), onClose: redraw });
  if (!o.full && o.fs !== false) {
    const b = document.createElement("button"); b.type = "button"; b.className = "expand"; b.setAttribute("aria-label", "全螢幕橫向查看"); b.innerHTML = EXPAND_ICON; b.onclick = open;
    h.appendChild(b);
    let last = 0, lx = 0, ly = 0;
    holder.addEventListener("touchend", ev => {
      const t = ev.changedTouches[0], now = Date.now();
      if (now - last < 330 && Math.hypot(t.clientX - lx, t.clientY - ly) < 40) { ev.preventDefault(); last = 0; open() } else { last = now; lx = t.clientX; ly = t.clientY }
    }, { passive: false });
    holder.addEventListener("dblclick", open);
  }
  wrap.insertBefore(h, wrap.firstChild);
  return hid;
}

/** 觸控座標 -> 圖表內的 x (SVG 單位); 全螢幕被旋轉時要反推 */
function localX(ev, holder, W) {
  const r = holder.getBoundingClientRect(), t = ev.touches ? ev.touches[0] : ev;
  let along, len;
  if (ROT === 90) { along = t.clientY - r.top; len = r.height }
  else if (ROT === 270) { along = r.bottom - t.clientY; len = r.height }
  else if (ROT === 180) { along = r.right - t.clientX; len = r.width }
  else { along = t.clientX - r.left; len = r.width }
  return { x: along * (W / len), sc: W / len };
}
function tipPlace(tip, wrap, px, W) {
  const tw = tip.offsetWidth, w = W;
  tip.style.left = Math.max(0, Math.min(w - tw, px - tw / 2)) + "px";
}

// ------------------------------------------------------------------ 風格素材
const smooth = (vals, k) => vals.map((_, i) => { let a = 0, c = 0; for (let j = Math.max(0, i - k); j <= Math.min(vals.length - 1, i + k); j++) if (vals[j] != null) { a += vals[j]; c++ } return c ? a / c : null });

function defsFor(id, W, H, ST = STYLE) {
  let s = `<linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--c-me)" stop-opacity="${ST === "ink" ? .36 : .24}"/><stop offset="1" style="stop-color:var(--c-me)" stop-opacity="0"/></linearGradient>
    <clipPath id="${id}c"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>`;
  if (ST === "ink") s += `<filter id="${id}k" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feTurbulence type="fractalNoise" baseFrequency="0.045 0.11" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter>
    <filter id="${id}b" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="3.2"/></filter>`;
  if (ST === "tech") s += `<filter id="${id}g" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <pattern id="${id}s" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 3.5H4" style="stroke:var(--c-me)" stroke-opacity=".13" stroke-width="1"/></pattern>`;
  if (ST === "msft") s = `<linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#418BD5" stop-opacity=".20"/><stop offset="1" stop-color="#418BD5" stop-opacity=".015"/></linearGradient>
    <clipPath id="${id}c"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>
    <filter id="${id}w" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur in="SourceAlpha" stdDeviation="2" result="b"/><feFlood flood-color="#F4F6F8" flood-opacity=".12" result="f"/><feComposite in="f" in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  if (ST === "voo") s = `<linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D8AD52" stop-opacity=".25"/><stop offset="1" stop-color="#D8AD52" stop-opacity="0"/></linearGradient>
    <clipPath id="${id}c"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>
    <filter id="${id}w" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="b"/><feFlood flood-color="#FFE0AE" flood-opacity=".16" result="f"/><feComposite in="f" in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  if (ST === "goog") s = `<linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8B7CF0" stop-opacity=".38"/><stop offset="1" stop-color="#A9B8F6" stop-opacity=".06"/></linearGradient>
    <linearGradient id="${id}l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3B78E7"/><stop offset=".62" stop-color="#5A86EE"/><stop offset="1" stop-color="#8B6CF6"/></linearGradient>
    <clipPath id="${id}c"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>`;
  if (ST === "nvda") s = `<linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#76B900" stop-opacity=".36"/><stop offset="1" stop-color="#76B900" stop-opacity=".04"/></linearGradient>
    <clipPath id="${id}c"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>`;
  return s;
}
function strokeMarkup(id, d, s, ST = STYLE) {
  const w = s.width || 1.8, col = s.color, dash = s.dash ? ` stroke-dasharray="${s.dash}"` : "", base = `fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  if (ST === "ink") {
    let o = "";
    if (!s.dash && w >= 2) o += `<path d="${d}" ${base} style="stroke:${col}" stroke-opacity=".18" stroke-width="${w * 3.4}" filter="url(#${id}b)"/>`;
    o += `<path d="${d}" ${base} style="stroke:${col}" stroke-width="${(w * (s.dash ? 1 : 1.2)).toFixed(2)}"${dash} filter="url(#${id}k)"/>`;
    if (!s.dash && w >= 2) o += `<path d="${d}" ${base} style="stroke:var(--card)" stroke-opacity=".4" stroke-width="${(w * .24).toFixed(2)}" stroke-dasharray="5 16" transform="translate(0,-.7)"/>`;   // 飛白
    return o;
  }
  if (ST === "tech") return `<path d="${d}" ${base} style="stroke:${col}" stroke-width="${w}"${dash}${s.dash ? "" : ` filter="url(#${id}g)"`}/>`;
  if (ST === "msft") return `<path d="${d}" class="msft-chart-line" fill="none" stroke="#F4F6F8" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round" filter="url(#${id}w)"/>`;
  if (ST === "goog") return `<path d="${d}" class="goog-chart-line" fill="none" stroke="url(#${id}l)" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (ST === "nvda") return `<path d="${d}" class="nvda-chart-line-edge" fill="none" stroke="#5E9400" stroke-opacity=".42" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" class="nvda-chart-line" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (ST === "voo") return `<path d="${d}" class="voo-chart-line" fill="none" stroke="#FFF1D6" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" filter="url(#${id}w)"/>`;
  return `<path d="${d}" ${base} style="stroke:${col}" stroke-width="${w}"${dash}/>`;
}
function endMark(x, y, color, ST = STYLE) {
  if (ST === "ink") return `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" rx="2.2" style="fill:var(--neg)"/><rect x="${x - 2}" y="${y - 2}" width="4" height="4" rx="1" style="fill:var(--card)" opacity=".85"/>`;
  if (ST === "msft") return `<circle cx="${x}" cy="${y}" r="10" fill="#75BDFF" fill-opacity=".14"/><circle cx="${x}" cy="${y}" r="4.6" fill="#F4F6F8" stroke="#0E1B2C" stroke-width="2.4"/>`;
  if (ST === "goog") return `<circle cx="${x}" cy="${y}" r="9" fill="#4A78E8" fill-opacity=".16"/><circle cx="${x}" cy="${y}" r="4.6" fill="#4A78E8" stroke="#FFFFFF" stroke-width="2"/>`;
  if (ST === "nvda") return `<circle cx="${x}" cy="${y}" r="10" fill="#76B900" fill-opacity=".18"/><circle cx="${x}" cy="${y}" r="4.6" fill="#76B900" stroke="#FFFFFF" stroke-width="2.4"/>`;
  if (ST === "voo") return `<circle cx="${x}" cy="${y}" r="10" fill="#F2CA76" fill-opacity=".12"/><circle cx="${x}" cy="${y}" r="4.6" fill="#0B0A08" stroke="#FFF1D6" stroke-width="2.4"/>`;
  if (ST === "tech") return `<circle cx="${x}" cy="${y}" r="7" style="fill:${color}" opacity=".18"/><circle cx="${x}" cy="${y}" r="3.2" style="fill:${color};stroke:var(--card)" stroke-width="1.4"/>`;
  return `<circle cx="${x}" cy="${y}" r="3" style="fill:${color};stroke:var(--card)" stroke-width="1.5"/>`;
}

// ------------------------------------------------------------------ 折線 / 堆疊面積圖
/**
 * o: { id, title, dates, series:[{key,name,color,vals,width,dash,area}], yFmt, tipFmt, base, refs, markers, notes, stack, height, full }
 */
export function lineChart(host, o) {
  host.innerHTML = "";
  const wrap = document.createElement("div"); const ST = (o.theme === "msft" || o.theme === "voo" || o.theme === "nvda" || o.theme === "goog") ? o.theme : STYLE, TH = (ST === "msft" || ST === "voo" || ST === "nvda" || ST === "goog") ? ST : null;
  wrap.className = "chart st-" + ST + (o.full ? " full" : ""); host.appendChild(wrap);
  const redraw = () => lineChart(host, o);
  const hid = hidden[o.id] = hidden[o.id] || {};
  const holder = document.createElement("div"); holder.className = "plot"; wrap.appendChild(holder);
  head(wrap, holder, o, lineChart, redraw);
  const W = Math.max(280, host.clientWidth || 340), H = o.height || 210;
  const m = { l: o.ml || (o.full ? 52 : 44), r: o.full ? 16 : 10, t: 10, b: 22 };
  const vis = o.series.filter(s => !hid[s.key]);
  const N = o.dates.length, X = i => m.l + (W - m.l - m.r) * (N <= 1 ? 0 : i / (N - 1));
  // 有金額標籤的標記 (例如入金點): 由左而右排, 標籤互相碰到就往上疊一層, 圖上方留出對應的空間
  const labeled = (o.markers || []).filter(k => k.label).sort((a, b) => a.i - b.i), LH = 17;
  { const placed = []; let top = -1;
    for (const k of labeled) {
      k.w = k.label.length * 6.6 + 12; k.cx = Math.min(W - m.r - k.w / 2, Math.max(m.l + k.w / 2, X(k.i)));
      let lv = 0; while (placed.some(p => p.lv === lv && Math.abs(p.cx - k.cx) < (p.w + k.w) / 2 + 3)) lv++;
      k.lv = lv; placed.push(k); top = Math.max(top, lv);
    }
    if (top >= 0) m.t = 8 + (top + 1) * LH; }
  let cum = null;
  if (o.stack) {
    cum = []; let run = new Array(N).fill(0);
    for (const s of vis) { const lo = run.slice(); run = run.map((v, i) => v + (s.vals[i] || 0)); cum.push({ s, lo, hi: run.slice() }) }
  }
  let vals = [];
  if (o.stack) vals = [0, ...(cum.length ? cum[cum.length - 1].hi : [0])];
  else vis.forEach(s => s.vals.forEach(v => v != null && vals.push(v)));
  (o.refs || []).forEach(r => vals.push(r.value));
  if (o.base != null) vals.push(o.base);
  if (!vals.length) vals = [0, 1];
  let mn = Math.min(...vals), mx = Math.max(...vals); const pad = (mx - mn) * .06; mn -= pad; mx += pad;
  if (o.stack) mn = 0;
  if (o.floor != null) mn = o.floor;   // 圖的底部固定 (例如現金水位從 0 開始, 不畫負的)
  const ticks = niceTicks(mn, mx, o.full ? 6 : 4), y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const Y = v => m.t + (H - m.t - m.b) * (1 - ((o.floor != null ? Math.max(v, y0) : v) - y0) / (y1 - y0));
  const id = "c" + (++sid), xt = xTicks(o.dates, W - m.l - m.r, o.full ? 70 : 46);
  let svg = `<svg class="st-${ST}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${o.title || "圖表"}"><defs>${defsFor(id, W, H, ST)}</defs>`;
  for (const t of ticks) svg += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}" class="gl${TH ? " " + TH + "-chart-grid" : ""}"/><text x="${m.l - 6}" y="${Y(t) + 3.5}" text-anchor="end">${o.yFmt(t)}</text>`;
  if (ST === "tech" || TH) for (const t of xt) svg += `<line x1="${X(t.i)}" x2="${X(t.i)}" y1="${m.t}" y2="${H - m.b}" class="gl v${TH ? " " + TH + "-chart-grid" : ""}"/>`;
  for (const t of xt) svg += `<text x="${X(t.i)}" y="${H - 5}" text-anchor="middle">${t.t}</text>`;
  if (o.base != null) svg += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(o.base)}" y2="${Y(o.base)}" class="axis"/>`;
  for (const r of o.refs || []) svg += TH
    ? `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(r.value)}" y2="${Y(r.value)}" class="${TH}-chart-average"/><text class="lab" x="${W - m.r - 2}" y="${Y(r.value) - 5}" text-anchor="end">${r.label}</text>`
    : `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(r.value)}" y2="${Y(r.value)}" style="stroke:${r.color || "var(--muted)"}" stroke-dasharray="4 4"/><text class="lab" x="${W - m.r - 2}" y="${Y(r.value) - 5}" text-anchor="end">${r.label}</text>`;
  if (o.stack) {
    for (const c of cum.slice().reverse()) {
      let d = "";
      for (let i = 0; i < N; i++) d += (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(c.hi[i]).toFixed(1);
      for (let i = N - 1; i >= 0; i--) d += "L" + X(i).toFixed(1) + " " + Y(c.lo[i]).toFixed(1);
      svg += `<path d="${d}Z" style="fill:${c.s.color};stroke:var(--card)" stroke-width="${ST === "plain" ? 1 : .8}" ${ST === "ink" ? `filter="url(#${id}k)"` : ""} fill-opacity="${ST === "ink" ? .86 : 1}"/>`;
    }
  } else {
    const yb = Y(o.base != null ? o.base : y0);
    for (const s of vis) {
      let d = "", pen = false;
      s.vals.forEach((v, i) => { if (v == null) { pen = false; return } d += (pen ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); pen = true });
      if (s.area && s.vals.length) {
        if (ST === "ink") {   // 遠山: 把自己的走勢抹平再往下疊兩層, 像水墨山水
          const ph = H - m.t - m.b;
          for (const [k, dy, op, col] of [[16, ph * .2, .2, "var(--m2)"], [8, ph * .1, .24, "var(--m3)"]]) {
            const sm = smooth(s.vals, Math.max(2, Math.round(N / k)));
            let dd = "", first = null, lastI = null;
            sm.forEach((v, i) => { if (v == null) return; if (first === null) first = i; lastI = i; dd += (dd ? "L" : "M") + X(i).toFixed(1) + " " + (Y(v) + dy).toFixed(1) });
            if (dd) svg += `<path d="${dd}L${X(lastI).toFixed(1)} ${H - m.b}L${X(first).toFixed(1)} ${H - m.b}Z" style="fill:${col}" opacity="${op}" clip-path="url(#${id}c)"/>`;
          }
        }
        const area = `${d}L${X(s.vals.length - 1).toFixed(1)} ${yb}L${X(0).toFixed(1)} ${yb}Z`;
        svg += `<path d="${area}" fill="url(#${id}a)"/>`;
        if (ST === "tech") svg += `<path d="${area}" fill="url(#${id}s)"/>`;
      }
    }
    for (const s of vis) {
      let d = "", pen = false;
      s.vals.forEach((v, i) => { if (v == null) { pen = false; return } d += (pen ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); pen = true });
      svg += strokeMarkup(id, d, s, ST);
    }
    for (const s of vis) {
      let li = s.vals.length - 1; while (li > 0 && s.vals[li] == null) li--;
      if (s.vals[li] != null) svg += endMark(X(li), Y(s.vals[li]), s.color, ST);
    }
  }
  if (TH && !o.stack) {
    const s0 = vis[0]; let li = s0 ? s0.vals.length - 1 : -1; while (li > 0 && s0.vals[li] == null) li--;
    if (s0 && s0.vals[li] != null) {
      const txt = (o.tipFmt || o.yFmt)(s0.vals[li]), pw = Math.max(52, txt.length * 7.4 + 18), ph = 22;
      const px = Math.max(m.l, Math.min(W - 4 - pw, X(li) - pw / 2)), py0 = Y(s0.vals[li]) - 16 - ph, py = py0 < 2 ? Y(s0.vals[li]) + 16 : py0;
      svg += `<rect class="${TH}-latest-pill" x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph}" rx="11"/><text class="${TH}-latest-text" x="${(px + pw / 2).toFixed(1)}" y="${(py + 15).toFixed(1)}" text-anchor="middle">${txt}</text>`;
    }
  }
  for (const k of labeled) {   // 入金 / 出金點: 圓點 + 細虛線 + 金額標籤
    const x = X(k.i), y = Y(k.v), col = k.type === "withdraw" ? "var(--neg)" : "var(--pos)", ty = 8 + k.lv * LH;
    svg += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${ty + 14}" y2="${y.toFixed(1)}" style="stroke:${col}" stroke-opacity=".55" stroke-dasharray="2 3"/>`
      + `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.4" style="fill:${col};stroke:var(--card)" stroke-width="1.6"/>`
      + `<rect x="${(k.cx - k.w / 2).toFixed(1)}" y="${ty}" width="${k.w.toFixed(1)}" height="14" rx="7" style="fill:var(--card);stroke:${col}" stroke-opacity=".7"/>`
      + `<text x="${k.cx.toFixed(1)}" y="${ty + 10.3}" text-anchor="middle" class="dep-label" style="fill:${col};font-size:10.5px;font-weight:700">${k.label}</text>`;
  }
  for (const k of (o.markers || []).filter(k => !k.label)) {
    const x = X(k.i), y = Y(k.v), up = k.type === "buy";
    svg += `<path d="${up ? `M${x} ${y + 3}l5 8h-10z` : `M${x} ${y - 3}l5 -8h-10z`}" style="fill:${up ? (ST === "nvda" ? "#76B900" : ST === "goog" ? "#34A853" : "var(--pos)") : (TH ? "var(--neg)" : "var(--accent)")};stroke:var(--card)" stroke-width="1.2"/>`;
  }
  svg += `<line class="xh" y1="${m.t}" y2="${H - m.b}" style="display:none"/><g class="dots"></g><rect class="hit" x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}" fill="transparent"/></svg>`;
  holder.innerHTML = svg;
  const tip = document.createElement("div"); tip.className = "tip"; wrap.appendChild(tip);
  const hit = holder.querySelector(".hit"), xh = holder.querySelector(".xh"), dots = holder.querySelector(".dots");
  let hideT;
  const show = ev => {
    clearTimeout(hideT);
    const { x: cx, sc } = localX(ev, holder, W);
    const i = Math.max(0, Math.min(N - 1, Math.round((cx - m.l) / (W - m.l - m.r) * (N - 1))));
    xh.setAttribute("x1", X(i)); xh.setAttribute("x2", X(i)); xh.style.display = "";
    const rows = []; let dh = "";
    if (o.stack) {
      cum.slice().reverse().forEach(c => rows.push({ n: c.s.name, v: c.s.vals[i] || 0, c: c.s.color }));
      rows.push({ n: "合計", v: cum.length ? cum[cum.length - 1].hi[i] : 0, c: null });
    } else {
      for (const s of vis) if (s.vals[i] != null) {
        rows.push({ n: s.name, v: s.vals[i], c: s.color });
        dh += ST === "goog" ? `<circle cx="${X(i)}" cy="${Y(s.vals[i])}" r="4.4" fill="#4A78E8" stroke="#FFFFFF" stroke-width="2.2"/>` : ST === "nvda" ? `<circle cx="${X(i)}" cy="${Y(s.vals[i])}" r="4.4" fill="#76B900" stroke="#FFFFFF" stroke-width="2.2"/>` : ST === "msft" ? `<circle cx="${X(i)}" cy="${Y(s.vals[i])}" r="4.4" fill="#F4F6F8" stroke="#0E1B2C" stroke-width="2.2"/>` : ST === "voo" ? `<circle cx="${X(i)}" cy="${Y(s.vals[i])}" r="4.4" fill="#FFF1D6" stroke="#0B0A08" stroke-width="2.2"/>` : ST === "tech" ? `<rect x="${X(i) - 4}" y="${Y(s.vals[i]) - 4}" width="8" height="8" style="fill:var(--card);stroke:${s.color}" stroke-width="2"/>` : `<circle cx="${X(i)}" cy="${Y(s.vals[i])}" r="4" style="fill:${s.color};stroke:var(--card)" stroke-width="2"/>`;
      }
      rows.sort((a, b) => b.v - a.v);
    }
    dots.innerHTML = dh;
    const note = o.notes && o.notes[i] ? `<p>${o.notes[i]}</p>` : "";
    tip.innerHTML = `<b>${o.dates[i]}</b>` + rows.map(r => `<div><span>${r.c ? `<i style="background:${r.c}"></i>` : ""}${r.n}</span><span>${(o.tipFmt || o.yFmt)(r.v)}</span></div>`).join("") + note;
    tip.style.display = "block";
    tipPlace(tip, wrap, X(i) / (W / holder.clientWidth || 1) , holder.clientWidth);
  };
  const clear = () => { tip.style.display = "none"; xh.style.display = "none"; dots.innerHTML = "" };
  hit.addEventListener("touchstart", show, { passive: true });
  hit.addEventListener("touchmove", show, { passive: true });
  hit.addEventListener("touchend", () => { hideT = setTimeout(clear, 1800) });
  hit.addEventListener("mousemove", show);
  hit.addEventListener("mouseleave", clear);
}

// ------------------------------------------------------------------ 長條圖
/** o: { id, title, cats, series:[{key,name,color,vals}], yFmt, tipFmt, height, catFmt, full } */
export function barChart(host, o) {
  host.innerHTML = "";
  const wrap = document.createElement("div"); wrap.className = "chart st-" + STYLE + (o.full ? " full" : ""); host.appendChild(wrap);
  const redraw = () => barChart(host, o);
  const hid = hidden[o.id] = hidden[o.id] || {};
  const holder = document.createElement("div"); holder.className = "plot"; wrap.appendChild(holder);
  head(wrap, holder, o, barChart, redraw);
  const vis = o.series.filter(s => !hid[s.key]);
  const W = Math.max(280, host.clientWidth || 340), H = o.height || 200, m = { l: o.full ? 48 : 40, r: 6, t: 8, b: 22 };
  const all = [0]; vis.forEach(s => s.vals.forEach(v => v != null && all.push(v)));
  const ticks = niceTicks(Math.min(...all), Math.max(...all), o.full ? 6 : 4), y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const Y = v => m.t + (H - m.t - m.b) * (1 - (v - y0) / (y1 - y0));
  const band = (W - m.l - m.r) / o.cats.length, bw = Math.max(2.5, Math.min(o.full ? 30 : 22, (band * .8) / Math.max(1, vis.length) - 1.5));
  const id = "b" + (++sid);
  let defs = `<filter id="${id}k" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feTurbulence type="fractalNoise" baseFrequency="0.06 0.12" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2" xChannelSelector="R" yChannelSelector="G"/></filter>
    <filter id="${id}g" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  vis.forEach((s, si) => { defs += `<linearGradient id="${id}${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${s.color}" stop-opacity="${STYLE === "tech" ? .95 : 1}"/><stop offset="1" style="stop-color:${s.color}" stop-opacity="${STYLE === "plain" ? 1 : .45}"/></linearGradient>` });
  let svg = `<svg class="st-${STYLE}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${o.title || "長條圖"}"><defs>${defs}</defs>`;
  for (const t of ticks) svg += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}" class="${t === 0 ? "axis" : "gl"}"/><text x="${m.l - 6}" y="${Y(t) + 3.5}" text-anchor="end">${o.yFmt(t)}</text>`;
  const skip = Math.ceil(o.cats.length * (o.full ? 44 : 34) / (W - m.l - m.r));
  const filt = STYLE === "ink" ? ` filter="url(#${id}k)"` : "";
  o.cats.forEach((c, ci) => {
    const cx = m.l + band * (ci + .5), tot = vis.length * (bw + 1.5) - 1.5;
    if (ci % skip === 0) svg += `<text x="${cx}" y="${H - 5}" text-anchor="middle">${o.catFmt ? o.catFmt(c) : c}</text>`;
    vis.forEach((s, si) => {
      const v = s.vals[ci]; if (v == null) return;
      const x = cx - tot / 2 + si * (bw + 1.5), ya = Y(Math.max(v, 0)), yb = Y(Math.min(v, 0)), hh = Math.max(1, yb - ya);
      const fill = v >= 0 ? `url(#${id}${si})` : s.color;
      svg += `<rect x="${x}" y="${ya}" width="${bw}" height="${hh}" rx="${STYLE === "tech" ? 1.5 : Math.min(5, bw / 2)}" style="fill:${fill}"${filt}${STYLE === "tech" && hh > 6 ? ` filter="url(#${id}g)"` : ""}/>`;
      if (STYLE === "tech") svg += `<rect x="${x}" y="${v >= 0 ? ya : yb - 1.6}" width="${bw}" height="1.6" style="fill:${s.color}"/>`;
    });
  });
  svg += `<rect class="hit" x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}" fill="transparent"/></svg>`;
  holder.innerHTML = svg;
  const tip = document.createElement("div"); tip.className = "tip"; wrap.appendChild(tip);
  const hit = holder.querySelector(".hit"); let hideT;
  const show = ev => {
    clearTimeout(hideT);
    const { x: cx, sc } = localX(ev, holder, W);
    const ci = Math.max(0, Math.min(o.cats.length - 1, Math.floor((cx - m.l) / band)));
    tip.innerHTML = `<b>${o.cats[ci]}</b>` + vis.map(s => `<div><span><i style="background:${s.color}"></i>${s.name}</span><span>${s.vals[ci] == null ? "—" : (o.tipFmt || o.yFmt)(s.vals[ci])}</span></div>`).join("");
    tip.style.display = "block"; tipPlace(tip, wrap, (m.l + band * (ci + .5)) / (W / holder.clientWidth || 1), holder.clientWidth);
  };
  hit.addEventListener("touchstart", show, { passive: true });
  hit.addEventListener("touchmove", show, { passive: true });
  hit.addEventListener("touchend", () => { hideT = setTimeout(() => tip.style.display = "none", 1800) });
  hit.addEventListener("mousemove", show);
  hit.addEventListener("mouseleave", () => tip.style.display = "none");
}

// ------------------------------------------------------------------ 甜甜圈 (資產配置)
/** 可點選的圓盤 (首頁持倉比例): 畫風跟著圖表風格 (水墨 / 科技 / 簡約), 色塊上寫代號與百分比。
 *  items: [{key,name,value,color}]; sel: 被選的 key (突出, 其他變淡) */
export function donutPick(items, { sel = null, top = "", bottom = "" } = {}) {
  items = items.filter(i => i.value > 0);
  // 畫布比圓盤寬: 左右各留一欄給「放不進色塊」的小比例標籤, 標籤用引線連回色塊, 且一定在畫布之內
  const W = 360, H = 340, c = W / 2, cy = 172, R = 112, thick = STYLE === "tech" ? 32 : 44, r = R - thick, mid = (R + r) / 2, id = "dp" + (++sid);
  const P = (a, rad, dx = 0, dy = 0) => [(c + dx + rad * Math.cos(a)), (cy + dy + rad * Math.sin(a))];
  const Q = (a, rad, dx, dy) => P(a, rad, dx, dy).map(v => v.toFixed(2)).join(" ");
  const lum = col => { const t = document.createElement("span"); t.style.color = col; document.body.appendChild(t); const m = getComputedStyle(t).color.match(/[\d.]+/g) || [0, 0, 0]; t.remove(); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255 };
  const tw = str => [...str].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 14 : 9.6), 0);   // 標籤文字寬度估計
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="allocsvg st-${STYLE}" role="img" aria-label="持倉比例"><defs>
    <filter id="${id}k" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="5" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3" xChannelSelector="R" yChannelSelector="G"/></filter>
    <filter id="${id}g" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  if (STYLE === "ink") svg += `<circle cx="${c}" cy="${cy}" r="${R + 6}" fill="none" style="stroke:var(--line2)" stroke-width=".9" stroke-dasharray="1.2 6" stroke-linecap="round"/>`;
  if (STYLE === "tech") for (let k = 0; k < 72; k++) { const a = k / 72 * 2 * Math.PI, l = k % 6 ? 3 : 0; svg += `<line x1="${(c + (R + 7) * Math.cos(a)).toFixed(1)}" y1="${(cy + (R + 7) * Math.sin(a)).toFixed(1)}" x2="${(c + (R + l) * Math.cos(a)).toFixed(1)}" y2="${(cy + (R + l) * Math.sin(a)).toFixed(1)}" style="stroke:var(--line2)" stroke-width="1"/>` }
  const fx = STYLE === "ink" ? ` filter="url(#${id}k)"` : STYLE === "tech" ? ` filter="url(#${id}g)"` : "";
  const gap = items.length > 1 ? (STYLE === "tech" ? .05 : .028) : 0;
  let a0 = -Math.PI / 2, paths = "", lab = "";
  const outs = [];   // 放不進色塊的標籤, 之後統一排版
  for (const it of items) {
    const f = it.value / tot(items), a1 = a0 + f * 2 * Math.PI, am = (a0 + a1) / 2, big = f > .5 ? 1 : 0, on = sel === it.key;
    const dx = on ? 8 * Math.cos(am) : 0, dy = on ? 8 * Math.sin(am) : 0, rr = on ? R + 5 : R, rin = on ? r - 2 : r;
    const d = items.length === 1
      ? `M${Q(0, rr, 0, 0)}A${rr} ${rr} 0 1 1 ${Q(Math.PI, rr, 0, 0)}A${rr} ${rr} 0 1 1 ${Q(0, rr, 0, 0)}ZM${Q(0, rin, 0, 0)}A${rin} ${rin} 0 1 0 ${Q(Math.PI, rin, 0, 0)}A${rin} ${rin} 0 1 0 ${Q(0, rin, 0, 0)}Z`
      : `M${Q(a0 + gap, rr, dx, dy)}A${rr} ${rr} 0 ${big} 1 ${Q(a1 - gap, rr, dx, dy)}L${Q(a1 - gap, rin, dx, dy)}A${rin} ${rin} 0 ${big} 0 ${Q(a0 + gap, rin, dx, dy)}Z`;
    const dim = sel && !on;
    paths += `<path d="${d}" fill-rule="evenodd" data-k="${it.key}" class="seg-p${dim ? " dim" : ""}${on ? " on" : ""}" style="fill:${it.color}"${STYLE === "ink" ? ' fill-opacity=".92"' : ""}${fx} tabindex="0" role="button" aria-label="${it.name} ${(f * 100).toFixed(1)}%"/>`;
    const pc = (f * 100).toFixed(f < .1 ? 1 : 0) + "%", need = Math.max(tw(it.name) * 1.05, pc.length * 7.2) + 8;
    const chord = 2 * mid * Math.sin(Math.min(f * Math.PI, Math.PI / 2));
    if (f >= .06 && chord >= need) {   // 放得進色塊: 直接寫在色塊中間 (依底色深淺換字色)
      const dark = lum(it.color) > .62, [x, y] = P(am, mid, dx, dy).map(v => +v.toFixed(2));
      lab += `<text class="alab${dim ? " dim" : ""}${dark ? " ondark" : ""}" x="${x}" y="${(y - 1).toFixed(2)}" text-anchor="middle"><tspan class="alt" x="${x}">${it.name}</tspan><tspan x="${x}" dy="13" class="alp">${pc}</tspan></text>`;
    } else outs.push({ it, pc, am, dx, dy, dim, side: Math.cos(am) >= 0 ? 1 : -1 });
    a0 = a1;
  }
  // 放不進去的標籤: 左右兩欄、由上而下排開 (不重疊、不超出畫布), 用細引線連到各自的色塊
  const LH = 28, YMIN = 18, YMAX = H - 18;
  for (const side of [1, -1]) {
    const col = outs.filter(o => o.side === side).sort((x, y) => P(x.am, R + 10)[1] - P(y.am, R + 10)[1]);
    col.forEach(o => { o.y = Math.min(YMAX, Math.max(YMIN, P(o.am, R + 14, o.dx, o.dy)[1])) });
    for (let i = 1; i < col.length; i++) col[i].y = Math.max(col[i].y, col[i - 1].y + LH);
    for (let i = col.length - 1; i >= 0; i--) { const lim = i === col.length - 1 ? YMAX : col[i + 1].y - LH; if (col[i].y > lim) col[i].y = lim }
    for (let i = 0; i < col.length; i++) if (col[i].y < YMIN) col[i].y = YMIN + i * LH;   // 極端情況: 全部貼上緣依序排
    for (const o of col) {
      const [x0, y0] = P(o.am, R + 3, o.dx, o.dy), xe = c + side * (R + 14), tx = xe + side * 4;
      lab += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${xe.toFixed(1)} ${o.y.toFixed(1)}" class="aleader${o.dim ? " dim" : ""}" fill="none"/>`
        + `<text class="alab out${o.dim ? " dim" : ""}" x="${tx.toFixed(1)}" y="${(o.y - 2).toFixed(1)}" text-anchor="${side > 0 ? "start" : "end"}"><tspan class="alt" x="${tx.toFixed(1)}">${o.it.name}</tspan><tspan x="${tx.toFixed(1)}" dy="12" class="alp">${o.pc}</tspan></text>`;
    }
  }
  svg += paths + lab + `<text x="${c}" y="${cy - 4}" text-anchor="middle" class="dc1">${top}</text><text x="${c}" y="${cy + 20}" text-anchor="middle" class="dc2">${bottom}</text></svg>`;
  return svg;
}
const tot = items => items.reduce((a, b) => a + b.value, 0) || 1;

export function donut(items, centerTop, centerBottom, size = 168) {
  items = items.filter(i => i.value > 0);
  const tot = items.reduce((a, b) => a + b.value, 0) || 1, c = size / 2, R = c - 5, thick = STYLE === "tech" ? 13 : 24, r = R - thick, id = "d" + (++sid);
  const p = (ang, rad) => `${(c + rad * Math.cos(ang)).toFixed(2)} ${(c + rad * Math.sin(ang)).toFixed(2)}`;
  let svg = `<svg class="st-${STYLE}" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="資產配置"><defs>
    <filter id="${id}k" filterUnits="userSpaceOnUse" x="0" y="0" width="${size}" height="${size}"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="5" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.4" xChannelSelector="R" yChannelSelector="G"/></filter>
    <filter id="${id}g" filterUnits="userSpaceOnUse" x="0" y="0" width="${size}" height="${size}"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  if (STYLE === "ink") svg += `<circle cx="${c}" cy="${c}" r="${R + 2}" fill="none" style="stroke:var(--line2)" stroke-width=".8" stroke-dasharray="1 5" stroke-linecap="round"/>`;
  if (STYLE === "tech") { for (let k = 0; k < 60; k++) { const a = k / 60 * 2 * Math.PI; svg += `<line x1="${(c + (R + 3) * Math.cos(a)).toFixed(1)}" y1="${(c + (R + 3) * Math.sin(a)).toFixed(1)}" x2="${(c + (R + (k % 5 ? 0 : 3)) * Math.cos(a)).toFixed(1)}" y2="${(c + (R + (k % 5 ? 0 : 3)) * Math.sin(a)).toFixed(1)}" style="stroke:var(--line2)" stroke-width="1"/>` } }
  let a = -Math.PI / 2;
  const gap = STYLE === "tech" ? .05 : .03;
  for (const it of items) {
    const f = it.value / tot, a2 = a + f * 2 * Math.PI - (items.length > 1 ? gap : 0), big = f > .5 ? 1 : 0;
    const fx = STYLE === "ink" ? ` filter="url(#${id}k)"` : STYLE === "tech" ? ` filter="url(#${id}g)"` : "";
    svg += items.length === 1
      ? `<circle cx="${c}" cy="${c}" r="${(R + r) / 2}" fill="none" stroke-width="${R - r}" style="stroke:${it.color}"${fx}/>`
      : `<path d="M${p(a, R)}A${R} ${R} 0 ${big} 1 ${p(a2, R)}L${p(a2, r)}A${r} ${r} 0 ${big} 0 ${p(a, r)}Z" style="fill:${it.color}"${STYLE === "ink" ? ' fill-opacity=".92"' : ""}${fx}/>`;
    a += f * 2 * Math.PI;
  }
  svg += `<text x="${c}" y="${c - 3}" text-anchor="middle" class="dc1">${centerTop}</text><text x="${c}" y="${c + 16}" text-anchor="middle" class="dc2">${centerBottom}</text></svg>`;
  return svg;
}

/** 迷你走勢線 */
export function spark(arr, color, w = 120, h = 40) {
  const n = arr.length; if (n < 2) return "";
  const step = Math.max(1, Math.floor(n / 80)), pts = [];
  for (let i = 0; i < n; i += step) pts.push(arr[i]);
  if ((n - 1) % step) pts.push(arr[n - 1]);
  const mn = Math.min(...pts), mx = Math.max(...pts), rg = mx - mn || 1, id = "sp" + (++sid);
  const X = i => 2 + (w - 4) * i / (pts.length - 1), Y = v => h - 3 - (h - 6) * (v - mn) / rg;
  let d = ""; pts.forEach((v, i) => d += (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1));
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${color}" stop-opacity=".3"/><stop offset="1" style="stop-color:${color}" stop-opacity="0"/></linearGradient></defs><path d="${d}L${X(pts.length - 1).toFixed(1)} ${h}L2 ${h}Z" fill="url(#${id})"/><path d="${d}" fill="none" style="stroke:${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
