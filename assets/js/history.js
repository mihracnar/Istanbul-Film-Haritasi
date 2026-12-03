/* ════════════════════════════════════════════════════════════
   history.js — Gezinme geçmişi: ‹ › · GEÇMİŞ ▾ | iz
   ────────────────────────────────────────────────────────────
   Her mekan / film / yönetmen seçimi bir "adım"dır. Adımlar bir yığında
   tutulur ve aynı anda tarayıcı geçmişine (history.pushState) yazılır:
   böylece ‹ › butonları, tarayıcının geri/ileri tuşları, Alt+← / Alt+→,
   fare yan tuşları ve telefonun geri hareketi aynı geçmişi kullanır.
   URL de adımı taşır (#mekan=12, #film=45, #yonetmen=…): bağlantı
   paylaşılabilir, sayfa yenilenince kalınan yerden devam edilir.

   Adım SAYILMAYANLAR: tür / dönem / yerli-yabancı / mekan kategorisi
   filtreleri, harita kaydırma, film panelindeki mekan çipleri (mpGoLoc,
   masaüstünde paneli kapatmaz, yalnız galeriyi değiştirir).

   Mevcut fonksiyonlar (eSelectLoc, openMedia, eSelectDir, _resetAllFilters)
   değiştirilmeden sarmalanır; geçmişten yeniden oynatılırken
   (_navReplaying) yeni adım eklenmez.
   ════════════════════════════════════════════════════════════ */

const NAV_MAX_TRAIL = 4;                    // izde en fazla bu kadar adım görünür
const _NAV_SS_KEY   = 'sinemadaIstanbulNav';

let _navStack     = [];                     // [{t:'loc'|'film'|'dir'|'home', id?, dir?}]
let _navIdx       = -1;                     // şu anki adım; -1 = başlangıç görünümü
let _navBase      = -1;                     // geri gidilebilecek en alt sınır
let _navToken     = _navNewToken();         // eski tarayıcı kayıtlarını ayırt etmek için
let _navReplaying = false;
let _navMenuOpen  = false;

