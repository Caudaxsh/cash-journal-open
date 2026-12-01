// 月報 PDF 解析 (手機端). 由電腦版 update.py 的 parse_pdf 逐行移植, 規則表達式保持一致。
// 文字擷取用 pdf.js: 把同一行 (y 座標相近) 的文字片段依 x 排序後接起來, 模擬 pdfplumber 的 extract_text。

/** 2x3 仿射矩陣相乘 (與 pdf.js Util.transform 相同) */
const mul = (m1, m2) => [m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1], m1[0] * m2[2] + m1[2] * m2[3],
  m1[1] * m2[2] + m1[3] * m2[3], m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5]];

/**
 * pdf.js 的 textContent.items -> 文字行陣列。
 * vt = page.getViewport().transform: 先套用頁面旋轉 (Firstrade 月報是旋轉 90 度存的),
 * 轉成「由上往下、由左往右」的畫面座標, 再把 y 相近的片段併成一行。
 */
export function itemsToLines(items, vt = [1, 0, 0, -1, 0, 0]) {
  const rows = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const t = mul(vt, it.transform);
    if (t[0] <= 0 || Math.abs(t[1]) > Math.abs(t[0]) * 0.2) continue;   // 只取由左往右的橫向文字 (略過直排裝飾字)
    const x = t[4], y = t[5], h = Math.hypot(t[2], t[3]) || it.height || 8;
    let row = rows.find(r => Math.abs(r.y - y) <= Math.max(2, h * 0.35));
    if (!row) { row = { y, h, parts: [] }; rows.push(row) }
    row.parts.push({ x, w: it.width || 0, s: it.str });
  }
  rows.sort((a, b) => a.y - b.y);
  return rows.map(r => {
    r.parts.sort((a, b) => a.x - b.x);
    let line = "", end = null;
    for (const p of r.parts) {
      if (end != null && p.x - end > 3 && !line.endsWith(" ") && !p.s.startsWith(" ")) line += " ";   // 與 pdfplumber x_tolerance=3 相同
      line += p.s; end = p.x + p.w;
    }
    return line.replace(/\s+/g, " ").trim();
  }).filter(Boolean);
}

/** 用 pdf.js 讀 PDF (ArrayBuffer/Uint8Array) -> 全部文字行 */
export async function pdfToLines(pdfjsLib, data) {
  const doc = await pdfjsLib.getDocument({ data, isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  const lines = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i);
      const tc = await pg.getTextContent();
      lines.push(...itemsToLines(tc.items, pg.getViewport({ scale: 1 }).transform));
    }
  } finally { await doc.destroy() }
  return lines;
}

const N = s => parseFloat(String(s).replace(/[,$]/g, ""));
const MONTHS = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
const pad = n => String(n).padStart(2, "0");
const dUS = s => { const [m, d, y] = s.split("/"); return `20${y}-${m}-${d}` };
const dLong = s => { const m = s.match(/^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/); return m && MONTHS[m[1]] ? `${m[3]}-${pad(MONTHS[m[1]])}-${pad(+m[2])}` : null };

// 月報的區段標題用了加寬字距, pdf.js 可能擷取成 "E QUI T I E S", 所以比對標題時忽略空白
const head = (l, h) => l.replace(/\s/g, "").startsWith(h.replace(/\s/g, ""));
const RX_PERIOD = /([A-Z][a-z]+ \d{1,2}, \d{4}) - ([A-Z][a-z]+ \d{1,2}, \d{4})/;
const RX_HOLD = /^(.+?) ([A-Z][A-Z.]{0,5}) C ([\d,]+(?:\.\d+)?) \$?([\d,]+(?:\.\d+)?) \$?([\d,]+\.\d\d)\b/;
const RX_TRADE = /^(BOUGHT|SOLD) (\d\d\/\d\d\/\d\d) (?:(\d\d\/\d\d\/\d\d) )?C (.+?) (-?[\d,]*\.?\d+) \$?([\d,]*\.?\d+) \$?([\d,]+\.\d\d)$/;
const RX_DIV = /^DIVIDEND (\d\d\/\d\d\/\d\d) C (.+?) \$?([\d.]+) \$?([\d,]+\.\d\d)$/;
const RX_INT = /^INTEREST (\d\d\/\d\d\/\d\d) C (.+?) \$?([\d,]+\.\d\d)$/;
const RX_FUND = /^([A-Z]+) (\d\d\/\d\d\/\d\d) C (.+?) \$?([\d,]+\.\d\d)$/;
const RX_WH = /\bWH ([\d,]+\.\d\d)/;
const RX_STOP = /^(DIVIDEND|INTEREST|BOUGHT|SOLD|WIRE|ACH|CHECK|JOURNAL|Total )/;

