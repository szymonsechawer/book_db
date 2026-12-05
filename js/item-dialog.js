// ============================================================
// item-dialog.js — okno informacji o książce (przewijane strony jak
// w tv_db), edycja, zmiana statusu, aktualna strona, ocena
// ============================================================

function statusBadge(status){
  const c = (STATUS_INFO[status]||{}).color || "#9aa5b1";
  return `<span class="vd-status bk-st" style="--c:${c}">${escapeHtml(STATUS_LABELS[status]||"")}</span>`;
}
function vlRow(k, v){ return v ? `<div class="vl-row"><span class="vl-k">${escapeHtml(k)}</span><span class="vl-v">${v}</span></div>` : ""; }

// Tempo czytania (strony/dzień) od rozpoczęcia i przewidywana data końca.
function readingPace(item){
  const cur = Number(item.current_page)||0, pages = Number(item.pages)||0;
  if (!item.started_date || !cur) return null;
  const days = Math.max(1, (daysBetween(item.started_date, todayISODate()) || 0) + 1);
  const perDay = cur / days;
  let eta = "";
  if (pages > cur && perDay > 0) {
    const d = new Date(); d.setDate(d.getDate() + Math.ceil((pages - cur) / perDay));
    eta = isoOf(d);
  }
  return {perDay, eta, days};
}