function _navNewToken(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

/* ── Adım ↔ etiket / URL ─────────────────────────────────── */
function _navValid(s){
  if(!s) return false;
  if(s.t === 'loc')  return !!LOC_MAP[s.id];
  if(s.t === 'film') return !!FILM_MAP[s.id];
  if(s.t === 'dir')  return FILMS.some(f => f.dir === s.dir);
  return s.t === 'home';
}
function _navIcon(s){ return s.t === 'loc' ? '◎' : s.t === 'film' ? '▶' : s.t === 'dir' ? '◆' : '⌂'; }
function _navLabel(s){
  if(s.t === 'loc')  return LOC_MAP[s.id]  ? LOC_MAP[s.id].name   : 'Mekan';
  if(s.t === 'film') return FILM_MAP[s.id] ? FILM_MAP[s.id].title : 'Film';
  if(s.t === 'dir')  return 'Yön. ' + s.dir;
  return 'Tüm harita';
}
function _navSame(a, b){ return !!a && !!b && a.t === b.t && a.id === b.id && a.dir === b.dir; }
function _navUrl(s){
  const base = location.pathname + location.search;
  if(!s || s.t === 'home') return base;
  if(s.t === 'loc')  return base + '#mekan=' + s.id;
  if(s.t === 'film') return base + '#film=' + s.id;
  return base + '#yonetmen=' + encodeURIComponent(s.dir);
}
function _navFromHash(){
  const m = location.hash.match(/^#(mekan|film|yonetmen)=(.+)$/);
  if(!m) return null;
  if(m[1] === 'yonetmen') return { t:'dir', dir: decodeURIComponent(m[2]) };
  const id = isNaN(+m[2]) ? m[2] : +m[2];
  return { t: m[1] === 'mekan' ? 'loc' : 'film', id };
}
function _navSave(){
  try { sessionStorage.setItem(_NAV_SS_KEY, JSON.stringify({ token:_navToken, stack:_navStack, base:_navBase })); } catch(e){}
}

/* ── Yeni adım ───────────────────────────────────────────── */
function navPush(step){
  if(_navReplaying || !_navValid(step)) return;
  if(_navSame(_navStack[_navIdx], step)) return;          // aynı şeye ikinci tık
  if(step.t === 'home' && _navIdx < 0) return;            // zaten başlangıçta
  _navStack = _navStack.slice(0, _navIdx + 1);            // ileri adımlar düşer
  _navStack.push(step);
  _navIdx = _navStack.length - 1;
  try { history.pushState({ nav:_navToken, idx:_navIdx }, '', _navUrl(step)); } catch(e){}
  _navMenuOpen = false;
  _navSave();
  navRender();
}

/* ── Bir adımı yeniden oynat ─────────────────────────────── */
function _navApply(step){
  _navReplaying = true;
  try {
    if(!step || step.t === 'home'){
      if(maps.E) _resetAllFilters(maps.E);
    } else if(step.t === 'loc'){
      selectLoc('E', step.id);
    } else if(step.t === 'film'){
      openMedia(step.id);
    } else if(step.t === 'dir'){
      eSelectDir(step.dir);
    }
  } finally {
    _navReplaying = false;
  }
}

function _navGoto(idx){
  if(idx < _navBase || idx > _navStack.length - 1) return;
  _navIdx = idx;
  _navMenuOpen = false;
  _navApply(idx < 0 ? null : _navStack[idx]);
  navRender();
}

/* Butonlar tarayıcı geçmişini kullanır; asıl iş popstate'te yapılır */
function navBack(){ if(_navIdx > _navBase) history.back(); }
function navForward(){ if(_navIdx < _navStack.length - 1) history.forward(); }
function navJump(idx){
  const d = idx - _navIdx;
  if(d) history.go(d); else { _navMenuOpen = false; navRender(); }
}
function navClear(){
  _navToken = _navNewToken();
  _navStack = []; _navIdx = -1; _navBase = -1; _navMenuOpen = false;
  try { history.replaceState({ nav:_navToken, idx:-1 }, '', _navUrl(null)); } catch(e){}
  _navSave();
  navRender();
}
function navToggleMenu(e){
  if(e) e.stopPropagation();
  if(!_navStack.length) return;
  _navMenuOpen = !_navMenuOpen;
  navRender();
}

/* Film panelindeki ✕: film bir önceki adımın üstüne açıldıysa geri git */
function eNavCloseFilm(){
  const cur = _navStack[_navIdx];
  if(cur && cur.t === 'film' && _navIdx > _navBase) navBack();
  else closeMedia();
}

window.addEventListener('popstate', ev => {
  const st = ev.state;
  if(!st){                                                // sayfanın ilk kaydı (henüz işaretlenmemiş)
    if(_navIdx >= 0 && _navBase < 0) _navGoto(-1);
    return;
  }
  if(st.nav !== _navToken) return;                        // temizlenmiş / başka oturuma ait kayıt
  _navGoto(st.idx);
});

/* ── Çizim ───────────────────────────────────────────────── */
function _navEsc(s){ return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function navRender(){
  const back = document.getElementById('eNavBack'); if(!back) return;
  const fwd  = document.getElementById('eNavFwd');
  const hist = document.getElementById('eNavHist');
  const trail= document.getElementById('eNavTrail');
  const menu = document.getElementById('eNavMenu');
  const n = _navStack.length;

  const canB = _navIdx > _navBase, canF = _navIdx < n - 1;
  back.disabled = !canB; fwd.disabled = !canF;
  const prev = _navIdx - 1 >= 0 ? _navStack[_navIdx - 1] : null;
  back.title = canB ? 'Geri: ' + (prev ? _navLabel(prev) : 'Başlangıç') + ' (Alt+←)' : 'Geri';
  fwd.title  = canF ? 'İleri: ' + _navLabel(_navStack[_navIdx + 1]) + ' (Alt+→)' : 'İleri';

  hist.disabled = !n;
  hist.classList.toggle('open', _navMenuOpen && n > 0);
  hist.setAttribute('aria-expanded', _navMenuOpen && n > 0 ? 'true' : 'false');
  document.getElementById('eNavCount').textContent = n;

  // İz: son NAV_MAX_TRAIL adım; şu anki adımın bir öncesi her zaman görünür
  if(!n){
    trail.className = 'e-nav-trail';
    trail.innerHTML = '<span class="e-nav-hint">Bir mekan ya da film seç; izin burada görünür</span>';
  } else {
    let start = Math.max(0, n - NAV_MAX_TRAIL);
    start = Math.min(start, Math.max(0, _navIdx - 1));
    if(start > 0) start -= 1;                              // solan bir adım daha
    trail.className = 'e-nav-trail' + (start > 0 ? ' faded' : '');
    trail.innerHTML = _navStack.slice(start).map((s, k) => {
      const j = start + k;
      const cls = j === _navIdx ? 'cur' : j > _navIdx ? 'fwd' : '';
      const sep = k ? '<span class="e-nav-sep" aria-hidden="true">›</span>' : '';
      const lbl = _navEsc(_navLabel(s));
      return `${sep}<button class="e-nav-step ${cls}" title="${lbl}" onclick="navJump(${j})"${j === _navIdx ? ' aria-current="step"' : ''}>${_navIcon(s)} ${lbl}</button>`;
    }).join('');
  }

  // GEÇMİŞ listesi: en yeni üstte — ileri adımlar soluk, şu an siyah, sonra eskiler
  if(_navMenuOpen && n){
    const rows = [];
    for(let j = n - 1; j >= 0; j--){
      const s = _navStack[j];
      const cls = j === _navIdx ? 'cur' : j > _navIdx ? 'fwd' : '';
      const tag = j === _navIdx ? 'ŞU AN' : j > _navIdx ? (j - _navIdx) + ' ileri' : (_navIdx - j) + ' adım önce';
      rows.push(`<button class="e-nav-item ${cls}" onclick="navJump(${j})"><span class="e-nav-item-lbl">${_navIcon(s)} ${_navEsc(_navLabel(s))}</span><span class="e-nav-item-tag">${tag}</span></button>`);
    }
    menu.innerHTML = `<div class="e-nav-menu-h"><span>GEÇMİŞ</span><span>${n} ADIM</span></div>${rows.join('')}<button class="e-nav-clear" onclick="navClear()">İZİ TEMİZLE</button>`;
    menu.classList.add('open');
  } else {
    menu.classList.remove('open');
    menu.innerHTML = '';
  }
  const top = document.querySelector('#cE .top');
  if(top) top.classList.toggle('nav-open', _navMenuOpen && n > 0);
}

document.addEventListener('click', e => {
  if(_navMenuOpen && !e.target.closest('.e-nav-hist-wrap')){ _navMenuOpen = false; navRender(); }
});
document.addEventListener('keydown', e => {
  if(_navMenuOpen && e.key === 'Escape'){ _navMenuOpen = false; navRender(); }
});

/* ── Mevcut fonksiyonları sarmala ─────────────────────────── */
(function(){
  const _selLoc = eSelectLoc;
  window.eSelectLoc = function(id){
    const r = _selLoc.apply(this, arguments);
    navPush({ t:'loc', id });
    return r;
  };
  const _open = openMedia;
  window.openMedia = function(id){
    const r = _open.apply(this, arguments);
    navPush({ t:'film', id });
    return r;
  };
  const _dir = eSelectDir;
  window.eSelectDir = function(dir){
    const r = _dir.apply(this, arguments);
    navPush({ t:'dir', dir });
    return r;
  };
  const _reset = _resetAllFilters;
  window._resetAllFilters = function(){
    const r = _reset.apply(this, arguments);
    navPush({ t:'home' });
    return r;
  };
})();

/* ── Açılış: yenileme sonrası geri yükle ya da URL'deki adımı aç ── */
function _navBoot(){
  if(_navStack.length){ navRender(); return; }            // kullanıcı açılış bitmeden gezinmeye başladı
  let restored = false;
  try {
    const saved = JSON.parse(sessionStorage.getItem(_NAV_SS_KEY) || 'null');
    const st = history.state;
    if(saved && st && st.nav === saved.token && Array.isArray(saved.stack)){
      _navToken = saved.token;
      _navStack = saved.stack.filter(_navValid);
      _navBase  = saved.base ?? -1;
      _navIdx   = Math.min(st.idx, _navStack.length - 1);
      if(_navStack.length === saved.stack.length){
        if(_navIdx >= 0) _navApply(_navStack[_navIdx]);
        restored = true;
      }
    }
  } catch(e){}
  if(!restored){
    _navStack = []; _navIdx = -1; _navBase = -1;
    const step = _navFromHash();
    if(_navValid(step) && step.t !== 'home'){
      _navStack = [step]; _navIdx = 0; _navBase = 0;     // paylaşılan bağlantı: geri = siteden çık
      _navApply(step);
    }
    try { history.replaceState({ nav:_navToken, idx:_navIdx }, '', _navUrl(_navStack[_navIdx])); } catch(e){}
    _navSave();
  }
  navRender();
}

(function _navWaitReady(t0){
  if(typeof inited !== 'undefined' && inited.E && FILMS.length) return _navBoot();
  if(Date.now() - t0 > 30000){ navRender(); return; }     // veri gelmediyse yalnız boş çubuk
  setTimeout(() => _navWaitReady(t0), 200);
})(Date.now());
