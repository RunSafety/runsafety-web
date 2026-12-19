// RUN Safety motion layer (Fable 5.2). Loads after run.js and fx.js. The site works fully without this file.
//
// One language (the CSS half is the "v3 motion layer" block at the end of run.css):
//   SET DOWN  cards and text are put down on the page from just above, in reading order
//   DRAWN     thin rules are drawn from the reading side before their text lands
//   THE TAG   a price tag swings once on its hole when its product lands
// Owner's rules kept here: only transform and opacity move; every effect is undone when you scroll back up, so it
// plays again on the way down; reduced motion or no IntersectionObserver = finished picture, nothing moves;
// Arabic is mirrored; motion points at the product, the price tag and the WhatsApp / Order buttons.
// Sounds go through fx.js (window.runFx). The 3D shoe is not here (waiting for the factory files).
//
// Contents: 1 opening  2 set down + tags  3 safety story drawings  4 High/Low and hero switch
//           5 product gallery  6 pop-up  7 menu  8 closing (delivery map)
(function () {
  'use strict';
  var doc = document, win = window, root = doc.documentElement;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var still = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var rtl = root.dir === 'rtl';
  var sound = function (name) { if (win.runFx) win.runFx(name); };
  var EASE_OUT = 'cubic-bezier(.2,.8,.2,1)', EASE_IO = 'cubic-bezier(.7,0,.2,1)';
  var later = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ================= 1. opening (home, once per browser session) =================
     The screen starts as one big saffron price tag with the RUN mark on it. The tag shrinks until it IS the hero
     shoe's price tag, which then swings. The hero is already drawn underneath, so nothing waits for this.
     base.html decides if it plays (first visit of the session, no #section link, motion allowed). Any tap, click,
     scroll or key ends it at once. If this script never arrives, CSS clears the screen by itself (opn-leave). */
  var opn = $('body > .opn');
  var opening = !!opn && root.classList.contains('opening') && !still;
  var afterOpening = [];
  function openingOver() {
    if (!opn) return;
    if (opn.parentNode) opn.parentNode.removeChild(opn);   // out of the page for good
    opn = null; opening = false;
    root.classList.remove('opening');
    afterOpening.splice(0).forEach(function (f) { f(); });
  }
  if (opn && !opening) openingOver();
  if (opening) (function () {
    var plate = $('.opn-tag', opn), hole = $('.opn-hole', opn), mark = $('.opn-mark', opn);
    var tag = $('.stage .stage-text:not([hidden]) .tag');
    var STOP = ['pointerdown', 'touchstart', 'wheel', 'keydown', 'scroll'], ended = false, timer = 0;
    function end() {
      if (ended) return;
      ended = true; clearTimeout(timer);
      STOP.forEach(function (n) { win.removeEventListener(n, end, true); });
      if (!opn.animate) { openingOver(); return; }
      opn.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-out', fill: 'forwards' }).onfinish = openingOver;
      setTimeout(openingOver, 400);
    }
    STOP.forEach(function (n) { win.addEventListener(n, end, { capture: true, passive: true }); });
    // base.html notes when the tag went up (runOpenAt). If this script comes late the tag has been up long enough:
    // just clear it. Same if there is no price tag to land on. Longest case: 600 + 120 + 620 + 150 ms, under 1.5 s.
    var shown = performance.now() - (win.runOpenAt || 0);
    if (shown > 600 || !tag || !plate.animate || win.scrollY > 40) { end(); return; }
    opn.classList.add('opn-run');
    timer = setTimeout(shrink, Math.max(120, 400 - shown));

    function shrink() {
      if (ended) return;
      var r = tag.getBoundingClientRect(), vw = root.clientWidth, vh = win.innerHeight;
      if (!r.width || !r.height || r.top > vh || r.bottom < 0) { end(); return; }   // no tag to land on in the first screen (the 3D stage sits lower): just fade
      // the plate is the tag's own shape, drawn big enough to cover the screen with its pointed end off-screen
      var NOTCH = 12, s = Math.max(vw / (r.width - NOTCH), vh / r.height) * 1.04;
      var W = r.width * s, H = r.height * s, left = rtl ? 0 : vw - W, top = (vh - H) / 2, n = (NOTCH * s).toFixed(1) + 'px';
      plate.style.cssText = 'right:auto;bottom:auto;left:' + left + 'px;top:' + top + 'px;width:' + W + 'px;height:' + H + 'px;clip-path:' +
        (rtl ? 'polygon(0 0,calc(100% - ' + n + ') 0,100% 50%,calc(100% - ' + n + ') 100%,0 100%)' : 'polygon(' + n + ' 0,100% 0,100% 100%,' + n + ' 100%,0 50%)');
      var hs = getComputedStyle(tag, '::before'), hw = (parseFloat(hs.width) || 8) * s, hx = (parseFloat(rtl ? hs.right : hs.left) || 14) * s;
      hole.style.cssText = 'display:block;top:50%;width:' + hw + 'px;height:' + hw + 'px;margin-top:' + (-hw / 2) + 'px;' + (rtl ? 'right:' : 'left:') + hx + 'px;background:' + hs.backgroundColor;
      mark.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' });
      plate.animate([{ transform: 'none' }, { transform: 'translate(' + (r.left - left) + 'px,' + (r.top - top) + 'px) scale(' + (1 / s) + ')' }],
        { duration: 620, easing: EASE_IO, fill: 'forwards' }).onfinish = end;
    }
  })();

  if (still || !('IntersectionObserver' in win)) return;   // finished picture, nothing moves
  // lazy photos that have not arrived yet fade in when they do, instead of popping in (CSS: .mv img.lz).
  // Photos that are already there, or sit in a hidden panel (High/Low twin: that one has its own cross-fade), are left alone.
  $$('img[loading="lazy"]').forEach(function (im) {
    if (im.complete || !im.offsetParent) return;
    im.classList.add('lz');
    var done = function () { im.classList.add('ld'); };
    im.addEventListener('load', done, { once: true }); im.addEventListener('error', done, { once: true });
  });
  root.classList.add('mv');

  /* order sent: the tick is drawn (CSS .party) and a few saffron and navy paper pieces burst out of it, once. No library. */
  win.runCelebrate = function (box) {
    box.classList.remove('party'); void box.offsetWidth; box.classList.add('party');
    var tick = $('.co-tick', box);
    if (!tick || !box.animate) return;
    setTimeout(function () { sound('add'); }, 260);
    var b = box.getBoundingClientRect(), t = tick.getBoundingClientRect();
    var cx = t.left - b.left + t.width / 2, cy = t.top - b.top + t.height / 2, N = 18;
    var COL = ['#F5C443', '#F5C443', '#171D3A', '#565C74'];
    for (var i = 0; i < N; i++) {
      var bit = doc.createElement('i'), a = (i / N) * Math.PI * 2 + (Math.random() - 0.5) * 0.5, d = 54 + Math.random() * 46;
      var dx = Math.cos(a) * d, dy = Math.sin(a) * d * 0.8 - 10, rot = (Math.random() - 0.5) * 540;
      bit.className = 'co-bit' + (i % 3 ? '' : ' round');
      bit.style.cssText = 'left:' + cx + 'px;top:' + cy + 'px;background:' + COL[i % COL.length];
      box.appendChild(bit);
      bit.animate([
        { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.08 },
        { transform: 'translate(calc(-50% + ' + dx.toFixed(1) + 'px),calc(-50% + ' + dy.toFixed(1) + 'px)) rotate(' + (rot * 0.7).toFixed(0) + 'deg)', opacity: 1, offset: 0.55 },
        { transform: 'translate(calc(-50% + ' + (dx * 1.12).toFixed(1) + 'px),calc(-50% + ' + (dy + 30).toFixed(1) + 'px)) rotate(' + rot.toFixed(0) + 'deg)', opacity: 0 }
      ], { duration: 950 + Math.random() * 350, delay: 220, easing: EASE_OUT, fill: 'both' }).onfinish = (function (x) { return function () { x.remove(); }; })(bit);
    }
  };

  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var span = function (p, a, b) { return clamp((p - a) / (b - a)); };       // 0 to 1 while p goes from a to b
  var easeIn = function (t) { return t * t; };
  var easeOut = function (t) { return 1 - (1 - t) * (1 - t); };
  var wentBelow = function (e) { return !e.isIntersecting && e.boundingClientRect.top > 0; };   // scrolled back up past it
  var onScreen = function (el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < win.innerHeight * 0.92; };
  var inOrder = function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; };

  /* ================= 2. set down + the price tag ================= */
  function swing(tag, delay) {
    if (!tag || tag.classList.contains('tag-ask')) return;
    if (opening) { afterOpening.push(function () { swing(tag, 40); }); return; }
    tag.classList.remove('swing');
    tag.style.animationDelay = (delay || 0) + 'ms';
    void tag.offsetWidth;                                   // start the swing again from the top
    tag.classList.add('swing');
  }
  doc.addEventListener('animationend', function (e) {
    if (e.animationName === 'tag-swing') { e.target.classList.remove('swing'); e.target.style.animationDelay = ''; }
  });

  // what gets set down. Each entry: selector, kind (card | text | rule). First match wins.
  var SETS = [
    ['.reasons > .reason, .terms dl > div, .facts-list > div', 'rule'],
    ['[data-kit-builder], .print-pic, .certs > *, .contact > .ccard, .story .mini-two > .mini, .grid > .item, .docs > *, .print-side > .ccard, .specs', 'card'],
    ['.sec-head > p, .rail-head p, .ladder-note, .chap .kicker, .chap-copy > p:last-child, .print-copy > :not(h2):not(.btn), .block > h2, .about .story > p, .std-note', 'text']
  ];
  // sideways rows land as one group: [row, its pieces]
  var ROWS = [['.ladder-5', '.rung'], ['[data-rail]', '.cell']];
  var STEP = 70;   // ms between two neighbours (the same number is in run.css)

  function land(el, turn) {
    var vw = root.clientWidth;
    (el._pieces || [el]).forEach(function (p) {
      var r = el._pieces ? p.getBoundingClientRect() : null;
      var mine = !r || (r.right > 0 && r.left < vw) ? Math.min(turn++, 6) : 0;   // pieces off to the side do not take a turn
      p.style.setProperty('--n', mine);
      p.classList.add('in');
      $$('.tag', p).forEach(function (t) { swing(t, mine * STEP + 420); });
      $$('.rv[hidden] img', p).forEach(function (im) { if (!im._warm) { im._warm = new Image(); im._warm.src = im.getAttribute('src'); } });   // High/Low twin, ready for the switch
    });
    return turn;
  }
  function lift(el) {
    (el._pieces || [el]).forEach(function (p) {
      p.classList.remove('in', 'snap');
      $$('.tag', p).forEach(function (t) { t.classList.remove('swing'); });
    });
  }
  var setIO = new IntersectionObserver(function (entries) {
    var arriving = [];
    entries.forEach(function (e) {
      var el = e.target;
      if (e.isIntersecting) { if (!el._down) { el._down = true; arriving.push(el); } }
      else if (wentBelow(e) && el._down) { el._down = false; lift(el); }
    });
    var turn = 0;
    arriving.sort(inOrder).forEach(function (el) { turn = land(el, turn); });
  }, { rootMargin: '0px 0px -12% 0px' });

  var snapped = [];
  function setDown(el, kind, pieces) {
    (pieces || [el]).forEach(function (p) { p.setAttribute('data-set', kind); });
    if (pieces) el._pieces = pieces;
    if (onScreen(el)) {                                     // already on screen when the page opens: it is simply there
      el._down = true;
      (pieces || [el]).forEach(function (p) { p.classList.add('in', 'snap'); snapped.push(p); });
    }
    setIO.observe(el);
  }
  ROWS.forEach(function (row) {
    $$(row[0]).forEach(function (el) { var pieces = $$(row[1], el); if (pieces.length) setDown(el, 'card', pieces); });
  });
  SETS.forEach(function (set) {
    $$(set[0]).forEach(function (el) { if (!el.hasAttribute('data-set') && !el.closest('[data-set]')) setDown(el, set[1]); });
  });
  requestAnimationFrame(function () { requestAnimationFrame(function () { snapped.forEach(function (p) { p.classList.remove('snap'); }); }); });

  // tags that do not sit in something that is set down (hero, product page, order bar): swing when they come into view
  var tagIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var t = e.target;
      if (e.intersectionRatio >= 0.9) { if (!t._seen) { t._seen = true; swing(t, 80); } }
      else if (!e.isIntersecting) t._seen = false;
    });
  }, { threshold: [0, 0.9] });
  $$('.tag').forEach(function (t) { if (!t.closest('[data-set], .pop, .opn')) tagIO.observe(t); });

  /* ================= 3. safety story: drawings that follow the scroll =================
     scene() in parts.html draws the finished picture. Here each drawing gets a number p from 0 (half of it has come
     onto the screen) to 1 (it sits in the middle); every part is placed from p, so scrolling up plays it backwards. */
  var HIT = 0.5;      // the moment the heavy object lands
  var DROP = 250;     // how far above its landing place it starts (out of the drawing)
  var f1 = function (v) { return (Math.round(v * 10) / 10).toString(); };
  var f3 = function (v) { return (Math.round(v * 1000) / 1000).toString(); };
  var place = function (el, v) { if (el && el._t !== v) { el._t = v; el.setAttribute('transform', v); } };
  var show = function (el, v) { if (!el) return; v = Math.round(clamp(v) * 100) / 100; if (el._o !== v) { el._o = v; el.style.opacity = v; } };
  var grow = function (x, y, sx, sy) { return 'translate(' + x + ' ' + y + ') scale(' + f3(sx) + ' ' + f3(sy) + ') translate(' + (-x) + ' ' + (-y) + ')'; };

  var PLAY = {
    // cheap shoe: the object lands, the toe part gives way under it and tears off the rest
    weak: function (s, p) {
      var fall = easeIn(span(p, 0.02, HIT)), give = easeOut(span(p, HIT, 0.68)), k = 1 - 0.36 * give;
      place(s.drop, 'translate(0 ' + f1(22 * give - DROP * (1 - fall)) + ') rotate(' + f1(7 * give) + ' 298 221)');
      place(s.shell, 'translate(' + f1(6 * give) + ' ' + f1(283 * (1 - k)) + ') scale(1 ' + f3(k) + ')');
      s.tears.forEach(function (t) { show(t, span(p, HIT, HIT + 0.03)); });
      show(s.crack, span(p, 0.56, 0.64));
      s.chips.forEach(function (c, i) {                      // small pieces fly off and stay on the ground
        var t = span(p, HIT + i * 0.02, 0.76 + i * 0.03);
        var x = c.from[0] + (c.to[0] - c.from[0]) * t, y = c.from[1] + (c.to[1] - c.from[1]) * t * t - 26 * Math.sin(Math.PI * t);
        place(c.el, 'translate(' + f1(x) + ' ' + f1(y) + ') rotate(' + f1(220 * (1 - t)) + ')');
        show(c.el, t * 12);
      });
    },
    // RUN shoe: the object lands on the toe cap, jumps a little and rests. Nothing gives way.
    strong: function (s, p) {
      var fall = easeIn(span(p, 0.02, HIT)), b = span(p, HIT, 0.68);
      place(s.drop, 'translate(0 ' + f1(-DROP * (1 - fall) - 9 * Math.sin(Math.PI * b) * (1 - b)) + ')');
      show(s.hit, p < HIT ? 0 : 1 - span(p, HIT + 0.02, 0.66));
      place(s.hit, grow(322, 222, 0.5 + 0.5 * easeOut(span(p, HIT, 0.6)), 1));
    },
    // a work day on the clock, 7 am to 5 pm; with every step the foot sinks a little into the soft padding
    comfort: function (s, p) {
      var day = span(p, 0.04, 0.9), step = Math.pow(Math.sin(Math.PI * 3 * day), 2), k = 1 - 0.28 * step;
      place(s.hr, 'rotate(' + f1(210 + 300 * day) + ' ' + s.c + ')');
      place(s.mn, 'rotate(' + f1((3600 * day) % 360) + ' ' + s.c + ')');
      place(s.leg, 'translate(0 ' + f1(2.8 * step) + ')');
      place(s.insole, 'translate(0 ' + f1(270 * (1 - k)) + ') scale(1 ' + f3(k) + ')');
      place(s.padBack, grow(72, 0, 1 - 0.16 * step, 1));
      place(s.padFront, 'translate(' + f1(1.6 * step) + ' ' + f1(-1.2 * step) + ')');
    }
  };

  var scenes = $$('svg[data-cs]').map(function (svg) {
    var q = function (sel) { return svg.querySelector(sel); };
    var clock = q('.cs-clock');
    return {
      svg: svg, kind: svg.getAttribute('data-cs'), p: -1, chap: svg.closest('.chap'), pic: svg.closest('.chap-pic'),
      drop: q('.cs-drop'), shell: q('.cs-shell'), crack: q('.cs-crack'), tears: $$('.cs-tear', svg), hit: q('.cs-hit'),
      chips: $$('.cs-chips path', svg).map(function (el) {
        var to = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(el.getAttribute('transform')) || [0, 0, 0];
        return { el: el, from: el.getAttribute('data-from').split(',').map(Number), to: [Number(to[1]), Number(to[2])] };
      }),
      hr: q('.cs-hr'), mn: q('.cs-mn'), c: clock ? clock.getAttribute('data-c').replace(',', ' ') : '',
      leg: q('.cs-leg'), insole: q('.cs-insole'), padBack: q('.cs-pad-back'), padFront: q('.cs-pad-front'),
      labels: $$('.cs-l', svg).map(function (g) {
        var w = g.getAttribute('data-w').split(','), line = g.querySelector('line');
        return { a: +w[0], b: +w[1], line: line, dot: g.querySelector('circle'), x: line ? line.getAttribute('x1') : 0, y: line ? line.getAttribute('y1') : 0,
          words: $$('text, .cs-ok', g) };
      })
    };
  }).filter(function (s) { return PLAY[s.kind]; });

  // Speed: whether the drawing is pinned, and where, is read once (and again on resize), not on every frame of the scroll:
  // asking the browser for computed styles while scrolling made it redo its style work each frame.
  function readPin(s) {
    var cs = s.pic && s.chap ? getComputedStyle(s.pic) : null;
    s.pin = cs && cs.position === 'sticky' ? (parseFloat(cs.top) || 0) : null;
    s.picH = s.pic ? s.pic.offsetHeight : 0;
  }
  function draw(s) {
    var r = s.svg.getBoundingClientRect(), vh = win.innerHeight, p;
    if (s.pin === undefined) readPin(s);
    if (s.pin !== null) {
      // laptop: the drawing stays pinned while its chapter scrolls by (run.css), and plays over most of that scroll, slowly
      var c = s.chap.getBoundingClientRect(), stick = s.pin, lead = vh * 0.15;
      var pinned = Math.max(1, c.height - s.picH);                       // how long the drawing stays pinned
      p = clamp((stick + lead - c.top) / (pinned * 0.9 + lead));        // starts just before it pins, ends just before it leaves
    } else p = clamp((vh * 1.0 - (r.top + r.height / 2)) / (vh * 0.62));     // phone: 0 as it comes on screen, 1 near the middle
    if (p === s.p) return;
    PLAY[s.kind](s, p);
    s.labels.forEach(function (l) {                          // the dot, then the line grows out of the part, then the word
      var t = easeOut(span(p, l.a, l.b));
      if (l.line) place(l.line, grow(l.x, l.y, t, t));
      show(l.dot, span(p, l.a, l.a + 0.03));
      l.words.forEach(function (w) { show(w, span(p, l.a + (l.b - l.a) * 0.45, l.b)); });
    });
    // one thud when the object lands, on the way down only (not when the page opens half way through)
    if (s.kind !== 'comfort' && s.p >= 0 && s.p < HIT && p >= HIT && p - s.p < 0.35) sound('thud');
    s.p = p;
  }
  if (scenes.length) {
    var live = [], asked = false;
    var frame = function () { asked = false; live.forEach(draw); };
    var ask = function () { if (!asked && live.length) { asked = true; requestAnimationFrame(frame); } };
    var sceneIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var s = scenes.filter(function (x) { return x.svg === e.target; })[0], i = live.indexOf(s);
        if (e.isIntersecting && i < 0) live.push(s);
        else if (!e.isIntersecting && i > -1) { live.splice(i, 1); draw(s); }      // leave it at its end state
      });
      ask();
    }, { rootMargin: '15% 0px 15% 0px' });
    scenes.forEach(function (s) { draw(s); sceneIO.observe(s.svg); });
    win.addEventListener('scroll', ask, { passive: true });
    var repin = function () { scenes.forEach(readPin); ask(); };
    win.addEventListener('resize', repin); win.addEventListener('load', repin);
    if (win.ResizeObserver) new ResizeObserver(repin).observe(doc.body);
  }

  /* ================= 4. High/Low switch on a shoe card, and the hero's model switch =================
     run.js swaps the two panels. The two photos are framed the same way, so the old photo simply fades out on top
     of the new one. On a shoe card only the words that really changed move: up for High, down for Low. */
  var shownPanel = function (box, card) { return $(card ? '.rv:not([hidden])' : '.stage-text:not([hidden])', box); };
  var shownPhoto = function (box, card) { return $(card ? '.rv:not([hidden]) .pic img' : '.stage-media img:not([hidden])', box); };

  function fadeOver(oldImg, newImg) {
    if (!oldImg || !newImg || oldImg === newImg || !newImg.animate) return;
    var ghost = oldImg.cloneNode(false), started = false;
    ghost.removeAttribute('hidden'); ghost.removeAttribute('loading'); ghost.removeAttribute('fetchpriority'); ghost.removeAttribute('data-model');
    ghost.className = 'sw-ghost'; ghost.alt = ''; ghost.setAttribute('aria-hidden', 'true');
    ghost.style.cssText = 'inset:auto;left:' + newImg.offsetLeft + 'px;top:' + newImg.offsetTop + 'px;width:' + newImg.offsetWidth + 'px;height:' + newImg.offsetHeight + 'px';
    newImg.parentNode.appendChild(ghost);
    var go = function () {
      if (started) return; started = true;
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-out', fill: 'forwards' }).onfinish = function () { ghost.remove(); };
    };
    if (newImg.complete && newImg.naturalWidth) go();
    else { newImg.addEventListener('load', go, { once: true }); setTimeout(go, 700); }
  }
  var COMPARE = '.code, dd, .tag, .foot .btn, .foot strong';
  var before = null;
  doc.addEventListener('click', function (e) {              // on the way in: note what is showing
    before = null;
    var b = e.target.closest ? e.target.closest('.cut-sw button, .stage-switch button') : null;
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    var box = b.closest('[data-rung]') || b.closest('.stage');
    if (!box) return;
    var card = box.hasAttribute('data-rung');
    before = { box: box, card: card, up: b.getAttribute('data-v') === 'high', panel: shownPanel(box, card), photo: shownPhoto(box, card) };
  }, true);
  doc.addEventListener('click', function () {               // on the way out: run.js has swapped, show the change
    var s = before; before = null;
    if (!s) return;
    var panel = shownPanel(s.box, s.card);
    if (!panel || panel === s.panel || !panel.animate) return;
    fadeOver(s.photo, shownPhoto(s.box, s.card));
    if (s.card) {
      var was = $$(COMPARE, s.panel), now = $$(COMPARE, panel), turn = 0;
      now.forEach(function (el, i) {
        if (was[i] && was[i].textContent.trim() === el.textContent.trim()) return;      // same words: it does not move
        el.animate([{ opacity: 0, transform: 'translate3d(0,' + (s.up ? 9 : -9) + 'px,0)' }, { opacity: 1, transform: 'none' }],
          { duration: 420, delay: turn++ * 35, easing: EASE_OUT, fill: 'backwards' });
        if (el.classList.contains('tag')) swing(el, 260);
      });
    } else {
      Array.prototype.forEach.call(panel.children, function (el, i) {
        el.animate([{ opacity: 0, transform: 'translate3d(0,-10px,0)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: i * 45, easing: EASE_OUT, fill: 'backwards' });
      });
      swing($('.tag', panel), 380);
    }
  });

  /* ================= 5. product page gallery =================
     View Transitions where the browser has them (the CSS names the photo gal-photo), a plain cross-fade elsewhere.
     This takes the press before run.js does and makes the same change (new src, aria-current) inside the transition. */
  doc.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.gal .thumbs button') : null;
    if (!b) return;
    var gal = b.closest('.gal'), main = $('.main img', gal), src = b.getAttribute('data-src');
    if (!main || !src) return;
    e.stopPropagation();
    $$('.thumbs button', gal).forEach(function (x) { x.setAttribute('aria-current', String(x === b)); });
    if (main.getAttribute('src') === src) return;
    var next = new Image(), turn = gal._turn = (gal._turn || 0) + 1;
    next.src = src;
    var ready = next.decode ? next.decode().catch(function () {}) : new Promise(function (r) { next.onload = next.onerror = r; });
    Promise.race([ready, later(600)]).then(function () {
      if (gal._turn !== turn) return;                       // a newer press has taken over
      if (doc.startViewTransition) {
        doc.startViewTransition(function () { main.src = src; return main.decode ? main.decode().catch(function () {}) : null; });
        return;
      }
      var ghost = main.cloneNode(false);
      ghost.className = 'sw-ghost'; ghost.alt = ''; ghost.removeAttribute('fetchpriority'); ghost.setAttribute('aria-hidden', 'true');
      main.parentNode.appendChild(ghost);
      main.src = src;
      if (!main.animate) { ghost.remove(); return; }
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: 'ease-out', fill: 'forwards' }).onfinish = function () { ghost.remove(); };
      main.animate([{ opacity: 0, transform: 'scale(1.03)' }, { opacity: 1, transform: 'none' }], { duration: 550, easing: EASE_OUT });
    });
  }, true);

  /* ================= 6. pop-up =================
     fx.js keeps the behaviour (big card, X makes it the small "Which shoe?" button, remembered for the session) and
     hands the change to runPopSwap. The card and the button share one corner. The first shoe's photo is the thing
     that travels: it shrinks into the round photo on the button, and grows back out of it. */
  var popRun = null;
  function popStop() { if (popRun) { var r = popRun; popRun = null; r(); } }
  win.runPopSwap = function (card, pill, big, plain) {
    popStop();
    var photo = $('.mini .pic img', card), dot = $('img', pill);
    if (!card.animate || !photo || !dot) { plain(); return; }
    if (big && pill.hidden) {                               // first time, by itself: the card is set down in its corner
      plain();
      card.animate([{ opacity: 0, transform: 'translate3d(0,-14px,0) scale(1.03)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: EASE_OUT });
      $$('.tag', card).forEach(function (t, i) { swing(t, 360 + i * 90); });
      return;
    }
    card.hidden = false; pill.hidden = false;               // both on, to measure where the photo starts and ends
    var a = photo.getBoundingClientRect(), b = dot.getBoundingClientRect();
    if (!a.width || !b.width) { plain(); return; }
    var fly = doc.createElement('img'), k = b.width / a.width;
    fly.className = 'pop-fly'; fly.alt = ''; fly.setAttribute('aria-hidden', 'true');
    fly.src = photo.currentSrc || photo.src;
    fly.style.width = a.width + 'px'; fly.style.height = a.height + 'px';
    doc.body.appendChild(fly);
    var atCard = { transform: 'translate(' + a.left + 'px,' + a.top + 'px) scale(1)' };
    var atPill = { transform: 'translate(' + b.left + 'px,' + b.top + 'px) scale(' + k + ')' };
    var small = { opacity: 0, transform: 'scale(.55)' }, full = { opacity: 1, transform: 'none' };
    var anims = big
      ? [fly.animate([atPill, atCard], { duration: 520, easing: EASE_IO, fill: 'forwards' }),
         card.animate([small, full], { duration: 460, delay: 60, easing: EASE_OUT, fill: 'backwards' }),
         pill.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' })]
      : [fly.animate([atCard, atPill], { duration: 520, easing: EASE_IO, fill: 'forwards' }),
         card.animate([full, small], { duration: 320, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' }),
         pill.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 300, easing: 'ease-out', fill: 'backwards' })];
    popRun = function () {                                  // settle: the plain end state, nothing left behind
      anims.forEach(function (x) { x.cancel(); });
      fly.remove();
      plain();
    };
    anims[0].onfinish = function () {
      popStop();
      if (big) $$('.tag', card).forEach(function (t, i) { swing(t, 60 + i * 90); });
    };
  };

  /* ================= 7. menu: the links are set down one after the other (the CSS does the moving) ================= */
  $$('.drawer > a').forEach(function (a, i) { a.style.setProperty('--k', i); });

  /* ================= 8. closing (home): reach spreads out from the Ajman store, then the WhatsApp button asks once =================
     geo.py draws the reach clipped to the regions that are live, so nothing is shown reaching into Oman before it opens.
     On a wide screen the button waits for the map. On a phone the button comes first, far above the map, so it asks
     when it is seen. Scrolling back up past either one resets it. */
  var fig = $('.dmap-fig');
  if (fig) {
    var cta = $('.terms-copy .btn'), reached = false, figSeen = false, ctaSeen = false, cued = false, wait = 0;
    var together = function () { return fig.getBoundingClientRect().bottom - cta.getBoundingClientRect().top < win.innerHeight * 0.95; };
    var cue = function () {
      if (cued || !cta || !ctaSeen) return;
      if (together() ? !reached : figSeen) return;
      cued = true;
      cta.style.setProperty('--cue-wait', reached ? '0s' : '.5s');
      cta.classList.remove('cue'); void cta.offsetWidth; cta.classList.add('cue');
    };
    var uncue = function () { cued = false; if (cta) cta.classList.remove('cue'); };
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        figSeen = e.isIntersecting;
        fig.classList.toggle('is-seen', figSeen);           // the Ajman dot only pulses while the map is on screen
        if (e.intersectionRatio >= 0.55) {
          if (!fig.classList.contains('is-out')) {
            fig.classList.add('is-out');
            clearTimeout(wait); wait = setTimeout(function () { reached = true; cue(); }, 1250);
          }
        } else if (wentBelow(e)) {
          fig.classList.remove('is-out'); clearTimeout(wait); reached = false;
          if (cta && together()) uncue();
        }
      });
    }, { threshold: [0, 0.55] }).observe(fig);
    if (cta) {
      cta.addEventListener('animationend', function (e) { if (e.animationName === 'cue-btn') cta.classList.remove('cue'); });
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          ctaSeen = e.intersectionRatio >= 0.9;
          if (ctaSeen) cue(); else if (wentBelow(e)) uncue();
        });
      }, { threshold: [0, 0.9] }).observe(cta);
    }
  }
})();
