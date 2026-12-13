/* quick: every product link opens the product as a card over the page (brief: demos/sites/BRIEF-build.md).
   The card grows from the tapped card's place (FLIP, transform only) into a centred panel; on phones it is a bottom sheet.
   Ctrl/Cmd/Shift/middle click and no-JS still open the real product page (kept for search engines and sharing).
   The address bar shows the product page while the card is open, so Back closes it and a copied link works.
   Words and product data come from the #run-data JSON (build.py: data.products[slug] and data.s). */
'use strict';
(function () {
  var dataEl = document.getElementById('run-data'); if (!dataEl) return;
  var D = JSON.parse(dataEl.textContent), S = D.s, P = D.products;
  if (!P || !window.history || !history.pushState) return;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var el = function (tag, attrs, text) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var OPEN_MS = 320, CLOSE_MS = 240;

  /* ---------- money, same as run.js ---------- */
  var loc = D.lang === 'ar' ? 'ar-AE' : 'en-US';
  var num0 = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 }), num2 = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var fmt = function (v) { v = Math.round(v * 100) / 100; return v === Math.round(v) ? num0.format(v) : num2.format(v); };
  var money = function (v) { return S.aed + ' ' + fmt(v); };
  var latin = function (v) { return String(v).replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 0x660; }).replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 0x6F0; }); };
  var int = function (v) { return parseInt(latin(v), 10); };

  /* ---------- cart: the same localStorage key, line format and merge rule as run.js add(), then the same badge update ---------- */
  var KEY = 'run-order-v1', MAXQ = 100000;
  function loadCart() { try { var c = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(c) ? c.filter(function (l) { return l && typeof l.slug === 'string' && P[l.slug] && Math.floor(Number(l.qty)) >= 1; }) : []; } catch (e) { return []; } }
  function addToCart(slug, qty, sizes, logo) {
    var c = loadCart(), line = c.filter(function (l) { return l.slug === slug && !!l.logo === !!logo; })[0];
    if (line) { line.qty = Math.min(MAXQ, Math.floor(Number(line.qty)) + qty); if (sizes) line.sizes = ((line.sizes ? line.sizes + '; ' : '') + sizes).slice(0, 500); }
    else c.push({ slug: slug, qty: Math.min(MAXQ, qty), sizes: (sizes || '').slice(0, 500), logo: !!logo });
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {}
    $$('[data-cart-count]').forEach(function (b) {   // run.js badge() + bump()
      b.textContent = c.length; b.hidden = c.length === 0;
      if (!b.hidden) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
    });
  }
  function track(name, params) { if (window.runTrack) window.runTrack(name, params || {}); }

  /* ---------- the card (built once) ---------- */
  var WA_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 20l1.3-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>';
  var root = el('div', { 'class': 'qv', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'qv-h', hidden: '' });
  var back = el('div', { 'class': 'qv-back' });
  var panel = el('div', { 'class': 'qv-panel', tabindex: '-1' });
  var xBtn = el('button', { type: 'button', 'class': 'qv-x', 'aria-label': S.qv_close });
  xBtn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var body = el('div', { 'class': 'qv-in' });
  panel.appendChild(xBtn); panel.appendChild(body);
  root.appendChild(back); root.appendChild(panel);
  document.body.appendChild(root);

  var cur = null, opener = null, isOpen = false, closing = 0, oldTitle = document.title;

  function src(slug, i, w) { return '/img/p/' + slug + '-' + i + '-' + w + '.webp'; }
  function priceTag(p) {
    var t = el('span', { 'class': 'tag tag-lg' + (p.price ? '' : ' tag-ask') });
    if (p.price) { t.appendChild(el('span', { 'class': 'cur' }, S.aed)); t.appendChild(el('span', { 'class': 'amt' }, String(p.price))); t.appendChild(el('span', { 'class': 'per' }, '/' + p.u1)); }
    else t.appendChild(el('span', { 'class': 'per' }, S.price_ask));
    return t;
  }

  function fill(slug) {
    var p = P[slug]; cur = slug; body.textContent = '';
    /* photos: big one + thumbs */
    var gal = el('div', { 'class': 'qv-gal' }), main = el('div', { 'class': 'qv-main' });
    if (p.n) {
      var big = el('img', { src: src(slug, 1, 640), srcset: src(slug, 1, 640) + ' 640w, ' + src(slug, 1, 1400) + ' 1400w',
        sizes: '(max-width: 760px) 100vw, 480px', alt: p.lbl, width: '1400', height: '1400', decoding: 'async' });
      main.appendChild(big); gal.appendChild(main);
      if (p.n > 1) {
        var th = el('div', { 'class': 'thumbs qv-thumbs' });
        for (var i = 1; i <= p.n; i++) (function (i) {
          var b = el('button', { type: 'button', 'aria-label': i + ' / ' + p.n, 'aria-current': String(i === 1) });
          b.appendChild(el('img', { src: src(slug, i, 640), alt: '', loading: 'lazy', width: '640', height: '640' }));
          b.addEventListener('click', function () {
            big.src = src(slug, i, 640); big.srcset = src(slug, i, 640) + ' 640w, ' + src(slug, i, 1400) + ' 1400w';
            $$('button', th).forEach(function (x) { x.setAttribute('aria-current', String(x === b)); });
          });
          th.appendChild(b);
        })(i);
        gal.appendChild(th);
      }
    } else {
      var soon = el('div', { 'class': 'soon soon-big' }, p.name); soon.appendChild(el('small', {}, S.photos_soon)); gal.appendChild(soon);
    }
    /* words + buying */
    var buy = el('div', { 'class': 'qv-buy' });
    if (p.badge) buy.appendChild(el('span', { 'class': 'flag' }, p.badge));
    if (p.code) buy.appendChild(el('span', { 'class': 'code', dir: 'ltr' }, p.code));
    buy.appendChild(el('h2', { id: 'qv-h' }, p.name));
    if (p.twin && P[p.twin]) {
      var tw = P[p.twin], sw = el('div', { 'class': 'twin', role: 'group', 'aria-label': S.ankle_height });
      var here = el('span', {}, p.cut === 'high' ? S.high_x : S.low_x);
      var other = el('a', { href: tw.url, 'data-qv-twin': p.twin }, (p.cut === 'high' ? S.low_x : S.high_x) + ' · ' + tw.code);
      if (p.cut === 'high') { sw.appendChild(here); sw.appendChild(other); } else { sw.appendChild(other); sw.appendChild(here); }
      buy.appendChild(sw);
    }
    var pr = el('div', { 'class': 'price-row' }); pr.appendChild(priceTag(p)); buy.appendChild(pr);
    buy.appendChild(el('p', { 'class': 'stock-pill' }, S.in_stock));
    if (p.ex) buy.appendChild(el('p', { 'class': 'explain' }, p.ex));
    var ul = el('ul', { 'class': 'feats' });
    (p.feat || []).forEach(function (f) { ul.appendChild(el('li', {}, f)); });
    if (p['for']) ul.appendChild(el('li', { 'class': 'muted' }, S.best_for + ': ' + p['for']));
    buy.appendChild(ul);

    var f = el('form', { 'class': 'order', novalidate: '' });
    var ql = el('label', { 'for': 'qv-qty' }, S.qty + ' (' + p.un + ')' + (p.unit === 'dozen' ? ', 12 ' + S.unit_pairs + ' = 1 ' + S.unit_dozen : ''));
    var qi = el('input', { id: 'qv-qty', name: 'qty', type: 'number', min: '1', max: String(MAXQ), inputmode: 'numeric', value: String(p.q || 1) });
    ql.appendChild(qi); f.appendChild(ql);
    var sz = null, lg = null;
    if (p.sz) { var sl = el('label', { 'for': 'qv-sizes' }, S.sizes_label); sz = el('textarea', { id: 'qv-sizes', name: 'sizes', maxlength: '500', placeholder: S.sizes_ph }); sl.appendChild(sz); f.appendChild(sl); }
    if (p.logo) { var ll = el('label', { 'class': 'check' }); lg = el('input', { type: 'checkbox', name: 'logo' }); ll.appendChild(lg); ll.appendChild(document.createTextNode(' ' + S.add_logo)); f.appendChild(ll); }
    var sum = p.price ? el('p', { 'class': 'sum', 'aria-live': 'polite' }) : null;
    if (sum) f.appendChild(sum);
    function update() {
      if (!sum) return;
      var q = Math.min(MAXQ, Math.max(0, int(qi.value) || 0)), total = q * p.price, msg = S.list_price + ': ' + money(total) + '.';
      if (total < D.min) msg += ' ' + S.add_more_pre + ' ' + money(D.min - total) + ' ' + S.add_more_post;
      sum.textContent = msg;
    }
    update(); f.addEventListener('input', update);
    f.appendChild(el('button', { 'class': 'btn btn-full btn-tag', type: 'submit' }, S.add_to_order));
    var added = el('p', { 'class': 'added', hidden: '' }, S.added + '. ');
    added.appendChild(el('a', { href: D.pre + '/order.html' }, S.view_order)); f.appendChild(added);
    var wa = el('a', { 'class': 'wa-alt', href: 'https://wa.me/' + D.wa + '?text=' + encodeURIComponent(S.wa_quote_for + ' ' + p.lbl + '. ' + S.wa_qty + ' ') });
    wa.innerHTML = WA_SVG; wa.appendChild(document.createTextNode(' ' + S.quick_wa)); f.appendChild(wa);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = int(qi.value) || 0; if (q < 1) { qi.focus(); return; }
      addToCart(slug, q, sz ? sz.value.trim() : '', !!(lg && lg.checked));
      track('add_to_cart', { currency: 'AED', value: q * (p.price || 0), items: [{ item_id: slug, item_name: p.code || p.name, quantity: q, price: p.price || 0 }] });
      added.hidden = false; added.classList.remove('pop-in'); void added.offsetWidth; added.classList.add('pop-in');
    });
    buy.appendChild(f);
    buy.appendChild(el('a', { 'class': 'qv-full', href: p.url, 'data-qv-full': '' }, S.qv_full + ' →'));

    /* key specs */
    var spec = el('div', { 'class': 'qv-spec' });
    if (p.spec && p.spec.length) {
      spec.appendChild(el('h3', {}, S.specifications));
      var tb = el('tbody'), tbl = el('table', { 'class': 'specs' }); tbl.appendChild(tb);
      p.spec.forEach(function (r) { var tr = el('tr'); tr.appendChild(el('th', { scope: 'row' }, S['s_' + r[0]] || r[0])); tr.appendChild(el('td', {}, r[1])); tb.appendChild(tr); });
      spec.appendChild(tbl);
    }
    body.appendChild(gal); body.appendChild(buy); body.appendChild(spec);
    panel.scrollTop = 0;
    document.title = p.lbl + ' | RUN Safety';
  }

  /* ---------- scroll lock without a jump ---------- */
  function lock(on) {
    var h = document.documentElement;
    if (on) { h.style.setProperty('--qv-sb', Math.max(0, window.innerWidth - h.clientWidth) + 'px'); h.classList.add('qv-lock'); }
    else { h.classList.remove('qv-lock'); h.style.removeProperty('--qv-sb'); }
  }

  function cardOf(a) { return a ? (a.closest('.rung, .item, .mini, .kb-tile, .stage-copy') || a) : null; }
  function visible(r) { return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight; }
  function flipFrom(r) {
    var b = panel.getBoundingClientRect();
    return 'translate3d(' + (r.left - b.left) + 'px,' + (r.top - b.top) + 'px,0) scale(' + (r.width / b.width) + ',' + (r.height / b.height) + ')';
  }

  function show(slug, from) {
    if (!P[slug] || !P[slug].lbl) return;
    clearTimeout(closing); closing = 0;
    var wasOpen = isOpen;
    if (!wasOpen) oldTitle = document.title;
    fill(slug);
    if (wasOpen) { body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap'); return; }
    isOpen = true; opener = from || null;
    lock(true);
    root.classList.remove('on', 'out', 'grow', 'fade');
    root.classList.add('prep');   // start state is set with transitions off, then the classes below animate to the end state
    root.hidden = false; panel.style.transform = '';
    var card = cardOf(opener), r = card && card.getBoundingClientRect();
    if (!reduce.matches && r && visible(r)) { root.classList.add('grow'); panel.style.transform = flipFrom(r); }
    else root.classList.add('fade');
    void panel.offsetWidth;
    root.classList.remove('prep');
    void panel.offsetWidth;
    root.classList.add('on');
    panel.style.transform = '';
    xBtn.focus({ preventScroll: true });
    track('view_item', { items: [{ item_id: slug, item_name: P[slug].code || P[slug].name }] });
  }

  function hide() {
    if (!isOpen) return;
    isOpen = false;
    var card = cardOf(opener), r = card && card.getBoundingClientRect();
    root.classList.remove('grow', 'fade');
    if (!reduce.matches && r && visible(r)) { root.classList.add('grow', 'out'); panel.style.transform = flipFrom(r); }
    else root.classList.add('fade', 'out');
    root.classList.remove('on');
    document.title = oldTitle;
    closing = setTimeout(function () {
      root.hidden = true; root.classList.remove('grow', 'fade', 'out'); panel.style.transform = '';
      body.textContent = ''; cur = null; closing = 0;
      lock(false);
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
      opener = null;
    }, reduce.matches ? 160 : CLOSE_MS);
  }

  /* closing from the card goes back one step in history, so the address bar returns to the page underneath */
  function requestClose() {
    if (history.state && history.state.qv) history.back(); else hide();
  }

  /* ---------- history ---------- */
  if (history.state && history.state.qv) history.replaceState(null, '');   // the full product page was loaded from a card's address
  window.addEventListener('popstate', function (e) {
    var s = e.state && e.state.qv;
    if (s && P[s]) show(s, isOpen ? null : opener);
    else hide();
  });

  /* ---------- open: any link to a product page ---------- */
  function slugOf(a) {
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return '';
    var u; try { u = new URL(a.href, location.href); } catch (e) { return ''; }
    if (u.origin !== location.origin) return '';
    var m = u.pathname.match(/\/products\/([\w-]+)\.html$/);
    return m && P[m[1]] && P[m[1]].lbl ? m[1] : '';
  }
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href*="/products/"]'); if (!a) return;
    if (a.hasAttribute('data-qv-full')) {   // "Full page": swap the card's history step for the real page
      e.preventDefault(); location.replace(a.href); return;
    }
    var slug = slugOf(a); if (!slug) return;
    e.preventDefault();
    var url = P[slug].url;
    if (isOpen && root.contains(a)) {   // High / Low switch inside the card: same card, other shoe
      fill(slug); body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap');
      history.replaceState({ qv: slug }, '', url);
      var t = $('[data-qv-twin]', body); if (t) t.focus({ preventScroll: true });
      return;
    }
    if (isOpen) { fill(slug); history.replaceState({ qv: slug }, '', url); return; }
    history.pushState({ qv: slug }, '', url);
    show(slug, a);
  });

  /* ---------- close: X, tap outside, Esc; keep the keyboard inside ---------- */
  xBtn.addEventListener('click', requestClose);
  back.addEventListener('click', requestClose);
  root.addEventListener('click', function (e) { if (e.target === root) requestClose(); });
  document.addEventListener('keydown', function (e) {
    if (!isOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); requestClose(); return; }
    if (e.key === 'Tab') {
      var f = $$('a[href], button, input, textarea, select', panel).filter(function (x) { return x.offsetParent !== null && !x.disabled; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (!panel.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
})();
