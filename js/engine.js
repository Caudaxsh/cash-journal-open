// 計算引擎 (由電腦版 update.py 的 main 逐段移植)。
// 輸入: 月報帳本 + 手動紀錄 + 每日股價; 輸出: 與電腦版 data.js 相同結構的 PF_DATA。
// 純函式, 不碰網路與儲存, 方便和 Python 版逐項比對。
import { reconcile } from "./manual.js";

export const BENCH = { VOO: "標普500 (VOO)", "BRK-B": "柏克夏 (BRK-B)", QQQ: "納斯達克100 (QQQ)", "0050.TW": "台灣50 (0050)" };
export const TWD_BENCH = new Set(["0050.TW"]);
export const FX = "TWD=X";
export const LOOKBACK_DAYS = 150;

const DAY = 864e5;
const pd = s => Date.parse(s + "T00:00:00Z");                    // 日期字串 -> 毫秒 (UTC)
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const days = (a, b) => Math.round((pd(b) - pd(a)) / DAY);        // b - a 天數
const addDays = (s, n) => iso(pd(s) + n * DAY);
const sum = a => a.reduce((x, y) => x + y, 0);
function bisectLeft(arr, x) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m } return lo }
const r4 = v => Math.round(v * 1e4) / 1e4;

// ------------------------------------------------------------------ 工具 (與 Python 相同演算法)
export function xirr(flows) {
  flows = flows.filter(([, a]) => Math.abs(a) > 1e-9);
  if (flows.length < 2 || !(flows.some(([, a]) => a < 0) && flows.some(([, a]) => a > 0))) return null;
  const d0 = flows[0][0];
  const f = r => sum(flows.map(([d, a]) => a / Math.pow(1 + r, days(d0, d) / 365.0)));
  let lo = -0.95, hi = 20.0;
  if (f(lo) * f(hi) > 0) return null;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid }
  return (lo + hi) / 2;
}
function volOf(rets) {
  const n = rets.length; if (n < 20) return null;
  const mu = sum(rets) / n;
  return Math.sqrt(sum(rets.map(x => (x - mu) ** 2)) / (n - 1)) * Math.sqrt(252);
}
function betaCorr(x, y) {
  const n = x.length; if (n < 20) return [null, null];
  const mx = sum(x) / n, my = sum(y) / n;
  let cov = 0, vx = 0, vy = 0;
  for (let i = 0; i < n; i++) { cov += (x[i] - mx) * (y[i] - my); vx += (x[i] - mx) ** 2; vy += (y[i] - my) ** 2 }
  cov /= n - 1; vx /= n - 1; vy /= n - 1;
  if (vx <= 0 || vy <= 0) return [null, null];
  return [cov / vy, cov / Math.sqrt(vx * vy)];
}
function maxDD(series) {
  let peak = -1e18, dd = 0; const out = [];
  for (const v of series) { peak = Math.max(peak, v); const d = peak > 0 ? v / peak - 1 : 0; out.push(d); dd = Math.min(dd, d) }
  return [dd, out];
}

// ------------------------------------------------------------------ 事件
/** 月報帳本 -> 事件列 (含名稱對照代號) */
export function buildEvents(statements, warnings) {
  const stmts = Object.values(statements).sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
  const name2sym = new Map();
  for (const s of stmts) for (const h of s.holdings) name2sym.set(h.name, h.sym);
  const symOf = name => {
    if (name2sym.has(name)) return name2sym.get(name);
    for (const [k, v] of name2sym) if (name.startsWith(k) || k.startsWith(name)) return v;
    warnings.push(`無法辨識股票名稱: ${name}`); return name;
  };
  const ev = [];
  for (const s of stmts) {
    const base = { stmt: s.end, stmt_start: s.start };
    for (const t of s.trades) ev.push({ date: t.date, type: t.side, sym: symOf(t.name), qty: t.qty, price: t.price, cash: t.side === "buy" ? -t.amount : t.amount, ...base });
    for (const d of s.divs) ev.push({ date: d.date, type: "div", sym: symOf(d.name), gross: d.gross, wh: d.wh, cash: d.gross - d.wh, ...base });
    for (const i of s.ints) ev.push({ date: i.date, type: "int", sym: null, gross: i.amount, wh: i.wh, cash: i.amount - i.wh, ...base });
    for (const f of s.funds) ev.push({ date: f.date, type: f.amount >= 0 ? "wire" : "withdraw", sym: null, cash: f.amount, desc: f.desc, ...base });
  }
  stableSortByDate(ev);
  return { stmts, ev, name2sym };
}
function stableSortByDate(ev) { ev.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0) }

