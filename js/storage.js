// ============================================================
// storage.js — zapis/odczyt bazy (IndexedDB + localStorage + plik JSON)
// ============================================================

function strList(v){ return Array.isArray(v) ? v.map(x=>String(x||"").trim()).filter(Boolean) : []; }
function isoOrNull(v){ return (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) ? v : ""; }

function migrateItems(items){
  const out = [];
  let fallback = 0;
  for (const it of (Array.isArray(items) ? items : [])) {
    if (!it || typeof it !== "object") continue;
    if (!it.id) it.id = uuidv4();
    it.title = String(it.title || "").trim();
    it.subtitle = String(it.subtitle || "").trim();
    if (typeof it.authors === "string") it.authors = it.authors.split(",");
    it.authors = strList(it.authors);
    if (!(it.status in STATUS_LABELS)) it.status = STATUS_PLANNED;
    it.rating = normalizeRating(it.rating);
    it.pages = Math.max(0, parseInt(it.pages, 10) || 0);
    it.current_page = Math.max(0, parseInt(it.current_page, 10) || 0);
    if (it.pages && it.current_page > it.pages) it.current_page = it.pages;
    if (!(it.format in FORMATS)) it.format = "paper";
    it.started_date = isoOrNull(it.started_date);
    it.finished_date = isoOrNull(it.finished_date);
    for (const k of ["published","publisher","isbn","language","description","cover","review","series","gb_id","ol_key"]) {
      it[k] = (it[k] == null) ? "" : String(it[k]);
    }
    it.series_no = String(it.series_no || "");
    it.genres = strList(it.genres);
    it.tags = strList(it.tags);
    it.rereads = Math.max(0, parseInt(it.rereads, 10) || 0);
    if (typeof it.addedAt !== "number") it.addedAt = fallback++;
    it.log = Array.isArray(it.log) ? it.log.filter(e=>e && isoOrNull(e.d) && Number(e.p)).map(e=>({d:e.d, p:Math.round(Number(e.p))})) : [];
    out.push(it);
  }
  return out;
}

// Dopisuje do dziennika czytania przyrost stron z danego dnia (do statystyk).
function logPages(item, delta, day){
  delta = Math.round(Number(delta)||0);
  if (!delta) return;
  const d = day || todayISODate();
  if (!Array.isArray(item.log)) item.log = [];
  const last = item.log.find(e=>e.d === d);
  if (last) { last.p += delta; if (!last.p) item.log = item.log.filter(e=>e !== last); }
  else item.log.push({d, p: delta});
}

// ------------------------------------------------------------
// Trwały zapis w przeglądarce: IndexedDB (duży limit), awaryjnie localStorage.
// ------------------------------------------------------------
const IDB_NAME = "book_db";
const IDB_STORE = "kv";
const IDB_DATA_KEY = "data";
let storageBackend = "localStorage";
let saveErrorShown = false;
let idbPromise = null;
let saveTimer = null;
let lastSavedBytes = 0;

function idbOpen(){
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve, reject)=>{
    if (!("indexedDB" in window)) { reject(new Error("Brak IndexedDB")); return; }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = ()=>{ req.result.createObjectStore(IDB_STORE); };
    req.onsuccess = ()=>resolve(req.result);
    req.onerror = ()=>reject(req.error || new Error("Nie udało się otworzyć IndexedDB"));
    req.onblocked = ()=>reject(new Error("IndexedDB zablokowane"));
  });
  idbPromise.catch(()=>{ idbPromise = null; });
  return idbPromise;
}
async function idbGet(key){
  const d = await idbOpen();
  return new Promise((resolve, reject)=>{
    const r = d.transaction(IDB_STORE, "readonly").objectStore(IDB_STORE).get(key);
    r.onsuccess = ()=>resolve(r.result);
    r.onerror = ()=>reject(r.error);
  });
}
async function idbPut(key, value){
  const d = await idbOpen();
  return new Promise((resolve, reject)=>{
    const tx = d.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(value, key);
    tx.oncomplete = ()=>resolve();
    tx.onerror = ()=>reject(tx.error || new Error("Błąd zapisu IndexedDB"));
    tx.onabort = ()=>reject(tx.error || new Error("Zapis przerwany (brak miejsca?)"));
  });
}

function buildDbJson(pretty){
  const data = {app:"book_db", version: APP_VERSION, items: db.items, settings: db.settings, notes: db.notes};
  return pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
}

function saveToLocalStorage(){
  try { localStorage.setItem(STORAGE_NAME_KEY, currentDbName); } catch(e){}
  clearTimeout(saveTimer);
  saveTimer = setTimeout(()=>{ saveTimer = null; persistNow(); }, 150);
}
async function persistNow(){
  const json = buildDbJson(false);
  if (storageBackend === "indexedDB") {
    try { await idbPut(IDB_DATA_KEY, json); lastSavedBytes = json.length; onSaveOk(); return true; }
    catch(err) {
      try { localStorage.setItem(STORAGE_KEY, json); lastSavedBytes = json.length; onSaveOk(); return true; }
      catch(e2) { onSaveError(err); return false; }
    }
  }
  try { localStorage.setItem(STORAGE_KEY, json); lastSavedBytes = json.length; onSaveOk(); return true; }
  catch(err) { onSaveError(err); return false; }
}
function flushPendingSave(){ if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; persistNow(); } }
document.addEventListener("visibilitychange", ()=>{ if (document.visibilityState === "hidden") flushPendingSave(); });
window.addEventListener("pagehide", flushPendingSave);

