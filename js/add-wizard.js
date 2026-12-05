// ============================================================
// add-wizard.js — dodawanie książki (jak kreator w tv_db):
// 1) na którą listę, 2) formularz z danymi wpisywanymi ręcznie
// ============================================================

function normTitleKey(s){ return String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/ł/g,"l").replace(/[^a-z0-9]+/g,""); }
function cleanIsbn(s){ return String(s||"").replace(/[^0-9Xx]/g, "").toUpperCase(); }

// Ta sama książka już w bazie (ISBN albo tytuł + pierwszy autor).
function findSameBook(b, excludeId){
  const isbn = cleanIsbn(b.isbn);
  const k = normTitleKey(b.title) + "|" + normTitleKey((b.authors||[])[0]);
  return db.items.find(i=>i.id !== excludeId && ((isbn && cleanIsbn(i.isbn) === isbn) || (normTitleKey(i.title) + "|" + normTitleKey((i.authors||[])[0])) === k)) || null;
}

function openAddWizard(opts){
  let status = (activeMain === "books" && activeStatus) ? activeStatus : STATUS_READING;
  const overlay = openOverlay(`<div class="aw" id="aw">
    <div class="aw-hd"><span class="aw-sp"></span><button type="button" class="aw-cancel" id="aw-cancel">Anuluj</button></div>
    <div class="aw-steps"><i class="on"></i><i></i></div>
    <div class="aw-body" id="aw-body"></div>
    <div class="aw-foot" id="aw-foot"></div>
  </div>`);
  overlay.querySelector(".modal").classList.add("aw-modal", "aw-short");
  const body = overlay.querySelector("#aw-body");
  const foot = overlay.querySelector("#aw-foot");
  function close(){ closeOverlay(overlay); document.removeEventListener("keydown", onKey); }
  function onKey(e){ if (isTopOverlay(overlay) && e.key === "Escape") close(); }
  document.addEventListener("keydown", onKey);
  overlay.querySelector("#aw-cancel").addEventListener("click", close);

  function render(){
    body.innerHTML = `<div class="aw-q">Na którą listę?</div>
      <div class="aw-stl">${STATUS_ORDER.map(s=>`<button type="button" class="aw-st${s===status?" on":""}" data-s="${s}"><span class="aw-dot" style="background:${STATUS_INFO[s].color}"></span><span class="aw-stt">${escapeHtml(STATUS_LABELS[s])}<small>${escapeHtml(STATUS_INFO[s].sub)}</small></span><span class="aw-radio"></span></button>`).join("")}</div>`;
    body.querySelectorAll(".aw-st").forEach(b=>{
      b.addEventListener("click", ()=>{ status = b.dataset.s; render(); });
      b.addEventListener("dblclick", ()=>{ status = b.dataset.s; next(); });
    });
  }
  async function next(){
    close();
    const preset = {status};
    if (opts && opts.title) preset.title = opts.title;
    const result = await openItemDialog({item:null, preset});
    if (!result) return;
    db.items.push(result);
    setDirty(true);
    if (activeMain !== "books" || activeStatus !== result.status) { switchMainTab("books"); switchStatusTab(result.status); }
    renderAll();
    showToast(`Dodano: ${result.title}`);
  }
  foot.innerHTML = `<button type="button" class="btn aw-main" id="aw-next">Dalej: wpisz dane ›</button>`;
  foot.querySelector("#aw-next").addEventListener("click", next);
  render();
}