/** 文字行 -> 月報結構 (與 update.py parse_pdf 輸出相同) */
export function parseStatement(lines, file) {
  const text = lines.join("\n");
  const s = { file, holdings: [], trades: [], divs: [], ints: [], funds: [], warn: [] };
  const pm = text.match(RX_PERIOD);
  if (!pm || !dLong(pm[1]) || !dLong(pm[2])) { s.warn.push("找不到對帳期間"); return s }
  s.start = dLong(pm[1]); s.end = dLong(pm[2]);
  for (const l of lines) { const m = l.match(/^Cash account \$?([\d,]+\.\d\d) \$?([\d,]+\.\d\d)/); if (m) { s.open_cash = N(m[1]); s.close_cash = N(m[2]); break } }
  for (const l of lines) { const m = l.match(/^Total Equity Holdings \$?([\d,]+\.\d\d) \$?([\d,]+\.\d\d)/); if (m) { s.open_total = N(m[1]); s.close_total = N(m[2]); break } }
  let inEq = false, section = null;
  lines.forEach((l, i) => {
    if (head(l, "EQUITIES / OPTIONS")) { inEq = true; return }
    if (head(l, "Total Equities")) inEq = false;
    if (inEq) {
      const m = l.match(RX_HOLD);
      if (m && !s.holdings.some(h => h.sym === m[2])) s.holdings.push({ name: m[1], sym: m[2], qty: N(m[3]), price: N(m[4]), value: N(m[5]) });
      return;
    }
    if (head(l, "BUY / SELL TRANSACTIONS")) { section = "trade"; return }
    if (head(l, "DIVIDENDS AND INTEREST")) { section = "div"; return }
    if (head(l, "FUNDS PAID AND RECEIVED")) { section = "fund"; return }
    let m = l.match(RX_TRADE);
    if (m) {
      if (m[3]) return;   // 有交割日 = 待交割, 下期才正式入帳
      s.trades.push({ date: dUS(m[2]), side: m[1] === "BOUGHT" ? "buy" : "sell", name: m[4], qty: Math.abs(N(m[5])), price: N(m[6]), amount: N(m[7]) });
      return;
    }
    const whAfter = (max) => {
      for (let k = 1; k < max; k++) {
        if (i + k >= lines.length || RX_STOP.test(lines[i + k])) break;
        const w = lines[i + k].match(RX_WH); if (w) return N(w[1]);
      }
      return 0;
    };
    m = l.match(RX_DIV);
    if (m) { s.divs.push({ date: dUS(m[1]), name: m[2], gross: N(m[4]), wh: whAfter(8) }); return }
    m = l.match(RX_INT);
    if (m) { s.ints.push({ date: dUS(m[1]), amount: N(m[3]), wh: whAfter(6) }); return }
    if (section === "fund") {
      m = l.match(RX_FUND);
      if (m) {
        const desc = m[3]; let sign;
        if (/Received|Deposit|Credit/i.test(desc)) sign = 1;
        else if (/Sent|Withdraw|Debit|Paid/i.test(desc)) sign = -1;
        else { sign = 0; s.warn.push(`未知資金交易需人工確認: ${l}`) }
        s.funds.push({ date: dUS(m[2]), kind: m[1], desc, amount: N(m[4]) * sign });
      }
    }
  });
  return s;
}
