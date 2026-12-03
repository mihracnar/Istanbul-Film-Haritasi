/* ════════════════════════════════════════════════════════════
   SİNEMADA İSTANBUL — map.js  (MapLibre Hybrid)
   Base map: MapLibre GL JS (WebGL tiles)
   Pins:     maplibregl.Marker + HTML (orijinal tasarım)
   Highlight: DOM manipulation
   Port notu: Leaflet latLngToContainerPoint → MapLibre project([lng,lat])
   ════════════════════════════════════════════════════════════ */

const IST_CENTER = [28.9784, 41.0082]; // [lng, lat]

/* ── Drag guard ── */
const _dragGuard = { x:0, y:0, dragging:false };
document.addEventListener('mousedown', e=>{ _dragGuard.x=e.clientX; _dragGuard.y=e.clientY; _dragGuard.dragging=false; });
document.addEventListener('touchstart', e=>{ const t=e.touches[0]; _dragGuard.x=t.clientX; _dragGuard.y=t.clientY; _dragGuard.dragging=false; }, {passive:true});
document.addEventListener('mousemove', e=>{
  if(Math.abs(e.clientX-_dragGuard.x)>6 || Math.abs(e.clientY-_dragGuard.y)>6) _dragGuard.dragging=true;
});
function _wasDragged(){ return _dragGuard.dragging; }

const maps    = {};
const markers = {};
const inited  = { E:false };
const hlLayers = {};
const selLayers = {};
// Pin seçim takibi
const _selPinIds = new Set();
let _currentVisFilter = null;


let currentFilm = null;
let eActiveLoc  = null;
let _mPrevSheet = null;
let _mPrevLoc   = null;

let eActiveGenre  = '';
let eActiveDir    = '';
let eActiveLocCat = '';
let eActiveDecade = 0;
let eActiveYabanci = ''; // '' = tümü, false = yerli, true = yabancı

/* ══════════════════════════════════════════════
   MEDIA PANEL
══════════════════════════════════════════════ */
function stillUrl(seed, w, h){ return `https://picsum.photos/seed/${seed}/${w}/${h}`; }

async function openMedia(filmId){
  const f = FILM_MAP[filmId]; if(!f) return;
  currentFilm = f;
  if(eActiveLocCat){ eActiveLocCat=''; document.querySelectorAll('.e-loc-cat-chip').forEach(b=>b.classList.remove('on')); eFilterMapMarkers(); }
  document.getElementById('mpTitle').innerHTML = f.title + filmOrigTitleHTML(f, 'mp-orig-title');
  document.getElementById('mpMeta').textContent = `${f.year}  ·  ${f.dir}  ·  ${f.genre}`;
  document.getElementById('mpHeroLabel').textContent = `${f.year} / ${f.dir.toUpperCase()}`;
  const heroEl = document.getElementById('mpHero');
  heroEl.src=''; heroEl.style.opacity='0.3';
  document.getElementById('mpDesc').textContent='Yükleniyor...';
  document.getElementById('mpThumbs').innerHTML='';
  const filmLocs = LOCS.filter(l=>f.locs.includes(l.id));
  if (filmLocs.length !== f.locs.length) {
    const missing = f.locs.filter(id => !LOCS.some(l => l.id === id));
    console.warn(`[map] F${f.id} "${f.title}" — ${missing.length} loc id LOCS'ta yok:`, missing);
  }
  if (window.DEBUG_CLICK) console.log(`[map] openMedia F${f.id} "${f.title}" → ${filmLocs.length} chip`);
  document.getElementById('mpLocs').innerHTML = filmLocs.map(l=>
    `<button class="mp-loc-chip" onclick="mpGoLoc(${l.id})">${l.name}</button>`).join('');
  document.getElementById('mp').classList.add('open');
  if(window.innerWidth<=640){
    const _sb=document.querySelector('#cE .e-sb'), _fp=document.querySelector('#cE .e-fp');
    _mPrevSheet=_fp?.classList.contains('m-open')?'filmler':_sb?.classList.contains('m-open')?'mekanlar':null;
    _mPrevLoc=eActiveLoc;
    document.getElementById('mSheetBackdrop')?.classList.remove('on');
    _sb?.classList.remove('m-open'); _fp?.classList.remove('m-open');
    document.querySelectorAll('.m-tab').forEach(b=>b.classList.remove('active'));
    document.getElementById('mTabHarita')?.classList.add('active');
  }
  document.querySelector('#cE .e-fp').style.visibility='hidden';
  eOpenDecadesForFilms([filmId]);
  // Alttaki şerit: filmin tüm mekânlardaki sahneleri. Uçuştan önce açılır (padding DOM'dan ölçülür).
  // Mobilde veya filmin görseli yoksa kapalı kalır.
  const gorsel = getGorsellerForFilm(f.title);
  const bar=document.getElementById('eLocBar'); if(bar) bar.style.display='none';
  if(window.innerWidth>640 && gorsel && gorsel.stills.length) eOpenFilmGallery(f);
  clearSelLayers(); highlightFilmOnMap('E',filmId);
  document.getElementById('mpDesc').textContent = f.desc || '—';
  // Film paneli yalnızca afişleri gösterir (Görseller sayfasında "Afiş" sütunu dolu olanlar).
  // İlki büyük; diğerleri varsa "Diğer Afişler"de. Afiş yoksa görsel bölümü hiç görünmez.
  const posters = gorsel ? gorsel.posters : [];
  const rest = posters.slice(1);
  document.getElementById('mpHeroSec').style.display    = posters.length ? '' : 'none';
  document.getElementById('mpThumbsSec').style.display  = rest.length ? '' : 'none';
  document.getElementById('mpImgDivider').style.display = posters.length ? '' : 'none';
  if(posters.length){ heroEl.src=posters[0]; heroEl.alt=`${f.title} afişi`; heroEl.style.opacity='1'; heroEl.style.filter=''; }
  else { heroEl.removeAttribute('src'); }
  document.getElementById('mpThumbs').innerHTML = rest.map((url,i)=>
    `<img class="mp-thumb" src="${url}" onclick="mpOpenLightbox(${i+1})" alt="${f.title} afişi ${i+2}">`).join('');
}
function mpOpenLightbox(startIdx){
  if(!currentFilm) return;
  const gorselLb = getGorsellerForFilm(currentFilm.title);
  gLbItems = gorselLb?.posters?.length
    ? gorselLb.posters.map(url=>({url,filmTitle:currentFilm.title,year:currentFilm.year,filmId:currentFilm.id}))
    : [];
  if(!gLbItems.length) return;
  gLbCur=startIdx??0; gLbShow(); document.getElementById('gLightbox').classList.add('open'); document.addEventListener('keydown',gLbKey);
}
function mpSelectStill(idx,filmId){ const f=FILM_MAP[filmId]; document.getElementById('mpHero').src=stillUrl(f.stills[idx],640,360); document.querySelectorAll('.mp-thumb').forEach((el,i)=>el.classList.toggle('sel',i===idx)); }
function mpGoLoc(locId){
  const loc=LOC_MAP[locId];
  if(!loc) { console.warn(`[map] mpGoLoc: M${locId} LOC_MAP'te yok`); return; }
  if (window.DEBUG_CLICK) console.log(`[map] mpGoLoc M${locId} "${loc.name}"`);
  if(window.innerWidth<=640){
    _mPrevSheet=null; closeMedia(); eSelectLoc(locId);
    if(window.mSetTab) window.mSetTab('harita',document.getElementById('mTabHarita'));
  } else {
    // Film paneli açık kalır; alta yalnızca bu filmin bu mekândaki sahneleri gelir
    // (Görseller sayfasındaki mekân sütunu eşleşmezse filmin tüm sahneleri — diğer filmler değil; bkz. fillLocGallery).
    // Galeri, uçuştan ÖNCE açılır: _eMapOverlayPadding alt payı DOM'dan ölçer, pin galerinin arkasında kalmaz.
    eOpenLocGallery(loc, currentFilm);
    eFlyToLoc(loc);
  }
}
function closeMedia(){
  if (window.DEBUG_CLICK) console.log(`[ui] closeMedia${currentFilm ? ` (was F${currentFilm.id})` : ''}`);
  document.getElementById('mp').classList.remove('open');
  const fp=document.querySelector('#cE .e-fp'); if(fp) fp.style.visibility='';
  clearHighlights(); clearSelLayers();
  if(window.innerWidth<=640){
    if(_mPrevLoc){ eActiveLoc=_mPrevLoc; ePinHighlight(_mPrevLoc,true); _mPrevLoc=null; }
    if(_mPrevSheet&&window.mSetTab){ const tabId=_mPrevSheet==='filmler'?'mTabFilmler':'mTabMekanlar'; window.mSetTab(_mPrevSheet,document.getElementById(tabId)); _mPrevSheet=null; }
  }
}

