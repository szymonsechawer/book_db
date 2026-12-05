// ============================================================
// menu.js — tryb "menu hamburger" (jak w tv_db): wszystkie przyciski
// i listy są w wysuwanym menu, a na ekranie zostaje tylko lista książek.
// ============================================================
(function(){
  const iconOf = (id)=>{ const img = document.querySelector(`#${id} img`); return img ? img.src : ""; };
  const ICONS = {add:iconOf("btn-add"), view:iconOf("btn-view"), save:iconOf("btn-save"), open:iconOf("btn-open"), stats:iconOf("btn-stats"), settings:iconOf("btn-settings")};

  const top = document.createElement("div");
  top.id = "menu-topbar";
  top.innerHTML = `
    <button type="button" class="menu-icon-btn" id="menu-open" aria-label="Menu"><span class="hamburger"><i></i><i></i><i></i></span></button>
    <div class="menu-title" id="menu-title"></div>
    <button type="button" class="menu-icon-btn" id="menu-search" aria-label="Szukaj">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>
    </button>`;
  const app = document.getElementById("app");
  app.insertBefore(top, app.firstChild);

  const drawer = document.createElement("div");
  drawer.id = "menu-drawer";
  drawer.innerHTML = `<div class="menu-backdrop"></div><nav class="menu-panel" aria-label="Menu"><div class="menu-panel-head"><span>book_db</span><button type="button" class="menu-close" aria-label="Zamknij">×</button></div><div class="menu-items"></div></nav>`;
  document.body.appendChild(drawer);
  const itemsEl = drawer.querySelector(".menu-items");

  const countFor = (status)=>db.items.filter(i=>i.status===status).length;
  function locationTitle(){
    if (activeMain === "books") return `Książki · ${STATUS_LABELS[activeStatus]}`;
    return ({notes:"Notatki", stats:"Statystyki", settings:"Ustawienia"})[activeMain] || "";
  }
  function section(label){ const h = document.createElement("div"); h.className = "menu-section"; h.textContent = label; itemsEl.appendChild(h); }
  function item({label, icon, count, active, onClick, dot}){
    const b = document.createElement("button");
    b.type = "button";
    b.className = "menu-item" + (active ? " active" : "");
    b.innerHTML = `${icon ? `<img src="${icon}" alt="">` : `<span class="menu-dot"${dot ? ` style="background:${dot}"` : ""}></span>`}<span class="menu-label"></span>${count!=null ? `<span class="menu-count">${count}</span>` : ""}`;
    b.querySelector(".menu-label").textContent = label;
    b.addEventListener("click", ()=>{ closeMenu(); setTimeout(onClick, 180); });
    itemsEl.appendChild(b);
  }
  const clickBtn = (id)=>{ const el = document.getElementById(id); if (el) el.click(); };

  function buildMenu(){
    itemsEl.innerHTML = "";
    section("Lista");
    item({label:"Dodaj książkę", icon:ICONS.add, onClick:()=>clickBtn("btn-add")});
    if (activeMain === "books") item({label:"Widok", icon:ICONS.view, onClick:()=>clickBtn("btn-view")});
    section("Książki");
    for (const st of STATUS_ORDER) {
      item({label: STATUS_LABELS[st], count: countFor(st), dot: STATUS_INFO[st].color, active: activeMain==="books" && activeStatus===st,
        onClick: ()=>{ switchMainTab("books"); switchStatusTab(st); }});
    }
    section("Więcej");
    item({label:"Notatki", icon:"icons/notatki.png", active: activeMain==="notes", onClick:()=>switchMainTab("notes")});
    item({label:"Statystyki", icon:ICONS.stats, active: activeMain==="stats", onClick:()=>switchMainTab("stats")});
    item({label:"Ustawienia", icon:ICONS.settings, active: activeMain==="settings", onClick:()=>switchMainTab("settings")});
    section("Baza danych");
    item({label:"Zapisz do pliku", icon:ICONS.save, onClick:()=>clickBtn("btn-save")});
    item({label:"Otwórz plik", icon:ICONS.open, onClick:()=>clickBtn("btn-open")});
    const ver = document.createElement("div");
    ver.className = "menu-version";
    ver.textContent = "Wersja " + APP_BUILD;
    itemsEl.appendChild(ver);
  }

  function openMenu(){ buildMenu(); drawer.classList.add("open"); }
  function closeMenu(){ drawer.classList.remove("open"); }
  window.refreshMenuTitle = function(){ const t = document.getElementById("menu-title"); if (t) t.textContent = locationTitle(); };

  top.querySelector("#menu-open").addEventListener("click", openMenu);
  top.querySelector("#menu-title").addEventListener("click", openMenu);
  drawer.querySelector(".menu-backdrop").addEventListener("click", closeMenu);
  drawer.querySelector(".menu-close").addEventListener("click", closeMenu);
  document.addEventListener("keydown", (e)=>{ if (e.key==="Escape" && drawer.classList.contains("open")) closeMenu(); });
  top.querySelector("#menu-search").addEventListener("click", ()=>{
    const on = document.body.classList.toggle("search-open");
    const i = document.getElementById("search-input");
    if (on) setTimeout(()=>i.focus(), 30);
    else if (i.value) { i.value = ""; i.dispatchEvent(new Event("input", {bubbles:true})); }
  });

  const _sm = switchMainTab, _ss = switchStatusTab;
  switchMainTab = function(t){ _sm(t); refreshMenuTitle(); };
  switchStatusTab = function(s){ _ss(s); refreshMenuTitle(); };
  document.body.classList.add("menu-mode");
  refreshMenuTitle();
})();
