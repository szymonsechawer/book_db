// ============================================================
// books-api.js — wyszukiwanie książek i okładek:
// Google Books (bez klucza, opcjonalnie z kluczem) + Open Library.
// Oba serwisy są darmowe i działają bezpośrednio z przeglądarki (CORS).
// ============================================================

const GB_API = "https://www.googleapis.com/books/v1/volumes";
const OL_API = "https://openlibrary.org";
const OL_COVERS = "https://covers.openlibrary.org/b";

const LANG_NAMES = {pl:"polski", pol:"polski", en:"angielski", eng:"angielski", de:"niemiecki", ger:"niemiecki", fr:"francuski", fre:"francuski",
  es:"hiszpański", spa:"hiszpański", it:"włoski", ita:"włoski", ru:"rosyjski", rus:"rosyjski", uk:"ukraiński", ukr:"ukraiński", cs:"czeski", cze:"czeski",
  ja:"japoński", jpn:"japoński", sv:"szwedzki", swe:"szwedzki", nl:"niderlandzki", dut:"niderlandzki", pt:"portugalski", por:"portugalski"};
function langName(code){ return LANG_NAMES[String(code||"").toLowerCase()] || String(code||""); }

async function fetchJson(url, {timeout=15000}={}){
  const ctl = new AbortController();
  const t = setTimeout(()=>ctl.abort(), timeout);
  try {
    const r = await fetch(url, {signal: ctl.signal});
    if (!r.ok) {
      let msg = "";
      try { const j = await r.json(); msg = (j && j.error && (j.error.message || j.error)) || ""; } catch(_) {}
      const e = new Error(`Błąd serwera (${r.status})${msg ? ": " + String(msg).slice(0, 200) : ""}`); e.status = r.status; e.detail = String(msg || ""); throw e;
    }
    return await r.json();
  } catch(e) {
    if (e.name === "AbortError") { const x = new Error("Serwer nie odpowiada (przekroczono czas)"); x.timeout = true; throw x; }
    if (e instanceof TypeError) throw new Error("Brak połączenia z serwerem");
    throw e;
  } finally { clearTimeout(t); }
}
// Jedno ponowienie przy przekroczeniu czasu lub błędzie 5xx (Open Library bywa wolne).
async function fetchJsonRetry(url, opts){
  try { return await fetchJson(url, opts); }
  catch(e) {
    if (!(e.timeout || (e.status >= 500))) throw e;
    await new Promise(r=>setTimeout(r, 600));
    return fetchJson(url, opts);
  }
}