/* ══════════════════════════════════════════════
   LOC GALLERY
══════════════════════════════════════════════ */
let gLbItems=[]; let gLbCur=0;
function buildLocGallerySkeleton(loc,theme,film){
  const isDark = document.getElementById('cE')?.classList.contains('renkli');
  const accentLabel={A:'#c8a252',B:'#d42b1e',D:'#c47c1e',E: isDark ? '#f03010' : '#111'}[theme];
  const nameColor = isDark ? '#F7F7F7' : '#111';
  const typeFont=theme==='E'?"font-family:'DM Mono',monospace;font-size:9px;":'';
  const skeletons=loc.films.map(()=>`<div class="loc-gallery-item loc-gallery-skeleton"></div>`).join('');
  const kayipBadge = loc.kayip
    ? `<span class="loc-gallery-kayip-badge" style="font-size:8px;letter-spacing:1.5px;text-transform:uppercase;color:#fff;background:#8a8a8a;padding:2px 7px;border-radius:2px;font-family:'DM Mono',monospace;white-space:nowrap;">Kayıp Eser</span>`
    : '';
  const headHTML=`<span style="font-size:7px;color:${accentLabel};letter-spacing:2px;text-transform:uppercase;${typeFont}">${loc.cat||loc.type}</span><span style="font-size:${theme==='E'?'18':'15'}px;color:${nameColor};${theme==='D'?'font-style:italic;':''}">${loc.name}</span>${kayipBadge}<span style="font-size:10px;color:#aaa;font-family:'DM Mono',monospace">${loc.ilce}</span>${film?`<span style="font-size:10px;color:${accentLabel};font-family:'DM Mono',monospace;letter-spacing:1px">· ${film.title}</span>`:''}<span class="loc-gallery-count" style="font-size:10px;color:${accentLabel};font-family:'DM Mono',monospace;margin-left:4px">…</span><button class="loc-gallery-close" onclick="closeGalleryBar('${theme}')">×</button>`;
  return `<div class="loc-gallery-head">${headHTML}</div><div class="loc-gallery-scroll" id="locGalleryScroll-${theme}">${skeletons}</div>`;
}
/* ── Sahne ↔ mekân eşleştirme: Görseller sayfasındaki "mekan" metni, mekân adıyla (ya da M-id) karşılaştırılır ── */
const _galNorm = s => String(s||'').toLocaleLowerCase('tr').replace(/ı/g,'i').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
function _sceneAtLoc(item, loc){
  const m = _galNorm(item.mekan), n = _galNorm(loc.name);
  if(!m) return false;
  return m === n || m === String(loc.id) || m === 'm'+loc.id || (n.length > 3 && (m.includes(n) || n.includes(m)));
}
/* Bir filmin sahneleri; loc verilirse yalnızca o mekândakiler. capMekan: alt yazı mekân adı olsun */
function _sceneEntries(film, loc, capMekan){
  const g = getGorsellerForFilm(film.title); if(!g) return [];
  const items = g.items || g.stills.map(u => ({ url:u, mekan:'' }));
  return items.filter(i => !loc || _sceneAtLoc(i, loc))
              .map(i => ({ url:i.url, film, caption:(capMekan && i.mekan) ? i.mekan : film.title }));
}
function _renderGalleryEntries(entries, theme){
  const scrollEl = document.getElementById('locGalleryScroll-'+theme); if(!scrollEl) return;
  gLbItems = entries.map(e => ({ url:e.url, filmTitle:e.film.title, year:e.film.year, filmId:e.film.id }));
  scrollEl.innerHTML = entries.map((e,idx) =>
    `<div class="loc-gallery-item" onclick="openGLb(${idx})"><img src="${e.url}" loading="lazy" alt="${e.film.title}"><div class="loc-gallery-caption">${e.caption}</div></div>`).join('');
  const countEl = scrollEl.closest('.loc-gallery-bar,[id^="e"],[id^="a"],[id^="b"],[id^="d"]')?.querySelector('.loc-gallery-count');
  if(countEl) countEl.textContent = gLbItems.length+' görsel';
}

/* Alttaki mekân görsel paneli (galeri çubuğu) — eSelectLoc ve film paneli çipleri ortak kullanır.
   film verilirse (çip): yalnızca O FİLMİN görselleri — bu mekândakiler; sütun eşleşmesi henüz yoksa filmin tüm sahneleri.
   Mekân seçiminden farkı: orada mekânda çekilen TÜM filmlerin fotoğrafları gösterilir. */