/** 計算前先知道要抓哪些股價、從哪天開始 */
export function priceNeeds(statements, book, today) {
  const w = [];
  if (!Object.keys(statements).length) return null;
  const { stmts, ev } = buildEvents(statements, w);
  const { add } = reconcile(ev.map(e => ({ ...e })), stmts[stmts.length - 1].end, book, today);
  const all = ev.concat(add);
  const wires = all.filter(e => e.type === "wire").map(e => e.date).sort();
  if (!wires.length) return null;
  const syms = [...new Set(all.filter(e => e.type === "buy").map(e => e.sym))];
  const need = addDays(wires[0], -LOOKBACK_DAYS), chartFrom = addDays(today, -(3 * 366 + 20));   // 個股圖表最長看 3 年
  return { symbols: [...new Set([...syms, ...Object.keys(BENCH), FX])].sort(), from: chartFrom < need ? chartFrom : need, need };
}

// ------------------------------------------------------------------ 主計算
/**
 * @param {object} p
 *   statements: { "start|end": 月報結構 }
 *   book:       { entries: 手動紀錄[], acked: [] }
 *   prices:     { 代號: { d:[], c:[], a:[], s:[{d,r}] } }
 *   today:      "YYYY-MM-DD"
 *   generated:  顯示用的產生時間字串
 *   priceWarnings: 抓股價時的警告 (例如使用快取)
 */
