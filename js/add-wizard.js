// ============================================================
// add-wizard.js — kreator dodawania książki (jak w tv_db):
// 1) na którą listę, 2) wyszukaj (tytuł/autor/ISBN, skan kodu), 3) potwierdź
// ============================================================

const AW_ICON_BOOK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7"/></svg>`;
const AW_ICON_SCAN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M7 8v8M10 8v8M13 8v8M16 8v8"/></svg>`;
const canScanBarcodes = typeof window !== "undefined" && "BarcodeDetector" in window && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

function findSameBook(h){
  const isbn = cleanIsbn(h.isbn);
  const k = hitKey(h);
  return db.items.find(i=>(isbn && cleanIsbn(i.isbn) === isbn) || (h.gb_id && i.gb_id === h.gb_id) || hitKey(i) === k) || null;
}

function openAddWizard(opts){
  let status = (activeMain === "books" && activeStatus) ? activeStatus : STATUS_READING;
  let hit = null, step = 1, searchSeq = 0, lastQuery = (opts && opts.query) || "";

  const overlay = openOverlay(`<div class="aw" id="aw">
    <div class="aw-hd"><button type="button" class="aw-back" id="aw-back">‹ Wstecz</button><span class="aw-sp"></span><button type="button" class="aw-cancel" id="aw-cancel">Anuluj</button></div>
    <div class="aw-steps"><i></i><i></i><i></i></div>
    <div class="aw-body" id="aw-body"></div>
    <div class="aw-foot" id="aw-foot"></div>
  </div>`);
  const modal = overlay.querySelector(".modal");
  modal.classList.add("aw-modal");
  const body = overlay.querySelector("#aw-body");
  const foot = overlay.querySelector("#aw-foot");
  const backBtn = overlay.querySelector("#aw-back");

  function close(){ closeOverlay(overlay); document.removeEventListener("keydown", onKey); }
  function onKey(e){ if (isTopOverlay(overlay) && e.key === "Escape") close(); }
  document.addEventListener("keydown", onKey);
  overlay.querySelector("#aw-cancel").addEventListener("click", close);
  backBtn.addEventListener("click", ()=>{ if (step > 1) { step--; render(); } });

  function render(){
    body.classList.remove("aw-hero-mode");
    overlay.querySelectorAll(".aw-steps i").forEach((el, i)=>el.classList.toggle("on", i < step));
    backBtn.style.visibility = step > 1 ? "visible" : "hidden";
    if (step === 1) renderStep1(); else if (step === 2) renderStep2(); else renderStep3();
  }

  function renderStep1(){
    body.innerHTML = `<div class="aw-q">Na którą listę?</div>
      <div class="aw-stl">${STATUS_ORDER.slice(0,3).concat(STATUS_ORDER.slice(3)).map(s=>`<button type="button" class="aw-st${s===status?" on":""}" data-s="${s}"><span class="aw-dot" style="background:${STATUS_INFO[s].color}"></span><span class="aw-stt">${escapeHtml(STATUS_LABELS[s])}<small>${escapeHtml(STATUS_INFO[s].sub)}</small></span><span class="aw-radio"></span></button>`).join("")}</div>`;
    body.querySelectorAll(".aw-st").forEach(b=>b.addEventListener("click", ()=>{ status = b.dataset.s; renderStep1(); }));
    foot.innerHTML = `<button type="button" class="btn aw-main" id="aw-next">Dalej: wyszukaj książkę ›</button>`;
    foot.querySelector("#aw-next").addEventListener("click", ()=>{ step = 2; render(); });
  }

  function renderStep2(){
    body.innerHTML = `<div class="aw-q">Jaka książka?</div>
      <div class="aw-sb"><span class="aw-sbi">⌕</span><input type="search" id="aw-q" placeholder="Tytuł, autor lub ISBN" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">${canScanBarcodes ? `<button type="button" class="aw-scan" id="aw-scan" aria-label="Skanuj kod kreskowy">${AW_ICON_SCAN}</button>` : ""}</div>
      <div class="aw-res" id="aw-res"></div>`;
    foot.innerHTML = `<button type="button" class="btn secondary aw-main" id="aw-manual">Wpisz ręcznie</button>`;
    foot.querySelector("#aw-manual").addEventListener("click", ()=>{ close(); openManual(null); });
    const q = body.querySelector("#aw-q");
    const res = body.querySelector("#aw-res");
    let t = null;
    q.addEventListener("input", ()=>{ clearTimeout(t); t = setTimeout(()=>runSearch(q.value, res), 450); });
    q.addEventListener("keydown", (e)=>{ if (e.key === "Enter") { clearTimeout(t); runSearch(q.value, res); q.blur(); } });
    const scan = body.querySelector("#aw-scan");
    if (scan) scan.addEventListener("click", async ()=>{
      const code = await scanBarcode();
      if (code) { q.value = code; runSearch(code, res); }
    });
    if (lastQuery) { q.value = lastQuery; runSearch(lastQuery, res); }
    else setTimeout(()=>q.focus(), 60);
    if (!lastQuery) res.innerHTML = `<div class="aw-note">Wyszukiwanie w Google Books i Open Library.${canScanBarcodes ? " Możesz też zeskanować kod kreskowy z tyłu książki." : ""}</div>`;
  }

  async function runSearch(text, res){
    const seq = ++searchSeq;
    const query = String(text||"").trim();
    lastQuery = query;
    if (!query) { res.innerHTML = ""; return; }
    res.innerHTML = `<div class="aw-note">Szukam…</div>`;
    const draw = ({list, pending, errors})=>{
      if (seq !== searchSeq) return;
      res.innerHTML = "";
      const notes = [];
      if (pending.length) notes.push(`Szukam jeszcze w: ${pending.join(", ")}…`);
      for (const [name, e] of Object.entries(errors)) notes.push(e.quota ? e.message : `${name}: ${e.message}`);
      if (!list.length && !pending.length) notes.push(Object.keys(errors).length ? "Nie udało się wyszukać. Spróbuj za chwilę albo dodaj ręcznie." : "Nic nie znaleziono. Spróbuj innej pisowni (np. bez polskich znaków) albo dodaj ręcznie.");
      for (const r of list) {
        const have = findSameBook(r);
        res.appendChild(hitRow(r, async ()=>{
          if (have) {
            const ok = await showConfirm("Już masz tę książkę", `„${have.title}” jest już w bazie (${STATUS_LABELS[have.status]}). Dodać mimo to?`);
            if (!ok) return;
          }
          hit = r; step = 3; render();
        }, have));
      }
      if (notes.length) {
        const n = document.createElement("div");
        n.className = "aw-note" + (!list.length && !pending.length && Object.keys(errors).length ? " err" : "");
        n.textContent = notes.join(" · ");
        if (list.length) res.appendChild(n); else res.prepend(n);
      }
    };
    try { await searchBooks(query, draw); }
    catch(err) { /* komunikat już pokazany przez draw() */ }
  }

  function renderStep3(){
    body.classList.add("aw-hero-mode");
    const paint = (h)=>{
      const cover = h.coverLarge || h.cover;
      body.innerHTML = `<div class="vd-pages aw-pages"><div class="vd-page vd-page-hero aw-hero"><div class="vd-hero"><div class="vd-top${cover ? " has-bg" : ""}">
          ${cover ? `<div class="vd-bg" style="background-image:url('${escapeHtml(h.cover)}')"></div>` : ""}
          <div class="vd-top-in">
            <button type="button" class="vd-poster bk-cover-btn" id="aw-cover" title="Zmień okładkę">${cover ? `<img src="${escapeHtml(cover)}" alt="Okładka">` : `<span>+ okładka</span>`}</button>
            <div class="vd-info"><div class="vd-title"></div><div class="vd-meta bk-authors"></div><div class="vd-meta" id="aw-fi"></div>
              <button type="button" class="btn small secondary" id="aw-chg-cover">Zmień okładkę</button></div>
          </div></div></div></div>
        <div class="vd-page vd-page-rest aw-rest"><div class="vd-page-title">Informacje</div><div class="aw-vl"></div></div></div>`;
      body.querySelector(".vd-title").textContent = h.title + (h.subtitle ? `. ${h.subtitle}` : "");
      body.querySelector(".bk-authors").textContent = (h.authors||[]).join(", ");
      body.querySelector("#aw-fi").textContent = [h.year, h.pages ? `${h.pages} str.` : ""].filter(Boolean).join(" · ");
      const rows = [vlRow("Wydawnictwo", escapeHtml(h.publisher)), vlRow("Wydanie", escapeHtml(h.published)), vlRow("Strony", h.pages ? String(h.pages) : ""),
        vlRow("Język", escapeHtml(langName(h.language))), vlRow("ISBN", escapeHtml(h.isbn)), vlRow("Gatunki", escapeHtml((h.genres||[]).join(", "))),
        vlRow("Źródło", h.src === "google" ? "Google Books" : "Open Library")].join("");
      const vl = body.querySelector(".aw-vl");
      vl.innerHTML = `<div class="vl-gh">Szczegóły</div><div class="vl-grp">${rows}</div>${h.description ? `<div class="vl-gh">Opis</div><div class="vl-grp"><div class="vl-desc"></div></div>` : ""}`;
      const d = vl.querySelector(".vl-desc"); if (d) d.textContent = h.description;
      const change = async ()=>{
        const c = await openCoverPicker({...h, cover: h.coverLarge || h.cover});
        if (c !== null) { h.cover = c; h.coverLarge = c; paint(h); }
      };
      body.querySelector("#aw-cover").addEventListener("click", change);
      body.querySelector("#aw-chg-cover").addEventListener("click", change);
      const pagesEl = body.querySelector(".aw-pages");
      const dots = foot.querySelectorAll(".aw-dots button");
      dots.forEach((b,i)=>b.addEventListener("click", ()=>pagesEl.scrollTo({left: i * pagesEl.clientWidth, behavior:"smooth"})));
      pagesEl.addEventListener("scroll", ()=>{ const i = Math.round(pagesEl.scrollLeft / Math.max(1, pagesEl.clientWidth)); dots.forEach((b,j)=>b.classList.toggle("on", i===j)); }, {passive:true});
    };
    foot.innerHTML = `<div class="vd-page-dots aw-dots"><button type="button" class="on" aria-label="Strona 1"></button><button type="button" aria-label="Strona 2"></button></div><div class="aw-two"><button type="button" class="btn secondary aw-main" id="aw-edit">Edytuj…</button><button type="button" class="btn aw-main" id="aw-add">✓ Dodaj</button></div>`;
    paint(hit);
    const want = hit;
    bookDetails(hit).then(d=>{ if (hit === want && step === 3 && body.isConnected) { Object.assign(hit, d, {cover: hit.cover, coverLarge: hit.coverLarge || d.coverLarge}); paint(hit); } }).catch(()=>{});
    foot.querySelector("#aw-edit").addEventListener("click", ()=>{ close(); openManual(hit); });
    foot.querySelector("#aw-add").addEventListener("click", ()=>quickAdd(hit));
  }

  async function quickAdd(h){
    const b = migrateItems([{id: uuidv4(), addedAt: Date.now(), status: STATUS_PLANNED}])[0];
    mergeHitInto(b, h, false);
    if (h.cover && h.cover.startsWith("data:")) b.cover = h.cover;
    if (status === STATUS_READ) {
      const r = await askRating(b, true);
      if (r === null) return;
      b.rating = r;
    }
    changeStatus(b, status);
    db.items.push(b);
    setDirty(true);
    close();
    if (activeMain !== "books" || activeStatus !== status) { switchMainTab("books"); switchStatusTab(status); }
    renderAll();
    showToast(`Dodano: ${b.title}`);
  }

  async function openManual(h){
    const preset = {status};
    if (h) { const tmp = migrateItems([{}])[0]; mergeHitInto(tmp, h, false); Object.assign(preset, tmp); delete preset.id; }
    const result = await openItemDialog({item:null, preset});
    if (result) {
      db.items.push(result);
      setDirty(true);
      if (activeMain !== "books" || activeStatus !== result.status) { switchMainTab("books"); switchStatusTab(result.status); }
      renderAll();
      showToast(`Dodano: ${result.title}`);
    }
  }

  if (opts && opts.query) { step = 2; }
  render();
}

