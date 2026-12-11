// 手機本機儲存 (IndexedDB)。所有資料只存在這支手機的這個 App 裡。
const DB_NAME = "cash-journal", STORE = "kv", VERSION = 1;
let dbp = null, mem = null;
/** 改用記憶體儲存 (預覽版、或瀏覽器不允許本機資料庫時); 關掉頁面資料就消失 */
export function useMemory() { mem = new Map() }
export const isMemory = () => mem !== null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, VERSION);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE) };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error || new Error("無法開啟本機資料庫"));
  });
  return dbp;
}
function tx(mode, fn) {
  if (mem) return memTx(fn);
  return open().then(db => new Promise((res, rej) => {
    const t = db.transaction(STORE, mode), s = t.objectStore(STORE);
    let out; const r = fn(s);
    if (r) r.onsuccess = () => { out = r.result };
    t.oncomplete = () => res(out);
    t.onerror = t.onabort = () => rej(t.error || new Error("本機資料庫寫入失敗"));
  }));
}
function memTx(fn) {   // 與 IndexedDB 相同的呼叫介面, 但直接回傳值
  return Promise.resolve(fn({ get: k => mem.get(k), put: (v, k) => { mem.set(k, v) }, delete: k => { mem.delete(k) }, clear: () => mem.clear() }));
}
export const get = k => tx("readonly", s => s.get(k));
export const set = (k, v) => tx("readwrite", s => s.put(v, k));
export const del = k => tx("readwrite", s => s.delete(k));
export async function setMany(obj) {
  if (mem) { for (const [k, v] of Object.entries(obj)) mem.set(k, v); return }
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, "readwrite"), s = t.objectStore(STORE);
    for (const [k, v] of Object.entries(obj)) s.put(v, k);
    t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error);
  });
}
export async function clearAll() { await tx("readwrite", s => s.clear()) }

/** 這個 App 所有資料的鍵 */
export const KEYS = ["statements", "book", "journal", "prices", "meta", "settings", "logos", "logoCache"];
export async function loadAll() {
  const out = {};
  for (const k of KEYS) out[k] = await get(k);
  const R = {
    statements: out.statements || {},
    book: out.book || { entries: [], acked: [] },
    journal: Object.assign({ notes: {}, tags: {}, years: {}, stock: {}, targets: null, rules: "" }, out.journal || {}),
    prices: out.prices || {},
    meta: Object.assign({ changes: 0, lastBackup: null, priceFetchedAt: null, priceWarnings: [] }, out.meta || {}),
    logos: out.logos || {},          // 你自己挑的標誌 (從相簿)
    logoCache: out.logoCache || {},  // 自動抓到的標誌 (離線也能顯示)
    settings: Object.assign({ cur: "USD", mask: "1", ud: "us", theme: "light", lang: "en", chart: "ink", logos: "1", worker: "https://hidden-disk-a709.cash107527.workers.dev", range: "ALL" }, out.settings || {})
  };
  // 預設改為淺色: 舊資料裡的「自動」一次性改成「淺色」 (之後想用深色可在設定自行選)
  // 早期預設網址少打了一個字 (a70 -> a709): 如果存的還是舊的錯誤網址, 自動改成正確的
  if (/\/\/hidden-disk-a70\.cash107527\.workers\.dev\/?$/.test(R.settings.worker || "")) R.settings.worker = "https://hidden-disk-a709.cash107527.workers.dev";
  if (!R.settings.themeV) { if (R.settings.theme === "auto") R.settings.theme = "light"; R.settings.themeV = 1 }
  return R;
}

/** 儲存狀態: 用量、是否已取得「持久儲存」 */
export async function storageInfo() {
  const o = { usage: null, quota: null, persisted: null };
  try { if (navigator.storage && navigator.storage.estimate) Object.assign(o, await navigator.storage.estimate()) } catch (e) {}
  try { if (navigator.storage && navigator.storage.persisted) o.persisted = await navigator.storage.persisted() } catch (e) {}
  return o;
}
export async function requestPersist() {
  try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false } catch (e) { return false }
}