export function compute({ statements, book, prices, today, generated, priceWarnings = [] }) {
  const warnings = [];
  const { stmts, ev, name2sym } = buildEvents(statements, warnings);
  if (!stmts.length) throw new Error("還沒有任何月報");
  for (let k = 0; k + 1 < stmts.length; k++) {
    const a = stmts[k], b = stmts[k + 1];
    if (days(a.end, b.start) !== 1) warnings.push(`月報不連續: ${a.end} 之後直到 ${b.start} 缺少月報, 這段期間的交易可能漏掉`);
  }
  for (const s of stmts) for (const w of s.warn || []) warnings.push(`${s.file}: ${w}`);

  // ---- 手動紀錄與月報對帳
  const lastStmtEnd = stmts[stmts.length - 1].end;
  const { add: manEv, rep: manRep } = reconcile(ev, lastStmtEnd, book, today);
  ev.push(...manEv); stableSortByDate(ev);
  if (manRep.conflicts.length) warnings.push(`有 ${manRep.conflicts.length} 筆手動紀錄和月報不一致, 請到「記錄」選擇哪個正確`);
  for (const bad of manRep.invalid || []) warnings.push(`手動紀錄 ${bad.id} 格式錯誤已略過: ${bad.error}`);

  const firstWire = ev.find(e => e.type === "wire");
  if (!firstWire) throw new Error("帳本裡找不到入金紀錄");
  const firstDate = firstWire.date;
  const firstOf = x => ev.filter(e => e.sym === x).map(e => e.date).sort()[0];
  const syms = [...new Set(ev.filter(e => e.type === "buy").map(e => e.sym))]
    .sort((a, b) => firstOf(a) < firstOf(b) ? -1 : firstOf(a) > firstOf(b) ? 1 : (a < b ? -1 : 1));

  const px = {};
  for (const sy of new Set([...syms, ...Object.keys(BENCH), FX])) {
    if (!prices[sy] || !prices[sy].d || !prices[sy].d.length) throw new Error(`缺少 ${sy} 的股價`);
    px[sy] = { s: [], ...prices[sy] };
  }
  warnings.push(...priceWarnings);

  const splitFactor = (sym, dFrom, dTo) => {
    let f = 1.0;
    for (const sp of (px[sym] && px[sym].s) || []) if (sp.d > dFrom && (dTo == null || sp.d <= dTo)) f *= sp.r;
    return f;
  };

  // ---- 對帳 (以月報原始數字, 含分割)
  const recon = [];
  for (const s of stmts) {
    const eff = sum(ev.filter(e => e.stmt === s.end).map(e => (e.orig || e).cash));
    const row = { file: s.file, start: s.start, end: s.end, ok: true, notes: [], close_total: s.close_total ?? null, close_cash: s.close_cash ?? null };
    if (s.open_cash != null) {
      const diff = Math.round((s.open_cash + eff - s.close_cash) * 100) / 100;
      row.cash_diff = diff;
      if (Math.abs(diff) > 0.05) { row.ok = false; row.notes.push(`現金差 ${diff >= 0 ? "+" : ""}${diff.toFixed(2)}`) }
    }
    const run = {};
    for (const e of ev) {
      const o = e.orig || e;
      if ((e.type === "buy" || e.type === "sell") && e.stmt !== "manual" && o.date <= s.end) {
        const q = o.qty * splitFactor(e.sym, o.date, s.end);
        run[e.sym] = (run[e.sym] || 0) + (e.type === "buy" ? q : -q);
      }
    }
    const stmtSh = {}; for (const h of s.holdings) stmtSh[h.sym] = h.qty;
    const keys = new Set([...Object.keys(stmtSh), ...Object.keys(run).filter(k => Math.abs(run[k]) > 1e-6)]);
    for (const sy of [...keys].sort()) {
      if (Math.abs((stmtSh[sy] || 0) - (run[sy] || 0)) > 1e-4) { row.ok = false; row.notes.push(`${sy} 股數不符 帳本${+(run[sy] || 0).toFixed(6)} / 月報${+(stmtSh[sy] || 0).toFixed(6)}`) }
    }
    recon.push(row);
  }
  for (const r of recon) if (!r.ok) warnings.push(`對帳異常 ${r.file}: ${r.notes.join("; ")}`);

  // ---- 歷史交易調整到今天的股數基準 (處理分割)
  for (const e of ev) if (e.type === "buy" || e.type === "sell") {
    const f = splitFactor(e.sym, e.date);
    if (f !== 1.0) { e.qty *= f; e.price /= f }
  }

  // ---- 日曆與價格序列
  const dates = px.VOO.d.filter(d => d >= firstDate);
  const n = dates.length;
  const dayIdx = d => Math.min(bisectLeft(dates, d), n - 1);
  const series = (sym, key) => {
    const m = new Map(px[sym].d.map((d, i) => [d, px[sym][key][i]]));
    const prior = px[sym].d.filter(d => d < dates[0]);
    let lastV = prior.length ? m.get(prior[prior.length - 1]) : null;
    return dates.map(d => { if (m.has(d)) lastV = m.get(d); return lastV });
  };
  const close = {}, adjd = {};
  for (const sy of syms) { close[sy] = series(sy, "c"); adjd[sy] = series(sy, "a") }
  const fx = series(FX, "c");
  const benchAdj = {};
  for (const b of Object.keys(BENCH)) {
    const a = series(b, "a");
    benchAdj[b] = TWD_BENCH.has(b) ? a.map((v, i) => v / fx[i]) : a;
  }

  const sh = {}; for (const sy of syms) sh[sy] = new Array(n).fill(0);
  const cash = new Array(n).fill(0), flow = new Array(n).fill(0), divd = new Array(n).fill(0);
  const byday = new Map();
  for (const e of ev) { const i = dayIdx(e.date); if (!byday.has(i)) byday.set(i, []); byday.get(i).push(e) }
  const curSh = {}; for (const sy of syms) curSh[sy] = 0;
  let curCash = 0; const cashLedger = [];
  for (let i = 0; i < n; i++) {
    for (const e of byday.get(i) || []) {
      const before = curCash;
      curCash += e.cash;
      cashLedger.push({ date: e.date, type: e.type, sym: e.sym || null, qty: e.qty ?? null, delta: e.cash, before, after: curCash, src: e.src || "stmt" });
      if (e.type === "buy") curSh[e.sym] += e.qty;
      else if (e.type === "sell") curSh[e.sym] -= e.qty;
      else if (e.type === "wire" || e.type === "withdraw") flow[i] += e.cash;
      else if (e.type === "div") divd[i] += e.cash;
    }
    cash[i] = curCash;
    for (const sy of syms) sh[sy][i] = curSh[sy];
  }
  if (manEv.length && Math.min(...cash) < -1) warnings.push(`加入手動紀錄後現金最低變成 $${Math.min(...cash).toFixed(2)}, 可能漏記了入金`);
  const mv = {}; for (const sy of syms) mv[sy] = sh[sy].map((q, i) => q * (close[sy][i] || 0));
  const value = cash.map((c, i) => c + sum(syms.map(sy => mv[sy][i])));
  const invested = []; let c = 0; for (let i = 0; i < n; i++) { c += flow[i]; invested.push(c) }
  const investedTwd = []; c = 0; for (let i = 0; i < n; i++) { c += flow[i] * fx[i]; investedTwd.push(c) }

  const twr = [100.0], rets = [0.0];
  for (let i = 1; i < n; i++) { const r = value[i - 1] > 0 ? (value[i] - flow[i]) / value[i - 1] - 1 : 0.0; rets.push(r); twr.push(twr[twr.length - 1] * (1 + r)) }
  const eq = [100.0], eqRets = [0.0];
  for (let i = 1; i < n; i++) {
    const den = sum(syms.map(sy => sh[sy][i - 1] * (close[sy][i - 1] || 0)));
    const num = sum(syms.map(sy => sh[sy][i - 1] * ((close[sy][i] || 0) - (close[sy][i - 1] || 0)))) + divd[i];
    const r = den > 0 ? num / den : 0.0; eqRets.push(r); eq.push(eq[eq.length - 1] * (1 + r));
  }
  const bidx = {}, bret = {}, mirror = {};
  for (const b of Object.keys(BENCH)) {
    const a = benchAdj[b];
    bidx[b] = a.map(v => 100.0 * v / a[0]);
    bret[b] = [0.0, ...a.slice(1).map((v, i) => v / a[i] - 1)];
    let units = 0; mirror[b] = a.map((v, i) => { units += flow[i] / v; return units * v });
  }

  const lastD = dates[n - 1];
  const pack = (name, retS, idxS, endValue, flowsX) => {
    const [dd, ddser] = maxDD(idxS);
    const [bt, cr] = betaCorr(retS.slice(1), bret.VOO.slice(1));
    return { name, twr: idxS[idxS.length - 1] / 100 - 1, vol: volOf(retS.slice(1)), mdd: dd, beta: bt, corr: cr, end_value: endValue, xirr: xirr(flowsX), dd: ddser };
  };
  const cf = []; for (let i = 0; i < n; i++) if (Math.abs(flow[i]) > 1e-9) cf.push([dates[i], -flow[i]]);
  const metrics = { me: pack("我的帳戶", rets, twr, value[n - 1], [...cf, [lastD, value[n - 1]]]), equity: pack("股票部位(不含現金)", eqRets, eq, null, []) };
  for (const b of Object.keys(BENCH)) metrics[b] = pack(BENCH[b], bret[b], bidx[b], mirror[b][n - 1], [...cf, [lastD, mirror[b][n - 1]]]);
  const ddSeries = {}; for (const k of Object.keys(metrics)) { ddSeries[k] = metrics[k].dd; delete metrics[k].dd }
  const spanDays = days(firstDate, lastD);

  // ---- 個股
  const holdings = [];
  for (const sy of syms) {
    const sev = ev.filter(e => e.sym === sy);
    let shares = 0, cost = 0, realized = 0; const lots = [];
    let divsNet = 0, whTot = 0, divGross = 0; const flowsSym = [];
    const munits = {}; for (const b of Object.keys(BENCH)) munits[b] = 0;
    const last = close[sy][n - 1];
    for (const e of sev) {
      const di = dayIdx(e.date);
      const mir = sign => { for (const b of Object.keys(BENCH)) munits[b] += sign * Math.abs(e.cash) / benchAdj[b][di] };
      if (e.type === "buy") {
        shares += e.qty; cost += -e.cash;
        lots.push({ date: e.date, qty: e.qty, price: e.price, cost: -e.cash, src: e.src || "stmt", now: last, pl: e.qty * last + e.cash, pl_pct: (e.qty * last) / -e.cash - 1 });
        mir(+1); flowsSym.push([e.date, e.cash]);
      } else if (e.type === "sell") {
        const avg = shares ? cost / shares : 0;
        realized += e.cash - avg * e.qty; cost -= avg * e.qty; shares -= e.qty;
        mir(-1); flowsSym.push([e.date, e.cash]);
      } else if (e.type === "div") {
        divsNet += e.cash; whTot += e.wh; divGross += e.gross;
        mir(-1); flowsSym.push([e.date, e.cash]);
      }
    }
    const mvv = shares * last;
    const firstBuy = sev.filter(e => e.type === "buy").map(e => e.date).sort()[0];
    const holdDays = days(firstBuy, lastD);
    const x = (holdDays >= 120 && shares > 1e-9) ? xirr([...flowsSym, [lastD, mvv]]) : null;
    let name = sy; for (const [k, v] of name2sym) if (v === sy) { name = k; break }
    const fb = dayIdx(firstBuy);
    const vs = {}; for (const b of Object.keys(BENCH)) vs[b] = mvv - munits[b] * benchAdj[b][n - 1];
    holdings.push({
      sym: sy, name, shares, avg_cost: shares > 1e-9 ? cost / shares : null, cost, price: last, mv: mvv, unreal: mvv - cost,
      unreal_pct: cost > 1e-9 ? mvv / cost - 1 : null, realized, div_gross: divGross, div_net: divsNet, wh: whTot,
      total_pl: mvv - cost + realized + divsNet, vs, xirr: x, first_buy: firstBuy, hold_days: holdDays, lots, active: shares > 1e-9,
      events: sev.filter(e => e.type === "buy" || e.type === "sell").map(e => ({ date: e.date, type: e.type, qty: e.qty ?? null, price: e.price ?? null, cash: e.cash, src: e.src || "stmt" })),
      px: close[sy].map((v, i) => (v && i >= fb) ? r4(v) : null)
    });
  }

  // ---- 買賣復盤
  const trades = [];
  for (const e of ev) {
    if (e.type !== "buy" && e.type !== "sell") continue;
    const sy = e.sym, di = dayIdx(e.date), a = adjd[sy];
    const ret = a[di] ? a[n - 1] / a[di] - 1 : null;
    const rec = { date: e.date, sym: sy, side: e.type, qty: e.qty, price: e.price, amount: Math.abs(e.cash), now: close[sy][n - 1], ret, b: {}, fwd: {}, src: e.src || "stmt" };
    for (const b of Object.keys(BENCH)) rec.b[b] = benchAdj[b][n - 1] / benchAdj[b][di] - 1;
    for (const h of [30, 90, 180]) {
      const t = addDays(e.date, h);
      if (t <= lastD) { const j = dayIdx(t); rec.fwd[String(h)] = { sym: a[j] / a[di] - 1, VOO: benchAdj.VOO[j] / benchAdj.VOO[di] - 1 } }
    }
    const ds = px[sy].d, k = bisectLeft(ds, e.date);
    const win = px[sy].c.slice(Math.max(0, k - 60), k);
    const mn = Math.min(...win), mx = Math.max(...win);
    rec.rank60 = (win.length >= 20 && mx > mn) ? (e.price - mn) / (mx - mn) : null;
    trades.push(rec);
  }

  // ---- 月度 / 年度
  const arrs = { me: twr, ...bidx };
  const mkChg = (i0, i1, baseZero) => { const o = {}; for (const [k, arr] of Object.entries(arrs)) o[k] = arr[i1] / (baseZero ? 100.0 : arr[i0]) - 1; return o };
  const group = len => { const m = new Map(); dates.forEach((d, i) => { const k = d.slice(0, len); if (!m.has(k)) m.set(k, []); m.get(k).push(i) }); return m };
  const monthly = []; let prev = null;
  for (const [mth, ids] of group(7)) { const i1 = ids[ids.length - 1]; monthly.push({ month: mth, end_value: value[i1], flow: sum(ids.map(j => flow[j])), ...mkChg(prev, i1, prev === null) }); prev = i1 }
  const incByYear = {};
  for (const e of ev) if (e.type === "div" || e.type === "int") incByYear[e.date.slice(0, 4)] = (incByYear[e.date.slice(0, 4)] || 0) + e.cash;
  const yearly = []; prev = null;
  for (const [yr, ids] of group(4)) { const i1 = ids[ids.length - 1]; yearly.push({ year: yr, end_value: value[i1], flow: sum(ids.map(j => flow[j])), income: incByYear[yr] || 0, partial: yr === dates[n - 1].slice(0, 4), ...mkChg(prev, i1, prev === null) }); prev = i1 }

  const wires = ev.filter(e => e.type === "wire" || e.type === "withdraw").map(e => ({ date: e.date, amount: e.cash }));
  const income = {};
  for (const e of ev) if (e.type === "div" || e.type === "int") {
    const k = e.date.slice(0, 7); const m = income[k] = income[k] || { div: 0, int: 0, wh: 0 };
    m[e.type === "div" ? "div" : "int"] += e.gross; m.wh += e.wh;
  }
  const incomeList = Object.keys(income).sort().map(k => ({ month: k, ...income[k] }));
  const vals = Object.values(income);
  const incTot = { div: sum(vals.map(v => v.div)), int: sum(vals.map(v => v.int)), wh: sum(vals.map(v => v.wh)) };

  return {
    generated: generated || "", last_statement_end: lastStmtEnd, last_price_date: dates[n - 1], first_date: dates[0],
    span_days: spanDays, benches: Object.keys(BENCH), bench_names: BENCH, dates,
    value, invested, invested_twd: investedTwd, cash, cash_ledger: cashLedger, twr, equity_twr: eq, bench_idx: bidx, mirror, dd: ddSeries,
    mv, symbols: syms, fx: fx[n - 1], fx_series: fx,
    metrics, holdings, monthly, yearly, wires, trades, income: incomeList, income_total: incTot, recon, warnings,
    statement_count: stmts.length, manual: manRep,
    statement_periods: stmts.map(s => ({ start: s.start, end: s.end, file: s.file }))
  };
}
