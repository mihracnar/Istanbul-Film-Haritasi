/* ════════════════════════════════════════════════════════════
   ui.js — MapLibre Edition
   Değişiklikler:
   - eSelectLoc: setView → flyTo (MapLibre)
   - ePinsResetAll çağrısı güncellendi (artık argüman almıyor)
   - eActiveLoc filtre kesişimi + eLocBadge eklendi
   ════════════════════════════════════════════════════════════ */

function eRenderLocs(){
  const list = (eActiveLocCat ? LOCS.filter(l=>l.cat===eActiveLocCat) : LOCS)
    .slice()
    .sort((a,b)=>a.name.localeCompare(b.name,'tr'));
  document.getElementById('eLocs').innerHTML = list.map(loc=>`
    <div class="e-loc-row" id="eLoc${loc.id}" onclick="eSelectLoc(${loc.id})">
      <div class="e-loc-name">${loc.name}</div>
      <div class="e-loc-meta">${loc.ilce}</div>
      <div class="e-loc-fc">${loc.films.length} film</div>
    </div>`).join('');
}

/* ── 10 yıllık accordion ── */
const eOpenDecades = new Set();

function eDecadeLabel(d){
  const tens = Math.floor((d % 100) / 10);
  const suffix = {0:'ler',1:'lar',2:'ler',3:'lar',4:'lar',5:'ler',6:'lar',7:'ler',8:'ler',9:'lar'}[tens];
  return String(d) + '\'' + suffix;
}

function eRenderFilms(films){
  const list = [...(films || FILMS)].sort((a,b)=>b.year-a.year);
  const byDecade = {};
  list.forEach(f=>{
    const d = Math.floor(f.year/10)*10;
    if(!byDecade[d]) byDecade[d]=[];
    byDecade[d].push(f);
  });
  const decades = Object.keys(byDecade).sort((a,b)=>b-a);
  if(eOpenDecades.size===0 && decades.length) eOpenDecades.add(String(decades[0]));

  document.getElementById('eFilms').innerHTML = decades.map(d=>{
    const fs = byDecade[d];
    const isOpen = eOpenDecades.has(String(d));
    const rows = fs.map(f=>
      '<div class="e-film-row" id="eFilm'+f.id+'" onclick="openMedia('+f.id+')">' +
        '<div class="e-fy">'+f.year+'</div>' +
        '<div class="e-ft">'+f.title+filmOrigTitleHTML(f)+'</div>' +
        '<div class="e-fd">'+f.dir.split(' ').pop()+'</div>' +
      '</div>'
    ).join('');
    return '<div class="e-decade-group" data-decade="'+d+'">' +
      '<div class="e-decade-hdr" onclick="eToggleDecade('+d+')">' +
        '<span class="e-decade-hdr-lbl">'+eDecadeLabel(parseInt(d))+'</span>' +
        '<div class="e-decade-hdr-bar"></div>' +
        '<span class="e-decade-hdr-cnt">'+fs.length+'</span>' +
        '<span class="e-decade-hdr-arr'+(isOpen?' open':'')+'">›</span>' +
      '</div>' +
      '<div class="e-decade-body'+(isOpen?' open':' closed')+'">' +
        rows +
      '</div>' +
    '</div>';
  }).join('');
}

function eToggleDecade(d){
  const key = String(d);
  const willOpen = !eOpenDecades.has(key);
  if (window.DEBUG_CLICK) console.log(`[ui] eToggleDecade ${d} → ${willOpen ? 'aç' : 'kapat'}`);
  if(eOpenDecades.has(key)) eOpenDecades.delete(key);
  else eOpenDecades.add(key);
  const grp = document.querySelector('.e-decade-group[data-decade="'+d+'"]');
  if(!grp) return;
  const isOpen = eOpenDecades.has(key);
  const arr  = grp.querySelector('.e-decade-hdr-arr');
  const body = grp.querySelector('.e-decade-body');
  if(arr)  arr.className  = 'e-decade-hdr-arr'  + (isOpen ? ' open' : '');
  if(body) body.className = 'e-decade-body' + (isOpen ? ' open' : ' closed');
}