function eOpenLocGallery(loc, film){
  const bar = document.getElementById('eLocBar'); if(!bar || !loc) return;
  bar.classList.add('loc-gallery-bar');
  bar.innerHTML = buildLocGallerySkeleton(loc, 'E', film);
  bar.style.display = 'flex';
  bar.style.flexDirection = 'column';
  fillLocGallery(loc.id, 'E', film);
}
/* Film seçilince: filmin tüm mekânlardaki sahneleri */
function eOpenFilmGallery(film){
  const bar = document.getElementById('eLocBar'); if(!bar || !film) return;
  const isDark = document.getElementById('cE')?.classList.contains('renkli');
  const accent = isDark ? '#f03010' : '#111', nameColor = isDark ? '#F7F7F7' : '#111';
  bar.classList.add('loc-gallery-bar');
  bar.innerHTML = `<div class="loc-gallery-head"><span style="font-size:9px;color:${accent};letter-spacing:2px;text-transform:uppercase;font-family:'DM Mono',monospace">Film</span><span style="font-size:18px;color:${nameColor}">${film.title}</span><span style="font-size:10px;color:#aaa;font-family:'DM Mono',monospace">${film.year}</span><span class="loc-gallery-count" style="font-size:10px;color:${accent};font-family:'DM Mono',monospace;margin-left:4px">…</span><button class="loc-gallery-close" onclick="closeGalleryBar('E')">×</button></div><div class="loc-gallery-scroll" id="locGalleryScroll-E"><div class="loc-gallery-item loc-gallery-skeleton"></div></div>`;
  bar.style.display = 'flex';
  bar.style.flexDirection = 'column';
  _renderGalleryEntries(_sceneEntries(film, null, true), 'E');
}
async function fillLocGallery(locId,theme,film){
  const loc=LOC_MAP[locId]; if(!loc) return;
  if(!document.getElementById('locGalleryScroll-'+theme)) return;
  let entries;
  if(film){
    entries = _sceneEntries(film, loc, false);                        // filmin bu mekândaki sahneleri
    if(!entries.length) entries = _sceneEntries(film, null, false);   // eşleştirme yoksa filmin tüm sahneleri (diğer filmler değil)
  } else {
    entries = loc.films.map(fid=>FILM_MAP[fid]).filter(Boolean).flatMap(f => _sceneEntries(f, null, false));
  }
  _renderGalleryEntries(entries, theme);
}

function closeGalleryBar(theme){
  const bars={A:'aIP',B:'bLocBar',D:'dIP',E:'eLocBar'};
  const el=document.getElementById(bars[theme]);
  if(el) el.style.display='none';
  if(theme==='E') requestAnimationFrame(()=>maps.E?.resize());
  // Film paneli açıkken galeriyi kapatmak filmin spot ışığını söndürmesin
  if(!document.getElementById('mp')?.classList.contains('open')) clearSelLayers();
  document.querySelectorAll(`#c${theme} .fl,#c${theme} .rp-film,#c${theme} .o-fl,#c${theme} .e-film-row`).forEach(e=>e.classList.remove('on'));
  // Mekan filtresini temizle
  eActiveLoc = null;
  const lb = document.getElementById('eLocBadge');
  if(lb) lb.style.display = 'none';
  eRenderFilms();
  eUpdateCounts();
}

function openGLb(idx){ gLbCur=idx; gLbShow(); document.getElementById('gLightbox').classList.add('open'); document.addEventListener('keydown',gLbKey); }
function closeGLb(){ document.getElementById('gLightbox').classList.remove('open'); document.removeEventListener('keydown',gLbKey); }
function gLbClose(e){ if(e.target===document.getElementById('gLightbox')) closeGLb(); }
function gLbNav(dir){ gLbCur=(gLbCur+dir+gLbItems.length)%gLbItems.length; gLbShow(); }
function gLbShow(){ const item=gLbItems[gLbCur]; if(!item) return; document.getElementById('gLbImg').src=item.url||stillUrl(item.seed,900,506); document.getElementById('gLbFilm').textContent=item.filmTitle; document.getElementById('gLbCaption').textContent=`${item.year}  ·  ${gLbCur+1} / ${gLbItems.length}`; }
function gLbKey(e){ if(e.key==='ArrowRight') gLbNav(1); if(e.key==='ArrowLeft') gLbNav(-1); if(e.key==='Escape') closeGLb(); }

function selectLoc(theme,id){
  if(theme==='E'){
    eSelectLoc(id);
    if(window.innerWidth<=640&&window.mSetTab){
      window.mSetTab('filmler',document.getElementById('mTabFilmler'));
    }
  }
}



/* ══════════════════════════════════════════════
   MAP YARATMA — MapLibre GL JS
   Pins: Symbol Layer (text-background-color, MapLibre 3.3+)
   ══════════════════════════════════════════════ */
function _isMapReady(m){ return m && inited.E && !!m.getSource('locs'); }

/* ══════════════════════════════════════════════
   ÖRTÜŞEN UI ALANLARI — gerçek zamanlı padding ölçümü
   Arama kutusu (üst) ve açıksa galeri barı (alt) haritayı
   görsel olarak kaplıyor ama konteyner boyutunu değiştirmiyor.
   fitBounds/flyTo bu yüzden gerçek padding'i DOM'dan ölçer.
══════════════════════════════════════════════ */
function _eMapOverlayPadding(){
  const mapEl = document.getElementById('mapE');
  if(!mapEl) return { top:60, bottom:60, left:50, right:50 };
  const mapRect = mapEl.getBoundingClientRect();

  let top = 24;
  const searchWrap = document.getElementById('eSearchWrap');
  if(searchWrap){
    const r = searchWrap.getBoundingClientRect();
    if(r.height > 0) top = Math.max(top, (r.bottom - mapRect.top) + 16);
  }

  let bottom = 24;
  const locBar = document.getElementById('eLocBar');
  if(locBar && locBar.style.display === 'flex'){
    const r = locBar.getBoundingClientRect();
    if(r.height > 0) bottom = Math.max(bottom, (mapRect.bottom - r.top) + 16);
  }

  return { top, bottom, left:40, right:40 };
}

/* ══════════════════════════════════════════════
   SİNEMA KATMANLARI — tane, vinyet, spot ışığı, sığ alan derinliği, odak karesi
   (Üst/alt siyah bantlar bazı bilgisayarlarda rahatsız ettiği için kaldırıldı.)
   Tane ve vinyet CSS'te sürekli. Hepsi style.css `.cine-*`;
   prefers-reduced-motion'da animasyonlar kapalı. (Haritada ad jeneriği denendi, kaldırıldı:
   mekân adı sağ panelde ve sol listede vurgulanıyor — ui.js eSelectLoc.)
══════════════════════════════════════════════ */
const _CINE_RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let _cineTok = 0, _cineBarT = 0, _cineSelf = false;
let _userInT = -1e9, _spotT = 0, _spotPts = null, _spotTarget = 0, _spotK = 0, _spotRaf = 0, _spotLast = 0;

