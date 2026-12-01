// 手動紀錄與月報逐筆對帳 (由電腦版 manual.py 移植, 規則相同)
//   - 日期晚於最新月報 -> 待月報確認, 直接計入持倉與現金
//   - 被月報涵蓋 -> 逐筆比對: 完全一致自動退場 / 有出入或找不到 -> 讓使用者決定
//   - 使用者的決定存在紀錄上 (resolution / override_of), 每次重算都重新套用, 結果可重現

export const TYPES = ["buy", "sell", "wire", "withdraw", "div"];
export const TYPE_ZH = { buy: "買進", sell: "賣出", wire: "入金", withdraw: "出金", div: "股息" };
const DATE_WINDOW = 4;   // 手動與月報日期相差幾天內視為同一筆
const AMT_TOL = 0.05;    // 金額容許誤差 (美元)

const dayNum = s => Math.round(Date.parse(s + "T00:00:00Z") / 864e5);
const round2 = v => Math.round(v * 100) / 100;
const fmtG = v => { const s = String(+(+v).toPrecision(6)); return s };   // 近似 Python 的 :g

/** 清理並檢查一筆手動紀錄; 不合法丟 Error (訊息給使用者看) */
export function validate(m, today) {
  const t = m.type;
  if (!TYPES.includes(t)) throw new Error("類型不正確");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date || "") || isNaN(Date.parse(m.date))) throw new Error("日期格式需為 YYYY-MM-DD");
  if (today && m.date > today) throw new Error("日期不能是未來");
  const out = { type: t, date: m.date, note: String(m.note || "").slice(0, 500) };
  const num = k => (m[k] === undefined || m[k] === null || m[k] === "") ? null : +m[k];
  if (["buy", "sell", "div"].includes(t)) {
    const sym = String(m.sym || "").trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(sym)) throw new Error("股票代號不正確 (例: NVDA)");
    out.sym = sym;
  }
  if (t === "buy" || t === "sell") {
    const q = num("qty"), p = num("price"), a = num("amount");
    if (!(q > 0)) throw new Error("股數需大於 0");
    if (!(p > 0)) throw new Error("成交價需大於 0");
    out.qty = q; out.price = p; out.amount = round2(a && a > 0 ? a : q * p);
  } else if (t === "div") {
    const a = num("amount");
    if (!(a > 0)) throw new Error("股息金額需大於 0");
    out.amount = round2(a); out.wh = round2(Math.max(0, num("wh") || 0));
  } else {
    const a = num("amount");
    if (!(a > 0)) throw new Error("金額需大於 0");
    out.amount = round2(a);
  }
  for (const k of ["id", "source", "created", "base", "resolution", "override_of", "resolved_at", "edited"])
    if (m[k] !== undefined && m[k] !== null) out[k] = m[k];
  return out;
}

/** 手動紀錄 -> 計算引擎的事件格式 */
export function toEvent(m) {
  const t = m.type, a = m.amount;
  const e = { date: m.date, type: t, sym: m.sym || null, stmt: "manual", src: "manual", mid: m.id };
  if (t === "buy") Object.assign(e, { qty: m.qty, price: m.price, cash: -a });
  else if (t === "sell") Object.assign(e, { qty: m.qty, price: m.price, cash: a });
  else if (t === "div") Object.assign(e, { gross: a, wh: m.wh || 0, cash: a - (m.wh || 0) });
  else if (t === "wire") e.cash = a;
  else e.cash = -a;
  return e;
}

/** 每筆月報事件給穩定 ID (同一天同內容的多筆用序號區分) */
export function assignUids(ev) {
  const seen = {};
  for (const e of ev) {
    const base = `${e.date}|${e.type}|${e.sym || ""}|${fmtG(e.qty || 0)}|${Math.abs(e.cash).toFixed(2)}`;
    const n = seen[base] || 0; seen[base] = n + 1;
    e.uid = `${base}#${n}`;
  }
}

export function view(e) {
  const v = { date: e.date, type: e.type, sym: e.sym || null };
  if (e.type === "buy" || e.type === "sell") Object.assign(v, { qty: e.qty, price: e.price, amount: round2(Math.abs(e.cash)) });
  else if (e.type === "div") Object.assign(v, { amount: e.gross, wh: e.wh || 0 });
  else v.amount = round2(Math.abs(e.cash));
  return v;
}