function openViewDialog(id){
  const item = findItem(id);
  if (!item) return;
  const st = item.status;
  const pct = bookPct(item);
  const pages = Number(item.pages)||0, cur = Number(item.current_page)||0;
  const pace = readingPace(item);
  const inProgress = st === STATUS_READING || st === STATUS_PAUSED || st === STATUS_ABANDONED;

  let prog = "";
  if (inProgress) {
    prog = `<div class="vd-prog"><div class="vd-prog-row"><b>${pages ? `Strona ${cur} z ${pages}` : `Strona ${cur}`}</b><span>${pages ? `${pct}% · zostało ${Math.max(0,pages-cur)} ${pluralPages(Math.max(0,pages-cur))}` : ""}</span></div>
      <div class="vd-bar"><i style="width:${pct}%"></i></div>
      <div class="vd-pace"><div><small>Twoje tempo</small><b>${pace ? `${pace.perDay >= 10 ? Math.round(pace.perDay) : pace.perDay.toFixed(1).replace(".",",")} str./dzień` : "brak"}</b></div><div><small>${st === STATUS_READING ? "Skończysz około" : "Czytasz od"}</small><b>${st === STATUS_READING ? (pace && pace.eta ? escapeHtml(shortDate(pace.eta)) : "—") : escapeHtml(item.started_date ? shortDate(item.started_date) : "—")}</b></div></div></div>`;
  } else if (st === STATUS_READ && item.finished_date) {
    const d = item.started_date ? daysBetween(item.started_date, item.finished_date) : null;
    prog = `<div class="vd-prog"><div class="vd-prog-row"><b>Przeczytana ${escapeHtml(shortDate(item.finished_date))}</b><span>${d != null && d >= 0 ? `w ${d+1} ${polishPlural(d+1,"dzień","dni","dni")}` : ""}</span></div><div class="vd-bar"><i style="width:100%;background:#3ba55d"></i></div></div>`;
  }
  let acts = "";
  if (st === STATUS_READING) acts = `<button type="button" class="vd-act" data-act="page">Aktualna strona</button><button type="button" class="vd-act primary" data-act="finish">✓ Przeczytana</button>`;
  else if (st === STATUS_PLANNED) acts = `<button type="button" class="vd-act primary" data-act="start">▶ Zacznij czytać</button>`;
  else if (st === STATUS_PAUSED || st === STATUS_ABANDONED) acts = `<button type="button" class="vd-act" data-act="page">Aktualna strona</button><button type="button" class="vd-act primary" data-act="resume">▶ Wróć do czytania</button>`;
  else if (st === STATUS_READ) acts = `<button type="button" class="vd-act" data-act="rate">${normalizeRating(item.rating) ? "Zmień ocenę" : "Oceń"}</button><button type="button" class="vd-act" data-act="reread">↻ Czytam ponownie</button>`;

  const meta = [String(item.published||"").slice(0,4), pages ? `${pages} str.` : "", item.format !== "paper" ? FORMATS[item.format] : ""].filter(Boolean);
  const info = [
    vlRow("Autor", escapeHtml(authorsText(item))),
    vlRow("Seria", escapeHtml(item.series ? item.series + (item.series_no ? ` (tom ${item.series_no})` : "") : "")),
    vlRow("Wydawnictwo", escapeHtml(item.publisher)),
    vlRow("Wydanie", escapeHtml(item.published ? formatDateDMY(item.published) : "")),
    vlRow("Strony", pages ? String(pages) : ""),
    vlRow("Forma", escapeHtml(FORMATS[item.format] || "")),
    vlRow("Język", escapeHtml(langName(item.language))),
    vlRow("ISBN", escapeHtml(item.isbn)),
  ].join("");
  const mine = [
    vlRow("Lista", escapeHtml(STATUS_LABELS[st])),
    vlRow("Ocena", normalizeRating(item.rating) ? `★ ${escapeHtml(formatRatingPl(item.rating))}` : ""),
    vlRow("Rozpoczęto", escapeHtml(item.started_date ? formatDateLong(item.started_date) : "")),
    vlRow("Przeczytano", escapeHtml(item.finished_date ? formatDateLong(item.finished_date) : "")),
    vlRow("Czytana razy", item.rereads ? String(item.rereads + 1) : ""),
    vlRow("Na liście od", item.addedAt > 1e12 ? escapeHtml(shortDate(isoOf(new Date(item.addedAt)))) : ""),
    vlRow("Tagi", (item.tags||[]).map(t=>`<span class="view-tag">${escapeHtml(t)}</span>`).join("")),
  ].join("");

  const overlay = openOverlay(`
    <div class="modal-body has-tabs">
      <div class="tab-scroll vd-paged"><div class="vd-pages">
        <div class="vd-page vd-page-hero"><div class="vd-hero">
          <div class="vd-top${item.cover ? " has-bg" : ""}">
            ${item.cover ? `<div class="vd-bg" style="background-image:url('${escapeHtml(item.cover)}')"></div>` : ""}
            <div class="vd-top-in">
              <div class="vd-poster bk-cover-btn" title="Dotknij, aby powiększyć">${item.cover ? `<img src="${escapeHtml(item.cover)}" alt="Okładka">` : `<span>${escapeHtml(item.title)}</span>`}</div>
              <div class="vd-info">
                <div class="vd-title"></div>
                ${item.subtitle ? `<div class="vd-orig"></div>` : ""}
                <div class="vd-meta bk-authors"></div>
                ${meta.length ? `<div class="vd-meta">${escapeHtml(meta.join(" · "))}</div>` : ""}
                ${(item.genres||[]).length ? `<div class="vd-genres">${item.genres.slice(0,4).map(g=>`<span>${escapeHtml(g)}</span>`).join("")}</div>` : ""}
                ${normalizeRating(item.rating) ? `<div class="vd-rate">Ocena: <b>${escapeHtml(formatRatingPl(item.rating))}</b></div>` : statusBadge(st)}
              </div>
            </div>
          </div>
          ${prog}
          ${acts ? `<div class="vd-actions">${acts}</div>` : ""}
        </div></div>
        <div class="vd-page vd-page-rest"><div class="vd-page-title">Informacje</div>
          <div class="vd-list">
            ${info ? `<div class="vl-gh">Książka</div><div class="vl-grp">${info}</div>` : ""}
            <div class="vl-gh">Moje czytanie</div><div class="vl-grp">${mine}</div>
            ${item.description ? `<div class="vl-gh">Opis</div><div class="vl-grp"><div class="vl-desc"></div></div>` : ""}
          </div>
        </div>
        <div class="vd-page vd-page-rest"><div class="vd-page-title">Moja recenzja</div>
          <div class="vd-list"><div class="vl-grp"><div class="vl-desc bk-review${item.review ? "" : " muted"}"></div></div>
          <div style="margin-top:10px"><button type="button" class="btn small secondary" id="bk-edit-review">${item.review ? "Edytuj recenzję" : "Napisz recenzję"}</button></div></div>
        </div>
      </div></div>
    </div>
    <div class="modal-footer"><div class="vd-page-dots"><button type="button" class="on" aria-label="Strona 1"></button><button type="button" aria-label="Strona 2"></button><button type="button" aria-label="Strona 3"></button></div>
      <button class="btn secondary" id="close-view-btn">Zamknij</button>
      <button class="btn" id="edit-from-view-btn">Edytuj</button>
      <button class="btn danger" id="delete-from-view-btn">Usuń</button>
    </div>`, {wide:true});
  overlay.classList.add("vd-new", "bk-view");
  overlay.querySelector(".vd-title").textContent = item.title || "(bez tytułu)";
  const orig = overlay.querySelector(".vd-orig"); if (orig) orig.textContent = item.subtitle;
  overlay.querySelector(".bk-authors").textContent = authorsText(item);
  const desc = overlay.querySelector(".vl-desc:not(.bk-review)"); if (desc) desc.textContent = item.description;
  overlay.querySelector(".bk-review").textContent = item.review || "Nie napisano jeszcze recenzji ani notatek do tej książki.";

  const pagesEl = overlay.querySelector(".vd-pages");
  const dots = overlay.querySelectorAll(".vd-page-dots button");
  dots.forEach((b,i)=>b.addEventListener("click", ()=>pagesEl.scrollTo({left: i * pagesEl.clientWidth, behavior:"smooth"})));
  pagesEl.addEventListener("scroll", ()=>{
    const i = Math.round(pagesEl.scrollLeft / Math.max(1, pagesEl.clientWidth));
    dots.forEach((b,j)=>b.classList.toggle("on", i===j));
  }, {passive:true});

  function close(){ closeOverlay(overlay); document.removeEventListener("keydown", onKey); }
  function onKey(e){
    if (!isTopOverlay(overlay)) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowRight") pagesEl.scrollBy({left: pagesEl.clientWidth, behavior:"smooth"});
    if (e.key === "ArrowLeft") pagesEl.scrollBy({left: -pagesEl.clientWidth, behavior:"smooth"});
  }
  document.addEventListener("keydown", onKey);
  const reopen = ()=>{ close(); openViewDialog(id); };

  overlay.addEventListener("click", (e)=>{ if (e.target === overlay) close(); });
  overlay.querySelector("#close-view-btn").addEventListener("click", close);
  overlay.querySelector("#edit-from-view-btn").addEventListener("click", async ()=>{ close(); await openEditDialog(id); if (findItem(id)) openViewDialog(id); });
  overlay.querySelector("#delete-from-view-btn").addEventListener("click", async ()=>{ if (await deleteItem(id)) close(); });
  const posterEl = overlay.querySelector(".bk-cover-btn");
  posterEl.addEventListener("click", async ()=>{
    if (item.cover) { openPosterLightbox(item.cover); return; }
    const c = await openCoverPicker(item);
    if (c) { item.cover = c; setDirty(true); renderAll(); reopen(); }
  });
  overlay.querySelector("#bk-edit-review").addEventListener("click", async ()=>{
    const v = await askLongText("Recenzja / notatki", item.review || "");
    if (v === null) return;
    item.review = v; setDirty(true); reopen();
    setTimeout(()=>{ const p = document.querySelector(".bk-view .vd-pages"); if (p) p.scrollTo({left: 2 * p.clientWidth}); }, 30);
  });
  overlay.querySelectorAll(".vd-act").forEach(b=>b.addEventListener("click", async ()=>{
    const act = b.dataset.act;
    if (act === "page") { if (await updateCurrentPage(id)) reopen(); return; }
    if (act === "finish") { if (await markFinished(id)) reopen(); return; }
    if (act === "start" || act === "resume") { changeStatus(item, STATUS_READING); setDirty(true); renderAll(); showToast(`Czytasz: ${item.title}`); reopen(); return; }
    if (act === "rate") { const r = await askRating(item); if (r !== null) { item.rating = r; setDirty(true); renderAll(); reopen(); } return; }
    if (act === "reread") {
      if (!await showConfirm("Czytam ponownie", `Przenieść „${item.title}” do Czytanych? Poprzednie przeczytanie zostanie zaliczone w statystykach.`)) return;
      item.rereads = (item.rereads||0) + 1;
      item.prev_reads = [...(item.prev_reads||[]), {started: item.started_date, finished: item.finished_date}];
      item.started_date = todayISODate(); item.finished_date = ""; item.current_page = 0; item.status = STATUS_READING;
      setDirty(true); renderAll(); reopen();
    }
  }));
}

