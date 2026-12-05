// ============================================================
// tables.js — listy książek (tabela z okładkami / same okładki),
// sortowanie, filtrowanie i szybka zmiana strony
// ============================================================

function columnsFor(status){
  if (status === STATUS_READ) return ["title", "rating"];
  if (status === STATUS_PLANNED) return ["title", "pages"];
  return ["title", "progress"];
}

// ---------- Sortowanie ----------
const SORT_OPTIONS = [
  {col:"added",    label:"Dodano (najnowsze)", rev:true},
  {col:"added",    label:"Dodano (najstarsze)", rev:false},
  {col:"title",    label:"Tytuł (A → Z)", rev:false},
  {col:"author",   label:"Autor (A → Z)", rev:false},
  {col:"rating",   label:"Ocena ↓", rev:true},
  {col:"rating",   label:"Ocena ↑", rev:false},
  {col:"finished", label:"Data przeczytania ↓", rev:true},
  {col:"finished", label:"Data przeczytania ↑", rev:false},
  {col:"progress", label:"Postęp ↓", rev:true},
  {col:"pages",    label:"Liczba stron ↓", rev:true},
  {col:"pages",    label:"Liczba stron ↑", rev:false},
  {col:"year",     label:"Rok wydania ↓", rev:true},
];
function sortKey(item, col){
  switch(col){
    case "title": return (item.title||"").toLowerCase();
    case "author": { const a = (item.authors||[])[0] || ""; const p = a.trim().split(/\s+/); return (p[p.length-1] + " " + a).toLowerCase(); }
    case "rating": return normalizeRating(item.rating);
    case "finished": return item.finished_date || item.started_date || "";
    case "progress": return bookPct(item);
    case "pages": return Number(item.pages)||0;
    case "year": return String(item.published||"").slice(0,4);
    default: return item.addedAt || 0;
  }
}

// ---------- Filtrowanie ----------
function filterIsActive(f){ return !!(f && (f.genre || f.author || f.minRating || f.year)); }
function itemMatchesFilter(i, f){
  if (f.genre && !(i.genres||[]).includes(f.genre)) return false;
  if (f.author && !(i.authors||[]).includes(f.author)) return false;
  if (f.minRating && normalizeRating(i.rating) < f.minRating) return false;
  if (f.year && finishedYear(i) !== +f.year) return false;
  return true;
}
function filterSummary(f){
  const p = [];
  if (f.author) p.push(f.author);
  if (f.genre) p.push(f.genre);
  if (f.minRating) p.push(`ocena ≥ ${f.minRating}`);
  if (f.year) p.push(`przeczytane w ${f.year}`);
  return p.join(" · ");
}

function itemsForStatus(status){
  let items = db.items.filter(i => i.status === status);
  const q = searchQuery.trim().toLowerCase();
  if (q) items = items.filter(i => matchesSearch(i, q));
  return items;
}

