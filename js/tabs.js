// ============================================================
// tabs.js — przełączanie zakładek (Książki / Notatki / Statystyki /
// Ustawienia) i list statusowych; przesuwanie palcem między listami
// ============================================================

function initTabs(){
  document.querySelectorAll("#main-tabs .tab-btn").forEach(btn=>btn.addEventListener("click", ()=>switchMainTab(btn.dataset.main)));
  document.getElementById("btn-settings").addEventListener("click", ()=>switchMainTab("settings"));
  document.getElementById("btn-stats").addEventListener("click", ()=>switchMainTab("stats"));

  const bar = document.getElementById("subtabs-books");
  const content = document.getElementById("subcontent-books");
  for (const status of STATUS_ORDER) {
    const btn = document.createElement("button");
    btn.className = "tab-btn";
    btn.textContent = STATUS_LABELS[status];
    btn.dataset.status = status;
    btn.addEventListener("click", ()=>switchStatusTab(status));
    bar.appendChild(btn);
    const pane = document.createElement("div");
    pane.className = "status-pane";
    pane.id = `pane-${status}`;
    pane.innerHTML = `<div class="filter-bar" style="display:none;"></div><div class="table-wrap"><table class="data"><thead></thead><tbody></tbody></table><div class="poster-grid" style="display:none;"></div></div>`;
    content.appendChild(pane);
  }
  initNotesAutosave();
  switchStatusTab(STATUS_READING);
  switchMainTab("books");
  switchStatsTab("general");
}

function switchMainTab(main){
  activeMain = main;
  document.querySelectorAll("#main-tabs .tab-btn").forEach(b=>b.classList.toggle("active", b.dataset.main===main));
  document.querySelectorAll("#main-content > .type-tab").forEach(t=>t.classList.remove("active"));
  const tab = document.getElementById(`tab-${main}`);
  if (tab) tab.classList.add("active");
  document.getElementById("button-bar-sort-row").style.display = main === "books" ? "" : "none";
  if (main === "stats") renderStats();
  if (main === "notes") renderNotesTab();
  if (main === "settings") { renderSettingsSummary(); renderStorageInfo(); }
}

function switchStatusTab(status){
  activeStatus = status;
  document.querySelectorAll("#subtabs-books .tab-btn").forEach(b=>b.classList.toggle("active", b.dataset.status===status));
  document.querySelectorAll("#subcontent-books .status-pane").forEach(p=>p.classList.toggle("active", p.id === `pane-${status}`));
  renderTable(status);
  updateFilterButton();
}

(function initListSwipe(){
  const area = document.getElementById("subcontent-books");
  let x0 = 0, y0 = 0, t0 = 0, track = false;
  area.addEventListener("touchstart", (e)=>{
    track = false;
    if (e.touches.length !== 1) return;
    for (let el = e.target; el && el !== area; el = el.parentElement) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return;
    }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); track = true;
  }, {passive:true, capture:true});
  area.addEventListener("touchend", (e)=>{
    if (!track) return; track = false;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.6 || Date.now() - t0 > 700) return;
    const i = STATUS_ORDER.indexOf(activeStatus), j = dx < 0 ? i + 1 : i - 1;
    if (j < 0 || j >= STATUS_ORDER.length) return;
    switchStatusTab(STATUS_ORDER[j]);
    if (typeof refreshMenuTitle === "function") refreshMenuTitle();
    const pane = area.querySelector(".status-pane.active");
    if (pane) { pane.classList.remove("swipe-in-l","swipe-in-r"); void pane.offsetWidth; pane.classList.add(dx < 0 ? "swipe-in-l" : "swipe-in-r"); }
  }, {passive:true, capture:true});
})();