function onSaveOk(){ saveErrorShown = false; if (typeof renderStorageInfo === "function") renderStorageInfo(); }
function onSaveError(err){
  if (typeof renderStorageInfo === "function") renderStorageInfo();
  if (!saveErrorShown) {
    saveErrorShown = true;
    showAlert("Nie udało się zapisać danych",
      "Przeglądarka nie zapisała ostatnich zmian (brak miejsca lub błąd pamięci).\n\nZapisz bazę do pliku, żeby niczego nie stracić.\n\nSzczegóły: " + ((err && err.message) || err), "error");
  }
}

function applyLoadedData(data){
  db = {version: data.version || APP_VERSION, items: migrateItems(data.items), settings: normalizeSettings(data.settings), notes: normalizeNotes(data.notes)};
  try { currentDbName = localStorage.getItem(STORAGE_NAME_KEY) || DEFAULT_DB_FILENAME; } catch(e){}
}
function parseStored(raw){
  if (!raw) return null;
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (typeof data !== "object" || data===null || !Array.isArray(data.items)) return null;
  return data;
}

async function loadPersistedDb(){
  let fromIdb = null;
  try {
    await idbOpen();
    storageBackend = "indexedDB";
    fromIdb = parseStored(await idbGet(IDB_DATA_KEY));
  } catch(e) { storageBackend = "localStorage"; }
  let fromLs = null;
  try { fromLs = parseStored(localStorage.getItem(STORAGE_KEY)); } catch(e) {}
  const data = fromIdb || fromLs;
  if (data) applyLoadedData(data);
  if (!fromIdb && fromLs && storageBackend === "indexedDB") {
    if (await persistNow()) { try { localStorage.removeItem(STORAGE_KEY); } catch(e){} }
  }
  // Prośba o trwałe przechowywanie (przeglądarka nie usunie danych sama).
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch(e){}
  return !!data;
}

function setDirty(v){
  dirty = v;
  saveToLocalStorage();
}

async function saveDb(){
  const json = buildDbJson(true);
  saveToLocalStorage(); flushPendingSave();
  dirty = false;
  if (currentFileHandle && typeof currentFileHandle.createWritable === "function") {
    try {
      const w = await currentFileHandle.createWritable(); await w.write(json); await w.close();
      showToast("Zapisano: " + currentDbName); return;
    } catch(err) {
      if (!(err && err.name==="NotAllowedError")) {
        await showAlert("Błąd zapisu pliku", `Dane zostały zachowane w pamięci przeglądarki.\n\nBłąd zapisu do pliku: ${err.message||err}`, "error");
        return;
      }
    }
  }
  if (supportsFSAccess) {
    try {
      const handle = await window.showSaveFilePicker({suggestedName: currentDbName || DEFAULT_DB_FILENAME,
        types:[{description:"Baza JSON", accept:{"application/json":[".json"]}}]});
      const w = await handle.createWritable(); await w.write(json); await w.close();
      currentFileHandle = handle;
      currentDbName = handle.name || currentDbName;
      try { localStorage.setItem(STORAGE_NAME_KEY, currentDbName); } catch(e){}
      showToast("Zapisano: " + currentDbName);
      return;
    } catch(err) { if (err && err.name==="AbortError") return; }
  }
  // Pobranie pliku (iOS / przeglądarki bez File System Access)
  try {
    const blob = new Blob([json], {type: "application/json"});
    const file = new File([blob], currentDbName || DEFAULT_DB_FILENAME, {type:"application/json"});
    if (navigator.canShare && navigator.canShare({files:[file]}) && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
      await navigator.share({files:[file], title: file.name}); return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 2000);
  } catch(err) {}
}

async function loadDbFromText(text, name){
  let data;
  try { data = parseStored(text); } catch(e) { data = null; }
  if (!data) { await showAlert("Błąd", "To nie jest poprawny plik bazy book_db (JSON).", "error"); return false; }
  if (db.items.length) {
    const ok = await showConfirm("Otwórz plik", `Zastąpić obecną bazę (${db.items.length} ${pluralBooks(db.items.length)}) zawartością pliku „${name}”?`);
    if (!ok) return false;
  }
  applyLoadedData(data);
  currentDbName = name || DEFAULT_DB_FILENAME;
  try { localStorage.setItem(STORAGE_NAME_KEY, currentDbName); } catch(e){}
  if (typeof syncThemeFromDb === "function") syncThemeFromDb();
  setDirty(false);
  renderAll();
  showToast(`Wczytano ${db.items.length} ${pluralBooks(db.items.length)}`);
  return true;
}

async function openDbFile(){
  if (supportsFSAccess) {
    try {
      const [handle] = await window.showOpenFilePicker({types:[{description:"Baza JSON", accept:{"application/json":[".json"]}}]});
      const file = await handle.getFile();
      if (await loadDbFromText(await file.text(), file.name)) currentFileHandle = handle;
      return;
    } catch(err) { if (err && err.name==="AbortError") return; }
  }
  document.getElementById("file-input").click();
}
document.getElementById("file-input").addEventListener("change", async (e)=>{
  const f = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!f) return;
  currentFileHandle = null;
  await loadDbFromText(await f.text(), f.name);
});
