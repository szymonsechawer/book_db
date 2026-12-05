// ============================================================
// settings.js — zakładka Ustawienia, pamięć, aktualizacja aplikacji
// ============================================================

function toggleSetPanel(rowId, panelId){
  const row = document.getElementById(rowId), panel = document.getElementById(panelId);
  row.addEventListener("click", ()=>{ panel.hidden = !panel.hidden; row.classList.toggle("open", !panel.hidden); });
}
function setStatusEl(id, msg, isErr){
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg || ""; el.classList.toggle("err", !!isErr);
}

function renderSettingsSummary(){
  const sel = document.getElementById("theme-select"), tv = document.getElementById("set-theme-val");
  if (sel && tv) tv.textContent = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : "";
  const vs = document.getElementById("set-view-select");
  vs.value = db.settings.view || "list";
  document.getElementById("set-view-val").textContent = vs.options[vs.selectedIndex].textContent;
  const ss = document.getElementById("set-source-select");
  ss.value = db.settings.source || "both";
  document.getElementById("set-source-val").textContent = ({both:"Oba", google:"Google", openlibrary:"Open Library"})[ss.value];
  const kv = document.getElementById("set-key-val");
  kv.textContent = db.settings.gb_key ? "● Własny" : (BUILTIN_GB_KEY ? "● Wbudowany" : "Brak"); kv.classList.toggle("ok", !!gbKey());
  const y = new Date().getFullYear();
  document.getElementById("set-goal-year").textContent = y;
  const g = Number((db.settings.goal||{})[y]) || 0;
  document.getElementById("set-goal-val").textContent = g ? `${g} ${pluralBooks(g)}` : "brak";
  document.getElementById("set-ver-val").textContent = APP_BUILD;
}

function fmtBytes(b){
  if (!isFinite(b) || b < 0) return "—";
  for (const [n, v] of [["GB",1024**3],["MB",1024**2],["kB",1024]]) if (b >= v) return (b / v).toFixed(b >= 10*v ? 0 : 1).replace(".", ",") + " " + n;
  return Math.round(b) + " B";
}
async function renderStorageInfo(){
  const kb = fmtBytes(lastSavedBytes);
  setStatusEl("set-storage-status", (storageBackend === "indexedDB" ? "Dane zapisywane w IndexedDB (duży limit pamięci)" : "Dane zapisywane w localStorage (limit ok. 5 MB)") + ` · baza: ${kb}. Pamiętaj o zapisie do pliku jako kopii zapasowej.`);
  if (!(navigator.storage && navigator.storage.estimate)) return;
  try {
    const est = await navigator.storage.estimate();
    const quota = est.quota || 0, usage = est.usage || 0;
    let persisted = null;
    try { if (navigator.storage.persisted) persisted = await navigator.storage.persisted(); } catch(e){}
    document.getElementById("set-mem-val").textContent = `${fmtBytes(usage)} / ${fmtBytes(quota)}`;
    document.getElementById("set-mem-bar").style.width = Math.max(quota ? usage/quota*100 : 0, 1).toFixed(2) + "%";
    document.getElementById("set-persist-val").textContent = persisted === null ? "—" : (persisted ? "włączona" : "wyłączona");
  } catch(e) {}
}

// Pobiera okładki (i brakujące dane) dla książek bez okładki.
async function fillMissingCovers(){
  const row = document.getElementById("set-fill-covers");
  const list = db.items.filter(i=>!i.cover);
  if (!list.length) { setStatusEl("set-fill-status", "Wszystkie książki mają okładki."); return; }
  row.disabled = true;
  let found = 0, done = 0;
  const missing = [];
  for (const it of list) {
    done++;
    setStatusEl("set-fill-status", `Szukam ${done}/${list.length}: „${it.title}”…`);
    try {
      const q = it.isbn ? it.isbn : [it.title, (it.authors||[])[0]].filter(Boolean).join(" ");
      const hits = await searchBooks(q);
      const want = hitKey(it);
      const h = hits.find(x=>x.cover && hitKey(x) === want) || hits.find(x=>x.cover && foldPl(x.title).startsWith(foldPl(it.title).slice(0, 12)));
      if (h) {
        it.cover = h.coverLarge || h.cover;
        mergeHitInto(it, h, true);
        found++;
      } else missing.push(it.title);
    } catch(e) { missing.push(it.title); }
    await new Promise(r=>setTimeout(r, 250));
  }
  row.disabled = false;
  setDirty(true); renderAll();
  setStatusEl("set-fill-status", `Gotowe: znaleziono ${found} z ${list.length}.` + (missing.length ? ` Bez okładki: ${missing.slice(0,8).join(", ")}${missing.length > 8 ? "…" : ""} — dodaj ręcznie w Edycji.` : ""));
}

