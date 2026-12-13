/* making: see the brief in demos/sites/BRIEF-build.md (CSS half: static/css/making.css)
   1. "How we make them" film on the home page: pinned stage, photos cross-fade with a slow zoom, saffron progress line.
   2. Content photos reveal once as they scroll in (clip-path wipe + small scale settle).
   3. A photo follows the mouse over the shop links of the side menu (laptop with a mouse only).
   Only transform, opacity and clip-path move. Reduced motion: 1 shows still photos (CSS), 2 does nothing, 3 has no easing. */
(function () {
  'use strict';
  var doc = document, win = window, root = doc.documentElement;
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var mq = function (q) { return win.matchMedia ? win.matchMedia(q).matches : false; };
  var still = mq('(prefers-reduced-motion: reduce)');
  var clamp = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  var ease = function (x) { return x * x * (3 - 2 * x); };                         // smoothstep

  /* ================= 1. the making film ================= */
  (function () {
    var sec = doc.querySelector('[data-mk]');
    // the pinned layout is in CSS under the same media query; anything else shows the stacked stills
    if (!sec || !mq('(prefers-reduced-motion: no-preference) and (scripting: enabled)')) return;
    var stage = sec.querySelector('.mk-stage');
    var phs = $$('.mk-ph', sec), txts = $$('.mk-txt', sec);
    var words = txts.map(function (t) { return t.querySelector('.mk-w'); });
    var lines = txts.map(function (t) { return t.querySelector('.mk-t'); });
    var lbls = $$('.mk-lbls li', sec), fill = sec.querySelector('.mk-fill'), more = sec.querySelector('.mk-more');
    var N = phs.length, top = 0, range = 1, lastOn = -1, ticking = false, near = false;

    function measure() {
      var pin = parseFloat(getComputedStyle(stage).top) || 0;
      top = sec.getBoundingClientRect().top + win.pageYOffset - pin;            // scroll position where the stage pins
      range = Math.max(1, sec.offsetHeight - stage.offsetHeight);
    }
    function render() {
      ticking = false;
      var p = clamp((win.pageYOffset - top) / range), pos = p * N, topFull = 0, i;
      fill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      for (i = 0; i < N; i++) {                                                  // photos: fade in over the one before, zoom out slowly
        var a = i === 0 ? 1 : ease(clamp((pos - (i - 0.32)) / 0.32));
        if (a >= 1) topFull = i;
        var z = clamp((pos - (i - 0.32)) / 1.32);
        phs[i].style.opacity = a.toFixed(3);
        phs[i].style.transform = 'scale(' + (1.1 - 0.1 * z).toFixed(4) + ')';
      }
      for (i = 0; i < N; i++) {                                                  // hide photos fully covered by a later one (less paint on phones)
        var show = i >= topFull && (i === 0 || pos > i - 0.34);
        phs[i].style.visibility = show ? 'visible' : 'hidden';
        phs[i].classList.toggle('mk-live', show);
      }
      for (var j = 0; j < N; j++) {                                              // words: rise in, then fade before the next step
        var t = pos - j;
        var fin = j === 0 ? 1 : ease(clamp((t + 0.2) / 0.24));
        var fout = j === N - 1 ? 0 : ease(clamp((t - 0.6) / 0.2));
        var o = fin * (1 - fout);
        txts[j].style.opacity = o.toFixed(3);
        txts[j].classList.toggle('on', o > 0.6);
        if (o > 0.001) {
          words[j].style.transform = 'translate3d(0,' + ((1 - fin) * 22 - fout * 10).toFixed(1) + 'px,0)';
          lines[j].style.transform = 'translate3d(0,' + ((1 - fin) * 30 - fout * 16).toFixed(1) + 'px,0)';
        }
      }
      var on = Math.min(N - 1, Math.max(0, Math.floor(pos + 0.12)));
      if (on !== lastOn) {
        lbls.forEach(function (l, n) { l.classList.toggle('on', n === on); l.classList.toggle('done', n < on); });
        lastOn = on;
      }
    }
    function onScroll() { if (near && !ticking) { ticking = true; requestAnimationFrame(render); } }

    // only listen while the section is within a screen of the window; load all six photos as it comes near
    new IntersectionObserver(function (es) {
      near = es[0].isIntersecting;
      if (near) {
        phs.forEach(function (f) { var im = f.querySelector('img'); if (im) im.loading = 'eager'; });
        measure(); render();
      }
    }, { rootMargin: '100% 0px 100% 0px' }).observe(sec);

    // keyboard: tabbing to the link at the end jumps to the last step, so the link is visible
    if (more) more.addEventListener('focus', function () {
      if (win.pageYOffset < top + range * 0.9) win.scrollTo(0, top + range);
    });

    win.addEventListener('scroll', onScroll, { passive: true });
    var rt;
    win.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { measure(); render(); }, 120); });
    win.addEventListener('load', function () { measure(); render(); });
    if (win.ResizeObserver) new ResizeObserver(function () { measure(); if (near) render(); }).observe(doc.body);
    measure(); render();
  })();

  /* ================= 2. photos reveal once as they scroll in ================= */
  (function () {
    if (still || !('IntersectionObserver' in win) || !Element.prototype.animate) return;
    var SEL = '.item .pic img, .sell-tile .pic img, .tg-pic img, .rung .pic img, .print-pic > img, .bg-img';
    var SKIP = '.stage, .launch, .qv, .head, .opn, .pop, .mk, .kb, [hidden]';
    var vh = win.innerHeight;
    function play(im) {
      var go = function () {
        // the band photos sit fixed behind their band (run.css), so they settle without a wipe
        var band = im.classList.contains('bg-img');
        var from = band ? { opacity: 0.001, transform: 'scale(1.06)' } : { clipPath: 'inset(0 0 100% 0)', transform: 'scale(1.06)' };
        var to = band ? { opacity: 1, transform: 'scale(1)' } : { clipPath: 'inset(0 0 0 0)', transform: 'scale(1)' };
        var a = im.animate([from, to], { duration: band ? 900 : 620, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
        im.classList.remove('mk-rv', 'mk-rvb');
        a.onfinish = function () { a.cancel(); };
      };
      if (im.complete && im.naturalWidth) go();
      else {
        // a photo hidden by the wipe may never start loading by itself (lazy), so ask for it now; and never wait longer than 1.5 s
        var done = false, once = function () { if (done) return; done = true; im.removeEventListener('load', once); im.removeEventListener('error', once); go(); };
        im.addEventListener('load', once); im.addEventListener('error', once);
        im.loading = 'eager'; setTimeout(once, 1500);
      }
    }
    // Watch the photo's frame, not the photo: a photo wiped to zero height (clip-path) never counts as "on screen" in some browsers,
    // so it would stay hidden for good.
    var frameOf = function (im) { return im.classList.contains('bg-img') ? im.parentNode : (im.closest('.pic, .tg-pic, .print-pic') || im.parentNode); };
    var waiting = new Map();
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        (waiting.get(e.target) || []).forEach(play); waiting.delete(e.target);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    $$(SEL).forEach(function (im) {
      if (im.closest(SKIP) || !im.offsetParent && !im.classList.contains('bg-img')) return;   // hidden High/Low twins have their own cross-fade
      var box = (im.classList.contains('bg-img') ? im.parentNode : im).getBoundingClientRect();
      if (box.bottom > 0 && box.top < vh) return;                                // already on screen when the page opens: leave it
      im.classList.add(im.classList.contains('bg-img') ? 'mk-rvb' : 'mk-rv');  // band photos are fixed, so they wait faded, not clipped
      var f = frameOf(im);
      if (!waiting.has(f)) { waiting.set(f, []); io.observe(f); }
      waiting.get(f).push(im);
    });
  })();

  /* ================= 3. photo follows the mouse over the side-menu shop links ================= */
  (function () {
    var side = doc.querySelector('.side');
    if (!side || !mq('(hover: hover) and (pointer: fine)')) return;
    // one real product photo per shop page (same files as the "What we sell" tiles); other links show nothing
    var PICS = { 'safety-shoes': '/img/p/sgr-34-1-640.webp', 'workwear': '/img/p/srd-66-1-640.webp', 'welding': '/img/p/sgr-79-1-640.webp',
                 'tools': '/img/tools/hand-640.webp', 'ppe': '/img/p/safety-helmet-1-640.webp' };
    var links = $$('a', side).filter(function (a) {
      var m = (a.getAttribute('href') || '').match(/\/([a-z-]+)\.html$/);
      if (m && PICS[m[1]] && a.getAttribute('aria-current') !== 'page') { a.setAttribute('data-mk-img', PICS[m[1]]); return true; }
      return false;
    });
    if (!links.length) return;
    var box = doc.createElement('figure'); box.className = 'mk-hov'; box.setAttribute('aria-hidden', 'true');
    var im = doc.createElement('img'); im.alt = ''; im.width = 640; im.height = 640; box.appendChild(im);
    doc.body.appendChild(box);
    var W = 220, H = 220, tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, active = false, warm = false;
    var rtl = root.dir === 'rtl';
    function loop() {
      var k = still ? 1 : 0.2;
      cx += (tx - cx) * k; cy += (ty - cy) * k;
      box.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
      raf = active && (Math.abs(tx - cx) > 0.4 || Math.abs(ty - cy) > 0.4) ? requestAnimationFrame(loop) : 0;
    }
    function aim(e) {
      var r = side.getBoundingClientRect();                                      // beside the menu, never over its links
      tx = rtl ? r.left - W - 20 : r.right + 20;
      ty = Math.max(76, Math.min(win.innerHeight - H - 12, e.clientY - H / 2));
    }
    function move(e) {
      var a = e.target.closest && e.target.closest('[data-mk-img]');
      if (!a) { hide(); return; }
      if (!warm) { warm = true; links.forEach(function (l) { new Image().src = l.getAttribute('data-mk-img'); }); }
      var src = a.getAttribute('data-mk-img');
      if (im.getAttribute('src') !== src) im.setAttribute('src', src);
      aim(e);
      if (!active) { cx = tx; cy = ty; active = true; box.classList.add('on'); }
      if (!raf) raf = requestAnimationFrame(loop);
    }
    function hide() { if (active) { active = false; box.classList.remove('on'); } }
    side.addEventListener('mousemove', move);
    side.addEventListener('mouseover', move);
    side.addEventListener('mouseleave', hide);
    side.addEventListener('click', hide);
    win.addEventListener('scroll', hide, { passive: true });
  })();
})();
