// book_db - service worker: cache "app shell", żeby aplikacja otwierała się natychmiast i offline.
// Zapytania do Google Books / Open Library zawsze idą do sieci (nie są cache'owane).
const CACHE_NAME = "book-db-shell-v1.1";
const SHELL_FILES = [
  "./", "./index.html", "./manifest.webmanifest",
  "./css/styles.css", "./css/themes.css", "./css/books.css",
  "./js/config.js", "./js/utils.js", "./js/dialogs.js", "./js/storage.js", "./js/books-api.js",
  "./js/tables.js", "./js/cover-picker.js", "./js/item-dialog.js", "./js/add-wizard.js", "./js/notes.js",
  "./js/search.js", "./js/stats.js", "./js/themes.js", "./js/csv.js", "./js/settings.js", "./js/tabs.js",
  "./js/main.js", "./js/menu.js",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png",
  "./icons/dodaj.png", "./icons/zapisz.png", "./icons/otworz.png", "./icons/stats.png", "./icons/settings.png",
  "./icons/sortuj.png", "./icons/notatki.png", "./icons/widok.svg", "./icons/filtr.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL_FILES.map((u) => new Request(u, {cache: "reload"})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;   // API i okładki — zawsze sieć
  event.respondWith(
    caches.match(event.request, {ignoreSearch: true}).then((cached) => {
      const net = fetch(event.request, {cache: "no-cache"}).then((r) => {
        if (r && r.status === 200) { const clone = r.clone(); caches.open(CACHE_NAME).then((c) => c.put(event.request, clone)); }
        return r;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
