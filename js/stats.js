// ============================================================
// stats.js — statystyki: ogólne, wybrany rok, autorzy i gatunki
// ============================================================

let statsYear = new Date().getFullYear();

function readBooks(){ return db.items.filter(i=>i.status === STATUS_READ); }
// Wszystkie przeczytania (łącznie z ponownymi) jako {item, year}.
function readEvents(){
  const out = [];
  for (const i of db.items) {
    for (const p of (i.prev_reads||[])) if (p && p.finished) out.push({item:i, date:p.finished, year:+p.finished.slice(0,4)});
    if (i.status === STATUS_READ) out.push({item:i, date:i.finished_date, year: finishedYear(i)});
  }
  return out;
}
// Strony przeczytane danego dnia (z dziennika czytania).
function pagesByDay(){
  const m = new Map();
  for (const i of db.items) for (const e of (i.log||[])) m.set(e.d, (m.get(e.d)||0) + e.p);
  return m;
}

function tile(label, value, lines, cls){
  return `<div class="st-t ${cls||""}"><small>${escapeHtml(label)}</small><b>${value}</b>${lines && lines.length ? `<div class="st-l">${lines.map(l=>`<span>${l}</span>`).join("")}</div>` : ""}</div>`;
}
function section(title, inner){ return `<div class="stats-section"><h3>${escapeHtml(title)}</h3>${inner}</div>`; }
function barChart(cols, monthMode){
  const max = Math.max(1, ...cols.map(c=>c.v));
  return `<div class="week-chart${monthMode ? " months" : ""}">${cols.map(c=>`<div class="week-chart-col${c.v>0?" has-value":""}${c.cur?" today":""}"><div class="week-chart-value">${c.v ? fmtNum(c.v) : ""}</div><div class="week-chart-bar-wrap"><div class="week-chart-bar" style="height:${Math.round(c.v/max*100)}%"></div></div><div class="week-chart-label">${escapeHtml(c.l)}</div></div>`).join("")}</div>`;
}
function shareList(entries, total, limit){
  if (!entries.length) return `<div class="muted">Brak danych.</div>`;
  const max = entries[0][1];
  return `<div class="genre-stats-list">${entries.slice(0, limit||10).map(([name, n])=>`<div class="genre-stat-row"><div class="genre-stat-name">${escapeHtml(name)}</div><div class="genre-bar-track"><div class="genre-bar-fill" style="width:${(n/max*100).toFixed(1)}%"></div></div><div class="genre-stat-pct">${n}</div></div>`).join("")}</div>`;
}

function renderStats(){
  renderStatsGeneral();
  renderStatsYear();
  renderStatsMore();
}