function _cineInit(){
  const g = document.getElementById('cineGrain');
  if(!g || g.dataset.ready) return;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), d = x.createImageData(128, 128);
  for(let i = 0; i < d.data.length; i += 4){
    const v = Math.random() * 255;
    d.data[i] = d.data[i+1] = d.data[i+2] = v;
    d.data[i+3] = Math.random() * 140;
  }
  x.putImageData(d, 0, 0);
  g.style.backgroundImage = `url(${c.toDataURL()})`;
  g.dataset.ready = '1';
}
function _cineBars(on, delay){
  const w = document.querySelector('#cE .map-wrap'); if(!w) return;
  clearTimeout(_cineBarT);
  if(on){ w.classList.add('vf-on'); return; }   // odak karesi kabı (siyah bantlar kaldırıldı)
  _cineBarT = setTimeout(() => w.classList.remove('vf-on'), delay || 0);
}
/* ── Spot ışığı: seçilen mekân(lar) dışı kararır; delikler pinleri izler ── */
function _spotDraw(){
  const cv = document.getElementById('cineSpot'), m = maps && maps.E;
  if(!cv || !m || !_spotPts) return;
  const box = cv.parentElement, W = box.clientWidth, H = box.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  if(cv.width !== Math.round(W*dpr) || cv.height !== Math.round(H*dpr)){ cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
  if(_spotK < 0.01) return;
  const cr = m.getContainer().getBoundingClientRect(), br = box.getBoundingClientRect();
  const ox = cr.left - br.left, oy = cr.top - br.top;
  ctx.fillStyle = `rgba(6,6,10,${0.62 * _spotK})`; ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation = 'destination-out';
  const R = Math.min(W,H) * (_spotPts.length === 1 ? 0.27 : 0.16), sq = 0.6 + 0.4 * Math.cos(m.getPitch() * Math.PI / 180);
  _spotPts.forEach(ll => {
    const p = m.project(ll);
    ctx.save(); ctx.translate(p.x + ox, p.y + oy); ctx.scale(1, sq);
    const g = ctx.createRadialGradient(0,0,R*0.16,0,0,R);
    g.addColorStop(0,'rgba(0,0,0,1)'); g.addColorStop(0.55,'rgba(0,0,0,.72)'); g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(-R,-R,2*R,2*R); ctx.restore();
  });
  ctx.globalCompositeOperation = 'source-over';
}
function _spotLoop(t){
  _spotRaf = 0;
  const dt = _spotLast ? Math.min(100, t - _spotLast) : 16; _spotLast = t;
  _spotK = _CINE_RM ? _spotTarget : _spotK + (_spotTarget - _spotK) * Math.min(1, dt / 180);
  if(Math.abs(_spotTarget - _spotK) < 0.01) _spotK = _spotTarget;
  _spotDraw();
  if(_spotK !== _spotTarget){ _spotRaf = requestAnimationFrame(_spotLoop); }
  else { _spotLast = 0; if(_spotTarget === 0) _spotPts = null; }
}
function _cineSpotSet(locs){
  if(!locs || !locs.length) clearTimeout(_spotT);   // bekleyen "uçuş ortasında yak" zamanlayıcısını da iptal et
  if(locs && locs.length){ _spotPts = locs.map(l => [l.lng, l.lat]); _spotTarget = 1; }
  else _spotTarget = 0;
  if(!_spotRaf) _spotRaf = requestAnimationFrame(_spotLoop);
}
/* Sığ alan derinliği: eğim arttıkça üst/alt kenar bulanıklaşır */
function _cineDof(m){
  const k = Math.max(0, Math.min(1, m.getPitch() / 40));
  ['cineDofT','cineDofB'].forEach(id => { const e = document.getElementById(id); if(e){ e.style.opacity = k; e.style.display = k < 0.02 ? 'none' : 'block'; } });
}
/* Odak karesi: yalnızca tek mekânda, görünen harita alanının ortasında */
function _cineFocusBox(on){
  const w = document.querySelector('#cE .map-wrap'), fs = document.getElementById('cineFs'); if(!w || !fs) return;
  w.classList.toggle('fs-on', !!on); fs.classList.remove('lock');
  if(!on) return;
  const ov = _eMapOverlayPadding(), W = w.clientWidth, H = w.clientHeight;
  const pr = fs.parentElement.getBoundingClientRect(), wr = w.getBoundingClientRect();   // .cine-vf sidebar'lar arasına inset'li
  fs.style.left = (ov.left + (W - ov.left - ov.right) / 2 - (pr.left - wr.left)) + 'px';
  fs.style.top  = (ov.top  + (H - ov.top  - ov.bottom) / 2 - (pr.top  - wr.top))  + 'px';
}

/* Uçuşu sarmalar: run() kamera çağrısını yapar. Önceki hareketin moveend'i run() içinde
   (stop) tetiklendiği için dinleyici run()'dan SONRA eklenir; jeton eski uçuşları eler. */
function _cineFlight(m, run, pts, dur){
  const tok = ++_cineTok;
  _cineBars(true);
  _cineSpotSet(null);
  _cineFocusBox(pts && pts.length === 1);
  _cineSelf = true; try{ run(); } finally { _cineSelf = false; }
  // Spot ışığı uçuşun ortasında yanar: kamera varırken mekân zaten ışıkta (delikler pini canlı izler)
  clearTimeout(_spotT);
  if(pts && pts.length && dur) _spotT = setTimeout(() => { if(tok === _cineTok) _cineSpotSet(pts); }, Math.round(dur * 0.4));
  let done = false;
  const end = () => {
    if(done || tok !== _cineTok) return;
    done = true;
    _cineBars(false, 3200);
    if(pts && pts.length){
      _cineSpotSet(pts);
      if(pts.length === 1){ const fs = document.getElementById('cineFs'); if(fs) fs.classList.add('lock'); }
    }
  };
  m.once('moveend', end);
  setTimeout(end, 3200);   // moveend gelmezse güvence (en uzun uçuş 2.4sn)
}
/* Varışta kamera yatışı: mekâna/filme göre sabit (aynı mekân hep aynı açıdan). */
function _cinePose(key, fit){
  let h = 0; for(const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { pitch: fit ? 32 : 52, bearing: (h % 2 ? 1 : -1) * (10 + (h % 3) * 5) };
}

/* ══════════════════════════════════════════════
   MEKÂNA ODAKLANMA — tek noktadan (pin tıklaması, liste, arama, film paneli)
   Eskiden 500ms / zoom 15 idi: sert geçiş, az yakınlık.
   Şimdi: uzaklığa göre süre, ease-in-out eğrisi, zoom 17, eğim + dönüş.
══════════════════════════════════════════════ */
const LOC_FOCUS_ZOOM = 17;

function _easeInOutCubic(t){ return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2; }

function eFlyToLoc(loc){
  const m = maps && maps.E;
  if(!m || !loc) return;
  const target = [loc.lng, loc.lat];

  // Uzaklığa göre süre: yakın atlama ~1.2sn, şehir geçişi ~2.2sn
  const c = m.getCenter();
  const dx = c.lng - loc.lng, dy = c.lat - loc.lat;
  const dist = Math.sqrt(dx*dx + dy*dy);                  // derece cinsinden kaba mesafe
  const duration = Math.round(Math.min(2200, Math.max(1200, 1200 + dist * 12000)));
  const pose = _cinePose('M' + loc.id, false);

  if(window.DEBUG_FLY) console.log(`[map] eFlyToLoc M${loc.id} z=${LOC_FOCUS_ZOOM} ${duration}ms pitch=${pose.pitch} bearing=${pose.bearing}`);
  _cineFlight(m, () => m.flyTo({
    center: target,
    zoom: Math.max(LOC_FOCUS_ZOOM, m.getZoom()),          // zaten daha yakınsa geri uzaklaşma
    pitch: pose.pitch,
    bearing: pose.bearing,
    duration,
    curve: 1.25,                                          // varsayılan 1.42: daha az "zıplama"
    easing: _easeInOutCubic,
    padding: _eMapOverlayPadding(),
    essential: true
  }), [loc], duration);
}

/* Bir filmin mekânlarına geçiş: tek mekân → eFlyToLoc, birden çok → sınırlara sığdır.
   Süre: uzaklık ve zoom farkına göre 1.4–2.4sn; aynı ease-in-out eğrisi. */
function eFlyToLocs(locs){
  const m = maps && maps.E;
  if(!m || !locs || !locs.length) return;
  if(locs.length === 1){ eFlyToLoc(locs[0]); return; }

  const ov = _eMapOverlayPadding();
  const bounds = new maplibregl.LngLatBounds();
  locs.forEach(l => bounds.extend([l.lng, l.lat]));
  const pad = locs.length <= 3 ? 120 : locs.length <= 8 ? 100 : 80;
  // Eğim sığdırma hesabında yok sayılır: alt/üst payı biraz geniş tut
  const padding = { top:Math.max(pad,ov.top) + 30, bottom:Math.max(pad,ov.bottom) + 30, left:pad, right:pad };
  const pose = _cinePose('F' + locs.map(l => l.id).join('-'), true);

  // Hedef zoom'u ön hesapla: süre zoom farkına da bağlı
  const cam = m.cameraForBounds(bounds, { padding, maxZoom:13, bearing:pose.bearing });
  const c = m.getCenter(), bc = bounds.getCenter();
  const dist = Math.sqrt((c.lng-bc.lng)**2 + (c.lat-bc.lat)**2);
  const dz = cam && typeof cam.zoom === 'number' ? Math.abs(m.getZoom() - cam.zoom) : 0;
  const duration = Math.round(Math.min(2400, Math.max(1400, 1000 + dz * 180 + dist * 6000)));

  if(window.DEBUG_FLY) console.log(`[map] eFlyToLocs ${locs.length} mekan ${duration}ms pitch=${pose.pitch} bearing=${pose.bearing}`);
  _cineFlight(m, () => m.fitBounds(bounds, {
    padding, maxZoom:13, pitch:pose.pitch, bearing:pose.bearing,
    duration, curve:1.25, easing:_easeInOutCubic, essential:true
  }), locs, duration);
}

/* Genel görünüme dönüş (boşluğa tıklama / filtre sıfırlama).
   Süre, zoom farkına ve mesafeye göre 1.4–2.4sn; aynı ease-in-out eğrisi; eğim ve dönüş sıfırlanır. */
const OVERVIEW_ZOOM = 12;

function eFlyToOverview(){
  const m = maps && maps.E;
  if(!m) return;
  const c = m.getCenter();
  const dx = c.lng - IST_CENTER[0], dy = c.lat - IST_CENTER[1];
  const dist = Math.sqrt(dx*dx + dy*dy);
  const dz = Math.abs(m.getZoom() - OVERVIEW_ZOOM);
  const duration = Math.round(Math.min(2400, Math.max(1400, 1000 + dz * 180 + dist * 6000)));

  if(window.DEBUG_FLY) console.log(`[map] eFlyToOverview z=${OVERVIEW_ZOOM} ${duration}ms`);
  _cineFlight(m, () => m.flyTo({
    center: IST_CENTER,
    zoom: OVERVIEW_ZOOM,
    pitch: 0,
    bearing: 0,
    duration,
    curve: 1.25,
    easing: _easeInOutCubic,
    essential: true
  }));
}

function createMap(id, theme){
  if(theme !== 'E') return;
  _cineInit();

  const m = new maplibregl.Map({
    container:          id,
    style:              'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
    center:             IST_CENTER,
    zoom:               12,
    minZoom:            9,
    maxZoom:            19,
    attributionControl: false,
    doubleClickZoom:    false,
  });

  m.addControl(new maplibregl.NavigationControl({ showCompass:false }), 'top-right');
  m.addControl(new maplibregl.AttributionControl({ compact:true }), 'bottom-right');
  maps[theme] = m;

  m.on('pitch', () => _cineDof(m));
  m.on('render', () => { if(_spotK > 0.01 && !_spotRaf) _spotDraw(); });
  // Kullanıcı sürükler/zoom yapar → spot kalır, delikler pinleri izler. (MapLibre tekerlek zoom'unda
  // movestart.originalEvent yok; bu yüzden harita üstündeki son kullanıcı girdisinin zamanına bakılır.)
  // Kodla başlayan başka bir uçuş (filtre vb.) → spot söner.
  ['wheel','mousedown','touchstart','keydown'].forEach(ev =>
    m.getCanvasContainer().addEventListener(ev, () => { _userInT = performance.now(); }, { passive:true, capture:true }));
  m.on('movestart', () => { if(!_cineSelf && _spotTarget && performance.now() - _userInT > 1500) _cineSpotSet(null); });
  m.on('load', () => {
    const _t = performance.now();
    _setupEMapSources(m);
    _setupEMapLayers(m);
    _setupEMapEvents(m, theme);
    attachMapRedraw(theme, m);
    inited.E = true;
    console.log(`[map] hazır — ${LOCS.length} pin (${(performance.now()-_t).toFixed(0)}ms setup)`);
  });

  m.on('error', e => console.warn('MapLibre hata:', e.error?.message || e));
}

function _setupEMapSources(m){
  const locFeatures = LOCS.map(loc => ({
    type:       'Feature',
    id:          loc.id,
    properties: { id: loc.id, name: loc.name, filmCount: loc.films.length, kayip: !!loc.kayip },
    geometry:   { type: 'Point', coordinates: [loc.lng, loc.lat] }
  }));
  m.addSource('locs', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: locFeatures }
  });


}

