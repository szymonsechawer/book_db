// ============================================================
// cover-picker.js — okładka z własnego zdjęcia / zrzutu ekranu
// (z przycinaniem) albo z adresu URL.
// Zwraca: nowy obraz/adres, "" (usuń okładkę) lub null (anuluj).
// ============================================================

function openCoverPicker(book){
  return new Promise(resolve=>{
    const overlay = openOverlay(`
      <div class="modal-header">Okładka</div>
      <div class="modal-body">
        ${book.cover ? `<div class="cp-cur"><img src="${escapeHtml(book.cover)}" alt=""></div>` : ""}
        <div class="cp-list">
          <label class="btn secondary cp-act"><input type="file" accept="image/*" id="cp-file" hidden>📷 Zdjęcie lub zrzut ekranu</label>
          <button type="button" class="btn secondary cp-act" id="cp-url">🔗 Adres obrazka (URL)</button>
        </div>
        <div class="aw-note">Zrzut ekranu ze sklepu możesz przyciąć do samej okładki.</div>
        <div class="aw-note err" id="cp-err" hidden></div>
      </div>
      <div class="modal-footer">
        ${book.cover ? '<button class="btn danger-outline" id="cp-remove" style="margin-right:auto">Usuń okładkę</button>' : ""}
        <button class="btn secondary" id="cp-cancel">Anuluj</button>
      </div>`);
    function finish(v){ closeOverlay(overlay); document.removeEventListener("keydown", onKey); resolve(v); }
    function onKey(e){ if (isTopOverlay(overlay) && e.key === "Escape") finish(null); }
    document.addEventListener("keydown", onKey);
    overlay.querySelector("#cp-cancel").addEventListener("click", ()=>finish(null));
    const rm = overlay.querySelector("#cp-remove");
    if (rm) rm.addEventListener("click", ()=>finish(""));
    overlay.querySelector("#cp-file").addEventListener("change", async (e)=>{
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      try { const v = await imageFileToDataUrl(f); if (v) finish(v); }
      catch(err) { const el = overlay.querySelector("#cp-err"); el.hidden = false; el.textContent = err.message; }
    });
    overlay.querySelector("#cp-url").addEventListener("click", async ()=>{
      const v = await askText({title:"Adres okładki", prompt:"Wklej link do obrazka (https://…):", initial:""});
      if (v && /^https?:\/\//i.test(v.trim())) finish(v.trim());
    });
  });
}
