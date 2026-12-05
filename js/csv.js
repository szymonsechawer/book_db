// ============================================================
// csv.js — eksport do CSV (Excel) i import z Goodreads / Lubimy Czytać
// / dowolnego CSV z kolumnami tytuł, autor…
// ============================================================

function csvParse(text){
  text = text.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/)[0] || "";
  const sep = (firstLine.split(";").length > firstLine.split(",").length) ? ";" : (firstLine.includes("\t") ? "\t" : ",");
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i+1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i+1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r=>r.some(c=>c.trim()));
}

const CSV_ALIASES = {
  title: ["title","tytuł","tytul"],
  authors: ["author","autor","autorzy","authors","author l-f"],
  extra_authors: ["additional authors"],
  isbn: ["isbn13","isbn"],
  rating: ["my rating","ocena","moja ocena","rating"],
  publisher: ["publisher","wydawnictwo"],
  pages: ["number of pages","liczba stron","strony","pages"],
  published: ["original publication year","year published","rok wydania","data wydania"],
  finished: ["date read","data przeczytania","przeczytano"],
  started: ["date started","data rozpoczęcia","rozpoczęto"],
  added: ["date added","data dodania"],
  shelf: ["exclusive shelf","półka","polka","status","lista"],
  shelves: ["bookshelves","półki","polki","tagi","tags"],
  review: ["my review","recenzja","opinia"],
  series: ["seria","cykl","series"],
  format: ["binding","forma"],
};
function csvDate(v){
  const s = String(v||"").trim();
  let m = s.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`;
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`;
  return "";
}
function csvStatus(v){
  const s = foldPl(v);
  if (/currently|czytam|teraz|reading/.test(s)) return STATUS_READING;
  if (/to-read|chce|planow|do przeczyt|want/.test(s)) return STATUS_PLANNED;
  if (/porzuc|dnf|abandon/.test(s)) return STATUS_ABANDONED;
  if (/wstrzym|pause/.test(s)) return STATUS_PAUSED;
  return STATUS_READ;
}

async function importCsvText(text){
  const rows = csvParse(text);
  if (rows.length < 2) { await showAlert("Import CSV", "Plik jest pusty albo nie ma nagłówka.", "error"); return; }
  const head = rows[0].map(h=>h.trim().toLowerCase());
  const col = {};
  for (const [k, al] of Object.entries(CSV_ALIASES)) { const i = head.findIndex(h=>al.includes(h)); if (i >= 0) col[k] = i; }
  if (col.title == null) { await showAlert("Import CSV", "Nie znaleziono kolumny z tytułem (Title / Tytuł).", "error"); return; }
  const goodreads = head.includes("exclusive shelf");
  const get = (r, k)=> col[k] != null ? String(r[col[k]] || "").trim() : "";
  const fresh = [];
  let dup = 0;
  for (const r of rows.slice(1)) {
    const title = get(r, "title");
    if (!title) continue;
    let authors = get(r, "authors").split(/[,;&]| i /).map(s=>s.trim()).filter(Boolean);
    if (get(r, "extra_authors")) authors = authors.concat(get(r, "extra_authors").split(",").map(s=>s.trim()).filter(Boolean));
    let rating = parseFloat(get(r, "rating").replace(",", ".")) || 0;
    if (goodreads) rating *= 2;
    const b = migrateItems([{
      title, authors, isbn: get(r, "isbn").replace(/[="]/g, ""), rating, publisher: get(r, "publisher"),
      pages: parseInt(get(r, "pages"), 10) || 0, published: get(r, "published"), review: get(r, "review"), series: get(r, "series"),
      finished_date: csvDate(get(r, "finished")), started_date: csvDate(get(r, "started")),
      tags: get(r, "shelves").split(/[,;]/).map(s=>s.trim()).filter(s=>s && !/^(read|to-read|currently-reading|przeczytane|chcę przeczytać|teraz czytam)$/i.test(s)),
      format: /ebook|kindle/i.test(get(r, "format")) ? "ebook" : /audio/i.test(get(r, "format")) ? "audio" : "paper",
      addedAt: Date.parse(csvDate(get(r, "added"))) || Date.now(),
    }])[0];
    b.status = col.shelf != null ? csvStatus(get(r, "shelf")) : (b.finished_date ? STATUS_READ : STATUS_PLANNED);
    if (b.status === STATUS_READ && b.pages) b.current_page = b.pages;
    if (b.status !== STATUS_READ) b.finished_date = "";
    if (findSameBook({title: b.title, authors: b.authors, isbn: b.isbn})) { dup++; continue; }
    fresh.push(b);
  }
  if (!fresh.length) { await showAlert("Import CSV", dup ? `Wszystkie ${dup} pozycje są już w bazie.` : "Nie znaleziono książek do zaimportowania."); return; }
  const counts = STATUS_ORDER.map(s=>[s, fresh.filter(b=>b.status===s).length]).filter(([,n])=>n).map(([s,n])=>`${STATUS_LABELS[s]}: ${n}`).join(", ");
  const ok = await showConfirm("Import CSV", `Zaimportować ${fresh.length} ${pluralBooks(fresh.length)}?\n${counts}${dup ? `\n(pominięto ${dup} już istniejących)` : ""}\n\nOkładki możesz potem pobrać: Ustawienia → Uzupełnij brakujące okładki.`);
  if (!ok) return;
  db.items.push(...fresh);
  setDirty(true); renderAll();
  showToast(`Zaimportowano ${fresh.length} ${pluralBooks(fresh.length)}`);
}

function exportCsv(){
  const cols = [["Tytuł", i=>i.title], ["Podtytuł", i=>i.subtitle], ["Autor", i=>authorsText(i)], ["Lista", i=>STATUS_LABELS[i.status]],
    ["Ocena", i=>formatRatingPl(i.rating)], ["Strony", i=>i.pages||""], ["Aktualna strona", i=>i.current_page||""], ["Forma", i=>FORMATS[i.format]],
    ["Rozpoczęto", i=>i.started_date], ["Przeczytano", i=>i.finished_date], ["Wydanie", i=>i.published], ["Wydawnictwo", i=>i.publisher],
    ["ISBN", i=>i.isbn], ["Seria", i=>i.series], ["Tom", i=>i.series_no], ["Gatunki", i=>(i.genres||[]).join(", ")], ["Tagi", i=>(i.tags||[]).join(", ")], ["Recenzja", i=>i.review]];
  const esc = v=>{ const s = String(v ?? ""); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [cols.map(c=>c[0]).join(";")].concat(db.items.map(i=>cols.map(c=>esc(c[1](i))).join(";")));
  const blob = new Blob(["﻿" + lines.join("\r\n")], {type:"text/csv;charset=utf-8"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "ksiazki.csv";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
}

document.getElementById("csv-input").addEventListener("change", async (e)=>{
  const f = e.target.files && e.target.files[0];
  e.target.value = "";
  if (f) await importCsvText(await f.text());
});