function _setupEMapLayers(m){
  // 3. Pin nokta
  m.addLayer({
    id: 'locs-dots', type: 'circle', source: 'locs',
    paint: {
      'circle-radius': 3,
      'circle-color': ['case', ['get','kayip'], '#999999', '#000000'],
      'circle-opacity': ['case', ['get','kayip'], 0.55, 0.90],
      'circle-stroke-width': ['case', ['get','kayip'], 1, 0],
      'circle-stroke-color': '#999999',
    }
  });

  // 4. Pin label
  const _sz = 32, _px = new Uint8Array(_sz*_sz*4).fill(255);
  m.addImage('lbl-bg', { width:_sz, height:_sz, data:_px }, { sdf:true });

  const _BASE = {
    'icon-image': 'lbl-bg', 'icon-text-fit': 'both',
    'icon-text-fit-padding': [4, 9, 4, 5],
    'text-font': ['Open Sans Bold','Arial Unicode MS Bold'],
    'text-size': 10, 'text-max-width': 9, 'text-line-height': 1.3,
    'text-anchor': 'bottom', 'text-offset': [0, -0.65], 'text-padding': 3,
  };

  m.addLayer({
    id: 'locs-labels', type: 'symbol', source: 'locs',
    layout: Object.assign({}, _BASE, {
      'text-field': ['format',
        ['case',['get','kayip'],'⊘ ','• '], { 'font-scale':0.85, 'text-color': ['case',['get','kayip'],'#999999','#f03010'] },
        ['get','name'], {},
        ' ×', { 'font-scale':0.78, 'text-color':'rgba(255,255,255,0.5)' },
        ['to-string',['get','filmCount']], { 'font-scale':0.78, 'text-color':'rgba(255,255,255,0.5)' }
      ],
      'text-allow-overlap': false, 'icon-allow-overlap': false,
      'text-ignore-placement': false, 'icon-ignore-placement': false,
      'text-optional': true, 'symbol-avoid-edges': true,
    }),
    paint: {
      'text-color': '#ffffff',
      'icon-color': ['case', ['get','kayip'], 'rgba(90,90,90,0.85)', 'rgba(0,0,0,0.88)'],
      'icon-opacity': ['case',['boolean',['feature-state','selected'],false], 0, 1],
      'text-opacity': ['case',['boolean',['feature-state','selected'],false], 0, 1],
    }
  });

  m.addSource('locs-sel', { type:'geojson', data:{type:'FeatureCollection',features:[]} });
  m.addLayer({
    id: 'locs-labels-sel', type: 'symbol', source: 'locs-sel',
    layout: Object.assign({}, _BASE, {
      'text-field': ['format',
        ['case',['get','kayip'],'⊘ ','• '], { 'font-scale':0.85, 'text-color':'rgba(255,255,255,0.75)' },
        ['get','name'], {},
        ' ×', { 'font-scale':0.78, 'text-color':'rgba(255,255,255,0.5)' },
        ['to-string',['get','filmCount']], { 'font-scale':0.78, 'text-color':'rgba(255,255,255,0.5)' }
      ],
      'text-allow-overlap': true, 'icon-allow-overlap': true,
      'text-ignore-placement': true, 'icon-ignore-placement': true,
      'text-optional': false, 'symbol-avoid-edges': false,
    }),
    paint: { 'text-color':'#ffffff', 'icon-color':'rgba(240,48,16,0.92)', 'icon-opacity':1 }
  });

}

