// 加密備份: 你設定的密碼 -> PBKDF2 (SHA-256, 31 萬次) 產生金鑰 -> AES-GCM 256 加密。
// 備份檔裡只有密文; 沒有密碼就無法讀取, 也無法還原 (包括作者在內)。

const ITER = 310000, FORMAT = "cash-journal-backup";
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => { let s = ""; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s) };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function deriveKey(pass, salt, iter = ITER) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pass.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** 只用來確認「這次輸入的密碼和上次一樣」, 避免打錯字做出打不開的備份。不是密碼本身。 */
export async function passVerifier(pass, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const base = await crypto.subtle.importKey("raw", enc.encode(pass.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITER }, base, 256);
  return { salt: b64(salt), hash: b64(bits) };
}

export async function encryptBackup(payload, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(payload)));
  return JSON.stringify({ format: FORMAT, v: 1, created: payload.created, kdf: { name: "PBKDF2", hash: "SHA-256", iter: ITER, salt: b64(salt) }, cipher: "AES-GCM", iv: b64(iv), ct: b64(ct) });
}

export async function decryptBackup(text, pass) {
  let f;
  try { f = JSON.parse(text) } catch (e) { throw new Error("這不是投資日誌的備份檔") }
  if (!f || f.format !== FORMAT) throw new Error("這不是投資日誌的備份檔");
  const key = await deriveKey(pass, unb64(f.kdf.salt), f.kdf.iter);
  let pt;
  try { pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(f.iv) }, key, unb64(f.ct)) }
  catch (e) { throw new Error("密碼不正確, 或備份檔已損毀") }
  const p = JSON.parse(dec.decode(pt));
  if (!p || p.app !== "cash-journal") throw new Error("備份內容格式不正確");
  return p;
}

/** 備份內容摘要 (還原前給使用者確認) */
export function summarize(p) {
  const st = Object.values(p.statements || {}).sort((a, b) => a.end < b.end ? -1 : 1);
  const j = p.journal || {};
  return {
    created: p.created, statements: st.length, first: st[0] && st[0].start, last: st.length ? st[st.length - 1].end : null,
    manual: ((p.book && p.book.entries) || []).length,
    notes: Object.values(j.notes || {}).filter(Boolean).length + Object.values(j.stock || {}).filter(Boolean).length + Object.values(j.years || {}).filter(Boolean).length + (j.rules ? 1 : 0),
    tags: Object.values(j.tags || {}).filter(Boolean).length
  };
}

/** 交給 iOS 分享選單 (可選「儲存到檔案」-> iCloud Drive); 不支援時改成下載 */
export async function shareFile(text, name) {
  const file = new File([text], name, { type: "application/json" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return "shared" }
    catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 2000);
  return "downloaded";
}
