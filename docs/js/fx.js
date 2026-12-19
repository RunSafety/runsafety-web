// RUN Safety extras: sounds + haptics, sideways strips, words that rise in, safety story, pop-up. (The mouse ring was taken out: the normal pointer is clearer.)
// Everything here is optional: the site works without this file. Fable's motion goes in motion.js, not here.
(function () {
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var rtl = root.dir === 'rtl';
  if (!reduce) root.classList.add('fx');

  /* ---------- sounds (made in the browser, no files) + phone vibration ---------- */
  var SKEY = 'run-sound';
  var soundOn = true;
  try { soundOn = localStorage.getItem(SKEY) !== 'off'; } catch (e) {}
  var ctx = null;
  function ac() {
    if (!ctx) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function blip(f1, f2, dur, vol, type, delay) {
    var c = ac(); if (!c || c.state !== 'running') return;
    var t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f1, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.03);
  }
  var SFX = {
    tap: function () { blip(1300, 650, 0.05, 0.05, 'triangle'); },
    toggle: function () { blip(880, 1320, 0.07, 0.045); },
    add: function () { blip(660, 0, 0.1, 0.06); blip(990, 0, 0.16, 0.06, 'sine', 0.08); },
    open: function () { blip(380, 760, 0.18, 0.035); },
    close: function () { blip(720, 360, 0.13, 0.03); },
    tick: function () { blip(2300, 0, 0.014, 0.012, 'square'); },
    thud: function () { blip(150, 55, 0.22, 0.09); blip(90, 40, 0.3, 0.05, 'triangle', 0.01); }
  };
  var HAPTIC = { tap: 6, toggle: 8, add: [12, 40, 18], open: 10, close: 6, thud: 20 };
  function fx(name) {
    if (!soundOn) return;
    try { SFX[name](); } catch (e) {}
    if (HAPTIC[name] && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(HAPTIC[name]); } catch (e) {} }
  }
  window.runFx = fx; // for motion.js (Fable)

  $$('[data-sound]').forEach(function (b) {
    b.setAttribute('aria-pressed', String(soundOn));
    b.addEventListener('click', function () {
      soundOn = !soundOn;
      try { localStorage.setItem(SKEY, soundOn ? 'on' : 'off'); } catch (e) {}
      $$('[data-sound]').forEach(function (x) { x.setAttribute('aria-pressed', String(soundOn)); });
      if (soundOn) { ac(); setTimeout(function () { fx('toggle'); }, 30); }
    });
  });

  // one quiet sound for every press; a happier one for "add to order"; a click for switches
  document.addEventListener('click', function (e) {
    var t = e.target.closest('a, button, summary, input[type="checkbox"]');
    if (!t || t.matches('[data-sound], .pop-x, .pop-pill')) return;
    ac();
    if (t.closest('.kb-to-order, .kb-tile') || t.matches('form[data-add] [type="submit"]')) return fx('add');
    if (t.hasAttribute('aria-pressed') || t.closest('.chips, .seg, .stage-switch') || t.type === 'checkbox') return fx('toggle');
    fx('tap');
  }, true);

  /* ---------- sideways strips: wheel over the strip moves it; off the strip, the page scrolls ---------- */
  $$('[data-rail]').forEach(function (rail) {
    var sec = rail.closest('.rail-sec'), bar = $('.rail-bar i', sec), btns = $$('.rail-btn', sec);
    var max = function () { return rail.scrollWidth - rail.clientWidth; };
    var pos = function () { return Math.abs(rail.scrollLeft); };
    var setPos = function (p) { rail.scrollLeft = rtl ? -p : p; };
    var target = null, raf = 0, lastIdx = 0, lastTick = 0, over = 0, track = $('.rail-track', rail);
    // no hard stop: a glide that was asked to go past the end runs on a little and springs back
    function bounce(dir) {
      if (reduce || !track || !track.animate) return;
      var x = -dir * 16 * (rtl ? -1 : 1);
      track.animate([{ transform: 'none' }, { transform: 'translate3d(' + x + 'px,0,0)', offset: 0.35 }, { transform: 'none' }],
        { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    function step() {
      var cur = pos(), d = target - cur;
      if (Math.abs(d) < 1.5) { setPos(target); var o = over; stop(); if (o) bounce(o); return; }
      setPos(cur + (d > 0 ? 1 : -1) * Math.max(1, Math.abs(d) * 0.2));  // at least 1px, so it always arrives
      raf = requestAnimationFrame(step);
    }
    function stop() { if (raf) cancelAnimationFrame(raf); target = null; raf = 0; over = 0; rail.classList.remove('dragging'); }
    rail.addEventListener('pointerdown', stop);   // finger or mouse takes over: stop gliding
    rail.addEventListener('touchstart', stop, { passive: true });
    function go(to) {
      over = to > max() + 1 ? 1 : to < -1 ? -1 : 0;
      target = Math.max(0, Math.min(max(), to));
      rail.classList.add('dragging');
      if (!raf) raf = requestAnimationFrame(step);
    }
    rail.addEventListener('wheel', function (e) {
      if (e.ctrlKey) return;
      var dy = e.deltaY;
      if (Math.abs(e.deltaX) > Math.abs(dy)) return;          // trackpad swipe sideways: browser handles it
      var m = max(); if (m <= 1) return;
      if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= rail.clientWidth;
      var base = target == null ? pos() : target;
      if ((dy > 0 && base >= m - 1) || (dy < 0 && base <= 1)) return;  // at the end: let the page carry on
      // only once the whole strip is on screen and has reached the middle: until then the page keeps scrolling,
      // so the strip never starts moving while half of it is still below the screen
      if (target == null) {
        var r = rail.getBoundingClientRect(), vh = window.innerHeight, mid = (r.top + r.bottom) / 2, head = 64;
        if (r.top < head - 2 || r.bottom > vh + 2) return;
        if (dy > 0 ? mid > vh * 0.6 : mid < vh * 0.4) return;
      }
      e.preventDefault();
      go(base + dy * 1.2);
    }, { passive: false });
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var base = target == null ? pos() : target;
        go(base + Number(b.dataset.dir) * rail.clientWidth * 0.8);
      });
    });
    function update() {
      var sw = rail.scrollWidth, p = pos(), m = max();
      if (bar) { bar.style.setProperty('--w', (rail.clientWidth / sw * 100).toFixed(2) + '%'); bar.style.setProperty('--x', (p / sw * 100).toFixed(2) + '%'); }
      if (btns.length) { btns[0].disabled = p <= 1; btns[1].disabled = p >= m - 1; }
      var cell = $('.cell', rail), cw = cell ? cell.offsetWidth + 16 : 260, idx = Math.round(p / cw);
      if (idx !== lastIdx) { lastIdx = idx; var now = Date.now(); if (now - lastTick > 70) { lastTick = now; fx('tick'); } }
    }
    rail.addEventListener('scroll', function () { requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    update();
  });

  /* ---------- sideways scrollers fade out at an edge that has more to swipe (CSS .fade-l / .fade-r) ---------- */
  var edgeEls = $$('.rail, .ladder, .kb-cats, .kb-tiles, .thumbs, .util .wrap');
  function edges(el) {
    var m = el.scrollWidth - el.clientWidth;
    el.classList.toggle('edge', m > 1);
    if (m <= 1) { el.classList.remove('fade-l', 'fade-r'); return; }
    var x = Math.abs(el.scrollLeft), atStart = x <= 1, atEnd = x >= m - 1;   // Arabic: start is on the right
    el.classList.toggle('fade-l', rtl ? !atEnd : !atStart);
    el.classList.toggle('fade-r', rtl ? !atStart : !atEnd);
  }
  edgeEls.forEach(function (el) {
    var q = false;
    var ask = function () { if (!q) { q = true; requestAnimationFrame(function () { q = false; edges(el); }); } };
    el.addEventListener('scroll', ask, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(ask).observe(el); else window.addEventListener('resize', ask);
    if (window.MutationObserver) new MutationObserver(ask).observe(el, { childList: true });   // the kit picker redraws its tiles
    edges(el);
  });

  /* ---------- words rise in as headings scroll into view ---------- */
  if (!reduce && 'IntersectionObserver' in window) {
    var heads = $$('[data-reveal], .sec-head h2, .rail-head h2, .terms h2, .print h2').filter(function (h) { return !h.children.length; });
    var io = new IntersectionObserver(function (es) {
      // in on the way down; out again when it drops back below the screen (scrolling up), so it replays next time
      es.forEach(function (e) { if (e.isIntersecting) e.target.classList.add('in'); else if (e.boundingClientRect.top > 0) e.target.classList.remove('in'); });
    }, { rootMargin: '0px 0px -10% 0px' });
    heads.forEach(function (h) {
      var words = h.textContent.trim().split(/\s+/);
      h.setAttribute('data-reveal', '');
      h.textContent = '';
      words.forEach(function (w, i) {
        var s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i); s.textContent = w;
        h.appendChild(s); if (i < words.length - 1) h.appendChild(document.createTextNode(' '));
      });
      io.observe(h);
    });
  }

  /* ---------- shoe cards: the High/Low switches give a small nudge each time the row comes up from below ---------- */
  if (!reduce && 'IntersectionObserver' in window) {
    var io3 = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.intersectionRatio >= 0.4) e.target.classList.add('seen'); else if (!e.isIntersecting && e.boundingClientRect.top > 0) e.target.classList.remove('seen'); });
    }, { threshold: [0, 0.4] });
    $$('.ladder-5').forEach(function (l) { io3.observe(l); });
  }

  /* ---------- safety story: chapters switch on, the work-day gauge follows the scroll ---------- */
  var story = $('[data-story]');
  if (story && 'IntersectionObserver' in window) {
    var chaps = $$('.chap', story), ticks = $$('.g-tick', story), scale = $('.g-scale', story), list = $('.chaps', story);
    var io2 = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var i = chaps.indexOf(e.target);
        if (e.intersectionRatio >= 0.45) {
          ticks.forEach(function (t, j) { t.classList.toggle('on', j <= i); });
          e.target.classList.add('on');
        } else if (!e.isIntersecting && e.boundingClientRect.top > 0) {
          // scrolled back up past this chapter: undo it (the block lifts away) so it plays again on the way down
          e.target.classList.remove('on');
          ticks.forEach(function (t, j) { t.classList.toggle('on', j < i); });
        }
      });
    }, { threshold: [0, 0.45] });
    chaps.forEach(function (c) { io2.observe(c); });
    // Speed: the gauge moves with transform only (no layout while scrolling), and only while the story is near the screen
    var queued = false, near = true, gh = 0, lastP = -1;
    var fill = scale && $('.g-fill', scale), mark = scale && $('.g-mark', scale);
    function prog() {
      queued = false; if (!scale) return;
      var r = list.getBoundingClientRect(), vh = window.innerHeight;
      var p = Math.max(0, Math.min(1, (vh * 0.55 - r.top) / Math.max(1, r.height - vh * 0.45)));
      if (!gh) gh = scale.offsetHeight;
      if (Math.abs(p - lastP) < 0.001) return; lastP = p;
      if (fill) fill.style.transform = 'scaleY(' + p.toFixed(4) + ')';
      if (mark) mark.style.transform = 'translateY(' + (p * gh).toFixed(1) + 'px)';
    }
    new IntersectionObserver(function (es) { near = es[0].isIntersecting; if (near) prog(); }, { rootMargin: '50% 0px 50% 0px' }).observe(list);
    window.addEventListener('scroll', function () { if (near && !queued) { queued = true; requestAnimationFrame(prog); } }, { passive: true });
    window.addEventListener('resize', function () { gh = 0; lastP = -1; prog(); });
    if (window.ResizeObserver && scale) new ResizeObserver(function () { gh = 0; lastP = -1; prog(); }).observe(scale);
    prog();
  }

  /* ---------- pop-up: big card; X makes it a small button (remembered while the tab is open) ---------- */
  var pop = $('[data-pop]');
  if (pop) {
    var card = $('.pop-card', pop), pill = $('.pop-pill', pop), PKEY = 'run-pop';
    var getS = function () { try { return sessionStorage.getItem(PKEY); } catch (e) { return null; } };
    var setS = function (v) { try { sessionStorage.setItem(PKEY, v); } catch (e) {} };
    // the change itself is plain; motion.js may play it instead (window.runPopSwap), and must end by calling plain()
    var show = function (big) {
      var plain = function () { card.hidden = !big; pill.hidden = big; };
      if (window.runPopSwap) window.runPopSwap(card, pill, big, plain); else plain();
    };
    function openCard(byUser) { setS('open'); if (byUser) fx('open'); show(true); }
    function smaller() { setS('min'); fx('close'); show(false); }
    $('.pop-x', pop).addEventListener('click', smaller);
    pill.addEventListener('click', function () { openCard(true); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !card.hidden) smaller(); });
    // the small button sits over the page: when a button, switch or form field scrolls under it, step out of the way until it has passed
    if ('IntersectionObserver' in window) {
      var under = new Set(), io = null, tuck = function () {
        var pr = pill.getBoundingClientRect(), hit = false;
        under.forEach(function (t) { var r = t.getBoundingClientRect(); if (r.width && r.right > pr.left - 8 && r.left < pr.right + 8 && r.bottom > pr.top - 8 && r.top < pr.bottom + 8) hit = true; });
        var a = document.activeElement;   // typing: the phone keyboard can push the field right next to the button
        if (!hit && a && a.matches && a.matches('input, select, textarea')) { var ar = a.getBoundingClientRect(); if (ar.bottom > pr.top - 8 && ar.top < pr.bottom + 8) hit = true; }
        pop.classList.toggle('pop-tuck', hit);
      };
      var watch = function () {
        if (io) io.disconnect(); under.clear();
        var wasHidden = pill.hidden; if (wasHidden) pill.hidden = false;   // measure where the button sits (same spot whether shown or not)
        var pr = pill.getBoundingClientRect(); pill.hidden = wasHidden;
        var top = Math.max(0, pr.top - 12), bot = Math.max(0, window.innerHeight - pr.bottom - 12);
        io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) under.add(e.target); else under.delete(e.target); }); tuck(); },
          { rootMargin: -top + 'px 0px ' + -bot + 'px 0px' });
        $$('main .btn, main button, main .seg, main .cut-sw, main .twin, main input, main select, main textarea, main label').forEach(function (t) { if (!pop.contains(t)) io.observe(t); });
      };
      watch();
      var rz, again = function () { clearTimeout(rz); rz = setTimeout(watch, 250); };
      window.addEventListener('resize', again);
      var main = $('main'); if (main && 'MutationObserver' in window) new MutationObserver(again).observe(main, { childList: true, subtree: true });   // cart lines, picker tiles: added after load
      document.addEventListener('focusin', tuck); document.addEventListener('focusout', function () { setTimeout(tuck, 50); });
    }
    var state = getS();
    if (state === 'min') pill.hidden = false;
    else if (state === 'open') card.hidden = false;
    else {
      var fired = false;
      var fire = function () {
        if (fired) return;
        if (root.classList.contains('s3d-front')) { setTimeout(fire, 3000); return; }   // the 3D shoe stage fills the screen (home): wait until the visitor has moved on
        fired = true; window.removeEventListener('scroll', onScroll);
        if ($('.kb-pick:not([hidden])') || window.matchMedia('(max-width: 699px)').matches) { setS('min'); pill.hidden = false; }   // picking products, or a phone (the card would cover half the screen): stay small, the visitor can open it
        else openCard(false);
      };
      var onScroll = function () { var h = root.scrollHeight - window.innerHeight; if (h > 0 && window.scrollY / h > 0.3) fire(); };
      window.addEventListener('scroll', onScroll, { passive: true });
      setTimeout(fire, 20000);
    }
  }

})();