function _resetAllFilters(m){
  if (window.DEBUG_CLICK) console.log('[map] boş alan tıklandı — sıfırla');
  if(document.getElementById('mp').classList.contains('open')) closeMedia();
  const locBar = document.getElementById('eLocBar');
  if(locBar) { locBar.style.display='none'; locBar.innerHTML=''; }
  _currentVisFilter = null;
  ePinsResetAll();
  try { m.setFilter('locs-labels', null); m.setFilter('locs-dots', null); } catch(ex){}
  eOpenDecades.clear();
  const firstGrp = document.querySelector('.e-decade-group');
  if(firstGrp){
    const d = firstGrp.dataset.decade;
    eOpenDecades.add(String(d));
    firstGrp.querySelector('.e-decade-hdr-arr').className = 'e-decade-hdr-arr open';
    firstGrp.querySelector('.e-decade-body').className   = 'e-decade-body open';
    document.querySelectorAll('.e-decade-group:not(:first-child) .e-decade-hdr-arr').forEach(el => el.className='e-decade-hdr-arr');
    document.querySelectorAll('.e-decade-group:not(:first-child) .e-decade-body').forEach(el => el.className='e-decade-body closed');
  }
  eActiveLoc = null; clearSelLayers();
  document.querySelectorAll('#cE .e-loc-row,#cE .e-film-row').forEach(el => el.classList.remove('on'));
  // Filtre nedeniyle soluklaşmış mekan satırlarını sıfırla
  document.querySelectorAll('#cE .e-loc-row').forEach(el => { el.style.opacity = ''; });
  // Mekan badge temizle
  const lb = document.getElementById('eLocBadge');
  if(lb) lb.style.display = 'none';
  // Yerli/Yabancı filtresini sıfırla
  eActiveYabanci = '';
  document.querySelectorAll('#eOriginChips .e-origin-seg').forEach(b=>b.classList.remove('on'));
  const originAllBtn = document.querySelector('#eOriginChips .e-origin-seg[data-val=""]');
  if(originAllBtn){ originAllBtn.classList.add('on'); _eOriginIndicatorMove(originAllBtn); }
  // Tür filtresini sıfırla
  eActiveGenre = '';
  document.querySelectorAll('#eGenreChips .e-genre-chip-inner').forEach(b=>b.classList.remove('on'));
  document.querySelector('#eGenreChips .e-genre-chip-inner:first-child')?.classList.add('on');
  // Onyıl filtresini sıfırla
  eActiveDecade = 0;
  document.querySelectorAll('.e-decade-seg').forEach(b=>b.classList.toggle('on', b.dataset.decade===undefined));
  // Yönetmen filtresini sıfırla
  eActiveDir = '';
  const dirBadge = document.getElementById('eDirBadge');
  if(dirBadge) dirBadge.style.display = 'none';
  eRenderFilms(); eUpdateCounts();
  eFlyToOverview();
}

function _setupEMapEvents(m, theme){
  ['locs-labels', 'locs-labels-sel', 'locs-dots'].forEach(layer => {
    m.on('click', layer, e => {
      if(_wasDragged()) return;
      e.preventDefault();
      const id = e.features[0].properties.id;
      if (window.DEBUG_CLICK) {
        const loc = LOC_MAP[id];
        console.log(`[map] pin tıklandı (${layer}) M${id} ${loc ? `"${loc.name}"` : "(LOC_MAP'te yok!)"}`);
      }
      selectLoc(theme, id);
    });
    m.on('mouseenter', layer, () => { m.getCanvas().style.cursor = 'pointer'; });
    m.on('mouseleave', layer, () => { m.getCanvas().style.cursor = ''; });
  });

  // Tek tıkla boş alana sıfırla (pin tıklamalarını hariç tut)
  m.on('click', e => {
    if(_wasDragged()) return;
    const hit = m.queryRenderedFeatures(e.point, {
      layers: ['locs-dots', 'locs-labels', 'locs-labels-sel']
    });
    if(hit.length > 0) return; // pin tıklandı
    _resetAllFilters(m);
  });
}

