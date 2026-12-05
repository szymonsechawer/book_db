// ============================================================
// search.js — wyszukiwanie we własnej bazie (tytuł, autor, seria, #tag)
// ============================================================

function foldPl(s){ return String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l"); }

function matchesSearch(i, q){
  const query = foldPl(q).trim();
  if (!query) return true;
  if (query.startsWith("#")) {
    const tokens = query.replace(/#/g, " ").split(/[,\s]+/).filter(Boolean);
    const hay = foldPl((i.tags||[]).join(" "));
    return tokens.every(t=>hay.includes(t));
  }
  const hay = foldPl([i.title, i.subtitle, authorsText(i), i.series, i.isbn, i.publisher, (i.tags||[]).join(" ")].join(" "));
  return query.split(/[,\s]+/).filter(Boolean).every(t=>hay.includes(t));
}

function renderGlobalSearch(){
  const on = !!searchQuery.trim();
  document.body.classList.toggle("gsearch-on", on);
  const body = document.getElementById("gs-body");
  body.innerHTML = "";
  if (!on) return;
  const items = db.items.filter(i=>matchesSearch(i, searchQuery))
    .sort((a,b)=>STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || compareKeys(a.title, b.title));
  document.getElementById("gs-head").textContent = `Wyniki (${items.length})`;
  if (!items.length) {
    body.innerHTML = `<tr class="empty-row"><td colspan="2">Nic nie znaleziono w Twojej bazie.<br><button type="button" class="btn small" id="gs-web" style="margin-top:10px">Szukaj „${escapeHtml(searchQuery.trim())}” w internecie</button></td></tr>`;
    body.querySelector("#gs-web").addEventListener("click", ()=>openAddWizard({query: searchQuery.trim()}));
    return;
  }
  for (const it of items) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td class="col-title"><div class="title-row-wrap"></div></td>
      <td class="col-gs"><span class="gs-st gs-${escapeHtml(it.status)}">${escapeHtml(STATUS_SHORT[it.status]||"")}</span></td>`;
    tr.querySelector(".title-row-wrap").replaceWith(titleCell(it, db.settings.view === "covers" ? "covers" : "list"));
    tr.addEventListener("click", ()=>openViewDialog(it.id));
    body.appendChild(tr);
  }
}

(function initSearch(){
  const input = document.getElementById("search-input");
  const clear = document.getElementById("search-clear-btn");
  let t = null;
  input.addEventListener("input", ()=>{
    clear.style.display = input.value ? "" : "none";
    clearTimeout(t);
    t = setTimeout(()=>{ searchQuery = input.value; renderGlobalSearch(); }, 120);
  });
  clear.addEventListener("click", ()=>{ input.value = ""; input.dispatchEvent(new Event("input", {bubbles:true})); input.focus(); });
})();