// Zmiana listy + automatyczne daty (rozpoczęcia/zakończenia).
function changeStatus(item, status){
  const prev = item.status;
  item.status = status;
  if (status === STATUS_READING && !item.started_date) item.started_date = todayISODate();
  if (status === STATUS_READ) {
    if (!item.finished_date) item.finished_date = todayISODate();
    if (!item.started_date) item.started_date = item.finished_date;
    if (item.pages && item.current_page < item.pages) { logPages(item, item.pages - item.current_page, item.finished_date); item.current_page = item.pages; }
  } else if (prev === STATUS_READ) {
    item.finished_date = "";
  }
  if (status === STATUS_PLANNED && prev !== STATUS_PLANNED) { item.started_date = ""; item.current_page = 0; }
}

async function markFinished(id){
  const item = findItem(id);
  if (!item) return false;
  const r = await askRating(item, true);
  if (r === null) return false;
  changeStatus(item, STATUS_READ);
  if (r) item.rating = r;
  setDirty(true); renderAll();
  const y = new Date().getFullYear(), goal = Number((db.settings.goal||{})[y])||0;
  const n = db.items.filter(i=>i.status===STATUS_READ && finishedYear(i)===y).length;
  showToast(goal ? `Przeczytana! ${n}/${goal} w ${y} r. 🎉` : `Przeczytana: ${item.title} 🎉`);
  return true;
}