function renderStatsGeneral(){
  const el = document.getElementById("pane-stats-general");
  const now = new Date(), y = now.getFullYear(), today = todayISODate();
  const events = readEvents();
  const read = readBooks();
  const thisYear = events.filter(e=>e.year === y);
  const reading = db.items.filter(i=>i.status === STATUS_READING);
  const planned = db.items.filter(i=>i.status === STATUS_PLANNED);
  const totalPages = db.items.reduce((s,i)=>s + pagesReadOf(i), 0);
  const byDay = pagesByDay();
  const yearPages = [...byDay.entries()].filter(([d])=>d.startsWith(String(y))).reduce((s,[,p])=>s+p, 0);
  const dayOfYear = Math.floor((now - new Date(y,0,1)) / 86400000) + 1;
  const plannedPages = planned.reduce((s,i)=>s + (Number(i.pages)||0), 0);
  const leftReading = reading.reduce((s,i)=>s + Math.max(0, (Number(i.pages)||0) - (Number(i.current_page)||0)), 0);
  const rated = read.filter(i=>normalizeRating(i.rating));
  const avg = rated.length ? rated.reduce((s,i)=>s + normalizeRating(i.rating), 0) / rated.length : 0;

  // Wyzwanie
  const goal = Number((db.settings.goal||{})[y]) || 0;
  let goalHtml = "";
  if (goal) {
    const n = thisYear.length, pct = Math.min(100, Math.round(n/goal*100));
    const expected = goal * dayOfYear / (new Date(y,11,31) - new Date(y,0,1) + 86400000) * 86400000;
    const diff = Math.round(n - expected);
    const note = n >= goal ? "Cel osiągnięty! 🎉" : diff > 0 ? `${diff} ${pluralBooks(diff)} przed planem` : diff < 0 ? `${-diff} ${pluralBooks(-diff)} za planem` : "Dokładnie według planu";
    goalHtml = `<div class="st-t st-w bk-goal"><small>Wyzwanie ${y}</small><b>${n} <span class="muted bk-of">/ ${goal}</span></b><div class="st-bar"><span class="st-bs" style="width:${pct}%"></span></div><div class="st-l"><span>${escapeHtml(note)} · ${pct}%</span></div></div>`;
  } else {
    goalHtml = `<button type="button" class="st-t st-w bk-goal bk-goal-set" id="st-set-goal"><small>Wyzwanie ${y}</small><b class="bk-goal-cta">Ustaw cel na ten rok ›</b></button>`;
  }

  // Ten tydzień (strony dziennie)
  const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay()+6)%7));
  const DN = ["Pn","Wt","Śr","Cz","Pt","So","Nd"];
  const week = DN.map((l, k)=>{ const d = new Date(monday); d.setDate(monday.getDate()+k); const iso = isoOf(d); return {l, v: byDay.get(iso)||0, cur: iso === today}; });
  const weekSum = week.reduce((s,c)=>s+c.v, 0);

  // Ostatnie 12 miesięcy (książki)
  const months = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(y, now.getMonth() - k, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
    months.push({l: MONTHS_SHORT[d.getMonth()], v: events.filter(e=>String(e.date||"").startsWith(key)).length, cur: k === 0});
  }

  const durations = read.map(i=>i.started_date && i.finished_date ? daysBetween(i.started_date, i.finished_date) + 1 : null).filter(d=>d != null && d > 0);
  const avgDays = durations.length ? durations.reduce((a,b)=>a+b,0)/durations.length : 0;
  const withPages = read.filter(i=>i.pages);
  const avgPages = withPages.length ? withPages.reduce((s,i)=>s+i.pages,0)/withPages.length : 0;

  el.innerHTML = `<div class="st-tiles">
      ${tile("Przeczytane", fmtNum(events.length), [`${thisYear.length} w ${y} r.`, `${new Set(read.flatMap(i=>i.authors)).size} autorów`], "st-ser")}
      ${tile("Strony", fmtNum(totalPages), [`${fmtNum(yearPages)} w ${y} r.`, `≈ ${yearPages/dayOfYear < 10 ? (yearPages/dayOfYear).toFixed(1).replace(".",",") : fmtNum(yearPages/dayOfYear)} dziennie`], "st-mov")}
      ${goalHtml}
      ${tile("Czytane teraz", reading.length, [leftReading ? `${fmtNum(leftReading)} str. do końca` : "—"], "st-ser")}
      ${tile("Do przeczytania", planned.length, [plannedPages ? `${fmtNum(plannedPages)} stron` : "—"], "st-mov")}
      ${tile("Średnia ocena", avg ? avg.toFixed(1).replace(".",",") : "—", [`${rated.length} ${polishPlural(rated.length,"ocena","oceny","ocen")}`])}
      ${tile("Średnio", avgPages ? `${fmtNum(avgPages)} <span class="bk-unit">str.</span>` : "—", [avgDays ? `czytasz ${avgDays.toFixed(0)} ${polishPlural(Math.round(avgDays),"dzień","dni","dni")}` : "brak dat"])}
    </div>
    ${section(`Strony w tym tygodniu · ${fmtNum(weekSum)}`, barChart(week))}
    ${section("Przeczytane książki · ostatnie 12 miesięcy", barChart(months, true))}
    ${weekSum === 0 && !byDay.size ? `<div class="st-note">Wykres stron wypełnia się, gdy aktualizujesz aktualną stronę w czytanych książkach.</div>` : ""}`;
  const sg = el.querySelector("#st-set-goal");
  if (sg) sg.addEventListener("click", ()=>setGoalDialog(y));
}