function cleanIsbn(s){ return String(s||"").replace(/[^0-9Xx]/g, "").toUpperCase(); }
function looksLikeIsbn(s){ const c = cleanIsbn(s); return (c.length === 10 || c.length === 13) && /^\d{9,12}[\dX]$/.test(c) && !/\s[a-z]/i.test(s); }
function stripHtml(s){ const d = document.createElement("div"); d.innerHTML = String(s||"").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n"); return (d.textContent || "").replace(/\n{3,}/g, "\n\n").trim(); }

// ---------- Google Books ----------
function gbCover(links, big){
  if (!links) return "";
  let u = links.thumbnail || links.smallThumbnail || "";
  if (!u) return "";
  u = u.replace(/^http:/, "https:").replace("&edge=curl", "");
  if (big) u = u.replace(/&zoom=\d/, "&zoom=1") + "&fife=w600-h900";
  return u;
}
function gbNormalize(v){
  const i = v.volumeInfo || {};
  const ids = i.industryIdentifiers || [];
  const isbn = (ids.find(x=>x.type==="ISBN_13") || ids.find(x=>x.type==="ISBN_10") || {}).identifier || "";
  const cats = [];
  for (const c of (i.categories||[])) for (const p of String(c).split("/")) { const t = p.trim(); if (t && t !== "General" && !cats.includes(t)) cats.push(t); }
  return {
    src:"google", gb_id: v.id, ol_key:"",
    title: i.title || "", subtitle: i.subtitle || "", authors: i.authors || [],
    published: String(i.publishedDate||"").slice(0,10), year: String(i.publishedDate||"").slice(0,4),
    publisher: i.publisher || "", pages: i.pageCount || 0, isbn,
    language: i.language || "", genres: cats.slice(0,5), description: stripHtml(i.description || ""),
    cover: gbCover(i.imageLinks, false), coverLarge: gbCover(i.imageLinks, true),
  };
}
// Google Books bez klucza ma wspólny, zwykle wyczerpany limit (błąd 429/403).
// Wtedy pomijamy Google do końca sesji i podpowiadamy dodanie darmowego klucza.
let gbBlocked = false;
function gbKey(){ return (db.settings && db.settings.gb_key) || BUILTIN_GB_KEY || ""; }
function gbQuotaError(){ const e = new Error("Google Books: wyczerpany limit bez klucza – dodaj darmowy klucz w Ustawieniach"); e.quota = true; return e; }
async function gbSearch(q, opts){
  if (gbBlocked && !gbKey()) throw gbQuotaError();
  const key = gbKey() ? `&key=${encodeURIComponent(gbKey())}` : "";
  const extra = (opts && opts.lang) ? `&langRestrict=${opts.lang}` : "";
  try {
    const d = await fetchJson(`${GB_API}?q=${encodeURIComponent(q)}&maxResults=20&printType=books${extra}${key}`, {timeout: 9000});
    return (d.items || []).map(gbNormalize).filter(h=>h.title);
  } catch(e) {
    if (e.status === 429 || e.status === 403) {
      if (!gbKey()) { gbBlocked = true; throw gbQuotaError(); }
      const x = new Error(e.status === 429 ? "Google Books: limit zapytań klucza wyczerpany" : `Google Books: klucz odrzucony – ${gbKeyHint(e.detail)}`); x.quota = true; x.detail = e.detail; throw x;
    }
    if (e.status === 400 && /key/i.test(e.detail||"")) { const x = new Error("Google Books: nieprawidłowy klucz API"); x.quota = true; x.detail = e.detail; throw x; }
    throw e;
  }
}
// Tłumaczy typowe komunikaty Google na wskazówki po polsku.
function gbKeyHint(detail){
  const d = String(detail||"");
  if (/has not been used|is disabled|SERVICE_DISABLED|not been enabled/i.test(d)) return "w projekcie Google Cloud nie jest włączone Books API (Biblioteka → Books API → Włącz; po włączeniu odczekaj kilka minut)";
  if (/referer|referrer/i.test(d)) return "ograniczenie „Strony internetowe” nie obejmuje tego adresu (dodaj https://szymonsechawer.github.io/*)";
  if (/blocked|API_KEY_SERVICE_BLOCKED/i.test(d)) return "ograniczenia klucza nie obejmują Books API";
  return d || "sprawdź klucz w Google Cloud";
}
async function gbDetails(id){
  const key = gbKey() ? `?key=${encodeURIComponent(gbKey())}` : "";
  return gbNormalize(await fetchJson(`${GB_API}/${encodeURIComponent(id)}${key}`));
}

// ---------- Open Library ----------
const OL_FIELDS = "key,title,subtitle,author_name,first_publish_year,cover_i,number_of_pages_median,isbn,subject,publisher,language,cover_edition_key";
function olCover(id, size){ return id ? `${OL_COVERS}/id/${id}-${size||"M"}.jpg` : ""; }
function olNormalize(d){
  const lang = (d.language||[]).includes("pol") ? "pl" : ((d.language||[])[0] || "");
  return {
    src:"openlibrary", gb_id:"", ol_key: d.key || "",
    title: d.title || "", subtitle: d.subtitle || "", authors: (d.author_name||[]).slice(0,4),
    published: d.first_publish_year ? String(d.first_publish_year) : "", year: d.first_publish_year ? String(d.first_publish_year) : "",
    publisher: (d.publisher||[])[0] || "", pages: d.number_of_pages_median || 0,
    isbn: ((d.isbn||[]).find(x=>x.length===13) || (d.isbn||[])[0] || ""),
    language: lang, genres: (d.subject||[]).filter(s=>s.length < 30).slice(0,5), description: "",
    cover: olCover(d.cover_i, "M"), coverLarge: olCover(d.cover_i, "L"),
  };
}
async function olSearch(q, isIsbn){
  const param = isIsbn ? `isbn=${encodeURIComponent(cleanIsbn(q))}` : `q=${encodeURIComponent(q)}`;
  const d = await fetchJsonRetry(`${OL_API}/search.json?${param}&limit=20&lang=pl&fields=${OL_FIELDS}`, {timeout: 20000});
  return (d.docs || []).map(olNormalize).filter(h=>h.title);
}
async function olWorkDescription(key){
  if (!key) return "";
  try {
    const w = await fetchJson(`${OL_API}${key}.json`);
    const d = w.description;
    return stripHtml(typeof d === "string" ? d : (d && d.value) || "");
  } catch(e) { return ""; }
}

// ---------- Wspólne wyszukiwanie ----------
function hitKey(h){
  const norm = s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g,"");
  return norm(h.title) + "|" + norm((h.authors||[])[0]).slice(0,12);
}
// Szuka w wybranych źródłach (Ustawienia → Wyszukiwanie) równolegle.
// onUpdate({list, pending, errors}) jest wołane po odpowiedzi każdego źródła,
// więc wyniki pokazują się od razu, bez czekania na wolniejszy serwis.
// Duplikaty są łączone (brakujące okładki/strony uzupełniane z drugiego źródła).
async function searchBooks(q, onUpdate){
  const query = String(q||"").trim();
  if (!query) return [];
  const isIsbn = looksLikeIsbn(query);
  const src = db.settings.source || "both";
  const sources = [];
  if (src !== "openlibrary") sources.push({name:"Google Books", run: ()=>gbSearch(isIsbn ? `isbn:${cleanIsbn(query)}` : query)});
  if (src !== "google") sources.push({name:"Open Library", run: ()=>olSearch(query, isIsbn)});
  const lists = {}, errors = {};
  const pending = new Set(sources.map(s=>s.name));
  const merged = ()=>{
    const ls = sources.map(s=>lists[s.name]).filter(Boolean);
    const out = [], byKey = new Map();
    const maxLen = ls.length ? Math.max(...ls.map(l=>l.length)) : 0;
    for (let i = 0; i < maxLen; i++) for (const l of ls) {
      const h0 = l[i]; if (!h0) continue;
      const h = {...h0};
      const k = hitKey(h), prev = byKey.get(k);
      if (prev) {
        if (!prev.cover && h.cover) { prev.cover = h.cover; prev.coverLarge = h.coverLarge; }
        if (!prev.pages && h.pages) prev.pages = h.pages;
        if (!prev.ol_key && h.ol_key) prev.ol_key = h.ol_key;
        if (!prev.isbn && h.isbn) prev.isbn = h.isbn;
        if (!prev.genres.length && h.genres.length) prev.genres = h.genres;
        continue;
      }
      byKey.set(k, h); out.push(h);
    }
    return out;
  };
  await Promise.all(sources.map(async s=>{
    try { lists[s.name] = await s.run(); }
    catch(e) { errors[s.name] = e; }
    pending.delete(s.name);
    if (onUpdate) onUpdate({list: merged(), pending: [...pending], errors});
  }));
  const out = merged();
  if (!out.length && Object.keys(errors).length === sources.length) throw Object.values(errors).find(e=>!e.quota) || Object.values(errors)[0];
  return out;
}