function askRating(item, finishing){
  return new Promise(resolve=>{
    const cur = normalizeRating(item.rating);
    const values = []; for (let v = 1; v <= 10; v += 0.5) values.push(v);
    const overlay = openOverlay(`
      <div class="modal-header">${finishing ? "Skończona! Jak oceniasz?" : "Oceń książkę"}</div>
      <div class="modal-body">
        <div class="msg-text" style="margin-bottom:12px;">„${escapeHtml(item.title)}”${cur ? `<br><small class="muted">Obecna ocena: ${escapeHtml(formatRatingPl(cur))}</small>` : ""}</div>
        <div class="rating-grid">${values.map(v=>`<button class="btn secondary rating-pick${Number.isInteger(v) ? "" : " half"}${cur && Math.abs(cur - v) < 0.01 ? " current" : ""}" data-r="${v}">${String(v).replace(".", ",")}</button>`).join("")}</div>
      </div>
      <div class="modal-footer">
        <button class="btn secondary" id="rate-cancel">Anuluj</button>
        <button class="btn secondary" id="rate-skip">${finishing ? "Bez oceny" : "Usuń ocenę"}</button>
      </div>`);
    function finish(v){ closeOverlay(overlay); document.removeEventListener("keydown", onKey); resolve(v); }
    function onKey(e){ if (isTopOverlay(overlay) && e.key==="Escape") finish(null); }
    overlay.querySelectorAll(".rating-pick").forEach(b=>b.addEventListener("click", ()=>finish(parseFloat(b.dataset.r))));
    overlay.querySelector("#rate-skip").addEventListener("click", ()=>finish(finishing ? (cur || 0) : 0));
    overlay.querySelector("#rate-cancel").addEventListener("click", ()=>finish(null));
    document.addEventListener("keydown", onKey);
  });
}

