/* D.A. Logistics — full-screen pick list ("grab packages 1 by 1").
   window.DAPICK = { open(opts), close(), update(items), isOpen() }
   opts = { title, subtitle?, items:[{t, num, done}], onToggle?(t, done) }
   With onToggle: items[].done is the source of truth (shared via DB); taps flip optimistically and call onToggle,
   later update(items) values win. Without onToggle: done kept in sessionStorage keyed by title.
   Self-contained: no external libraries, injects its own styles. */
(function () {
  'use strict';
  if (window.DAPICK) return;
  var CSS = '' +
    '.dapk{position:fixed;inset:0;z-index:99999;background:#0b0b0b;color:#f5f1e6;display:flex;flex-direction:column;' +
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overscroll-behavior:contain;touch-action:pan-y;' +
    'padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) 0 env(safe-area-inset-left,0);box-sizing:border-box;' +
    'width:auto;height:auto;max-width:none;overflow:hidden;-webkit-text-size-adjust:100%;zoom:1}' +
    '.dapk *{box-sizing:border-box}' +
    '.dapk-hd{flex:0 0 auto;padding:12px 14px 10px;border-bottom:1px solid rgba(212,175,55,.35);background:#0b0b0b}' +
    '.dapk-top{display:flex;align-items:flex-start;gap:10px}' +
    '.dapk-tt{flex:1 1 auto;min-width:0}' +
    '.dapk-title{margin:0;font-size:19px;font-weight:800;color:#f3d77a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.dapk-sub{font-size:13px;color:#a8a29a;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.dapk-exit{flex:0 0 auto;min-width:76px;min-height:48px;padding:0 16px;border-radius:12px;border:2px solid #d4af37;' +
    'background:#d4af37;color:#0b0b0b;font-size:17px;font-weight:800;cursor:pointer;touch-action:manipulation}' +
    '.dapk-exit:focus-visible,.dapk-row:focus-visible{outline:3px solid #f3d77a;outline-offset:2px}' +
    '.dapk-next{margin-top:10px;font-size:22px;font-weight:800;color:#f5f1e6}' +
    '.dapk-next b{color:#d4af37;font-variant-numeric:tabular-nums}' +
    '.dapk-runs{margin-top:4px;font-size:13px;color:#a8a29a;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer}.dapk-runs.open{display:block}' +
    '.dapk-prog{margin-top:8px;display:flex;align-items:center;gap:10px;font-size:14px;color:#f5f1e6}' +
    '.dapk-bar{flex:1 1 auto;height:8px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden}' +
    '.dapk-bar i{display:block;height:100%;background:#d4af37;width:0}' +
    '.dapk-list{flex:1 1 auto;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;' +
    'margin:0;padding:0 0 calc(24px + env(safe-area-inset-bottom,0));list-style:none}' +
    '.dapk-row{display:grid;grid-template-columns:var(--nw,5.2ch) minmax(0,1fr) auto;align-items:center;column-gap:14px;min-height:64px;' +
    'padding:6px 14px;border-bottom:1px solid rgba(255,255,255,.07);cursor:pointer;user-select:none;-webkit-user-select:none;' +
    'touch-action:manipulation;-webkit-tap-highlight-color:transparent}' +
    '.dapk-row:active{background:rgba(212,175,55,.08)}' +
    '.dapk-num{font-size:28px;font-weight:800;color:#d4af37;text-align:right;font-variant-numeric:tabular-nums;' +
    'font-feature-settings:"tnum" 1;white-space:nowrap;overflow:hidden;line-height:1}' +
    '.dapk-num.none{color:#a8a29a;font-size:20px}' +
    '.dapk-trk{font-size:14px;color:#a8a29a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' +
    'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;min-width:0}' +
    '.dapk-ck{width:40px;height:40px;border-radius:50%;border:3px solid #d4af37;display:flex;align-items:center;justify-content:center;' +
    'color:transparent;font-size:22px;font-weight:900}' +
    '.dapk-row.done .dapk-num,.dapk-row.done .dapk-trk{opacity:.4;text-decoration:line-through}' +
    '.dapk-row.done .dapk-ck{background:#d4af37;color:#0b0b0b}' +
    '.dapk-gap{padding:6px 14px;font-size:12px;letter-spacing:.04em;color:#a8a29a;background:rgba(212,175,55,.06);' +
    'border-top:1px solid rgba(212,175,55,.35);border-bottom:1px solid rgba(212,175,55,.2);font-variant-numeric:tabular-nums}' +
    '.dapk-empty{padding:40px 14px;text-align:center;color:#a8a29a}' +
    '.dapk-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
    '@media (prefers-reduced-motion:no-preference){.dapk{animation:dapkIn .14s ease-out}.dapk-bar i{transition:width .2s}}' +
    '@keyframes dapkIn{from{opacity:0}to{opacity:1}}' +
    'html.dapk-lock,html.dapk-lock body{overflow:hidden!important;overscroll-behavior:none!important}';

  var st = null; // open state

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n(it) { var s = String(it.num == null ? '' : it.num).trim(); return /^\d+$/.test(s) ? parseInt(s, 10) : null; }
  function key() { return 'dapick:' + (st ? st.title : ''); }
  function loadDone() { if (st.shared) return {}; try { return JSON.parse(sessionStorage.getItem(key()) || '{}') || {}; } catch (e) { return {}; } }
  function saveDone() { if (st.shared) return; try { sessionStorage.setItem(key(), JSON.stringify(st.done)); } catch (e) {} }

  function sorted(items) {
    return items.slice().sort(function (a, b) {
      var x = n(a), y = n(b);
      if (x != null && y != null) return x - y || String(a.t).localeCompare(String(b.t));
      if (x != null) return -1; if (y != null) return 1;
      return String(a.t || '').localeCompare(String(b.t || ''));
    });
  }
  function runs(list) { // unique numbers -> consecutive runs
    var nums = [], seen = {};
    list.forEach(function (it) { var v = n(it); if (v != null && !seen[v]) { seen[v] = 1; nums.push(v); } });
    nums.sort(function (a, b) { return a - b; });
    var out = [];
    nums.forEach(function (v) { var r = out[out.length - 1]; if (r && v === r.b + 1) r.b = v; else out.push({ a: v, b: v }); });
    return out;
  }
  function rng(r) { return r.a === r.b ? '#' + r.a : '#' + r.a + '–#' + r.b; }
  function isDone(it) { if (st.shared) return !!it.done; return Object.prototype.hasOwnProperty.call(st.done, it.t) ? !!st.done[it.t] : !!it.done; }

  function ensureCss() {
    if (document.getElementById('dapk-css')) return;
    var s = document.createElement('style'); s.id = 'dapk-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  function render() {
    if (!st) return;
    var list = sorted(st.items), rs = runs(list), total = list.length, got = 0, next = null;
    list.forEach(function (it) { var d = isDone(it); if (d) got++; else if (next == null && n(it) != null) next = n(it); });
    var nextTxt;
    if (next != null) nextTxt = 'Next to grab: <b>#' + next + '</b>';
    else if (got < total) nextTxt = 'Next to grab: <b>' + esc((list.filter(function (i) { return !isDone(i); })[0] || {}).t || '') + '</b>';
    else nextTxt = total ? 'All grabbed ✓' : 'No packages';
    st.el.querySelector('.dapk-title').textContent = st.title || 'Packages';
    var sub = st.el.querySelector('.dapk-sub'); var subT = /^#\d/.test(st.subtitle || '') ? '' : (st.subtitle || ''); sub.textContent = subT; sub.hidden = !subT;
    st.el.querySelector('.dapk-next').innerHTML = nextTxt;
    var noNum = list.filter(function (i) { return n(i) == null; }).length;
    st.el.querySelector('.dapk-runs').textContent = rs.map(function (r) { return rng(r) + ' (' + (r.b - r.a + 1) + ')'; }).join(' · ') +
      (noNum ? (rs.length ? ' · ' : '') + 'no # (' + noNum + ')' : '');
    st.el.querySelector('.dapk-pt').textContent = got + ' of ' + total + ' grabbed';
    st.el.querySelector('.dapk-bar i').style.width = (total ? Math.round(got * 100 / total) : 0) + '%';

    var maxL = list.reduce(function (m, it) { var v = n(it); return Math.max(m, v == null ? 1 : String(v).length + 1); }, 2);
    st.el.style.setProperty('--nw', Math.ceil(maxL * 0.62 * 28 + 6) + 'px');
    var ul = st.el.querySelector('.dapk-list'), top = ul.scrollTop, focusT = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-t');
    var h = [], prev = null, inNoNum = false;
    list.forEach(function (it) {
      var v = n(it);
      if (v != null && prev != null && v > prev + 1) h.push('<li class="dapk-gap" role="presentation">gap: ' + rng({ a: prev + 1, b: v - 1 }) + ' missing</li>');
      if (v == null && !inNoNum && prev != null) { h.push('<li class="dapk-gap" role="presentation">no package number</li>'); }
      if (v == null) inNoNum = true;
      if (v != null) prev = v;
      var d = isDone(it);
      h.push('<li class="dapk-row' + (d ? ' done' : '') + '" role="checkbox" tabindex="0" aria-checked="' + d + '" data-t="' + esc(it.t) + '">' +
        '<span class="dapk-num' + (v == null ? ' none' : '') + '">' + (v == null ? '—' : '#' + v) + '</span>' +
        '<span class="dapk-trk">' + esc(it.t) + '</span>' +
        '<span class="dapk-ck" aria-hidden="true">✓</span></li>');
    });
    ul.innerHTML = h.length ? h.join('') : '<li class="dapk-empty">No packages</li>';
    ul.scrollTop = top;
    if (focusT) { var f = ul.querySelector('[data-t="' + (window.CSS && window.CSS.escape ? window.CSS.escape(focusT) : focusT) + '"]'); if (f) f.focus({ preventScroll: true }); }
  }

  function toggle(t) {
    var it = st.items.filter(function (i) { return String(i.t) === t; })[0]; if (!it) return;
    var d = !isDone(it); it.done = d; if (!st.shared) st.done[it.t] = d; saveDone(); render();
    var live = st.el.querySelector('.dapk-sr'); if (live) live.textContent = (n(it) != null ? '#' + n(it) + ' ' : '') + (d ? 'grabbed' : 'not grabbed');
    if (typeof st.onToggle === 'function') { try { st.onToggle(it.t, d); } catch (e) { console.error(e); } }
  }

  function wake() {
    if (!st || !navigator.wakeLock || !navigator.wakeLock.request) return;
    try {
      var p = navigator.wakeLock.request('screen');
      if (p && p.then) p.then(function (l) { if (st) st.lock = l; else try { l.release(); } catch (e) {} }, function () {});
    } catch (e) {}
  }
  function onVis() { if (st && document.visibilityState === 'visible') wake(); }
  function onKey(e) {
    if (!st) return;
    if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') { // focus trap
      var f = Array.prototype.slice.call(st.el.querySelectorAll('button,[tabindex="0"]'));
      if (!f.length) return;
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('dapk-row')) { e.preventDefault(); toggle(e.target.getAttribute('data-t')); }
  }
  function onFocusIn(e) { if (st && !st.el.contains(e.target)) { var b = st.el.querySelector('.dapk-exit'); if (b) b.focus(); } }
  function onPop() { if (st) { st.popped = true; close(); } }

  function open(opts) {
    opts = opts || {};
    if (st) close(true, true);
    ensureCss();
    var el = document.createElement('div');
    el.className = 'dapk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'dapk-title');
    el.innerHTML = '<div class="dapk-hd"><div class="dapk-top"><div class="dapk-tt"><h2 class="dapk-title" id="dapk-title"></h2><div class="dapk-sub"></div></div>' +
      '<button type="button" class="dapk-exit" aria-label="Exit full screen list">Exit</button></div>' +
      '<div class="dapk-next" aria-live="polite"></div><div class="dapk-runs"></div>' +
      '<div class="dapk-prog"><span class="dapk-pt"></span><span class="dapk-bar"><i></i></span></div></div>' +
      '<ul class="dapk-list" aria-label="Packages in number order"></ul><div class="dapk-sr" aria-live="polite"></div>';
    st = { el: el, title: opts.title || 'Packages', subtitle: opts.subtitle || '', items: (opts.items || []).map(function (i) { return Object.assign({}, i); }), onToggle: opts.onToggle,
      shared: typeof opts.onToggle === 'function', prevFocus: document.activeElement, lock: null, popped: false, hist: false,
      ov: { h: document.documentElement.style.overflow, b: document.body.style.overflow }, sx: window.scrollX, sy: window.scrollY };
    st.done = loadDone();
    // stop touches / clicks reaching the app underneath
    ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'wheel'].forEach(function (ev) { el.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target.closest('.dapk-exit')) { close(); return; }
      var rr = e.target.closest('.dapk-runs'); if (rr) { rr.classList.toggle('open'); return; }
      var r = e.target.closest('.dapk-row'); if (r) toggle(r.getAttribute('data-t'));
    });
    document.documentElement.appendChild(el);
    document.documentElement.classList.add('dapk-lock');
    document.documentElement.style.overflow = 'hidden'; document.body.style.overflow = 'hidden';
    render();
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('visibilitychange', onVis);
    try { if (!(history.state && history.state.dapick)) history.pushState({ dapick: 1 }, ''); st.hist = true; } catch (e) {}
    window.addEventListener('popstate', onPop);
    try {
      var rq = el.requestFullscreen || el.webkitRequestFullscreen;
      if (rq) { var p = rq.call(el, { navigationUI: 'hide' }); if (p && p.catch) p.catch(function () {}); }
    } catch (e) {}
    wake();
    var b = el.querySelector('.dapk-exit'); if (b) b.focus({ preventScroll: true });
  }

  function close(silent, keepHist) {
    if (!st) return;
    var s = st; st = null;
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('focusin', onFocusIn, true);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('popstate', onPop);
    try {
      var fe = document.fullscreenElement || document.webkitFullscreenElement;
      if (fe) { var ex = document.exitFullscreen || document.webkitExitFullscreen; var p = ex && ex.call(document); if (p && p.catch) p.catch(function () {}); }
    } catch (e) {}
    try { if (s.lock && s.lock.release) { var r = s.lock.release(); if (r && r.catch) r.catch(function () {}); } } catch (e) {}
    if (s.el.parentNode) s.el.parentNode.removeChild(s.el);
    document.documentElement.classList.remove('dapk-lock');
    document.documentElement.style.overflow = s.ov.h; document.body.style.overflow = s.ov.b;
    if (window.scrollY !== s.sy || window.scrollX !== s.sx) { try { window.scrollTo(s.sx, s.sy); } catch (e) {} }
    if (!keepHist && !s.popped && s.hist && history.state && history.state.dapick) { try { history.back(); } catch (e) {} }
    if (!silent && s.prevFocus && s.prevFocus.focus && document.contains(s.prevFocus)) { try { s.prevFocus.focus({ preventScroll: true }); } catch (e) {} }
  }

  function update(items) { if (!st) return; st.items = (items || []).map(function (i) { return Object.assign({}, i); }); render(); }

  window.DAPICK = { open: open, close: function () { close(); }, update: update, isOpen: function () { return !!st; } };
})();
