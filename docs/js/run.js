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
  var num = new Intl.NumberFormat(D.lang === 'ar' ? 'ar-AE' : 'en-US', { maximumFractionDigits: 2 });
  var money = function (v) { return S.aed + ' ' + num.format(Math.round(v * 100) / 100); };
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
  }
  function badge(c) {
    var n = (c || load()).length;
    $$('[data-cart-count]').forEach(function (b) { b.textContent = n; b.hidden = n === 0; });
  }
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
      var msg = S.list_price + ': ' + money(total) + ' (' + S.excl_vat + ').';
      if (total < D.min) msg += ' ' + S.add_more_pre + ' ' + money(D.min - total) + ' ' + S.add_more_post;
      else msg += ' ' + S.bulk_note + '.';
      sum.textContent = msg;
    }
    f.addEventListener('input', update); update();
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = int(f.qty.value) || 0; if (q < 1 || !p) { f.qty.focus(); return; }
      add(f.dataset.slug, q, f.sizes ? f.sizes.value.trim() : '', f.logo && f.logo.checked);
      track('add_to_cart', { currency: 'AED', value: q * (p.price || 0), items: [{ item_id: f.dataset.slug, item_name: p.code || p.name, quantity: q, price: p.price || 0 }] });
      var a = $('[data-added]', f); a.hidden = false;
    });
  });

  /* ---------- kit builder ---------- */
  $$('[data-kit-builder]').forEach(function (kb) {
    var rows = $('.kb-rows', kb), presets = $('.kb-presets', kb), workers = $('.kb-workers input', kb);
    var addBtn = $('.kb-add-btn', kb), pick = $('.kb-pick', kb), cats = $('.kb-cats', kb), tiles = $('.kb-tiles', kb), none = $('.kb-none', kb);
    var items = {}, cat = 'all', fresh = '';   // cat: picker filter; fresh: the product just added (its row is marked "new")
    var perPair = function (slug) { return P[slug].unit === 'dozen'; };                 // gloves: kit counts pairs
    var unitPrice = function (slug) { var p = P[slug]; return p.price ? (perPair(slug) ? p.price / 12 : p.price) : 0; };
    function loadKit(k) { items = JSON.parse(JSON.stringify(k.items)); $$('button', presets).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.id === k.id)); }); draw(); }
    function draw() {
      rows.textContent = '';
      Object.keys(items).forEach(function (slug) {
        var p = P[slug]; if (!p) return;
        var r = el('div', { 'class': 'kb-row' + (slug === fresh ? ' new' : '') });
        var name = el('div', { 'class': 'kb-name' });
        if (p.img) name.appendChild(el('img', { src: p.img, alt: '', loading: 'lazy' }));
        var t = el('span'); t.appendChild(el('b', { dir: 'ltr' }, p.code || '')); t.appendChild(document.createTextNode((p.code ? ' ' : '') + p.name)); name.appendChild(t);
        var q = el('input', { type: 'number', min: '1', value: items[slug], 'aria-label': S.qty + ' ' + (p.code || p.name), inputmode: 'numeric' });
        q.addEventListener('input', function () { items[slug] = Math.min(MAXQ, Math.max(1, int(q.value) || 1)); totals(); });
        q.addEventListener('change', function () { q.value = items[slug]; });   // 0, empty or text: show the 1 that is counted
        var qw = el('label', { 'class': 'kb-q' }); qw.appendChild(q); qw.appendChild(el('small', {}, (perPair(slug) ? S.unit_pair : unitName(p, 1)) + ' ' + S.kit_qty_worker));
        var pr = el('span', { 'class': 'kb-price' }, p.price ? money(unitPrice(slug)) : S.price_ask);
        var rm = el('button', { type: 'button', 'class': 'kb-rm', 'aria-label': S.remove + ' ' + (p.code || p.name) }, '×');
        rm.addEventListener('click', function () { delete items[slug]; draw(); });
        r.appendChild(name); r.appendChild(qw); r.appendChild(pr); r.appendChild(rm); rows.appendChild(r);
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
    function totals() {
      var per = Object.keys(items).reduce(function (s, slug) { return s + unitPrice(slug) * items[slug]; }, 0);
      var n = Math.min(MAXQ, Math.max(1, int(workers.value) || 1));
      $('.kb-per', kb).textContent = money(per);
      $('.kb-total', kb).textContent = money(per * n);
    }
    workers.addEventListener('input', totals);
    workers.addEventListener('change', function () { workers.value = Math.min(MAXQ, Math.max(1, int(workers.value) || 1)); totals(); });
    D.kits.forEach(function (k, i) { var b = el('button', { type: 'button', 'data-id': k.id, 'aria-pressed': 'false' }, k.name); b.addEventListener('click', function () { loadKit(k); }); presets.appendChild(b); });
    $('.kb-to-order', kb).addEventListener('click', function () {
      var n = Math.min(MAXQ, Math.max(1, int(workers.value) || 1));
      if (!Object.keys(items).length) { addBtn.focus(); return; }   // empty set: nothing to add
      Object.keys(items).forEach(function (slug) { var q = items[slug] * n; add(slug, perPair(slug) ? Math.ceil(q / 12) : q, '', false); });
      track('kit_to_order', { workers: n, items: Object.keys(items).length });
      window.location.href = D.pre + '/order.html';
    });
    if (D.kits.length) loadKit(D.kits[0]); else draw();
  });

  /* ---------- checkout ---------- */
  var co = $('[data-checkout]');
  if (co) {
    var list = $('[data-co-list]', co), form = $('[data-co-form]', co), toggle = $('[data-co-toggle]', co);
    function lineTotal(l) { var p = P[l.slug]; return p && p.price ? p.price * l.qty : 0; }
    // phones: the order summary folds into one bar with the total (like a shop checkout); laptops always show it
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      $('[data-co-toggle-t]', co).textContent = open ? S.co_hide_sum : S.co_show_sum;
    });
    function render() {
      var c = load(); list.textContent = '';
      $('[data-co-empty]', co).hidden = c.length > 0; $('[data-co-sum]', co).hidden = c.length === 0; form.hidden = c.length === 0;
      toggle.hidden = c.length === 0;
      if (!c.length) toggle.setAttribute('aria-expanded', 'true');
      c.forEach(function (l, i) {
        var p = P[l.slug]; if (!p) return;
        var r = el('div', { 'class': 'co-row' });
        var pic = el('span', { 'class': 'co-pic' });
        if (p.img) pic.appendChild(el('img', { src: p.img, alt: '', width: '640', height: '640' }));
        r.appendChild(pic);
        var info = el('div', { 'class': 'co-info' });
        var a = el('a', { href: p.url }); if (p.code) a.appendChild(el('b', { dir: 'ltr' }, p.code + ' ')); a.appendChild(document.createTextNode(p.name)); info.appendChild(a);
        if (l.sizes) info.appendChild(el('small', {}, l.sizes));
        if (l.logo) info.appendChild(el('small', {}, D.lang === 'ar' ? '+ شعار الشركة (طباعة / تطريز)' : '+ Company logo (printing / embroidery)'));
        var q = el('input', { type: 'number', min: '1', max: String(MAXQ), value: l.qty, 'aria-label': S.qty + ' ' + (p.code || p.name), inputmode: 'numeric' });
        q.addEventListener('change', function () { var cc = load(); if (cc[i]) { cc[i].qty = Math.min(MAXQ, Math.max(1, int(q.value) || 1)); save(cc); } render(); });
        var ql = el('label', { 'class': 'co-q' }); ql.appendChild(q); ql.appendChild(el('small', {}, unitName(p, l.qty)));
        var tot = el('span', { 'class': 'co-tot' }, p.price ? money(lineTotal(l)) : S.price_ask);
        var rm = el('button', { type: 'button', 'class': 'kb-rm', 'aria-label': S.remove + ' ' + (p.code || p.name) }, '×');
        rm.addEventListener('click', function () { var cc = load(); cc.splice(i, 1); save(cc); render(); var nx = $('[data-co-list] .kb-rm', co) || $('[data-co-empty] a', co); if (nx) nx.focus(); });
        info.appendChild(ql);
        r.appendChild(info); r.appendChild(tot); r.appendChild(rm); list.appendChild(r);
      });
      var sub = c.reduce(function (s, l) { return s + lineTotal(l); }, 0), vat = sub * D.vat / 100;
      $('[data-sub]', co).textContent = money(sub); $('[data-vat]', co).textContent = money(vat); $('[data-tot]', co).textContent = money(sub + vat);
      $('[data-tot-top]', co).textContent = money(sub + vat);
      $('[data-min-warn]', co).hidden = c.length === 0 || sub >= D.min;
      return { c: c, sub: sub };
    }
    render();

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
    var sending = false, sendBtn = $('[type="submit"]', form), started = false;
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
        sending = false; sendBtn.disabled = false;
        form.hidden = true; var dn = $('[data-co-done]', co); dn.hidden = false;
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
        save([]); list.textContent = ''; $('[data-co-sum]', co).hidden = true; $('[data-min-warn]', co).hidden = true; toggle.hidden = true;
        dn.scrollIntoView({ block: 'center' }); dn.focus({ preventScroll: true });
      }
      sending = true; sendBtn.disabled = true;
      if (D.endpoint) {
        var send = function (token) {
          var payload = { ref: ref, lang: D.lang, pay: pay, token: token || '', fields: fields, subtotal: st.sub, website: form.website ? form.website.value : '',
                          items: st.c.map(function (l) { var p = P[l.slug]; return { slug: l.slug, code: p.code, name: p.name, qty: l.qty, unit: p.unit, price: p.price, sizes: l.sizes, logo: l.logo }; }) };
          // no answer in 15 s (bad signal) or an error: send it on WhatsApp instead, so the order is never lost
          var ctl = window.AbortController ? new AbortController() : null, timer = ctl && setTimeout(function () { ctl.abort(); }, 15000);
          fetch(D.endpoint, { method: 'POST', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined })
            .then(function () { clearTimeout(timer); done(); }, function () { clearTimeout(timer); sending = false; sendBtn.disabled = false; window.location.href = waUrl; });
        };
        // a logged-in buyer sends a short-lived login token, so the inbox can check who they are before e-mailing an invoice
        if (user && window.runAuth.token) window.runAuth.token().then(send, function () { send(''); }); else send('');
      } else {
        done(); window.open(waUrl, '_blank', 'noopener');
      }
    });
  }
})();
