// ============================================================
// images.js — okładki z własnych zdjęć: wczytanie, przycięcie
// (np. zrzut ekranu ze sklepu) i zmniejszenie do JPEG (data URL)
// ============================================================

function loadImageFile(file){
  return new Promise((resolve, reject)=>{
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = ()=>resolve(img);
    img.onerror = ()=>{ URL.revokeObjectURL(url); reject(new Error("Nie udało się wczytać obrazu")); };
    img.src = url;
  });
}

// Zwraca data URL przyciętej okładki albo null (anulowano).
async function imageFileToDataUrl(file, maxW = 480){
  const img = await loadImageFile(file);
  const rect = await openCropDialog(img);
  URL.revokeObjectURL(img.src);
  if (!rect) return null;
  const scale = Math.min(1, maxW / rect.w);
  const c = document.createElement("canvas");
  c.width = Math.round(rect.w * scale); c.height = Math.round(rect.h * scale);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

// Zgaduje, gdzie na zrzucie ekranu jest okładka: najdłuższy pas wierszy, w których
// środek wyraźnie różni się od jednolitego tła po bokach.
function guessCoverRect(img){
  const W = 160, H = Math.max(1, Math.round(img.naturalHeight / img.naturalWidth * W));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const px = (x,y)=>{ const i = (y*W+x)*4; return [d[i],d[i+1],d[i+2]]; };
  const diff = (a,b)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2]);
  const isImgRow = y=>{
    const l = px(1,y), r = px(W-2,y);
    if (diff(l, r) > 40) return false;
    let n = 0;
    for (let x = Math.round(W*.25); x < W*.75; x += 2) if (diff(l, px(x,y)) > 60) n++;
    return n > W*.1;
  };
  let best = null, start = -1;
  for (let y = 0; y <= H; y++) {
    const ok = y < H && isImgRow(y);
    if (ok && start < 0) start = y;
    if (!ok && start >= 0) { if (!best || y - start > best[1] - best[0]) best = [start, y]; start = -1; }
  }
  const sc = img.naturalWidth / W;
  if (!best || best[1] - best[0] < H * 0.12) return {x:0, y:0, w:img.naturalWidth, h:img.naturalHeight};
  const ym = Math.round((best[0]+best[1])/2), bg = px(1, ym);
  let x0 = 0, x1 = W-1;
  while (x0 < W/2 && diff(bg, px(x0, ym)) < 50) x0++;
  while (x1 > W/2 && diff(bg, px(x1, ym)) < 50) x1--;
  return {x: x0*sc, y: best[0]*sc, w: (x1-x0+1)*sc, h: (best[1]-best[0])*sc};
}

function openCropDialog(img){
  return new Promise(resolve=>{
    const overlay = openOverlay(`
      <div class="modal-header">Przytnij okładkę</div>
      <div class="modal-body crop-body">
        <div class="crop-stage" id="crop-stage"><img id="crop-img" alt=""><div class="crop-box" id="crop-box"><i class="ch tl" data-h="tl"></i><i class="ch tr" data-h="tr"></i><i class="ch bl" data-h="bl"></i><i class="ch br" data-h="br"></i></div></div>
        <div class="crop-tools"><button type="button" class="aw-tag" id="crop-auto">Wykryj okładkę</button><button type="button" class="aw-tag" id="crop-23">Proporcje 2:3</button><button type="button" class="aw-tag" id="crop-all">Całe zdjęcie</button></div>
        <div class="aw-note">Przesuń ramkę palcem, rogami zmienisz jej rozmiar.</div>
      </div>
      <div class="modal-footer"><button class="btn secondary" id="crop-cancel">Anuluj</button><button class="btn" id="crop-ok">Użyj</button></div>`, {wide:true});
    overlay.classList.add("crop-overlay");
    const stage = overlay.querySelector("#crop-stage"), box = overlay.querySelector("#crop-box"), im = overlay.querySelector("#crop-img");
    im.src = img.src;
    const IW = img.naturalWidth, IH = img.naturalHeight;
    let r = guessCoverRect(img), k = 1, drag = null;
    function layout(){
      const maxW = stage.parentElement.clientWidth, maxH = Math.max(240, window.innerHeight * 0.55);
      k = Math.min(maxW / IW, maxH / IH);
      im.style.width = IW*k + "px"; im.style.height = IH*k + "px";
      stage.style.width = IW*k + "px"; stage.style.height = IH*k + "px";
      paint();
    }
    function clamp(){
      r.w = Math.max(Math.min(IW, 20), Math.min(r.w, IW)); r.h = Math.max(Math.min(IH, 20), Math.min(r.h, IH));
      r.x = Math.max(0, Math.min(r.x, IW - r.w)); r.y = Math.max(0, Math.min(r.y, IH - r.h));
    }
    function paint(){ clamp(); Object.assign(box.style, {left: r.x*k+"px", top: r.y*k+"px", width: r.w*k+"px", height: r.h*k+"px"}); }
    box.addEventListener("pointerdown", (e)=>{
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      drag = {h: e.target.dataset.h || "move", sx: e.clientX, sy: e.clientY, r: {...r}};
    });
    box.addEventListener("pointermove", (e)=>{
      if (!drag) return;
      const dx = (e.clientX - drag.sx)/k, dy = (e.clientY - drag.sy)/k, o = drag.r;
      if (drag.h === "move") { r.x = o.x + dx; r.y = o.y + dy; }
      else {
        let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
        if (drag.h.includes("l")) x0 = Math.min(x1 - 20, Math.max(0, x0 + dx));
        if (drag.h.includes("r")) x1 = Math.max(x0 + 20, Math.min(IW, x1 + dx));
        if (drag.h.includes("t")) y0 = Math.min(y1 - 20, Math.max(0, y0 + dy));
        if (drag.h.includes("b")) y1 = Math.max(y0 + 20, Math.min(IH, y1 + dy));
        r = {x:x0, y:y0, w:x1-x0, h:y1-y0};
      }
      paint();
    });
    const end = ()=>{ drag = null; };
    box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
    overlay.querySelector("#crop-auto").addEventListener("click", ()=>{ r = guessCoverRect(img); paint(); });
    overlay.querySelector("#crop-all").addEventListener("click", ()=>{ r = {x:0, y:0, w:IW, h:IH}; paint(); });
    overlay.querySelector("#crop-23").addEventListener("click", ()=>{
      const cx = r.x + r.w/2, cy = r.y + r.h/2;
      let h = r.h, w = h/1.5;
      if (w > IW) { w = IW; h = w*1.5; }
      if (h > IH) { h = IH; w = h/1.5; }
      r = {x:cx-w/2, y:cy-h/2, w, h}; paint();
    });
    function finish(v){ closeOverlay(overlay); window.removeEventListener("resize", layout); resolve(v); }
    overlay.querySelector("#crop-cancel").addEventListener("click", ()=>finish(null));
    overlay.querySelector("#crop-ok").addEventListener("click", ()=>{ clamp(); finish({x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.w), h:Math.round(r.h)}); });
    window.addEventListener("resize", layout);
    requestAnimationFrame(layout);
  });
}
