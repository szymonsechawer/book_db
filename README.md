# book_db

Aplikacja PWA do prowadzenia własnej bazy przeczytanych i czytanych książek, zrobiona na wzór **tv_db**: ten sam wygląd (menu hamburger, karty z okładkami, okno informacji z przewijanymi stronami, kreator dodawania, statystyki w kafelkach, motywy), ta sama zasada działania — wszystko w przeglądarce, bez backendu i bez `npm install`.

## Co potrafi

- **Listy:** Czytane · Przeczytane · Do przeczytania · Wstrzymane · Porzucone (przełączanie z menu albo przesunięciem palca).
- **Dodawanie książek:** wyszukiwanie po tytule, autorze lub ISBN w **Open Library** (bez klucza) i **Google Books** (potrzebny darmowy klucz – instrukcja w Ustawieniach). Na Androidzie (Chrome) można też zeskanować kod kreskowy z okładki.
- **Okładki:** pobierają się same, a w oknie „Okładka” wybierasz inne wydanie z obu serwisów, robisz zdjęcie albo wybierasz je z galerii (zdjęcie jest zmniejszane i zapisywane w bazie) albo wklejasz adres URL. W Ustawieniach jest też „Uzupełnij brakujące okładki” dla całej bazy.
- **Postęp czytania:** dotknij paska postępu na liście → wpisz stronę (+5/+10/+20/+50, procent z czytnika). Aplikacja liczy tempo (str./dzień) i przewiduje datę skończenia. Po dojściu do ostatniej strony pyta o ocenę.
- **Ocena 1–10** (co 0,5), daty rozpoczęcia i przeczytania, forma (papier, e-book, audiobook), seria i tom, tagi, gatunki, recenzja i notatki, ponowne czytanie.
- **Statystyki:** przeczytane książki i strony, wyzwanie czytelnicze na rok (cel i informacja, czy jesteś przed planem, czy za nim), strony w tym tygodniu, książki z ostatnich 12 miesięcy, podsumowanie wybranego roku z „półką” okładek i najwyżej ocenionymi, autorzy, gatunki, wydawnictwa, dekady.
- **Notatki** (tak jak w tv_db): cytaty, listy życzeń itp.
- **Dane:** IndexedDB w przeglądarce plus zapis i odczyt pliku `book_db.json`, eksport do CSV (Excel), import CSV z Goodreads lub Lubimy Czytać (rozpoznaje kolumny po polskich i angielskich nazwach).
- Motywy: Domyślny, Ciemny, Jasny, **Papier**. Działa offline (service worker), można ją dodać do ekranu głównego.

## Struktura

```
index.html              punkt wejścia — tylko znaczniki HTML
css/
  styles.css            style 1:1 z tv_db
  themes.css            motywy z tv_db
  books.css             dodatki dla książek (formularz, okładki, motyw Papier…)
js/
  config.js             stałe i globalny stan
  utils.js              funkcje pomocnicze
  dialogs.js            okna modalne (z tv_db)
  storage.js            zapis/odczyt bazy (IndexedDB + plik JSON)
  books-api.js          Google Books + Open Library: wyszukiwanie, szczegóły, okładki
  tables.js             listy, sortowanie, filtr, widoki
  cover-picker.js       okno wyboru okładki
  item-dialog.js        okno informacji, edycja, aktualna strona, ocena
  add-wizard.js         kreator dodawania + skaner kodów
  notes.js              notatki (z tv_db)
  search.js             szukanie we własnej bazie
  stats.js              statystyki
  themes.js             motywy
  csv.js                eksport / import CSV
  settings.js           ustawienia, aktualizacja aplikacji
  tabs.js               zakładki i przesuwanie palcem
  main.js               start aplikacji
  menu.js               menu hamburger (ładowany jako ostatni)
icons/                  ikony
manifest.webmanifest    manifest PWA
service-worker.js       cache "app shell" (offline)
```

## Uruchomienie (GitHub Pages, jak tv_db)

1. Utwórz nowe repozytorium, np. `book_db`, i wrzuć do niego całą zawartość tego folderu (razem z `.github/`).
2. W repozytorium wejdź w **Settings → Pages → Source: GitHub Actions**. Workflow `static.yml` opublikuje stronę.
3. Otwórz `https://<twoj-login>.github.io/book_db/` na telefonie i wybierz „Dodaj do ekranu głównego”.

Przy kolejnych zmianach podbij `APP_BUILD` w `js/config.js` i `CACHE_NAME` w `service-worker.js`. Wtedy „Ustawienia → Aktualizacja” pokaże nową wersję.

Lokalnie wystarczy: `python3 -m http.server`, a potem `http://localhost:8000`. Bezpośrednie otwarcie `index.html` z dysku działa, ale bez service workera.