function renderStatsYear(){
  const el = document.getElementById("pane-stats-year");
  const events = readEvents();
  const years = [...new Set(events.map(e=>e.year).filter(Boolean).concat([new Date().getFullYear()]))].sort((a,b)=>b-a);
  if (!years.includes(statsYear)) statsYear = years[0];
  const evs = events.filter(e=>e.year === statsYear);
  const books = evs.map(e=>e.item);
  const pages = books.reduce((s,i)=>s + (Number(i.pages)||0), 0);
  const rated = books.filter(i=>normalizeRating(i.rating));
  const avg = rated.length ? rated.reduce((s,i)=>s+normalizeRating(i.rating),0)/rated.length : 0;
  const longest = books.filter(i=>i.pages).sort((a,b)=>b.pages-a.pages)[0];
  const best = rated.slice().sort((a,b)=>normalizeRating(b.rating)-normalizeRating(a.rating)).slice(0, 3);
  const months = MONTHS_SHORT.map((l, m)=>({l, v: evs.filter(e=>+String(e.date).slice(5,7) === m+1).length, cur: statsYear === new Date().getFullYear() && m === new Date().getMonth()}));
  const goal = Number((db.settings.goal||{})[statsYear]) || 0;
  el.innerHTML = `<div class="bk-years">${years.map(yy=>`<button type="button" class="aw-tag${yy===statsYear?" on":""}" data-y="${yy}">${yy}</button>`).join("")}</div>
    <div class="st-tiles">
      ${tile("Książki", books.length, goal ? [`cel: ${goal} (${Math.min(100, Math.round(books.length/goal*100))}%)`] : [], "st-ser")}
      ${tile("Strony", fmtNum(pages), [books.length ? `≈ ${fmtNum(pages/books.length)} na książkę` : ""], "st-mov")}
      ${tile("Średnia ocena", avg ? avg.toFixed(1).replace(".",",") : "—", [])}
      ${tile("Najdłuższa", longest ? `${fmtNum(longest.pages)} <span class="bk-unit">str.</span>` : "—", longest ? [escapeHtml(longest.title)] : [])}
    </div>
    ${section(`Przeczytane w ${statsYear} r. (miesiące)`, barChart(months, true))}
    ${best.length ? section("Najwyżej ocenione", `<div class="bk-best">${best.map(i=>`<button type="button" class="bk-best-i" data-id="${escapeHtml(i.id)}"><span><b>${escapeHtml(i.title)}</b><small>${escapeHtml(authorsText(i))}</small></span><em>★ ${escapeHtml(formatRatingPl(i.rating))}</em></button>`).join("")}</div>`) : ""}
    ${books.length ? section(`Przeczytane w ${statsYear} r. (${books.length})`, `<div class="bk-best" id="st-shelf"></div>`) : `<div class="muted" style="padding:10px 4px">Brak przeczytanych książek w ${statsYear} r.</div>`}`;
  el.querySelectorAll("[data-y]").forEach(b=>b.addEventListener("click", ()=>{ statsYear = +b.dataset.y; renderStatsYear(); }));
  el.querySelectorAll(".bk-best-i").forEach(b=>b.addEventListener("click", ()=>openViewDialog(b.dataset.id)));
  const shelf = el.querySelector("#st-shelf");
  if (shelf) {
    shelf.innerHTML = evs.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(e=>`<button type="button" class="bk-best-i" data-id="${escapeHtml(e.item.id)}"><span><b>${escapeHtml(e.item.title)}</b><small>${escapeHtml(authorsText(e.item))}${e.date ? " · " + escapeHtml(shortDate(e.date)) : ""}</small></span>${normalizeRating(e.item.rating) ? `<em>★ ${escapeHtml(formatRatingPl(e.item.rating))}</em>` : ""}</button>`).join("");
    shelf.querySelectorAll(".bk-best-i").forEach(b=>b.addEventListener("click", ()=>openViewDialog(b.dataset.id)));
  }
}