function diffs(me, se) {
  const a = view(me), b = view(se), out = [];
  for (const [k, tol] of [["date", null], ["qty", 1e-6], ["price", 0.005], ["amount", AMT_TOL], ["wh", AMT_TOL]]) {
    if (!(k in a) && !(k in b)) continue;
    const x = a[k], y = b[k];
    const same = tol === null ? x === y : (x != null && y != null && Math.abs(x - y) <= tol);
    if (!same) out.push(k);
  }
  return out;
}
const kind = e => (e.type === "wire" || e.type === "withdraw") ? "wire" : e.type;

/**
 * ev: 月報事件 (會被就地修改以套用使用者選擇的覆蓋)
 * book: { entries: [...], acked: [...] }
 * 回傳 { add: 要加入的手動事件, rep: 給畫面的報告 }
 */
export function reconcile(ev, lastEnd, book, today) {
  const entries = (book && book.entries) || [], acked = new Set((book && book.acked) || []);
  assignUids(ev);
  const byUid = new Map(ev.map(e => [e.uid, e]));
  const rep = { pending: [], matched: [], conflicts: [], resolved: [], unrecorded: [], last_end: lastEnd };
  const add = [], claimed = new Set(), covered = [];

  for (const raw of entries) {
    let m;
    try { m = validate(raw, today) } catch (ex) { (rep.invalid = rep.invalid || []).push({ id: raw.id, error: ex.message }); continue }
    const me = toEvent(m), res = m.resolution;
    if (res) {
      const row = { id: m.id, manual: view(me), choice: res, resolved_at: m.resolved_at || null, note: m.note || "" };
      if (res === "manual") {
        const tgt = byUid.get(m.override_of || "");
        if (tgt) {   // 用使用者的版本覆蓋月報那一筆
          tgt.orig = {};
          for (const k of ["date", "qty", "price", "cash", "gross", "wh"]) tgt.orig[k] = tgt[k];
          for (const k of ["date", "qty", "price", "cash", "gross", "wh"]) if (k in me) tgt[k] = me[k];
          tgt.src = "override"; claimed.add(tgt.uid);
          row.statement = view(Object.assign({}, tgt, tgt.orig));
        } else { me.src = "kept"; add.push(me) }   // 月報漏列 -> 保留
      } else if (byUid.has(m.override_of)) claimed.add(m.override_of);
      rep.resolved.push(row);
      continue;
    }
    if (m.date > lastEnd) {
      add.push(me);
      rep.pending.push({ id: m.id, manual: view(me), note: m.note || "", source: m.source || "manual" });
      continue;
    }
    covered.push([m, me]);
  }

  const cands = me => {
    const md = dayNum(me.date);
    return ev.filter(e => !claimed.has(e.uid) && kind(e) === kind(me) && e.type === me.type
      && (e.sym || null) === (me.sym || null) && Math.abs(dayNum(e.date) - md) <= DATE_WINDOW);
  };
  const left = [];
  for (const [m, me] of covered) {   // 先配對完全一致的
    const exact = cands(me).filter(e => !diffs(me, e).length);
    if (exact.length) {
      claimed.add(exact[0].uid);
      rep.matched.push({ id: m.id, manual: view(me), statement: view(exact[0]), note: m.note || "" });
    } else left.push([m, me]);
  }
  for (const [m, me] of left) {      // 再配對相近的
    const c = cands(me);
    if (c.length) {
      const md = dayNum(me.date);
      const key = e => [diffs(me, e).length, Math.abs(dayNum(e.date) - md), Math.abs(Math.abs(e.cash) - Math.abs(me.cash))];
      let best = c[0], bk = key(best);
      for (const e of c.slice(1)) { const k = key(e); if (k[0] < bk[0] || (k[0] === bk[0] && (k[1] < bk[1] || (k[1] === bk[1] && k[2] < bk[2])))) { best = e; bk = k } }
      claimed.add(best.uid);
      rep.conflicts.push({ id: m.id, kind: "diff", manual: view(me), statement: view(best), uid: best.uid,
        fields: diffs(me, best), note: m.note || "", stmt: best.stmt });
    } else {
      rep.conflicts.push({ id: m.id, kind: "missing", manual: view(me), statement: null, uid: null, fields: [], note: m.note || "" });
    }
  }

  // 月報有、你沒記: 只看「你有手動記帳的那幾份月報」
  const withManual = new Set();
  for (const [m] of covered) for (const e of ev) if (e.stmt !== "manual" && (e.stmt_start || "") <= m.date && m.date <= e.stmt) withManual.add(e.stmt);
  for (const e of ev) {
    if (withManual.has(e.stmt) && ["buy", "sell", "wire", "withdraw"].includes(e.type) && !claimed.has(e.uid) && !acked.has(e.uid))
      rep.unrecorded.push({ uid: e.uid, statement: view(e), stmt: e.stmt });
  }
  return { add, rep };
}
