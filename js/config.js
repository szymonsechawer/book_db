// ============================================================
// config.js — stałe aplikacji oraz globalny stan (współdzielony)
// ============================================================

const APP_VERSION = "1.0";
// Wersja aplikacji pokazywana w menu (taka sama jak w service-worker.js).
const APP_BUILD = "1.4";
const DEFAULT_DB_FILENAME = "book_db.json";
const STORAGE_KEY = "book_db_data";
const STORAGE_NAME_KEY = "book_db_filename";
const THEME_KEY = "book_db_theme";

const STATUS_READING   = "reading";
const STATUS_READ      = "read";
const STATUS_PAUSED    = "paused";
const STATUS_PLANNED   = "planned";
const STATUS_ABANDONED = "abandoned";

const STATUS_LABELS = {
  [STATUS_READING]:   "Czytane",
  [STATUS_READ]:      "Przeczytane",
  [STATUS_PAUSED]:    "Wstrzymane",
  [STATUS_PLANNED]:   "Do przeczytania",
  [STATUS_ABANDONED]: "Porzucone",
};
// Krótkie etykiety (wyniki wyszukiwania, odznaki)
const STATUS_SHORT = {
  [STATUS_READING]: "Czytam", [STATUS_READ]: "Przeczytana", [STATUS_PAUSED]: "Wstrzymana",
  [STATUS_PLANNED]: "Planowana", [STATUS_ABANDONED]: "Porzucona",
};
const STATUS_INFO = {
  [STATUS_READING]:   {color:"#3b8fd9", sub:"Zaczynasz czytać teraz"},
  [STATUS_READ]:      {color:"#3ba55d", sub:"Już przeczytana"},
  [STATUS_PLANNED]:   {color:"#e0a43c", sub:"Na później"},
  [STATUS_PAUSED]:    {color:"#9aa5b1", sub:"Odłożona na chwilę"},
  [STATUS_ABANDONED]: {color:"#d9534f", sub:"Nie skończysz jej"},
};
const STATUS_ORDER = [STATUS_READING, STATUS_READ, STATUS_PLANNED, STATUS_PAUSED, STATUS_ABANDONED];

const FORMATS = {paper:"Papierowa", ebook:"E-book", audio:"Audiobook"};

const COL_LABELS = {title:"Tytuł", progress:"Postęp", rating:"Ocena", pages:"Strony", del:""};

// Opcjonalny wbudowany klucz Google Books (puste = tylko klucz z Ustawień).
const BUILTIN_GB_KEY = "";

const DEFAULT_SETTINGS = {view:"list", goal:{}, gb_key:"", source:"both"};
let db = {version: APP_VERSION, items: [], settings: {...DEFAULT_SETTINGS}, notes: []};

let currentDbName = DEFAULT_DB_FILENAME;
let dirty = false;

let activeMain = "books";
let activeStatus = STATUS_READING;
let activeNoteId = null;
let sortState = {};
let filterState = {};
let searchQuery = "";

for (const s of STATUS_ORDER) sortState[s] = s === STATUS_READ ? ["finished", true] : ["added", true];

let currentFileHandle = null;
const supportsFSAccess = typeof window !== "undefined"
  && typeof window.showOpenFilePicker === "function"
  && typeof window.showSaveFilePicker === "function";