// Okno "Aktualna strona" (z listy i z okna informacji).
function updateCurrentPage(id){
  const item = findItem(id);
  if (!item) return Promise.resolve(false);
  return new Promise(resolve=>{
    const pages = Number(item.pages)||0;
    const overlay = openOverlay(`
      <div class="modal-header">Na której jesteś stronie?</div>
      <div class="modal-body">
        <div class="msg-text" style="margin-bottom:10px;">„${escapeHtml(item.title)}”${pages ? ` · ${pages} str.` : ""}</div>
        <div class="bk-page-in">
          <button type="button" class="btn secondary" data-d="-10">−10</button>
          <input class="entry" id="pg-input" type="number" inputmode="numeric" min="0" ${pages ? `max="${pages}"` : ""} value="${Number(item.current_page)||0}">
          <button type="button" class="btn secondary" data-d="10">+10</button>
        </div>
        <div class="bk-page-quick">${[5,20,50].map(n=>`<button type="button" class="aw-tag" data-d="${n}">+${n}</button>`).join("")}${pages ? `<button type="button" class="aw-tag" data-pct="1">%</button>` : ""}</div>
        ${pages ? `<div class="vd-bar" style="margin-top:12px"><i id="pg-bar" style="width:${bookPct(item)}%"></i></div><div class="muted bk-page-pct" id="pg-pct"></div>` : ""}
        <div class="error-text" id="pg-err"></div>
      </div>
      <div class="modal-footer">
        ${item.status === STATUS_READING ? '<button class="btn secondary" id="pg-done" style="margin-right:auto">✓ Skończona</button>' : ""}
        <button class="btn secondary" id="pg-cancel">Anuluj</button>
        <button class="btn" id="pg-ok">Zapisz</button>
      </div>`);
    const input = overlay.querySelector("#pg-input");
    const err = overlay.querySelector("#pg-err");
    const upd = ()=>{
      const v = parseInt(input.value, 10) || 0;
      const bar = overlay.querySelector("#pg-bar"), pct = overlay.querySelector("#pg-pct");
      if (bar && pages) { const p = Math.max(0, Math.min(100, Math.round(v/pages*100))); bar.style.width = p + "%"; pct.textContent = `${p}% · zostało ${Math.max(0, pages - v)} str.`; }
    };
    upd();
    setTimeout(()=>{ input.focus(); input.select(); }, 50);
    input.addEventListener("input", upd);
    overlay.querySelectorAll("[data-d]").forEach(b=>b.addEventListener("click", ()=>{
      let v = (parseInt(input.value, 10) || 0) + Number(b.dataset.d);
      v = Math.max(0, pages ? Math.min(pages, v) : v);
      input.value = v; upd();
    }));
    const pctBtn = overlay.querySelector("[data-pct]");
    if (pctBtn) pctBtn.addEventListener("click", async ()=>{
      const p = await askInt({title:"Procent", prompt:"Ile procent przeczytano (np. z czytnika)?", min:0, max:100});
      if (p !== null) { input.value = Math.round(pages * p / 100); upd(); }
    });
    function finish(v){ closeOverlay(overlay); document.removeEventListener("keydown", onKey); resolve(v); }
    function onKey(e){ if (!isTopOverlay(overlay)) return; if (e.key==="Escape") finish(false); if (e.key==="Enter") ok(); }
    function ok(){
      const v = parseInt(input.value, 10);
      if (!Number.isFinite(v) || v < 0) { err.textContent = "Wpisz numer strony."; return; }
      if (pages && v > pages) { err.textContent = `Książka ma ${pages} stron.`; return; }
      const delta = v - (Number(item.current_page)||0);
      item.current_page = v;
      logPages(item, delta);
      if (item.status === STATUS_PLANNED) changeStatus(item, STATUS_READING);
      setDirty(true); renderAll();
      if (pages && v >= pages && item.status === STATUS_READING) { finish(true); markFinished(id); return; }
      finish(true);
    }
    document.addEventListener("keydown", onKey);
    overlay.querySelector("#pg-ok").addEventListener("click", ok);
    overlay.querySelector("#pg-cancel").addEventListener("click", ()=>finish(false));
    const done = overlay.querySelector("#pg-done");
    if (done) done.addEventListener("click", async ()=>{ finish(false); await markFinished(id); });
  });
}

function askLongText(title, initial){
  return new Promise(resolve=>{
    const overlay = openOverlay(`
      <div class="modal-header">${escapeHtml(title)}</div>
      <div class="modal-body"><textarea class="entry bk-ta" id="lt-input" rows="10" placeholder="Twoje wrażenia, ulubione cytaty…"></textarea></div>
      <div class="modal-footer"><button class="btn secondary" id="lt-cancel">Anuluj</button><button class="btn" id="lt-ok">Zapisz</button></div>`, {wide:true});
    const ta = overlay.querySelector("#lt-input");
    ta.value = initial || ""; setTimeout(()=>ta.focus(), 50);
    function finish(v){ closeOverlay(overlay); resolve(v); }
    overlay.querySelector("#lt-cancel").addEventListener("click", ()=>finish(null));
    overlay.querySelector("#lt-ok").addEventListener("click", ()=>finish(ta.value.trim()));
  });
}

async function deleteItem(id){
  const item = findItem(id);
  if (!item) return false;
  const ok = await showConfirm("Usuń książkę", `Czy na pewno usunąć „${item.title||""}”?`);
  if (!ok) return false;
  db.items = db.items.filter(i=>i.id!==id);
  setDirty(true); renderAll();
  return true;
}