async function serverAppVersion(){
  try {
    const r = await fetch("service-worker.js?v=" + Date.now(), {cache: "reload"});
    const m = (await r.text()).match(/book-db-shell-v(\d+(?:\.\d+)*)/);
    return m ? m[1] : null;
  } catch(e) { return null; }
}
function appVersionNum(v){
  const p = String(v || "0").split(".").map(Number);
  while (p.length < 3) p.push(0);
  return p.slice(0, 3).reduce((a, x)=>a * 1000 + (x || 0), 0);
}
async function forceAppUpdate(setStatus){
  setStatus("Zapisuję dane i czyszczę pamięć podręczną…");
  try {
    flushPendingSave();
    if ("caches" in window) { const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); }
    if ("serviceWorker" in navigator) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r => r.unregister())); }
    setStatus("Gotowe – uruchamiam ponownie…");
    setTimeout(()=>{ const url = new URL(window.location.href); url.searchParams.set("upd", Date.now().toString()); window.location.replace(url.toString()); }, 400);
    return true;
  } catch(err) { setStatus("Nie udało się: " + (err.message || String(err)), true); return false; }
}
function openAppUpdateDialog(){
  const overlay = openOverlay(`
    <div class="modal-header">Aktualizacja aplikacji</div>
    <div class="modal-body">
      <div class="set-grp">
        <div class="set-row"><span class="set-n">Twoja wersja</span><span class="set-v">${escapeHtml(APP_BUILD)}</span></div>
        <div class="set-row"><span class="set-n">Wersja na serwerze</span><span class="set-v" id="upd-srv">sprawdzam…</span></div>
      </div>
      <p class="upd-hint" id="upd-st">Twoje dane (książki, notatki, ustawienia) nie zostaną usunięte.</p>
    </div>
    <div class="modal-footer"><button class="btn secondary" id="upd-close">Zamknij</button><button class="btn" id="upd-go">Aktualizuj teraz</button></div>`);
  const st = (m, bad)=>{ const p = overlay.querySelector("#upd-st"); if (p) { p.textContent = m; p.classList.toggle("err", !!bad); } };
  const go = overlay.querySelector("#upd-go");
  overlay.querySelector("#upd-close").addEventListener("click", ()=>closeOverlay(overlay));
  go.addEventListener("click", async ()=>{ go.disabled = true; go.textContent = "Aktualizowanie…"; if (!await forceAppUpdate(st)) { go.disabled = false; go.textContent = "Aktualizuj teraz"; } });
  serverAppVersion().then(v=>{
    const s = overlay.querySelector("#upd-srv");
    if (!s) return;
    if (!v) { s.textContent = "brak połączenia"; go.textContent = "Pobierz ponownie"; return; }
    s.textContent = v;
    if (appVersionNum(v) > appVersionNum(APP_BUILD)) { s.classList.add("upd-new"); st("Jest nowa wersja – dotknij „Aktualizuj teraz”."); }
    else { st("Masz najnowszą wersję."); go.textContent = "Pobierz ponownie"; }
  });
}

function initSettingsTab(){
  renderThemePicker();
  document.getElementById("theme-select").addEventListener("change", renderSettingsSummary);
  document.getElementById("set-view-select").addEventListener("change", (e)=>{ db.settings.view = e.target.value; setDirty(true); renderAll(); });
  document.getElementById("set-source-select").addEventListener("change", (e)=>{ db.settings.source = e.target.value; setDirty(true); renderSettingsSummary(); });
  document.getElementById("set-goal-row").addEventListener("click", ()=>setGoalDialog(new Date().getFullYear()));
  toggleSetPanel("set-key-row", "set-key-panel");
  toggleSetPanel("set-mem-row", "set-mem-panel");
  const keyIn = document.getElementById("set-gb-key");
  keyIn.value = db.settings.gb_key || "";
  document.getElementById("set-gb-save").addEventListener("click", ()=>{ db.settings.gb_key = keyIn.value.trim(); setDirty(true); renderSettingsSummary(); gbBlocked = false; setStatusEl("set-gb-status", db.settings.gb_key ? "Klucz zapisany." : "Klucz wyczyszczony."); });
  document.getElementById("set-gb-clear").addEventListener("click", ()=>{ keyIn.value = ""; db.settings.gb_key = ""; setDirty(true); renderSettingsSummary(); gbBlocked = false; setStatusEl("set-gb-status", "Klucz wyczyszczony."); });
  document.getElementById("set-gb-test").addEventListener("click", async ()=>{
    db.settings.gb_key = keyIn.value.trim();
    setStatusEl("set-gb-status", "Sprawdzam…");
    const out = [];
    gbBlocked = false;
    try { const r = await gbSearch("Hobbit czyli tam i z powrotem"); out.push(`Google Books: OK (${r.length} wyników)`); } catch(e) { out.push(`Google Books: ${e.message}`); }
    try { const r = await olSearch("Wiedźmin Sapkowski"); out.push(`Open Library: OK (${r.length} wyników)`); } catch(e) { out.push(`Open Library: ${e.message}`); }
    setStatusEl("set-gb-status", out.join(" · "), out.some(s=>!s.includes("OK")));
  });
  document.getElementById("set-fill-covers").addEventListener("click", fillMissingCovers);
  document.getElementById("set-export-csv").addEventListener("click", exportCsv);
  document.getElementById("set-import-csv").addEventListener("click", ()=>document.getElementById("csv-input").click());
  document.getElementById("set-update-app").addEventListener("click", openAppUpdateDialog);
  renderSettingsSummary();
}