// ---------- Renderowanie listy ----------
function renderTable(status){
  const pane = document.getElementById(`pane-${status}`);
  if (!pane) return;
  const table = pane.querySelector("table.data");
  const thead = pane.querySelector("thead");
  const tbody = pane.querySelector("tbody");
  const columns = columnsFor(status);

  let items = itemsForStatus(status);
  const total = items.length;
  const f = filterState[status];
  if (filterIsActive(f)) items = items.filter(i => itemMatchesFilter(i, f));
  renderFilterBar(pane, status, items.length, total);

  const [col, rev] = sortState[status] || ["added", true];
  items.sort((a,b)=>{ const r = compareKeys(sortKey(a,col), sortKey(b,col)); return rev ? -r : r; });

  thead.innerHTML = "";
  const trH = document.createElement("tr");
  for (const c of columns) {
    const th = document.createElement("th");
    th.className = `col-${c}`;
    th.textContent = c === "title" ? `${COL_LABELS[c]} (${items.length})` : COL_LABELS[c];
    trH.appendChild(th);
  }
  thead.appendChild(trH);

  tbody.innerHTML = "";
  if (!items.length) {
    const tr = document.createElement("tr");
    tr.className = "empty-row";
    tr.innerHTML = `<td colspan="${columns.length}">${total ? "Brak pozycji spełniających filtr." : emptyTextFor(status)}</td>`;
    tbody.appendChild(tr);
    return;
  }
  for (const item of items) {
    const tr = document.createElement("tr");
    tr.dataset.id = item.id;
    for (const c of columns) {
      const td = document.createElement("td");
      td.className = `col-${c}`;
      if (c === "title") td.appendChild(titleCell(item));
      else if (c === "progress") td.appendChild(progressCell(item));
      else if (c === "rating") {
        const r = formatRating(item.rating);
        td.innerHTML = `<div class="bk-rcell"><b>${r || "—"}</b>${item.finished_date ? `<small>${escapeHtml(shortDate(item.finished_date))}</small>` : ""}</div>`;
      } else if (c === "pages") td.textContent = item.pages ? String(item.pages) : "—";
      tr.appendChild(td);
    }
    tr.addEventListener("click", ()=>{
      pane.querySelectorAll("tbody tr").forEach(r=>r.classList.remove("selected"));
      tr.classList.add("selected");
    });
    addDoubleActivation(tr, ()=>openViewDialog(item.id));
    tbody.appendChild(tr);
  }
}
function emptyTextFor(status){
  return ({
    [STATUS_READING]: "Nic teraz nie czytasz. Dodaj książkę przyciskiem „Dodaj”.",
    [STATUS_READ]: "Brak przeczytanych książek.",
    [STATUS_PLANNED]: "Lista do przeczytania jest pusta.",
  })[status] || "Brak pozycji.";
}
function shortDate(iso){
  const d = parseISO(iso); if (!d) return "";
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

function titleCell(item){
  const wrap = document.createElement("div");
  wrap.className = "title-row-wrap";
  const col = document.createElement("div");
  col.className = "title-text-col";
  const t = document.createElement("div");
  t.className = "title-main"; t.textContent = item.title || "(bez tytułu)";
  col.appendChild(t);
  const a = authorsText(item);
  if (a) { const s = document.createElement("div"); s.className = "bk-author"; s.textContent = a; col.appendChild(s); }
  if (item.series) {
    const s = document.createElement("div"); s.className = "bk-series";
    s.textContent = item.series + (item.series_no ? ` #${item.series_no}` : "");
    col.appendChild(s);
  }
  wrap.appendChild(col);
  return wrap;
}

function progressCell(item){
  const wrap = document.createElement("div");
  wrap.className = "progress-cell prog-tappable bk-prog";
  const pct = bookPct(item);
  const pages = Number(item.pages)||0, cur = Number(item.current_page)||0;
  wrap.innerHTML = `<div class="prog-toprow"><span class="prog-next">${pct}%</span><span class="prog-counts">${pages ? `${cur}/${pages}` : (cur ? `str. ${cur}` : "—")}</span></div>
    <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${pct}%"></div></div>`;
  wrap.title = "Dotknij, aby wpisać aktualną stronę";
  wrap.addEventListener("click", (e)=>{ e.stopPropagation(); updateCurrentPage(item.id); });
  wrap.addEventListener("dblclick", (e)=>e.stopPropagation());
  wrap.addEventListener("touchend", (e)=>e.stopPropagation());
  return wrap;
}

function renderFilterBar(pane, status, shown, total){
  const bar = pane.querySelector(".filter-bar");
  const f = filterState[status];
  if (!filterIsActive(f)) { bar.style.display = "none"; bar.innerHTML = ""; return; }
  bar.style.display = "";
  bar.innerHTML = `<span class="filter-bar-text"></span><button type="button" class="filter-bar-clear" aria-label="Wyczyść filtr">×</button>`;
  bar.querySelector(".filter-bar-text").textContent = `Filtr: ${filterSummary(f)} (${shown}/${total})`;
  bar.querySelector(".filter-bar-text").addEventListener("click", openFilterForCurrentTab);
  bar.querySelector(".filter-bar-clear").addEventListener("click", ()=>{ delete filterState[status]; renderTable(status); updateFilterButton(); });
}
function updateFilterButton(){
  const b = document.getElementById("btn-filter");
  if (b) b.classList.toggle("filter-on", filterIsActive(filterState[activeStatus]));
}

function countValues(items, getter){
  const m = new Map();
  for (const i of items) for (const v of getter(i)) if (v) m.set(v, (m.get(v)||0) + 1);
  return [...m.entries()].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0], "pl"));
}