/* ══════════════════════════════════════════════
   PIN HIGHLIGHT — feature-state
══════════════════════════════════════════════ */
function _syncSelSource(){
  const m = maps['E']; if(!m || !_isMapReady(m)) return;
  const ids = [..._selPinIds];

  const feats = ids.map(id=>{
    const l = LOC_MAP[id]; if(!l) return null;
    return { type:'Feature', id:l.id,
      properties:{id:l.id, name:l.name, filmCount:l.films.length, kayip:!!l.kayip},
      geometry:{type:'Point', coordinates:[l.lng, l.lat]} };
  }).filter(Boolean);
  try { m.getSource('locs-sel').setData({type:'FeatureCollection', features:feats}); } catch(e){}

  const visF = _currentVisFilter;
  if(ids.length > 0){
    const notSelF = ['!', ['match',['get','id'], ids, true, false]];
    const f = visF ? ['all', visF, notSelF] : notSelF;
    try { m.setFilter('locs-labels', f); } catch(e){}
  } else {
    try { m.setFilter('locs-labels', visF); } catch(e){}
  }

  LOCS.forEach(l=>{
    try { m.setFeatureState({source:'locs',id:l.id},{selected:_selPinIds.has(l.id)}); } catch(e){}
  });
}

function ePinsResetAll(){
  _selPinIds.clear();
  _syncSelSource();
}

function ePinHighlight(locId, on, _retry){
  const m = maps['E'];
  if(!m || !_isMapReady(m)){ if(!_retry) setTimeout(()=>ePinHighlight(locId,on,true),150); return; }
  if(on) _selPinIds.add(locId); else _selPinIds.delete(locId);
  _syncSelSource();
}

/* ══════════════════════════════════════════════
   FILTER MAP MARKERS — layer filter
══════════════════════════════════════════════ */
function eFilterMapMarkers(){
  const m = maps['E']; if(!m || !_isMapReady(m)) return;

  const filteredFilms = FILMS.filter(f =>
    (!eActiveGenre  || f.genre === eActiveGenre)  &&
    (!eActiveDir    || f.dir   === eActiveDir)     &&
    (!eActiveDecade || Math.floor(f.year/10)*10 === eActiveDecade) &&
    (eActiveYabanci === '' || f.yabanci === eActiveYabanci)
  );
  const filteredLocIds = new Set(filteredFilms.flatMap(f => f.locs));
  const visibleLocs = LOCS.filter(loc => {
    const catOk  = !eActiveLocCat || loc.cat === eActiveLocCat;
    const filmOk = filteredLocIds.has(loc.id);
    return catOk && filmOk;
  });

  if (window.DEBUG_FILTER) {
    const fs = [];
    if (eActiveGenre)   fs.push(`tür="${eActiveGenre}"`);
    if (eActiveDir)     fs.push(`yön="${eActiveDir}"`);
    if (eActiveDecade)  fs.push(`onyıl=${eActiveDecade}`);
    if (eActiveLocCat)  fs.push(`mekan="${eActiveLocCat}"`);
    if (eActiveYabanci !== '') fs.push(`köken=${eActiveYabanci ? 'yabancı' : 'yerli'}`);
    const filterStr = fs.length ? fs.join(' ') : 'YOK';
    console.log(`[filtre] ${filterStr} → ${filteredFilms.length} film, ${visibleLocs.length} pin`);
    if (filteredFilms.length === 0) console.warn(`[filtre] sıfır film sonucu — ${filterStr}`);
    if (visibleLocs.length === 0 && filteredFilms.length > 0) {
      console.warn(`[filtre] film var ama görünür pin yok — kategori filtresi engelliyor olabilir`);
    }
  }

  const visibleIds = visibleLocs.map(l => l.id);
  const f = visibleIds.length < LOCS.length ? ['in', ['get', 'id'], ['literal', visibleIds]] : null;
  _currentVisFilter = (visibleLocs.length < LOCS.length) ? f : null;
  try { m.setFilter('locs-labels', _currentVisFilter); } catch(e){}
  try { m.setFilter('locs-dots',   _currentVisFilter); } catch(e){}

  const filteredIds = new Set(filteredFilms.map(f => f.id));
  LOCS.forEach(loc => {
    const has = loc.films.some(fid => filteredIds.has(fid));
    const el  = document.getElementById('eLoc' + loc.id);
    if(el) el.style.opacity = has ? '1' : '0.28';
  });

  if(window.innerWidth > 640){
    const hasFilter = eActiveLocCat || eActiveDir || eActiveGenre || eActiveDecade || eActiveYabanci !== '';
    if(hasFilter && visibleLocs.length){
      if(visibleLocs.length === 1){
        if (window.DEBUG_FLY) console.log(`[map] flyTo (filtre tek pin) M${visibleLocs[0].id}`);
        m.flyTo({ center:[visibleLocs[0].lng, visibleLocs[0].lat], zoom:14, pitch:0, bearing:0, duration:800, padding:_eMapOverlayPadding() });
      } else {
        if (window.DEBUG_FLY) console.log(`[map] fitBounds (filtre) ${visibleLocs.length} pin`);
        const bounds = new maplibregl.LngLatBounds();
        visibleLocs.forEach(l => bounds.extend([l.lng, l.lat]));
        m.fitBounds(bounds, { padding:_eMapOverlayPadding(), maxZoom:15, pitch:0, bearing:0, duration:800 });
      }
    } else if(!hasFilter){
      eFlyToOverview();
    }
  }
  _syncSelSource();
}

/* ══════════════════════════════════════════════
   HIGHLIGHT FILM ON MAP — feature-state
══════════════════════════════════════════════ */
function highlightFilmOnMap(theme, filmId){
  const f = FILM_MAP[filmId], m = maps[theme];
  if(!f || !m) return;
  clearHighlights();
  if(!hlLayers[theme]) hlLayers[theme] = [];
  const locs = LOCS.filter(l => f.locs.includes(l.id));
  if(theme === 'E'){
    ePinsResetAll();
    locs.forEach(loc => {
      ePinHighlight(loc.id, true);
      hlLayers[theme].push({ _restore: () => ePinHighlight(loc.id, false) });
    });
    if(window.innerWidth > 640 && locs.length) eFlyToLocs(locs);
  }
}

function clearHighlights(){
  Object.values(hlLayers).forEach(arr => {
    arr.forEach(l => { if(l._restore) l._restore(); else if(l.remove) l.remove(); });
    arr.length = 0;
  });
  eActiveLoc = null;
}