function eOpenDecadesForFilms(filmIds){
  filmIds.forEach(fid=>{
    const f = FILM_MAP[fid];
    if(!f) return;
    const d = String(Math.floor(f.year/10)*10);
    if(!eOpenDecades.has(d)){
      eOpenDecades.add(d);
      const grp = document.querySelector('.e-decade-group[data-decade="'+d+'"]');
      if(grp){
        const arr  = grp.querySelector('.e-decade-hdr-arr');
        const body = grp.querySelector('.e-decade-body');
        if(arr)  arr.className  = 'e-decade-hdr-arr open';
        if(body) body.className = 'e-decade-body open';
      }
    }
  });
}

function eUpdateCounts(){
  document.getElementById('eCountsEl').innerHTML =
    `${FILMS.length} film<br>${LOCS.length} mekan`;
}

function eApplyFilters(){
  const filtered = FILMS.filter(f=>
    (!eActiveGenre  || f.genre===eActiveGenre) &&
    (!eActiveDir    || f.dir===eActiveDir)     &&
    (!eActiveDecade || Math.floor(f.year/10)*10===eActiveDecade) &&
    (!eActiveLoc    || LOC_MAP[eActiveLoc]?.films.includes(f.id)) &&
    (eActiveYabanci === '' || f.yabanci === eActiveYabanci)
  );
  if (window.DEBUG_FILTER) {
    const fs = [];
    if (eActiveGenre)  fs.push(`tür="${eActiveGenre}"`);
    if (eActiveDir)    fs.push(`yön="${eActiveDir}"`);
    if (eActiveDecade) fs.push(`onyıl=${eActiveDecade}`);
    if (eActiveLoc)    fs.push(`mekan=M${eActiveLoc}`);
    if (eActiveYabanci !== '') fs.push(`köken=${eActiveYabanci ? 'yabancı' : 'yerli'}`);
    console.log(`[ui] eApplyFilters [${fs.join(' ') || 'yok'}] → ${filtered.length}/${FILMS.length} film`);
  }
  eRenderFilms(filtered);
  eUpdateCounts();
  const filteredIds = new Set(filtered.map(f=>f.id));
  LOCS.forEach(loc=>{
    const el = document.getElementById('eLoc'+loc.id);
    if(!el) return;
    // Mekan seçiliyken diğer mekanları silme — sadece filtre varken sil
    if(eActiveLoc){
      el.style.opacity = '1';
    } else {
      const has = loc.films.some(fid=>filteredIds.has(fid));
      el.style.opacity = has ? '1' : '0.28';
    }
  });
}

/* ── Mekan seçim durumunu temizle (rozet, pin, galeri) ── */
function _clearLocSelectionState(){
  if(!eActiveLoc) return;
  eActiveLoc = null;
  const badge = document.getElementById('eLocBadge');
  if(badge) badge.style.display = 'none';
  ePinsResetAll();
  clearSelLayers();
  document.querySelectorAll('#cE .e-loc-row').forEach(el=>el.classList.remove('on'));
  document.querySelectorAll('#cE .e-film-row').forEach(el=>el.classList.remove('on'));
  const bar = document.getElementById('eLocBar');
  if(bar){ bar.style.display='none'; bar.innerHTML=''; }
}

function eLocBadgeClear(){
  _clearLocSelectionState();
  eApplyFilters();
}

/* Sol MEKANLAR listesi: seçilen mekân listenin en üstüne kayar, adı kısa süre yanıp söner.
   (scrollIntoView yerine kutuyu elle kaydırıyoruz: üst kapların kaymasını önler.) */
function eRevealLocRow(locEl){
  const box = document.getElementById('eLocs'); if(!box || !locEl) return;
  const top = box.scrollTop + (locEl.getBoundingClientRect().top - box.getBoundingClientRect().top);
  box.scrollTo({ top: Math.max(0, top), behavior: _CINE_RM ? 'auto' : 'smooth' });
  locEl.classList.remove('flash'); void locEl.offsetWidth;
  setTimeout(()=>{
    locEl.classList.add('flash');
    setTimeout(()=>locEl.classList.remove('flash'), 1000);
  }, _CINE_RM ? 0 : 350);   // kayma bitince vurgula
}

/* Film satırlarını sırayla yanıp söndür (filmFlash) — yönetmen ve mekan seçiminde ortak.
   Kısa gecikme: decadeler açılıp liste render edildikten sonra başlasın. */