function renderStatsMore(){
  const el = document.getElementById("pane-stats-more");
  const read = readBooks();
  const all = db.items;
  const authors = countValues(read, i=>i.authors||[]);
  const authorsAll = countValues(all, i=>i.authors||[]);
  const genres = countValues(read, i=>i.genres||[]);
  const publishers = countValues(read, i=>[i.publisher]);
  const langs = countValues(read, i=>[langName(i.language)]);
  const decades = countValues(read, i=>{ const y = parseInt(String(i.published).slice(0,4), 10); return y ? [`${Math.floor(y/10)*10}s`] : []; }).sort((a,b)=>b[0].localeCompare(a[0]));
  // Ulubieni autorzy: średnia ocena (min. 2 oceny)
  const favMap = new Map();
  for (const i of read) if (normalizeRating(i.rating)) for (const a of i.authors||[]) { const e = favMap.get(a) || {s:0,n:0}; e.s += normalizeRating(i.rating); e.n++; favMap.set(a, e); }
  const fav = [...favMap.entries()].filter(([,e])=>e.n >= 2).map(([a,e])=>[a, e.s/e.n, e.n]).sort((a,b)=>b[1]-a[1]).slice(0, 8);
  el.innerHTML = `
    ${section("Najczęściej czytani autorzy", shareList(authors))}
    ${fav.length ? section("Najwyżej oceniani autorzy (min. 2 książki)", `<div class="genre-stats-list">${fav.map(([a,avg,n])=>`<div class="genre-stat-row"><div class="genre-stat-name">${escapeHtml(a)}</div><div class="genre-bar-track"><div class="genre-bar-fill" style="width:${avg*10}%"></div></div><div class="genre-stat-pct">${avg.toFixed(1).replace(".",",")}</div></div>`).join("")}</div>`) : ""}
    ${section("Gatunki", shareList(genres))}
    ${section("Wydawnictwa", shareList(publishers, 0, 8))}
    ${section("Język", shareList(langs, 0, 6))}
    ${decades.length ? section("Dekada wydania", shareList(decades, 0, 12)) : ""}
    ${section("Autorzy w całej bazie", `<div class="muted">${authorsAll.length} różnych autorów · ${all.length} ${pluralBooks(all.length)}</div>`)}`;
}

async function setGoalDialog(year){
  const cur = Number((db.settings.goal||{})[year]) || null;
  const v = await askInt({title:`Wyzwanie ${year}`, prompt:"Ile książek chcesz przeczytać w tym roku? (0 = bez celu)", initial: cur, min:0, max:1000});
  if (v === null) return;
  db.settings.goal = db.settings.goal || {};
  if (v) db.settings.goal[year] = v; else delete db.settings.goal[year];
  setDirty(true); renderAll();
}

// Zakładki statystyk + przesuwanie palcem
let activeStatsTab = "general";
const STATS_TAB_ORDER = ["general","year","more"];
function switchStatsTab(tab, dir){
  activeStatsTab = tab;
  document.querySelectorAll("#subtabs-stats .tab-btn").forEach(b=>b.classList.toggle("active", b.dataset.statsTab===tab));
  document.querySelectorAll("#subcontent-stats .status-pane").forEach(p=>p.classList.remove("active"));
  const pane = document.getElementById(`pane-stats-${tab}`);
  pane.classList.add("active");
  pane.classList.remove("swipe-in-l","swipe-in-r");
  if (dir) { void pane.offsetWidth; pane.classList.add(dir > 0 ? "swipe-in-l" : "swipe-in-r"); }
}
document.querySelectorAll("#subtabs-stats .tab-btn").forEach(btn=>btn.addEventListener("click", ()=>switchStatsTab(btn.dataset.statsTab)));
(function initStatsSwipe(){
  const area = document.getElementById("subcontent-stats");
  let x0 = 0, y0 = 0, t0 = 0, track = false;
  area.addEventListener("touchstart", (e)=>{
    if (e.touches.length !== 1 || e.target.closest("input, textarea, select, .bk-years")) { track = false; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); track = true;
  }, {passive:true});
  area.addEventListener("touchend", (e)=>{
    if (!track) return; track = false;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - t0 > 800) return;
    const i = STATS_TAB_ORDER.indexOf(activeStatsTab), j = dx < 0 ? i + 1 : i - 1;
    if (j < 0 || j >= STATS_TAB_ORDER.length) return;
    switchStatsTab(STATS_TAB_ORDER[j], dx < 0 ? 1 : -1);
  }, {passive:true});
})();