// Pełniejsze dane po wybraniu wyniku (opis z Open Library, gdy brak).
async function bookDetails(hit){
  const h = {...hit};
  try {
    if (h.src === "google" && h.gb_id) {
      const d = await gbDetails(h.gb_id);
      for (const k of Object.keys(d)) if (d[k] && (!h[k] || (Array.isArray(h[k]) && !h[k].length) || k === "description" || k === "coverLarge")) h[k] = d[k];
    }
  } catch(e) {}
  if (!h.description && h.ol_key) h.description = await olWorkDescription(h.ol_key);
  return h;
}

// Kandydaci na okładkę: różne wydania z obu serwisów + okładka po ISBN.
async function findCovers(book){
  const out = [], seen = new Set();
  const add = (thumb, full, label)=>{ if (!thumb || seen.has(thumb)) return; seen.add(thumb); out.push({thumb, full: full || thumb, label: label || ""}); };
  const title = book.title || "", author = (book.authors||[])[0] || "";
  if (book.cover && !book.cover.startsWith("data:")) add(book.cover, book.cover, "Obecna");
  const isbn = cleanIsbn(book.isbn);
  const jobs = [];
  if (isbn) jobs.push(fetchJson(`${OL_API}/search.json?isbn=${isbn}&fields=cover_i`).then(d=>{ for (const x of d.docs||[]) if (x.cover_i) add(olCover(x.cover_i,"M"), olCover(x.cover_i,"L"), "ISBN · Open Library"); }).catch(()=>{}));
  const gq = [title, author].filter(Boolean).join(" ");
  jobs.push(gbSearch(gq).then(list=>{ for (const h of list) add(h.cover, h.coverLarge, [h.publisher, h.year].filter(Boolean).join(" · ") || "Google Books"); }).catch(()=>{}));
  jobs.push((async ()=>{
    let key = book.ol_key;
    if (!key) {
      const d = await fetchJsonRetry(`${OL_API}/search.json?title=${encodeURIComponent(title)}${author ? `&author=${encodeURIComponent(author)}` : ""}&limit=5&fields=key,cover_i`);
      for (const x of d.docs||[]) if (x.cover_i) add(olCover(x.cover_i,"M"), olCover(x.cover_i,"L"), "Open Library");
      key = d.docs && d.docs[0] && d.docs[0].key;
    }
    if (!key) return;
    const e = await fetchJson(`${OL_API}${key}/editions.json?limit=60`);
    for (const ed of e.entries||[]) for (const c of (ed.covers||[]).filter(c=>c > 0).slice(0,1)) {
      add(olCover(c,"M"), olCover(c,"L"), [(ed.publishers||[])[0], String(ed.publish_date||"").slice(-4)].filter(Boolean).join(" · ") || "Open Library");
    }
  })().catch(()=>{}));
  await Promise.all(jobs);
  return out;
}

// Zmniejsza zdjęcie z telefonu do rozsądnego rozmiaru i zwraca data URL (JPEG).
function imageFileToDataUrl(file, maxW = 420){
  return new Promise((resolve, reject)=>{
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = ()=>{
      const scale = Math.min(1, maxW / img.naturalWidth);
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = ()=>{ URL.revokeObjectURL(url); reject(new Error("Nie udało się wczytać obrazu")); };
    img.src = url;
  });
}