function eFlashFilms(filmIds){
  if(!filmIds || !filmIds.length) return;
  setTimeout(()=>{
    filmIds.forEach((fid, i)=>{
      const el = document.getElementById('eFilm'+fid);
      if(!el) return;
      el.classList.remove('flash');
      void el.offsetWidth; // reflow
      setTimeout(()=>el.classList.add('flash'), i * 60);
      setTimeout(()=>el.classList.remove('flash'), i * 60 + 800);
    });
  }, 150);
}

function eSelectLoc(id){
  const loc = LOC_MAP[id];
  if(!loc) { console.warn(`[ui] eSelectLoc: M${id} LOC_MAP'te yok`); return; }
  if (window.DEBUG_CLICK) console.log(`[ui] eSelectLoc M${id} "${loc.name}" — ${loc.films.length} film`);

  // Yönetmen filtresi aktifse kaldır
  if(eActiveDir){
    eActiveDir = '';
    const badge = document.getElementById('eDirBadge');
    if(badge) badge.style.display = 'none';
  }

  document.querySelectorAll('#cE .e-loc-row').forEach(el=>el.classList.remove('on'));
  const locEl = document.getElementById('eLoc'+id);
  if(locEl){ locEl.classList.add('on'); eRevealLocRow(locEl); }

  // Sadece bu mekânın filmlerinin bulunduğu decadeları aç
  eOpenDecades.clear();
  document.querySelectorAll('.e-decade-body').forEach(el=>el.className='e-decade-body closed');
  document.querySelectorAll('.e-decade-hdr-arr').forEach(el=>el.className='e-decade-hdr-arr');
  eOpenDecadesForFilms(loc.films);

  // Media panel açıksa kapat
  clearHighlights();
  clearSelLayers();
  const mpEl = document.getElementById('mp');
  if(mpEl.classList.contains('open')){
    mpEl.classList.remove('open');
    const fp = document.querySelector('#cE .e-fp');
    if(fp) fp.style.visibility = '';
  }

  // Pin highlight — MapLibre feature-state (argümansız reset)
  ePinsResetAll();
  eActiveLoc = id;
  ePinHighlight(id, true);

  // Mekan badge göster
  const locBadge = document.getElementById('eLocBadge');
  const locBadgeLbl = document.getElementById('eLocBadgeLbl');
  if(locBadge && locBadgeLbl){
    locBadgeLbl.textContent = loc.name;
    locBadge.style.display = 'flex';
  }

  // Film panelini mekan + aktif filtreler kesişimiyle güncelle
  eApplyFilters();
  const eFilmsEl = document.getElementById('eFilms');
  if(eFilmsEl) eFilmsEl.scrollTo({ top: 0, behavior: _CINE_RM ? 'auto' : 'smooth' });

  // Film satırlarını seç (render sonrası)
  setTimeout(()=>{
    document.querySelectorAll('#cE .e-film-row').forEach(el=>el.classList.remove('on'));
    loc.films.forEach(fid=>{
      const fe = document.getElementById('eFilm'+fid);
      if(fe) fe.classList.add('on');
    });
    const first = document.getElementById('eFilm'+loc.films[0]);
    if(first) first.scrollIntoView({block:'nearest'});
  }, 0);
  eFlashFilms(loc.films); // yönetmen seçimindeki aynı dalga efekti

  // Galeri bar
  const bar = document.getElementById('eLocBar');
  bar.classList.add('loc-gallery-bar');
  bar.innerHTML = buildLocGallerySkeleton(loc, 'E');
  bar.style.display = 'flex';
  bar.style.flexDirection = 'column';
  fillLocGallery(loc.id, 'E');

  // Haritaya uç — yumuşak flyTo, zoom 17 (bkz. map.js eFlyToLoc)
  eFlyToLoc(loc);
}

/* Galeri çubuğunda (görsel paneli) fare tekerleği yatay kaydırır.
   Çubuğun üstündeyken tekerlek haritaya geçmez; yalnızca taşan içerik varken yakalanır. */
document.addEventListener('wheel', e => {
  const bar = e.target.closest && e.target.closest('.loc-gallery-bar'); if(!bar) return;
  const sc = bar.querySelector('.loc-gallery-scroll');
  if(!sc || sc.scrollWidth <= sc.clientWidth + 1) return;
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if(!d) return;
  sc.scrollLeft += d * (e.deltaMode === 1 ? 16 : 1);
  e.preventDefault();
}, { passive:false });
