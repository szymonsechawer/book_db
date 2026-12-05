// ============================================================
// themes.js — motywy kolorystyczne (Ustawienia → Wygląd)
// ============================================================
const APP_THEMES = [{id:"", label:"Domyślny"}, {id:"kino", label:"Ciemny"}, {id:"jasny", label:"Jasny"}, {id:"papier", label:"Papier"}];
const THEME_META = {"": "#242424", "kino": "#0a0e17", "jasny": "#e8eaef", "papier": "#f4ecdc"};

function applyTheme(id){
  id = id || "";
  if (!APP_THEMES.some(t=>t.id===id)) id = "";
  if (id) document.documentElement.setAttribute("data-theme", id);
  else document.documentElement.removeAttribute("data-theme");
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", THEME_META[id] || "#242424");
  try { localStorage.setItem(THEME_KEY, id); } catch(e) {}
  const sel = document.getElementById("theme-select");
  if (sel && sel.value !== id) sel.value = id;
}
function setTheme(id){
  applyTheme(id);
  db.settings.theme = id;
  saveToLocalStorage();
  if (typeof renderSettingsSummary === "function") renderSettingsSummary();
}
function renderThemePicker(){
  const box = document.getElementById("theme-picker");
  if (!box || box.dataset.built) { syncThemeFromDb(); return; }
  box.dataset.built = "1";
  const sel = document.createElement("select");
  sel.className = "entry"; sel.id = "theme-select";
  for (const t of APP_THEMES) { const o = document.createElement("option"); o.value = t.id; o.textContent = t.label; sel.appendChild(o); }
  sel.addEventListener("change", ()=>setTheme(sel.value));
  box.appendChild(sel);
  syncThemeFromDb();
}
function syncThemeFromDb(){
  let cur = "";
  try { cur = localStorage.getItem(THEME_KEY) || ""; } catch(e) {}
  if (db && db.settings && typeof db.settings.theme === "string") cur = db.settings.theme;
  applyTheme(cur);
}
