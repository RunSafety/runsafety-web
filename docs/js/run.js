// RUN Safety: menu, gallery, toggles, order cart, kit builder, checkout.
// Prices come from the #run-data JSON that build.py writes from content/products.json (one source for every total).
(function () {
  // 8 random letters/digits (no look-alikes such as 0/O, 1/I): about a trillion choices a day, so two orders never share a number
  function refTail() {
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '', b = new Uint8Array(8);
    (window.crypto || window.msCrypto).getRandomValues(b);
    for (var i = 0; i < 8; i++) out += A[b[i] % 32];
    return out;
  }
  var D = JSON.parse(document.getElementById('run-data').textContent);
  var S = D.s, P = D.products;
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var loc = D.lang === 'ar' ? 'ar-AE' : 'en-US';
  var num0 = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 }), num2 = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // same as build.py money(): whole numbers stay plain, anything else always shows 2 decimals (1,837.50 not 1,837.5)
  var num = { format: function (v) { v = Math.round(v * 100) / 100; return v === Math.round(v) ? num0.format(v) : num2.format(v); } };
  var money = function (v) { return S.aed + ' ' + num.format(v); };
  var unitName = function (p, n) { return n === 1 ? p.u1 : p.un; };
  var el = function (tag, attrs, text) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };

  /* ---------- cart (localStorage; works without it, just won't persist) ---------- */
  var KEY = 'run-order-v1', MAXQ = 100000;
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  // stored data can be old (a product was removed) or changed by hand: keep only lines that make sense
  function cleanLine(l) {
    if (!l || typeof l !== 'object' || typeof l.slug !== 'string' || !has(P, l.slug)) return null;
    var q = Math.floor(Number(l.qty)); if (!(q >= 1)) return null;
    return { slug: l.slug, qty: Math.min(q, MAXQ), sizes: typeof l.sizes === 'string' ? l.sizes.slice(0, 500) : '', logo: l.logo === true };
  }
  function load() { try { var c = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(c) ? c.map(cleanLine).filter(Boolean) : []; } catch (e) { return []; } }
  // Arabic-Indic digits (٠١٢ / ۰۱۲) -> 0 1 2, so a TRN or phone typed on an Arabic keyboard is accepted
  var latin = function (v) { return String(v).replace(/[\u0660-\u0669]/g, function (d) { return d.charCodeAt(0) - 0x660; }).replace(/[\u06F0-\u06F9]/g, function (d) { return d.charCodeAt(0) - 0x6F0; }); };
  var int = function (v) { return parseInt(latin(v), 10); };
  function save(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} badge(c); }
  function add(slug, qty, sizes, logo) {
    var c = load(), line = c.filter(function (l) { return l.slug === slug && !!l.logo === !!logo; })[0];
    if (line) { line.qty = Math.min(MAXQ, line.qty + qty); if (sizes) line.sizes = ((line.sizes ? line.sizes + '; ' : '') + sizes).slice(0, 500); }
    else c.push({ slug: slug, qty: Math.min(MAXQ, qty), sizes: (sizes || '').slice(0, 500), logo: !!logo });
    save(c);
    bump();
  }
  function badge(c) {
    var n = (c || load()).length;
    $$('[data-cart-count]').forEach(function (b) { b.textContent = n; b.hidden = n === 0; });
  }
  // "added to order" is felt: the same badge grows and settles (CSS .bump; with reduced motion nothing moves)
  function bump() {
    $$('[data-cart-count]').forEach(function (b) {
      if (b.hidden) return;
      b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
    });
  }
  document.addEventListener('animationend', function (e) { if (e.animationName === 'cart-bump') e.target.classList.remove('bump'); });

  // button labels stay on one line; only a label that cannot fit at all (long words, small phone) may take two lines (CSS .btn-long)
  (function () {
    var all = $$('.btn'), check = function (b) { if (!b.classList.contains('btn-long') && b.offsetParent && b.scrollWidth > b.clientWidth + 1) b.classList.add('btn-long'); };
    if (window.ResizeObserver) { var ro = new ResizeObserver(function (es) { es.forEach(function (e) { check(e.target); }); }); all.forEach(function (b) { ro.observe(b); }); }
    else all.forEach(check);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { all.forEach(check); });
  })();
  badge();
  // visitor statistics (consent.js): does nothing until the visitor clicks Accept on the cookie banner
  function track(name, params) { if (window.runTrack) window.runTrack(name, params || {}); }

  /* ---------- account link (top right): "Log in", or the name of the logged-in buyer (saved by auth.js) ---------- */
  (function () {
    var who = null; try { who = JSON.parse(localStorage.getItem('run-user') || 'null'); } catch (e) {}
    var name = who && typeof who.n === 'string' ? who.n.slice(0, 24) : '';
    $$('[data-acct]').forEach(function (a) {
      if (!name) return;
      $('[data-acct-label]', a).textContent = name.split(/[\s@]/)[0] || S.nav_account;   // textContent: a name can never become HTML
      a.setAttribute('aria-label', S.nav_account + ': ' + name);
      a.classList.add('in');
    });
  })();

  /* ---------- menu ---------- */
  $$('.burger').forEach(function (b) {
    var d = document.getElementById(b.getAttribute('aria-controls')), scrim = $('[data-scrim]');
    function setOpen(open) {
      d.classList.toggle('open', open);
      d.setAttribute('aria-hidden', String(!open));
      document.body.classList.toggle('menu-open', open);
      b.setAttribute('aria-expanded', String(open));
      b.setAttribute('aria-label', open ? b.dataset.close : b.dataset.open);
      if (scrim) {
        if (open) { scrim.hidden = false; requestAnimationFrame(function () { scrim.classList.add('on'); }); }
        else { scrim.classList.remove('on'); setTimeout(function () { if (!d.classList.contains('open')) scrim.hidden = true; }, 300); }
      }
      if (open) { var f = $('a', d); if (f) setTimeout(function () { f.focus({ preventScroll: true }); }, 60); }
      else b.focus({ preventScroll: true });
    }
    b.addEventListener('click', function () { setOpen(!d.classList.contains('open')); });
    $$('[data-drawer-close]', d).forEach(function (x) { x.addEventListener('click', function () { setOpen(false); }); });
    if (scrim) scrim.addEventListener('click', function () { setOpen(false); });
    $$('a', d).forEach(function (a) { a.addEventListener('click', function () { setOpen(false); }); });
    document.addEventListener('keydown', function (e) {
      if (!d.classList.contains('open')) return;
      if (e.key === 'Escape') setOpen(false);
      else if (e.key === 'Tab') {   // keep the keyboard inside the open menu
        var f = $$('a, button', d).filter(function (x) { return x.offsetParent; }), first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  });

  /* ---------- toggles (hero model, ladder ankle height) ---------- */
  function group(btnSel, attr, panelSel) {
    $$(btnSel).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var scope = btn.closest('section') || document, val = btn.getAttribute(attr);
        $$(btnSel, scope).forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
        $$(panelSel, scope).forEach(function (x) { x.hidden = x.getAttribute(attr) !== val; });
      });
    });
  }
  group('.stage-switch button', 'data-model', '.stage-text, .stage-media img');
  group('.seg button', 'data-cut', '.ladder[data-cut]');
  // High / Low switch on each shoe card
  $$('.cut-sw button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var card = btn.closest('[data-rung]'), v = btn.dataset.v;
      $$('.cut-sw button', card).forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      $$('.rv', card).forEach(function (x) { x.hidden = x.dataset.v !== v; });
    });
  });

  /* ---------- category filters: ankle height or use ---------- */
  $$('.chips button[data-filter]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.dataset.filter;
      $$('.chips button[data-filter]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      $$('[data-grid] .item').forEach(function (it) {
        it.hidden = !(key === 'all' || it.dataset.cut === key || (' ' + it.dataset.uses + ' ').indexOf(' ' + key + ' ') > -1);
      });
    });
  });

  /* ---------- gallery ---------- */
  $$('.gal').forEach(function (g) {
    var main = $('.main img', g);
    $$('.thumbs button', g).forEach(function (b) {
      b.addEventListener('click', function () { main.src = b.dataset.src; $$('.thumbs button', g).forEach(function (x) { x.setAttribute('aria-current', String(x === b)); }); });
    });
  });

  /* ---------- print spec sheet ---------- */
  $$('[data-print]').forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });

  /* ---------- product page: add to order ---------- */
  $$('form[data-add]').forEach(function (f) {
    var p = P[f.dataset.slug], sum = $('[data-sum]', f);
    function update() {
      if (!sum || !p || !p.price) return;
      var q = Math.min(MAXQ, Math.max(0, int(f.qty.value) || 0)), total = q * p.price;
      var msg = S.list_price + ': ' + money(total) + '.';
      if (total < D.min) msg += ' ' + S.add_more_pre + ' ' + money(D.min - total) + ' ' + S.add_more_post;
      sum.textContent = msg;
    }
    f.addEventListener('input', update); update();
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = int(f.qty.value) || 0; if (q < 1 || !p) { f.qty.focus(); return; }
      add(f.dataset.slug, q, f.sizes ? f.sizes.value.trim() : '', f.logo && f.logo.checked);
      track('add_to_cart', { currency: 'AED', value: q * (p.price || 0), items: [{ item_id: f.dataset.slug, item_name: p.code || p.name, quantity: q, price: p.price || 0 }] });
      var a = $('[data-added]', f); a.hidden = false;
      a.classList.remove('pop-in'); void a.offsetWidth; a.classList.add('pop-in');   // plays again on every add
    });
  });

  /* ---------- kit builder (price calculator): 1. how many workers, 2. what each one needs; the crew list beside it ---------- */
  // words for the order/kit look come from a data-ord attribute (parts.html ord_s), not from build.py
  var ordWords = function (box) { try { return JSON.parse(box.getAttribute('data-ord') || '{}'); } catch (e) { return {}; } };
  var MINUS = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>';
  var PLUS = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  // a − [number] + stepper; onSet gets the new whole number (1 or more)
  function stepper(val, label, W, onSet) {
    var w = el('div', { 'class': 'ob-qty' });
    var dn = el('button', { type: 'button', 'aria-label': W.less + ' ' + label }), up = el('button', { type: 'button', 'aria-label': W.more + ' ' + label });
    dn.innerHTML = MINUS; up.innerHTML = PLUS;   // fixed SVG, no visitor text
    var q = el('input', { type: 'number', min: '1', max: String(MAXQ), value: val, 'aria-label': S.qty + ' ' + label, inputmode: 'numeric' });
    var set = function (n) { n = Math.min(MAXQ, Math.max(1, n)); q.value = n; onSet(n); };
    dn.addEventListener('click', function () { set((int(q.value) || 1) - 1); });
    up.addEventListener('click', function () { set((int(q.value) || 0) + 1); });
    q.addEventListener('input', function () { var n = int(q.value); if (n >= 1) onSet(Math.min(MAXQ, n)); });
    q.addEventListener('change', function () { set(int(q.value) || 1); });   // 0, empty or text: show the 1 that is counted
    w.appendChild(dn); w.appendChild(q); w.appendChild(up);
    return w;
  }
  // the round navy-ringed picture at the start of a row
  // Model picker with photos. A native <select> cannot show pictures, so this list stands in for it: the select stays (hidden) as the
  // value, and choosing here sets it and fires its usual change. Keyboard: Enter/Space/arrows open, arrows move, Enter picks, Esc closes.
  // With a mouse, a big photo of the model under the pointer (or keyboard focus) shows beside the list.
  function pickList(sel, alts, P, unitPrice) {
    sel.hidden = true;
    var wrap = el('div', { 'class': 'pk' }), uid = 'pk' + Math.random().toString(36).slice(2, 8);
    var thumb = function (s) { var t = el('span', { 'class': 'pk-th', 'aria-hidden': 'true' }); if (P[s].img) t.appendChild(el('img', { src: P[s].img, alt: '', width: '640', height: '640', loading: 'lazy' })); return t; };
    var lab = function (s) { return (P[s].code || P[s].name) + ' · ' + money(unitPrice(s)); };
    var btn = el('button', { type: 'button', 'class': 'pk-btn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': uid, 'aria-label': sel.getAttribute('aria-label') + ': ' + lab(sel.value) });
    btn.appendChild(thumb(sel.value)); btn.appendChild(el('span', { 'class': 'pk-v', dir: 'auto' }, lab(sel.value)));
    var list = el('ul', { 'class': 'pk-list', role: 'listbox', id: uid, tabindex: '-1', 'aria-label': sel.getAttribute('aria-label') }); list.hidden = true;
    var pv = el('figure', { 'class': 'pk-pv', 'aria-hidden': 'true' }), pvImg = el('img', { alt: '', width: '640', height: '640' }), pvCap = el('figcaption');
    pv.appendChild(pvImg); pv.appendChild(pvCap);
    var opts = alts.map(function (s, i) {
      var li = el('li', { role: 'option', id: uid + '-' + i, 'data-v': s, 'aria-selected': s === sel.value ? 'true' : 'false' });
      li.appendChild(thumb(s));
      var tx = el('span', { 'class': 'pk-tx' });
      tx.appendChild(el('b', { dir: 'ltr' }, P[s].code || P[s].name)); if (P[s].code) tx.appendChild(el('small', {}, P[s].name));
      li.appendChild(tx); li.appendChild(el('span', { 'class': 'pk-pr', dir: 'ltr' }, money(unitPrice(s))));
      li.addEventListener('mouseenter', function () { show(i); });
      li.addEventListener('click', function () { choose(s); });
      list.appendChild(li); return li;
    });
    var cur = -1, fine = window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches;
    function show(i) {
      if (cur > -1) opts[cur].classList.remove('act');
      cur = i; var li = opts[i]; li.classList.add('act'); list.setAttribute('aria-activedescendant', li.id);
      if (li.scrollIntoView) li.scrollIntoView({ block: 'nearest' });
      var s = li.getAttribute('data-v');
      if (fine && P[s].img) { pvImg.src = P[s].img; pvCap.textContent = (P[s].code ? P[s].code + ' · ' : '') + P[s].name; pv.classList.add('on'); pv.style.top = Math.max(0, li.offsetTop - list.scrollTop - 40) + 'px'; }
    }
    function open() { list.hidden = false; btn.setAttribute('aria-expanded', 'true'); wrap.classList.add('open'); show(Math.max(0, alts.indexOf(sel.value))); list.focus({ preventScroll: true }); document.addEventListener('pointerdown', outside, true); }
    function close(back) { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); wrap.classList.remove('open'); pv.classList.remove('on'); document.removeEventListener('pointerdown', outside, true); if (back) btn.focus({ preventScroll: true }); }
    function outside(e) { if (!wrap.contains(e.target)) close(false); }
    function choose(s) { close(true); if (s !== sel.value) { sel.value = s; sel.dispatchEvent(new Event('change', { bubbles: true })); } }
    btn.addEventListener('click', function () { list.hidden ? open() : close(true); });
    btn.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } });
    list.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowDown') { e.preventDefault(); show(Math.min(opts.length - 1, cur + 1)); }
      else if (k === 'ArrowUp') { e.preventDefault(); show(Math.max(0, cur - 1)); }
      else if (k === 'Home') { e.preventDefault(); show(0); } else if (k === 'End') { e.preventDefault(); show(opts.length - 1); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); choose(opts[cur].getAttribute('data-v')); }
      else if (k === 'Escape') { e.preventDefault(); close(true); } else if (k === 'Tab') close(false);
    });
    list.addEventListener('mouseleave', function () { pv.classList.remove('on'); });
    wrap.appendChild(btn); wrap.appendChild(list); wrap.appendChild(pv);
    return wrap;
  }
  function ring(p) { var s = el('span', { 'class': 'ob-ic', 'aria-hidden': 'true' }); if (p.img) s.appendChild(el('img', { src: p.img, alt: '', width: '640', height: '640', loading: 'lazy' })); return s; }
  // models that can stand in for each other in a row: shoes with shoes, coveralls and uniforms together; the rest stand alone
  var kind = function (slug) { var p = P[slug], g = [p.cat].concat(p.also || []); return g.indexOf('safety-shoes') > -1 ? 'shoes' : g.indexOf('workwear') > -1 ? 'wear' : ''; };
  // "Above the minimum order" bar: same words on the calculator and the order page
  function meter(box, total, W) {
    var ok = total >= D.min, m = box; m.classList.toggle('ok', ok); m.classList.toggle('none', total <= 0);
    $('.ob-bar i', m).style.transform = 'scaleX(' + Math.min(1, total / D.min).toFixed(3) + ')';
    $('p', m).textContent = total <= 0 ? W.min_none : ok ? W.min_ok : W.min_add + ' ' + money(D.min - total) + ' ' + W.min_more;
    // second goal: free delivery from AED 3,000 (site.json free_delivery_from, passed in data-free)
    var fr = m.parentNode && $('.ob-free', m.parentNode), goal = fr && Number(fr.getAttribute('data-free'));
    if (goal > 0) {
      var fok = total >= goal; fr.classList.toggle('ok', fok);
      $('.ob-bar i', fr).style.transform = 'scaleX(' + Math.min(1, Math.max(0, total) / goal).toFixed(3) + ')';
      $('p:last-child', fr).textContent = fok ? W.free_ok : W.min_add + ' ' + money(goal - Math.max(0, total)) + ' ' + W.free_more;
    }
  }
  // a number that counts to its new value (short, calm; reduced motion: it just changes)
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function countTo(node, to) {
    var had = node.hasAttribute('data-v'), from = Number(node.getAttribute('data-v')); node.setAttribute('data-v', to);
    if (still || !had || !(from >= 0) || from === to || !node.offsetParent) { node.textContent = money(to); return; }
    var t0 = performance.now(), id = node._cnt = (node._cnt || 0) + 1;
    (function step(t) { if (node._cnt !== id) return; var k = Math.min(1, (t - t0) / 380); k = 1 - Math.pow(1 - k, 3); node.textContent = money(from + (to - from) * k); if (k < 1) requestAnimationFrame(step); else node.textContent = money(to); })(t0);
  }
  window.runOrd = { meter: meter, countTo: countTo, stepper: stepper, ring: ring, words: ordWords };

  $$('[data-kit-builder]').forEach(function (kb) {
    var W = ordWords(kb);
    var rows = $('.kb-rows', kb), presets = $('.kb-presets', kb), workers = $('.kb-workers input', kb);
    var addBtn = $('.kb-add-btn', kb), pick = $('.kb-pick', kb), cats = $('.kb-cats', kb), tiles = $('.kb-tiles', kb), none = $('.kb-none', kb);
    var lines = $('[data-kb-lines]', kb), emirate = $('[data-kb-emirate]', kb);
    var items = {}, off = {}, cat = 'all', fresh = '';   // items: slug -> per worker; off: unticked rows (kept, not counted); fresh: the product just added
    var perPair = function (slug) { return P[slug].unit === 'dozen'; };                 // gloves: kit counts pairs
    var unitPrice = function (slug) { var p = P[slug]; return p.price ? (perPair(slug) ? p.price / 12 : p.price) : 0; };
    var unitWord = function (slug, n) { return perPair(slug) ? (n === 1 ? S.unit_pair : W.pairs) : unitName(P[slug], n); };
    var nWorkers = function () { return Math.min(MAXQ, Math.max(1, int(workers.value) || 1)); };
    var nameOf = function (slug) { var p = P[slug]; return (p.code ? p.code + ' ' : '') + p.name; };
    function loadKit(k) { items = JSON.parse(JSON.stringify(k.items)); off = {}; $$('button', presets).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.id === k.id)); }); draw(); }
    function draw() {
      rows.textContent = '';
      Object.keys(items).forEach(function (slug) {
        var p = P[slug]; if (!p) return;
        var r = el('li', { 'class': 'ob-item kb-row' + (off[slug] ? '' : ' on') + (slug === fresh ? ' new' : ''), 'data-slug': slug });
        // tick box + round picture + name: untick to leave the item out without losing the row
        var tg = el('label', { 'class': 'ob-tg' });
        var cb = el('input', { type: 'checkbox', 'aria-label': W.include + ' ' + nameOf(slug) }); cb.checked = !off[slug];
        cb.addEventListener('change', function () { if (cb.checked) delete off[slug]; else off[slug] = 1; r.classList.toggle('on', cb.checked); totals(); });
        tg.appendChild(cb);
        tg.appendChild(el('span', { 'class': 'ob-box', 'aria-hidden': 'true' })).innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
        tg.appendChild(ring(p));
        var nm = el('span', { 'class': 'ob-nm' });
        if (p.code) { nm.appendChild(el('b', { dir: 'ltr' }, p.code)); nm.appendChild(el('small', {}, p.name)); }
        else nm.appendChild(el('b', {}, p.name));   // no code: the name is the title
        tg.appendChild(nm); r.appendChild(tg);
        // model: other shoes / other coveralls can take this row's place
        var md = el('div', { 'class': 'ob-model' }), k = kind(slug);
        var alts = k ? Object.keys(P).filter(function (s) { return P[s].price && kind(s) === k && (s === slug || !items[s]); }).sort(function (a, b) { return P[a].price - P[b].price; }) : [];
        if (alts.length > 1) {
          var sel = el('select', { 'aria-label': W.model + ': ' + p.name });
          alts.forEach(function (s) { var o = el('option', { value: s }, (P[s].code || P[s].name) + ' · ' + money(unitPrice(s))); if (s === slug) o.selected = true; sel.appendChild(o); });
          sel.addEventListener('change', function () {
            var to = sel.value, n = {}; Object.keys(items).forEach(function (s) { n[s === slug ? to : s] = items[s]; });   // same place in the list
            if (off[slug]) { delete off[slug]; }
            items = n; fresh = to; draw();
            var nb = rows.querySelector('[data-slug="' + to + '"] .pk-btn'); if (nb) nb.focus({ preventScroll: true });   // keyboard users stay on the picker
          });
          md.appendChild(sel); md.appendChild(pickList(sel, alts, P, unitPrice));
        } else md.appendChild(el('span', { 'class': 'one' }, p.price ? money(unitPrice(slug)) + ' / ' + unitWord(slug, 1) : S.price_ask));
        r.appendChild(md);
        // each worker: − n +
        var q = el('div', { 'class': 'ob-q' });
        q.appendChild(el('small', {}, W.each));
        q.appendChild(stepper(items[slug], nameOf(slug), W, function (n) { items[slug] = n; totals(); }));
        r.appendChild(q);
        r.appendChild(el('div', { 'class': 'ob-sum', 'data-sum': '' }));
        var rm = el('button', { type: 'button', 'class': 'kb-rm', 'aria-label': S.remove + ' ' + nameOf(slug) }, '×');
        rm.addEventListener('click', function () { delete items[slug]; delete off[slug]; draw(); addBtn.focus({ preventScroll: true }); });
        r.appendChild(rm);
        rows.appendChild(r);
      });
      fresh = '';
      drawPicker();
      totals();
    }
    // "Add an item": every product that is not in the set yet, with photo, code and price. One tap adds it.
    function drawPicker() {
      var inCat = function (slug, c) { return c === 'all' || P[slug].cat === c || P[slug].also.indexOf(c) > -1; };
      var left = Object.keys(P).filter(function (slug) { return !items[slug] && P[slug].price; });
      var have = D.cats.filter(function (c) { return left.some(function (slug) { return inCat(slug, c.slug); }); });
      if (!have.some(function (c) { return c.slug === cat; })) cat = 'all';
      cats.textContent = ''; tiles.textContent = '';
      (have.length > 1 ? [{ slug: 'all', name: S.all }].concat(have) : []).forEach(function (c) {
        var b = el('button', { type: 'button', 'aria-pressed': String(c.slug === cat) }, c.name);
        b.addEventListener('click', function () { cat = c.slug; drawPicker(); tiles.scrollLeft = 0; });
        cats.appendChild(b);
      });
      left.filter(function (slug) { return inCat(slug, cat); }).forEach(function (slug) {
        var p = P[slug], unit = perPair(slug) ? S.unit_pair : p.u1;
        var b = el('button', { type: 'button', 'class': 'kb-tile', 'aria-label': S.kit_add_x + ' ' + (p.code ? p.code + ' ' : '') + p.name + ', ' + money(unitPrice(slug)) });
        var pic = el('span', { 'class': 'kb-t-pic' });
        if (p.img) pic.appendChild(el('img', { src: p.img, alt: '', loading: 'lazy', width: '640', height: '640' }));
        pic.appendChild(el('span', { 'class': 'kb-t-plus', 'aria-hidden': 'true' }, '+'));
        b.appendChild(pic);
        if (p.code) b.appendChild(el('b', { 'class': 'code', dir: 'ltr' }, p.code));
        b.appendChild(el('span', { 'class': 'kb-t-name' }, p.name));
        var tag = el('span', { 'class': 'tag tag-sm' });
        tag.appendChild(el('span', { 'class': 'cur' }, S.aed)); tag.appendChild(el('span', { 'class': 'amt' }, num.format(Math.round(unitPrice(slug) * 100) / 100))); tag.appendChild(el('span', { 'class': 'per' }, '/' + unit));
        b.appendChild(tag);
        b.addEventListener('click', function () {
          var y = pick.getBoundingClientRect().top;
          items[slug] = 1; fresh = slug; draw();
          window.scrollBy(0, pick.getBoundingClientRect().top - y);   // the new row pushes the picker down: keep it under the finger
        });
        tiles.appendChild(b);
      });
      none.hidden = left.length > 0;
      $('.kb-pick-hint', kb).hidden = left.length === 0;
    }
    function setPick(open) {
      pick.hidden = !open;
      addBtn.setAttribute('aria-expanded', String(open));
      var x = open && $('.pop-card:not([hidden]) .pop-x');   // the "Need help to choose?" card would cover the picker: make it small
      if (x) x.click();
      if (!open) addBtn.focus({ preventScroll: true });
    }
    addBtn.addEventListener('click', function () { setPick(pick.hidden); });
    $('.kb-pick-done', kb).addEventListener('click', function () { setPick(false); });
    kb.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pick.hidden) setPick(false); });
    var counted = function () { return Object.keys(items).filter(function (slug) { return !off[slug]; }); };
    function totals() {
      var n = nWorkers(), per = 0, total = 0;
      lines.textContent = '';
      Object.keys(items).forEach(function (slug) {
        var p = P[slug], q = items[slug] * n, sum = unitPrice(slug) * q, r = $('.ob-item[data-slug="' + slug + '"]', rows), cell = r && $('[data-sum]', r);
        if (cell) {
          cell.textContent = '';
          cell.appendChild(document.createTextNode(p.price ? (off[slug] ? money(0) : money(sum)) : S.price_ask));
          cell.appendChild(el('small', {}, off[slug] ? W.not_added : num.format(q) + ' ' + unitWord(slug, q)));
        }
        if (off[slug]) return;
        per += unitPrice(slug) * items[slug]; total += sum;
        var li = el('li'), a = el('span');
        a.appendChild(el('b', p.code ? { dir: 'ltr' } : {}, p.code || p.name));
        if (p.code) a.appendChild(document.createTextNode(' ' + p.name));
        a.appendChild(el('i', {}, num.format(q) + ' ' + unitWord(slug, q) + ' × ' + (p.price ? money(unitPrice(slug)) : S.price_ask)));
        li.appendChild(a); li.appendChild(el('span', {}, p.price ? num.format(sum) : '–'));
        lines.appendChild(li);
      });
      if (!lines.children.length) lines.appendChild(el('li', { 'class': 'empty' }, W.min_none));
      $('[data-kb-crew]', kb).textContent = num.format(n) + ' ' + (n === 1 ? W.worker : W.workers);
      $('.kb-per', kb).textContent = money(per);
      countTo($('.kb-total', kb), total);
      var bar = $('[data-bar-tot]', kb) || (kb._bar && $('[data-bar-tot]', kb._bar)); if (bar) countTo(bar, total);
      meter($('[data-kb-meter]', kb), total, W);
      $$('.ob-quick button', kb).forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.dataset.set) === n)); });
    }
    function setWorkers(n) { workers.value = Math.min(MAXQ, Math.max(1, n)); totals(); }
    workers.addEventListener('input', totals);
    workers.addEventListener('change', function () { setWorkers(int(workers.value) || 1); });
    $$('.ob-st', kb).forEach(function (b) { b.addEventListener('click', function () { setWorkers(nWorkers() + Number(b.dataset.w)); }); });
    $$('.ob-quick button', kb).forEach(function (b) { b.addEventListener('click', function () { setWorkers(Number(b.dataset.set)); }); });
    // deliver to: remembered, and the order form starts with it
    try { var em = localStorage.getItem('run-emirate'); if (em && $$('option', emirate).some(function (o) { return o.value === em; })) emirate.value = em; } catch (e) {}
    emirate.addEventListener('change', function () { try { localStorage.setItem('run-emirate', emirate.value); } catch (e) {} });
    D.kits.forEach(function (k) { var b = el('button', { type: 'button', 'data-id': k.id, 'aria-pressed': 'false' }, k.name); b.addEventListener('click', function () { loadKit(k); }); presets.appendChild(b); });
    function toOrder() {
      var n = nWorkers(), list = counted();
      if (!list.length) { addBtn.focus(); return; }   // nothing ticked: nothing to add
      list.forEach(function (slug) { var q = items[slug] * n; add(slug, perPair(slug) ? Math.ceil(q / 12) : q, '', false); });
      try { localStorage.setItem('run-emirate', emirate.value); } catch (e) {}
      track('kit_to_order', { workers: n, items: list.length });
      window.location.href = D.pre + '/order.html';
    }
    $('.kb-to-order', kb).addEventListener('click', toOrder);
    var go = $('[data-bar-go]', kb); if (go) go.addEventListener('click', toOrder);
    if (D.kits.length) loadKit(D.kits[0]); else draw();
  });

  /* ---------- checkout: your items + steps on the left, the order list (receipt) beside it ---------- */
  var co = $('[data-checkout]');
  if (co) {
    var W = ordWords(co);
    var list = $('[data-co-list]', co), form = $('[data-co-form]', co), rLines = $('[data-co-lines]', co), side = $('[data-co-side]', co), main = $('[data-co-main]', co);
    function lineTotal(l) { var p = P[l.slug]; return p && p.price ? p.price * l.qty : 0; }
    var nameOf = function (p) { return (p.code ? p.code + ' ' : '') + p.name; };
    function render() {
      var c = load(); list.textContent = ''; rLines.textContent = '';
      $('[data-co-empty]', co).hidden = c.length > 0; form.hidden = c.length === 0;
      co.classList.toggle('is-empty', c.length === 0);
      c.forEach(function (l, i) {
        var p = P[l.slug]; if (!p) return;
        var r = el('li', { 'class': 'ob-item co-row on' });
        var tg = el('div', { 'class': 'ob-tg' });
        tg.appendChild(ring(p));
        var nm = el('span', { 'class': 'ob-nm' });
        var a = el('a', { href: p.url });
        if (p.code) { a.appendChild(el('b', { dir: 'ltr' }, p.code)); a.appendChild(document.createTextNode(' ')); }   // the space sits outside the LTR code, so Arabic keeps it
        a.appendChild(el('span', {}, p.name));
        nm.appendChild(a);
        if (l.sizes) nm.appendChild(el('small', {}, l.sizes));
        if (l.logo) nm.appendChild(el('small', {}, D.lang === 'ar' ? '+ شعار الشركة (طباعة / تطريز)' : '+ Company logo (printing / embroidery)'));
        tg.appendChild(nm); r.appendChild(tg);
        var q = el('div', { 'class': 'ob-q' });
        q.appendChild(stepper(l.qty, nameOf(p), W, function (n) {
          var cc = load(); if (!cc[i]) return; cc[i].qty = n; save(cc); sums(cc);
          var cell = $('[data-sum]', r); if (cell) { cell.firstChild.nodeValue = p.price ? money(p.price * n) : S.price_ask; $('small', cell).textContent = num.format(n) + ' ' + unitName(p, n); }
        }));
        r.appendChild(q);
        var sm = el('div', { 'class': 'ob-sum co-tot', 'data-sum': '' }, p.price ? money(lineTotal(l)) : S.price_ask);
        sm.appendChild(el('small', {}, num.format(l.qty) + ' ' + unitName(p, l.qty)));
        r.appendChild(sm);
        var rm = el('button', { type: 'button', 'class': 'kb-rm', 'aria-label': S.remove + ' ' + nameOf(p) }, '×');
        rm.addEventListener('click', function () { var cc = load(); cc.splice(i, 1); save(cc); render(); var nx = $('[data-co-list] .kb-rm', co) || $('[data-co-empty] a', co); if (nx) nx.focus(); });
        r.appendChild(rm);
        list.appendChild(r);
      });
      return sums(c);
    }
    // the receipt: one line per item, totals without VAT / VAT / with VAT, the minimum-order bar, the phone total bar
    function sums(c) {
      rLines.textContent = '';
      c.forEach(function (l) {
        var p = P[l.slug]; if (!p) return;
        var li = el('li'), a = el('span');
        a.appendChild(el('b', p.code ? { dir: 'ltr' } : {}, p.code || p.name));
        if (p.code) a.appendChild(document.createTextNode(' ' + p.name));
        a.appendChild(el('i', {}, num.format(l.qty) + ' ' + unitName(p, l.qty) + ' × ' + (p.price ? money(p.price) : S.price_ask)));
        li.appendChild(a); li.appendChild(el('span', {}, p.price ? num.format(lineTotal(l)) : '–'));
        rLines.appendChild(li);
      });
      if (!c.length) rLines.appendChild(el('li', { 'class': 'empty' }, S.o_empty));
      var sub = c.reduce(function (s, l) { return s + lineTotal(l); }, 0), vat = sub * D.vat / 100;
      $('[data-co-count]', co).textContent = c.length ? num.format(c.length) + ' ' + (c.length === 1 ? W.item : W.items) : '';
      $('[data-sub]', co).textContent = money(sub); $('[data-vat]', co).textContent = money(vat);
      countTo($('[data-tot]', co), sub + vat);
      var bar = co._bar ? $('[data-bar-tot]', co._bar) : $('[data-bar-tot]', co); if (bar) countTo(bar, sub + vat);
      meter($('[data-co-meter]', co), sub, W);
      $('[data-co-sum]', co).hidden = c.length === 0;
      return { c: c, sub: sub };
    }
    render();
    // the emirate chosen in the price calculator ("Deliver to") is already filled in
    try { var em = localStorage.getItem('run-emirate'); if (em && !form.emirate.value && $$('option', form.emirate).some(function (o) { return o.value === em; })) form.emirate.value = em; } catch (e) {}
    form.emirate.addEventListener('change', function () { try { if (form.emirate.value) localStorage.setItem('run-emirate', form.emirate.value); } catch (e) {} });

    // payment: "Invoice by email" needs a logged-in account with a confirmed email (auth.js tells us)
    var invOpt = $('[data-pay-inv]', co), invRadio = $('input', invOpt), invLock = $('[data-inv-lock]', co), acct = $('[data-co-acct]', co);
    function authState() {
      var u = window.runAuth && window.runAuth.user, ok = !!(u && u.email && u.emailVerified);
      invRadio.disabled = !ok; invOpt.classList.toggle('off', !ok); invLock.hidden = ok;
      if (u && !ok) invLock.textContent = S.lg_verify_need;   // logged in, but the e-mail is not confirmed yet
      if (!ok && invRadio.checked) form.pay.value = 'cod';
      if (u) {
        acct.textContent = S.lg_hello + ' ' + (u.displayName || u.email || '');
        if (form.email && !form.email.value && u.email) form.email.value = u.email;
        if (form.name && !form.name.value && u.displayName) form.name.value = u.displayName;
      }
    }
    document.addEventListener('run-auth', authState); authState();

    function err(input, msg) {
      var box = input.parentNode.querySelector('.err'); if (!box) { box = el('span', { 'class': 'err', role: 'alert' }); input.parentNode.appendChild(box); }
      box.textContent = msg || ''; input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      return !msg;
    }
    // a field that was marked wrong is cleared as soon as it is changed
    form.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid') === 'true') err(e.target, ''); });

    // as people type: a check in the field once it is right (TRN: 15 digits, with a 7/15 count until then; phone: a real number),
    // each step's number turns into a check when its fields are done, and the bar on top of the form fills step by step
    var steps = $$('.co-step', form), prog = $('[data-co-prog]', form), trnCnt = $('[data-trn-cnt]', form);
    var trnOk = function () { return /^\d{15}$/.test(latin(form.trn.value).replace(/[\s.\-]/g, '')); };
    var phoneOk = function () { return /^(\+|00)?\d{7,15}$/.test(latin(form.phone.value).replace(/[\s.\-()]/g, '')); };
    function live() {
      var okC = !!form.company.value.trim(), okT = trnOk(), okP = phoneOk(), okE = !!form.emirate.value;
      form.trn.classList.toggle('is-ok', okT); form.phone.classList.toggle('is-ok', okP);
      if (trnCnt) { var n = latin(form.trn.value).replace(/\D/g, '').length; trnCnt.textContent = n && !okT ? n + '/15' : ''; }
      var one = okC && okT && okP, two = okE;
      steps[0].classList.toggle('done', one); steps[1].classList.toggle('done', two); steps[2].classList.toggle('done', one && two);
      if (prog) prog.style.transform = 'scaleX(' + ((okC + okT + okP + okE) / 4 * 0.85 + (one && two ? 0.15 : 0)).toFixed(3) + ')';
    }
    form.addEventListener('input', live); form.addEventListener('change', live); live();
    var sending = false, sendBtns = $$('[type="submit"]', co), started = false;
    var setSend = function (on) { sendBtns.concat(co._bar ? $$('[type="submit"]', co._bar) : []).forEach(function (b) { b.disabled = on; }); };
    form.addEventListener('focusin', function () { if (!started) { started = true; track('begin_checkout', { value: render().sub, currency: 'AED' }); } });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (sending) return;   // a second tap must not send the order twice
      var ok = true, first = null;
      function check(f, msg) { if (!err(f, msg)) { ok = false; first = first || f; } }
      check(form.company, form.company.value.trim() ? '' : S.o_err_req);
      var trn = latin(form.trn.value).replace(/[\s.\-]/g, '');
      check(form.trn, /^\d{15}$/.test(trn) ? '' : S.o_err_trn);
      var phone = latin(form.phone.value).replace(/[\s.\-()]/g, '');
      check(form.phone, !phone ? S.o_err_req : /^(\+|00)?\d{7,15}$/.test(phone) ? '' : S.o_err_phone);
      check(form.emirate, form.emirate.value ? '' : S.o_err_req);
      var mail = form.email ? form.email.value.trim() : '';
      if (form.email) { var mailOk = !mail || /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(mail); if (!mailOk) form.email.closest('details').open = true; check(form.email, mailOk ? '' : S.o_err_email); }
      if (!ok) { first.focus(); return; }
      if (!load().length) { render(); return; }   // the cart was emptied in another tab
      var pay = form.pay.value || 'cod';
      if (pay === 'invoice' && invRadio.disabled) pay = 'cod';
      var payName = $('input[name="pay"][value="' + pay + '"]', form).closest('.pay-opt').querySelector('b').textContent;
      var st = render(), d = new Date();
      var ref = 'RS-' + String(d.getFullYear()).slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + refTail();
      var fields = {}; ['company', 'emirate', 'area', 'name', 'email', 'po', 'notes'].forEach(function (n) { fields[n] = form[n] ? form[n].value.trim().slice(0, n === 'notes' ? 1000 : 120) : ''; }); fields.trn = trn; fields.phone = phone;
      var lines = st.c.map(function (l) { var p = P[l.slug]; return '- ' + (p.code ? p.code + ' ' : '') + p.name + ' x ' + l.qty + ' ' + unitName(p, l.qty) + (l.sizes ? ' (' + l.sizes + ')' : '') + (l.logo ? ' + logo' : '') + (p.price ? ' = ' + money(lineTotal(l)) : ''); });
      var text = [(D.lang === 'ar' ? 'طلب جديد ' : 'New order ') + ref, fields.company + ' | TRN ' + trn, fields.emirate + (fields.area ? ', ' + fields.area : '') + ' | ' + fields.phone]
        .concat(fields.name ? [fields.name] : []).concat(fields.email ? [fields.email] : []).concat(fields.po ? ['PO ' + fields.po] : []).concat([''], lines, ['', (D.lang === 'ar' ? 'المجموع (غير شامل الضريبة): ' : 'Subtotal excl. VAT: ') + money(st.sub), $('legend', form.querySelectorAll('.co-step')[2]).textContent.replace(/^\d/, '') + ': ' + payName]).concat(fields.notes ? ['', fields.notes] : []).join('\n');
      var waUrl = 'https://wa.me/' + D.wa + '?text=' + encodeURIComponent(text);
      var user = window.runAuth && window.runAuth.user;
      function done() {
        sending = false; setSend(false);
        var first = st.c.filter(function (l) { return P[l.slug].cat === 'safety-shoes' || P[l.slug].also.indexOf('safety-shoes') > -1; })[0];
        form.hidden = true; main.hidden = true; side.hidden = true; co.classList.add('is-done'); var dn = $('[data-co-done]', co); dn.hidden = false;
        $('[data-ref]', dn).textContent = ref; $('[data-done-wa]', dn).href = waUrl; $('[data-pay-name]', dn).textContent = payName;
        var invDone = $('[data-inv-done]', dn); invDone.hidden = !(pay === 'invoice' && D.endpoint && user);
        if (!invDone.hidden) $('[data-inv-email]', dn).textContent = user.email;
        var cardNow = $('[data-card-now]', dn);
        if (pay === 'card' && D.card) {
          var link = D.card;
          if (/^https:\/\/buy\.stripe\.com\//.test(link)) link += (link.indexOf('?') < 0 ? '?' : '&') + 'client_reference_id=' + encodeURIComponent(ref) + (fields.email ? '&prefilled_email=' + encodeURIComponent(fields.email) : '');
          cardNow.href = link; cardNow.hidden = false;
        }
        $('[data-card-later]', dn).hidden = !(pay === 'card' && !D.card);
        track('purchase', { transaction_id: ref, value: st.sub, currency: 'AED', payment_type: pay, items: st.c.map(function (l) { return { item_id: l.slug, item_name: P[l.slug].code || P[l.slug].name, quantity: l.qty, price: P[l.slug].price || 0 }; }) });
        save([]); list.textContent = ''; rLines.textContent = '';
        dn.scrollIntoView({ block: 'center' }); dn.focus({ preventScroll: true });
        // order.js: a navy RUN shoe box closes over the first ordered shoe (SGR 34 if there is none), then the words show
        var fp = first ? P[first.slug] : P['sgr-34'];
        if (window.runOrderBox) window.runOrderBox(dn, { img: fp && fp.img, code: fp && fp.code, ref: ref });
      }
      sending = true; setSend(true);
      if (D.endpoint) {
        var send = function (token) {
          var payload = { ref: ref, lang: D.lang, pay: pay, token: token || '', fields: fields, subtotal: st.sub, website: form.website ? form.website.value : '',
                          items: st.c.map(function (l) { var p = P[l.slug]; return { slug: l.slug, code: p.code, name: p.name, qty: l.qty, unit: p.unit, price: p.price, sizes: l.sizes, logo: l.logo }; }) };
          // no answer in 15 s (bad signal) or an error: send it on WhatsApp instead, so the order is never lost
          var ctl = window.AbortController ? new AbortController() : null, timer = ctl && setTimeout(function () { ctl.abort(); }, 15000);
          fetch(D.endpoint, { method: 'POST', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined })
            .then(function () { clearTimeout(timer); done(); }, function () { clearTimeout(timer); sending = false; setSend(false); window.location.href = waUrl; });
        };
        // a logged-in buyer sends a short-lived login token, so the inbox can check who they are before e-mailing an invoice
        if (user && window.runAuth.token) window.runAuth.token().then(send, function () { send(''); }); else send('');
      } else {
        done(); window.open(waUrl, '_blank', 'noopener');
      }
    });
  }
  /* ---------- login: the password rule ("At least 8 characters") gets a check as soon as it is met ---------- */
  $$('[data-rule-min]').forEach(function (r) {
    var inp = r.parentNode.querySelector('input'), min = Number(r.dataset.ruleMin) || 8;
    if (!inp) return;
    var upd = function () { r.classList.toggle('met', inp.value.length >= min); };
    inp.addEventListener('input', upd); upd();
  });
})();
