// ============================================================
// cover-picker.js — wybór okładki: wyszukane wydania (Google Books,
// Open Library), zdjęcie z aparatu/galerii albo adres URL.
// Zwraca: nowy adres/obraz, "" (usuń okładkę) lub null (anuluj).
// ============================================================

function openCoverPicker(book){
  return new Promise(resolve=>{
    const overlay = openOverlay(`
      <div class="modal-header">Okładka</div>
      <div class="modal-body cp-body">
        <div class="cp-actions">
          <label class="btn secondary cp-act"><input type="file" accept="image/*" id="cp-file" hidden>📷 Zdjęcie / galeria</label>
          <button type="button" class="btn secondary cp-act" id="cp-url">🔗 Adres URL</button>
        </div>
        <div class="cp-search">
          <input class="entry" id="cp-q" type="text" placeholder="Tytuł i autor" autocomplete="off">
          <button type="button" class="btn small" id="cp-go">Szukaj</button>
        </div>
        <div class="cp-status aw-note" id="cp-status">Szukam okładek…</div>
        <div class="cp-grid" id="cp-grid"></div>
      </div>
      <div class="modal-footer">
        ${book.cover ? '<button class="btn danger-outline" id="cp-remove">Usuń okładkę</button>' : ""}
        <button class="btn secondary" id="cp-cancel">Anuluj</button>
      </div>`, {wide:true});
    overlay.classList.add("cp-overlay");
    const grid = overlay.querySelector("#cp-grid");
    const status = overlay.querySelector("#cp-status");
    const q = overlay.querySelector("#cp-q");
    q.value = [book.title, (book.authors||[])[0]].filter(Boolean).join(" ");

    function finish(v){ closeOverlay(overlay); document.removeEventListener("keydown", onKey); resolve(v); }
    function onKey(e){ if (isTopOverlay(overlay) && e.key === "Escape") finish(null); }
    document.addEventListener("keydown", onKey);
    overlay.querySelector("#cp-cancel").addEventListener("click", ()=>finish(null));
    const rm = overlay.querySelector("#cp-remove");
    if (rm) rm.addEventListener("click", ()=>finish(""));

    overlay.querySelector("#cp-file").addEventListener("change", async (e)=>{
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try { finish(await imageFileToDataUrl(f)); }
      catch(err) { status.textContent = err.message; status.classList.add("err"); }
    });
    overlay.querySelector("#cp-url").addEventListener("click", async ()=>{
      const v = await askText({title:"Adres okładki", prompt:"Wklej link do obrazka (https://…):", initial:""});
      if (v && /^https?:\/\//i.test(v.trim())) finish(v.trim());
    });

    let seq = 0;
    async function run(){
      const my = ++seq;
      grid.innerHTML = ""; status.classList.remove("err");
      status.textContent = "Szukam okładek…";
      const parts = q.value.trim();
      const query = {...book};
      if (parts && parts !== [book.title, (book.authors||[])[0]].filter(Boolean).join(" ")) { query.title = parts; query.authors = []; query.ol_key = ""; query.isbn = ""; }
      let list = [];
      try { list = await findCovers(query); } catch(e) { if (my === seq) { status.textContent = e.message; status.classList.add("err"); } return; }
      if (my !== seq) return;
      status.textContent = list.length ? `Znaleziono ${list.length}. Dotknij, aby wybrać.` : "Nie znaleziono okładek — spróbuj zmienić zapytanie albo zrób zdjęcie.";
      for (const c of list) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "cp-tile";
        b.innerHTML = `<img alt="" loading="lazy"><small></small>`;
        const img = b.querySelector("img");
        img.src = c.thumb;
        // Open Library zwraca 1×1 px dla brakujących okładek — takie ukrywamy.
        img.addEventListener("load", ()=>{ if (img.naturalWidth < 20) b.remove(); });
        img.addEventListener("error", ()=>b.remove());
        b.querySelector("small").textContent = c.label;
        b.addEventListener("click", ()=>{
          // Najpierw spróbuj wersji w większej rozdzielczości.
          status.textContent = "Wczytuję…";
          const test = new Image();
          test.onload = ()=>finish(test.naturalWidth >= 20 ? c.full : c.thumb);
          test.onerror = ()=>finish(c.thumb);
          test.src = c.full;
        });
        grid.appendChild(b);
      }
    }
    overlay.querySelector("#cp-go").addEventListener("click", run);
    q.addEventListener("keydown", (e)=>{ if (e.key === "Enter") run(); });
    run();
  });
}