// ------------------------------------------------------------
// Edycja / ręczne dodawanie
// ------------------------------------------------------------
async function openEditDialog(id){
  const item = findItem(id);
  if (!item) return;
  const res = await openItemDialog({item});
  if (res) { Object.assign(item, res); setDirty(true); renderAll(); }
}

function openItemDialog({item, preset}){
  return new Promise(resolve=>{
    const isNew = !item;
    const b = migrateItems([JSON.parse(JSON.stringify(item || {...(preset||{}), id: uuidv4(), addedAt: Date.now()}))])[0];
    if (isNew && preset && preset.status) b.status = preset.status;
    const ratingOpts = [`<option value="0">—</option>`]; for (let v = 10; v >= 1; v -= 0.5) ratingOpts.push(`<option value="${v}">${String(v).replace(".",",")}</option>`);
    const overlay = openOverlay(`
      <div class="modal-header">${isNew ? "Nowa książka" : "Edytuj książkę"}</div>
      <div class="modal-body bk-form">
        <div class="bk-form-top">
          <button type="button" class="bk-ecover" id="ed-cover"></button>
          <div class="bk-form-tt">
            <input class="entry" id="ed-title" type="text" placeholder="Tytuł">
            <input class="entry" id="ed-subtitle" type="text" placeholder="Podtytuł (opcjonalnie)">
            <input class="entry" id="ed-authors" type="text" placeholder="Autor (kilku — po przecinku)">
            <div class="bk-form-btns"><button type="button" class="btn small secondary" id="ed-cover-btn">Okładka…</button><button type="button" class="btn small secondary" id="ed-fetch">Pobierz dane</button></div>
          </div>
        </div>
        <div class="tmdb-status" id="ed-status"></div>
        <div class="bk-grid">
          <label>Lista<select class="entry" id="ed-status-sel">${STATUS_ORDER.map(s=>`<option value="${s}">${escapeHtml(STATUS_LABELS[s])}</option>`).join("")}</select></label>
          <label>Ocena<select class="entry" id="ed-rating">${ratingOpts.join("")}</select></label>
          <label>Liczba stron<input class="entry" id="ed-pages" type="number" inputmode="numeric" min="0"></label>
          <label id="ed-cur-wrap">Aktualna strona<input class="entry" id="ed-cur" type="number" inputmode="numeric" min="0"></label>
          <label>Rozpoczęto<input class="entry" id="ed-start" type="date"></label>
          <label id="ed-fin-wrap">Przeczytano<input class="entry" id="ed-fin" type="date"></label>
          <label>Forma<select class="entry" id="ed-format">${Object.entries(FORMATS).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>
          <label>Data / rok wydania<input class="entry" id="ed-published" type="text" placeholder="np. 2019"></label>
          <label>Wydawnictwo<input class="entry" id="ed-publisher" type="text"></label>
          <label>ISBN<input class="entry" id="ed-isbn" type="text" inputmode="numeric"></label>
          <label>Seria / cykl<input class="entry" id="ed-series" type="text"></label>
          <label>Tom<input class="entry" id="ed-series-no" type="text" inputmode="numeric"></label>
          <label>Język<input class="entry" id="ed-lang" type="text" placeholder="pl"></label>
          <label>Czytana razy<input class="entry" id="ed-rereads" type="number" min="1"></label>
        </div>
        <label class="bk-full">Gatunki (po przecinku)<input class="entry" id="ed-genres" type="text"></label>
        <label class="bk-full">Tagi (po przecinku)<input class="entry" id="ed-tags" type="text" list="ed-tag-list" placeholder="np. prezent, biblioteka, klub książki"></label>
        <datalist id="ed-tag-list">${[...new Set(db.items.flatMap(i=>i.tags||[]))].map(t=>`<option value="${escapeHtml(t)}">`).join("")}</datalist>
        <label class="bk-full">Opis<textarea class="entry bk-ta" id="ed-desc" rows="4"></textarea></label>
        <label class="bk-full">Moja recenzja / notatki<textarea class="entry bk-ta" id="ed-review" rows="4"></textarea></label>
        <div class="error-text" id="ed-err"></div>
      </div>
      <div class="modal-footer">
        <button class="btn secondary" id="ed-cancel">Anuluj</button>
        <button class="btn" id="ed-ok">${isNew ? "Dodaj" : "Zapisz"}</button>
      </div>`, {wide:true});
    overlay.classList.add("bk-edit");
    const $ = s=>overlay.querySelector(s);
    const set = (s, v)=>{ $(s).value = v ?? ""; };
    function fill(){
      set("#ed-title", b.title); set("#ed-subtitle", b.subtitle); set("#ed-authors", (b.authors||[]).join(", "));
      set("#ed-status-sel", b.status); set("#ed-rating", String(normalizeRating(b.rating) ? Math.round(normalizeRating(b.rating)*2)/2 : 0));
      set("#ed-pages", b.pages || ""); set("#ed-cur", b.current_page || ""); set("#ed-start", b.started_date); set("#ed-fin", b.finished_date);
      set("#ed-format", b.format); set("#ed-published", b.published); set("#ed-publisher", b.publisher); set("#ed-isbn", b.isbn);
      set("#ed-series", b.series); set("#ed-series-no", b.series_no); set("#ed-lang", b.language); set("#ed-rereads", (b.rereads||0) + 1);
      set("#ed-genres", (b.genres||[]).join(", ")); set("#ed-tags", (b.tags||[]).join(", ")); set("#ed-desc", b.description); set("#ed-review", b.review);
      paintCover(); syncVis();
    }
    function paintCover(){
      const c = $("#ed-cover");
      c.innerHTML = b.cover ? `<img src="${escapeHtml(b.cover)}" alt="">` : `<span>+ okładka</span>`;
    }
    function syncVis(){
      const s = $("#ed-status-sel").value;
      $("#ed-cur-wrap").style.display = (s === STATUS_READ || s === STATUS_PLANNED) ? "none" : "";
      $("#ed-fin-wrap").style.display = s === STATUS_READ ? "" : "none";
      if (s === STATUS_READ && !$("#ed-fin").value) $("#ed-fin").value = todayISODate();
      if (s === STATUS_READING && !$("#ed-start").value) $("#ed-start").value = todayISODate();
    }
    fill();
    $("#ed-status-sel").addEventListener("change", syncVis);
    const pickCover = async ()=>{
      b.title = $("#ed-title").value.trim() || b.title; b.authors = $("#ed-authors").value.split(",").map(s=>s.trim()).filter(Boolean); b.isbn = $("#ed-isbn").value.trim();
      const c = await openCoverPicker(b);
      if (c !== null) { b.cover = c; paintCover(); }
    };
    $("#ed-cover").addEventListener("click", pickCover);
    $("#ed-cover-btn").addEventListener("click", pickCover);
    $("#ed-fetch").addEventListener("click", async ()=>{
      const st = $("#ed-status");
      const isbn = $("#ed-isbn").value.trim();
      const q = isbn || [$("#ed-title").value, $("#ed-authors").value.split(",")[0]].filter(Boolean).join(" ");
      if (!q.trim()) { st.textContent = "Wpisz tytuł albo ISBN."; st.classList.add("err"); return; }
      st.classList.remove("err"); st.textContent = "Szukam…";
      try {
        const list = await searchBooks(q);
        if (!list.length) { st.textContent = "Nic nie znaleziono."; return; }
        const hit = await pickHit(list);
        if (!hit) { st.textContent = ""; return; }
        const d = await bookDetails(hit);
        readForm();
        mergeHitInto(b, d, true);
        fill();
        st.textContent = "Uzupełniono puste pola.";
      } catch(e) { st.textContent = e.message; st.classList.add("err"); }
    });
    function readForm(){
      b.title = $("#ed-title").value.trim(); b.subtitle = $("#ed-subtitle").value.trim();
      b.authors = $("#ed-authors").value.split(",").map(s=>s.trim()).filter(Boolean);
      b.rating = normalizeRating($("#ed-rating").value);
      b.pages = parseInt($("#ed-pages").value, 10) || 0;
      b.current_page = parseInt($("#ed-cur").value, 10) || 0;
      b.started_date = $("#ed-start").value; b.finished_date = $("#ed-fin").value;
      b.format = $("#ed-format").value; b.published = $("#ed-published").value.trim(); b.publisher = $("#ed-publisher").value.trim();
      b.isbn = $("#ed-isbn").value.trim(); b.series = $("#ed-series").value.trim(); b.series_no = $("#ed-series-no").value.trim();
      b.language = $("#ed-lang").value.trim(); b.rereads = Math.max(0, (parseInt($("#ed-rereads").value, 10) || 1) - 1);
      b.genres = $("#ed-genres").value.split(",").map(s=>s.trim()).filter(Boolean);
      b.tags = $("#ed-tags").value.split(",").map(s=>s.trim()).filter(Boolean);
      b.description = $("#ed-desc").value.trim(); b.review = $("#ed-review").value.trim();
    }
    function finish(v){ closeOverlay(overlay); document.removeEventListener("keydown", onKey); resolve(v); }
    function onKey(e){ if (isTopOverlay(overlay) && e.key==="Escape") finish(null); }
    document.addEventListener("keydown", onKey);
    $("#ed-cancel").addEventListener("click", ()=>finish(null));
    $("#ed-ok").addEventListener("click", ()=>{
      const prevPage = item ? Number(item.current_page)||0 : 0;
      readForm();
      if (!b.title) { $("#ed-err").textContent = "Podaj tytuł."; $("#ed-title").focus(); return; }
      if (b.pages && b.current_page > b.pages) { $("#ed-err").textContent = "Aktualna strona jest większa niż liczba stron."; return; }
      const newStatus = $("#ed-status-sel").value;
      if (b.current_page !== prevPage && newStatus !== STATUS_READ) logPages(b, b.current_page - prevPage);
      b.status = item ? item.status : b.status;
      if (newStatus !== b.status || isNew) {
        const fin = b.finished_date;
        if (isNew) b.status = STATUS_PLANNED;
        changeStatus(b, newStatus);
        if (fin) b.finished_date = fin;
      }
      if (b.status === STATUS_READ && b.pages && b.current_page < b.pages) b.current_page = b.pages;
      finish(b);
    });
  });
}

