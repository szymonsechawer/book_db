// ============================================================
// utils.js — funkcje pomocnicze (formatowanie, daty, notatki)
// ============================================================

function escapeHtml(s){
  return String(s ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
}

function uuidv4(){
  if (crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c=>{
    const r = Math.random()*16|0, v = c==="x"?r:(r&0x3|0x8);
    return v.toString(16);
  });
}

function polishPlural(n, singular, few, many){
  if (n === 1) return singular;
  const mod100 = n % 100, mod10 = n % 10;
  if ((mod10===2||mod10===3||mod10===4) && !(mod100>=12 && mod100<=14)) return few;
  return many;
}
const pluralBooks = n => polishPlural(n, "książka", "książki", "książek");
const pluralPages = n => polishPlural(n, "strona", "strony", "stron");

// Ocena 0–10 z dokładnością do 0,1 (0 = brak oceny).
function normalizeRating(value){
  const n = parseFloat(String(value).replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(Math.min(n, 10) * 10) / 10;
}
function formatRating(value){
  const r = normalizeRating(value);
  return r ? r.toFixed(1) : "";
}
function formatRatingPl(value){ return formatRating(value).replace(".", ","); }

function fmtNum(n){ return Math.round(Number(n)||0).toLocaleString("pl-PL").replace(/ /g, " "); }

function compareKeys(a, b){
  if (typeof a === "string" && typeof b === "string") return a.localeCompare(b, "pl", {sensitivity:"base"});
  return (a<b) ? -1 : (a>b ? 1 : 0);
}

function isoOf(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function todayISODate(){ return isoOf(new Date()); }
function parseISO(iso){
  const m = String(iso||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? new Date(+m[1], +m[2]-1, +m[3]) : null;
}
function formatDateDMY(dateStr){
  if (!dateStr) return "—";
  const p = String(dateStr).split("-");
  return (p.length === 3 && p[0].length === 4) ? `${p[2]}.${p[1]}.${p[0]}` : dateStr;
}
const MONTHS_GEN = ["stycznia","lutego","marca","kwietnia","maja","czerwca","lipca","sierpnia","września","października","listopada","grudnia"];
const MONTHS_SHORT = ["sty","lut","mar","kwi","maj","cze","lip","sie","wrz","paź","lis","gru"];
function formatDateLong(iso){
  const d = parseISO(iso); if (!d) return "—";
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`;
}
function daysBetween(aIso, bIso){
  const a = parseISO(aIso), b = parseISO(bIso);
  if (!a || !b) return null;
  return Math.round((b - a) / 86400000);
}

// Pojedyncze dotknięcie = zaznaczenie, podwójne = otwarcie (jak w tv_db).
function addDoubleActivation(element, handler){
  element.addEventListener("dblclick", handler);
  let lastTap = 0, touchMoved = false;
  element.addEventListener("touchstart", ()=>{ touchMoved = false; }, {passive:true});
  element.addEventListener("touchmove", ()=>{ touchMoved = true; }, {passive:true});
  element.addEventListener("touchend", (event)=>{
    if (touchMoved) { lastTap = 0; return; }
    const now = Date.now();
    if (now - lastTap < 400) { event.preventDefault(); lastTap = 0; handler(); }
    else lastTap = now;
  }, {passive:false});
}

// ---- Notatki ----
function makeNote(title, content){
  return {id: uuidv4(), title: title || "Nowa notatka", content: content || "", updated: Date.now()};
}
function normalizeNotes(n){
  const out = [];
  if (!Array.isArray(n)) return out;
  for (const raw of n) {
    if (!raw || typeof raw !== "object") continue;
    out.push({id: raw.id || uuidv4(), title: String(raw.title || "Bez nazwy"),
      content: typeof raw.content === "string" ? raw.content : "", updated: Number(raw.updated) || Date.now()});
  }
  return out;
}
function findNote(id){ return db.notes.find(n=>n.id===id) || null; }

function normalizeSettings(s){
  const out = {...DEFAULT_SETTINGS, ...(s && typeof s === "object" ? s : {})};
  if (!out.goal || typeof out.goal !== "object") out.goal = {};
  if (!["list","covers","grid"].includes(out.view)) out.view = "list";
  delete out.gb_key; delete out.source;
  return out;
}

// ---- Książki: pomocnicze ----
function authorsText(item){ return (item.authors||[]).join(", "); }
function bookPct(item){
  if (item.status === STATUS_READ) return 100;
  const p = Number(item.pages)||0, c = Number(item.current_page)||0;
  return p ? Math.max(0, Math.min(100, Math.round(c / p * 100))) : 0;
}
// Strony zaliczone do statystyk: przeczytane = całość, pozostałe = bieżąca strona.
function pagesReadOf(item){
  if (item.status === STATUS_READ) return (Number(item.pages)||0) * (1 + (Number(item.rereads)||0));
  return Number(item.current_page)||0;
}
function finishedYear(item){ return item.finished_date ? +item.finished_date.slice(0,4) : null; }

// Krótki komunikat na dole ekranu.
let toastTimer = null;
function showToast(text){
  let el = document.getElementById("bk-toast");
  if (!el) { el = document.createElement("div"); el.id = "bk-toast"; document.body.appendChild(el); }
  el.textContent = text;
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>el.classList.remove("on"), 2200);
}

const LANG_NAMES = {pl:"polski", pol:"polski", en:"angielski", eng:"angielski", de:"niemiecki", fr:"francuski", es:"hiszpański",
  it:"włoski", ru:"rosyjski", uk:"ukraiński", cs:"czeski", ja:"japoński", sv:"szwedzki", nl:"niderlandzki", pt:"portugalski"};
function langName(code){ return LANG_NAMES[String(code||"").toLowerCase()] || String(code||""); }