// Skaner kodu kreskowego (ISBN / EAN-13) — działa w Chrome na Androidzie.
async function scanBarcode(){
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}}); }
  catch(e) { await showAlert("Aparat niedostępny", "Nie udało się uruchomić aparatu: " + (e.message || e), "error"); return null; }
  return new Promise(resolve=>{
    const overlay = openOverlay(`<div class="modal-header">Skanuj kod kreskowy</div>
      <div class="modal-body"><div class="bk-scan"><video playsinline muted autoplay></video><i></i></div><div class="aw-note">Skieruj aparat na kod z tyłu książki (ISBN).</div></div>
      <div class="modal-footer"><button class="btn secondary" id="sc-cancel">Anuluj</button></div>`);
    const video = overlay.querySelector("video");
    video.srcObject = stream;
    let done = false;
    const det = new BarcodeDetector({formats:["ean_13","ean_8","upc_a","code_128"]});
    function finish(v){ if (done) return; done = true; stream.getTracks().forEach(t=>t.stop()); closeOverlay(overlay); resolve(v); }
    overlay.querySelector("#sc-cancel").addEventListener("click", ()=>finish(null));
    (async function loop(){
      while (!done) {
        try {
          if (video.readyState >= 2) {
            const codes = await det.detect(video);
            const c = codes.map(x=>x.rawValue).find(v=>/^97[89]\d{10}$/.test(v)) || codes.map(x=>x.rawValue).find(v=>/^\d{10,13}$/.test(v));
            if (c) { if (navigator.vibrate) navigator.vibrate(60); finish(c); return; }
          }
        } catch(e) {}
        await new Promise(r=>setTimeout(r, 250));
      }
    })();
  });
}