// Wybór jednego wyniku wyszukiwania (Edycja → Pobierz dane).
function pickHit(list){
  return new Promise(resolve=>{
    const overlay = openOverlay(`<div class="modal-header">Wybierz wydanie</div><div class="modal-body"><div class="aw-res" id="ph-res"></div></div><div class="modal-footer"><button class="btn secondary" id="ph-cancel">Anuluj</button></div>`);
    const res = overlay.querySelector("#ph-res");
    for (const h of list) res.appendChild(hitRow(h, ()=>{ closeOverlay(overlay); resolve(h); }));
    overlay.querySelector("#ph-cancel").addEventListener("click", ()=>{ closeOverlay(overlay); resolve(null); });
  });
}

// Uzupełnia pola książki danymi z wyszukiwarki (onlyEmpty = nie nadpisuj).
function mergeHitInto(b, h, onlyEmpty){
  const put = (k, v)=>{ if (v == null || v === "" || (Array.isArray(v) && !v.length)) return; if (onlyEmpty && b[k] && !(Array.isArray(b[k]) && !b[k].length)) return; b[k] = v; };
  put("title", h.title); put("subtitle", h.subtitle); put("authors", h.authors);
  put("pages", h.pages); put("published", h.published || h.year); put("publisher", h.publisher);
  put("isbn", h.isbn); put("language", h.language); put("genres", h.genres); put("description", h.description);
  put("cover", h.coverLarge || h.cover); put("gb_id", h.gb_id); put("ol_key", h.ol_key);
}

function hitRow(h, onPick, have){
  const row = document.createElement("button");
  row.type = "button"; row.className = "aw-r";
  row.innerHTML = `${h.cover ? `<img src="${escapeHtml(h.cover)}" alt="" loading="lazy">` : `<span class="aw-ph"></span>`}<span class="aw-rt"><b></b><small class="bk-hit-a"></small><small></small></span>${have ? `<span class="aw-have gs-st gs-${escapeHtml(have.status)}">${escapeHtml(STATUS_SHORT[have.status]||"")}</span>` : ""}`;
  const img = row.querySelector("img");
  if (img) img.addEventListener("error", ()=>{ const s = document.createElement("span"); s.className = "aw-ph"; img.replaceWith(s); });
  row.querySelector("b").textContent = h.title + (h.subtitle ? `. ${h.subtitle}` : "");
  row.querySelector(".bk-hit-a").textContent = (h.authors||[]).join(", ");
  row.querySelectorAll("small")[1].textContent = [h.year, h.publisher, h.pages ? `${h.pages} str.` : "", h.language && h.language !== "pl" ? langName(h.language) : ""].filter(Boolean).join(" · ");
  row.addEventListener("click", onPick);
  return row;
}