function openFilterForCurrentTab(){
  const status = activeStatus;
  const items = db.items.filter(i=>i.status === status);
  const f = {...(filterState[status] || {})};
  const chips = (key, entries, label)=> entries.length ? `<div class="aw-lbl">${label}</div><div class="aw-tags" data-key="${key}">${entries.slice(0,24).map(([v,n])=>`<button type="button" class="aw-tag${f[key]===v?" on":""}" data-v="${escapeHtml(v)}">${escapeHtml(v)} <small class="muted">${n}</small></button>`).join("")}</div>` : "";
  const years = countValues(items, i=>[finishedYear(i)].filter(Boolean).map(String)).sort((a,b)=>b[0]-a[0]);
  const overlay = openOverlay(`
    <div class="modal-header">Filtruj: ${escapeHtml(STATUS_LABELS[status])}</div>
    <div class="modal-body bk-filter">
      ${chips("author", countValues(items, i=>i.authors||[]), "Autor")}
      ${chips("genre", countValues(items, i=>i.genres||[]), "Gatunek")}
      ${status === STATUS_READ ? chips("year", years, "Rok przeczytania") : ""}
      <div class="aw-lbl">Minimalna ocena</div>
      <div class="aw-tags" data-key="minRating">${[0,5,6,7,8,9].map(v=>`<button type="button" class="aw-tag${(f.minRating||0)===v?" on":""}" data-v="${v}">${v ? v + "+" : "Dowolna"}</button>`).join("")}</div>
    </div>
    <div class="modal-footer">
      <button class="btn secondary" id="flt-reset">Wyczyść</button>
      <button class="btn secondary" id="flt-cancel">Anuluj</button>
      <button class="btn" id="flt-apply">Pokaż</button>
    </div>`);
  overlay.querySelectorAll(".aw-tags").forEach(box=>{
    const key = box.dataset.key;
    box.querySelectorAll(".aw-tag").forEach(b=>b.addEventListener("click", ()=>{
      let v = b.dataset.v;
      if (key === "minRating") v = +v;
      f[key] = (f[key] === v && key !== "minRating") ? "" : v;
      box.querySelectorAll(".aw-tag").forEach(x=>x.classList.toggle("on", x === b && !!f[key] || (key==="minRating" && +x.dataset.v === f[key])));
    }));
  });
  function finish(v){ closeOverlay(overlay); if (v !== undefined) { if (v) filterState[status] = v; else delete filterState[status]; renderTable(status); updateFilterButton(); } }
  overlay.querySelector("#flt-cancel").addEventListener("click", ()=>finish());
  overlay.querySelector("#flt-reset").addEventListener("click", ()=>finish(null));
  overlay.querySelector("#flt-apply").addEventListener("click", ()=>finish(filterIsActive(f) ? f : null));
}

function openSortForCurrentTab(){
  const status = activeStatus;
  const cur = sortState[status];
  const overlay = openOverlay(`
    <div class="modal-header">Sortuj</div>
    <div class="modal-body"><div class="sort-menu" id="sort-menu-list"></div></div>
    <div class="modal-footer"><button class="btn secondary" id="sort-menu-cancel">Anuluj</button></div>`);
  const list = overlay.querySelector("#sort-menu-list");
  for (const o of SORT_OPTIONS) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn secondary sort-menu-item";
    if (cur && cur[0] === o.col && cur[1] === o.rev) b.classList.add("active");
    b.textContent = o.label;
    b.addEventListener("click", ()=>{ sortState[status] = [o.col, o.rev]; closeOverlay(overlay); renderTable(status); });
    list.appendChild(b);
  }
  overlay.querySelector("#sort-menu-cancel").addEventListener("click", ()=>closeOverlay(overlay));
}

function renderAll(){
  for (const s of STATUS_ORDER) renderTable(s);
  if (typeof renderGlobalSearch === "function") renderGlobalSearch();
  if (activeMain === "stats" && typeof renderStats === "function") renderStats();
  if (activeMain === "notes" && typeof renderNotesTab === "function") renderNotesTab();
  if (typeof renderSettingsSummary === "function") renderSettingsSummary();
  if (typeof refreshMenuTitle === "function") refreshMenuTitle();
  updateFilterButton();
}

function findItem(id){ return db.items.find(i=>i.id===id) || null; }

document.getElementById("btn-filter").addEventListener("click", openFilterForCurrentTab);
document.getElementById("btn-sort").addEventListener("click", openSortForCurrentTab);
