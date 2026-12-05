// ============================================================
// main.js — przyciski główne, skróty klawiszowe i start aplikacji
// (wczytywany jako przedostatni, przed menu.js)
// ============================================================

document.getElementById("btn-add").addEventListener("click", ()=>openAddWizard());
document.getElementById("btn-save").addEventListener("click", ()=>saveDb());
document.getElementById("btn-open").addEventListener("click", ()=>openDbFile());

document.addEventListener("keydown", (e)=>{
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="s") { e.preventDefault(); saveDb(); }
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="k") { e.preventDefault(); openAddWizard(); }
});

(async ()=>{
  await loadPersistedDb();
  syncThemeFromDb();
  initTabs();
  initSettingsTab();
  renderAll();
  renderStorageInfo();
})();