/* Seçim temizlendiğinde (mekân/film kapatma, sıfırlama, yeni seçim) spot ışığı da söner. */
function clearSelLayers(){ _cineSpotSet(null); }

/* ══════════════════════════════════════════════
   MOBİL TAB & SHEET
══════════════════════════════════════════════ */
(function(){
  const backdrop = document.createElement('div');
  backdrop.id = 'mSheetBackdrop';
  backdrop.onclick = () => mSetTab('harita', document.getElementById('mTabHarita'));
  document.body.appendChild(backdrop);

  window.mSetTab = function(tab, btn){
    if(window.innerWidth > 640) return;
    const sb = document.querySelector('#cE .e-sb');
    const fp = document.querySelector('#cE .e-fp');
    document.querySelectorAll('.m-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    if(tab === 'harita'){
      sb?.classList.remove('m-open'); fp?.classList.remove('m-open'); backdrop.classList.remove('on');
    } else if(tab === 'mekanlar'){
      sb?.classList.add('m-open'); fp?.classList.remove('m-open'); backdrop.classList.add('on');
      if(eActiveLoc){ const locEl=document.getElementById('eLoc'+eActiveLoc); if(locEl){ locEl.scrollIntoView({block:'nearest'}); document.querySelectorAll('#cE .e-loc-row').forEach(el=>el.classList.remove('on')); locEl.classList.add('on'); } }
    } else if(tab === 'filmler'){
      fp?.classList.add('m-open'); sb?.classList.remove('m-open'); backdrop.classList.add('on');
      if(eActiveLoc) eApplyFilters();
    }
  };

  window.addEventListener('resize', () => {
    if(window.innerWidth > 640){
      document.querySelector('#cE .e-sb')?.classList.remove('m-open');
      document.querySelector('#cE .e-fp')?.classList.remove('m-open');
      document.getElementById('mSheetBackdrop')?.classList.remove('on');
    }
  });
})();

/* ══════════════════════════════════════════════
   INFO MODAL
══════════════════════════════════════════════ */
function eInfoOpen(){
  document.getElementById('eInfoModal').classList.add('open');
}
function eInfoClose(e){
  if(e && e.target !== document.getElementById('eInfoModal') && !e.target.classList.contains('e-info-close')) return;
  document.getElementById('eInfoModal').classList.remove('open');
}
document.addEventListener('keydown', e=>{
  if(e.key==='Escape') document.getElementById('eInfoModal')?.classList.remove('open');
});

/* ════════════════════════════════════════════════════════════
   window.debug.map — harita durumu sorguları
   ════════════════════════════════════════════════════════════ */
window.debug = window.debug || {};
window.debug.map = {

  state() {
    const m = maps['E'];
    const ready = m && inited.E;
    const c = m ? m.getCenter() : null;
    console.group('[map] state');
    console.log('hazır:', ready);
    if (m) {
      console.log('zoom:', m.getZoom().toFixed(2));
      console.log('merkez:', c ? `[${c.lng.toFixed(4)}, ${c.lat.toFixed(4)}]` : null);
    }
    console.log('eActiveLoc:', eActiveLoc);
    console.log('seçili pinler:', [..._selPinIds]);
    console.log('film paneli açık:', document.getElementById('mp')?.classList.contains('open'));
    console.log('currentFilm:', currentFilm ? `F${currentFilm.id} "${currentFilm.title}"` : null);
    console.groupEnd();
  },

  filters() {
    console.group('[map] aktif filtreler');
    console.log('eActiveGenre:',  eActiveGenre  || '(yok)');
    console.log('eActiveDir:',    eActiveDir    || '(yok)');
    console.log('eActiveDecade:', eActiveDecade || '(yok)');
    console.log('eActiveLocCat:', eActiveLocCat || '(yok)');
    console.log('eActiveLoc:',    eActiveLoc    || '(yok)');
    console.groupEnd();
  },

  filteredFilms() {
    const filtered = FILMS.filter(f =>
      (!eActiveGenre  || f.genre === eActiveGenre)  &&
      (!eActiveDir    || f.dir   === eActiveDir)    &&
      (!eActiveDecade || Math.floor(f.year/10)*10 === eActiveDecade) &&
      (!eActiveLoc    || LOC_MAP[eActiveLoc]?.films.includes(f.id))
    );
    console.log(`${filtered.length} film (filtre sonrası):`,
      filtered.slice(0, 30).map(f => `F${f.id} "${f.title}" (${f.year})`),
      filtered.length > 30 ? '...' : '');
    return filtered;
  },

  visiblePins() {
    const filteredFilms = FILMS.filter(f =>
      (!eActiveGenre  || f.genre === eActiveGenre)  &&
      (!eActiveDir    || f.dir   === eActiveDir)    &&
      (!eActiveDecade || Math.floor(f.year/10)*10 === eActiveDecade) &&
      (eActiveYabanci === '' || f.yabanci === eActiveYabanci)
    );
    const filteredLocIds = new Set(filteredFilms.flatMap(f => f.locs));
    const visible = LOCS.filter(loc =>
      (!eActiveLocCat || loc.cat === eActiveLocCat) && filteredLocIds.has(loc.id)
    );
    console.log(`${visible.length}/${LOCS.length} pin görünür:`,
      visible.slice(0, 30).map(l => `M${l.id} "${l.name}"`),
      visible.length > 30 ? '...' : '');
    return visible;
  },

  /* Şu an haritada görünmesi gereken pinlerin gerçekten
     örtüşmeyen (arama kutusu/galeri barı altında kalmayan)
     alanda olup olmadığını kontrol eder. */
  verifyVisible() {
    const m = maps['E'];
    if(!m || !inited.E){ console.warn('Harita henüz hazır değil'); return; }
    const mapEl = document.getElementById('mapE');
    if(!mapEl) return;
    const mapRect = mapEl.getBoundingClientRect();
    const ov = _eMapOverlayPadding();
    const safe = {
      top:    mapRect.top + ov.top,
      bottom: mapRect.bottom - ov.bottom,
      left:   mapRect.left + ov.left,
      right:  mapRect.right - ov.right,
    };
    const visible = window.debug.map.visiblePins();
    const hidden = [];
    visible.forEach(l => {
      const p = m.project([l.lng, l.lat]);
      const sx = mapRect.left + p.x, sy = mapRect.top + p.y;
      if(sx < safe.left || sx > safe.right || sy < safe.top || sy > safe.bottom){
        hidden.push(`M${l.id} "${l.name}" (${sx.toFixed(0)},${sy.toFixed(0)})`);
      }
    });
    if(hidden.length){
      console.warn(`[map] ${hidden.length}/${visible.length} pin örtüşen alanda / kadrajın dışında:`, hidden);
    } else {
      console.log(`[map] ${visible.length} pinin tamamı güvenli alanda ✓`);
    }
    return hidden;
  }
};