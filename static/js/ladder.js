/* Home price ladder: the columns grow once when they come into view; pointing at (or focusing) a step fills the line under it with who it is for and a WhatsApp link. Tapping a step opens the product (the quick-view card when it is there). */
'use strict';
(function () {
  var list = document.querySelector('[data-lq-steps]'), info = document.querySelector('[data-lq-info]');
  if (!list) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) list.classList.add('in');
  else new IntersectionObserver(function (es, io) { if (es[0].isIntersecting) { list.classList.add('in'); io.disconnect(); } }, { threshold: .3 }).observe(list);
  var steps = list.querySelectorAll('[data-lq-step]'), aed = document.documentElement.lang === 'ar' ? 'درهم' : 'AED';
  var ask = info ? info.dataset.ask || '' : '';
  function show(a) {
    steps.forEach(function (x) { x.parentNode.classList.toggle('on', x === a); });
    if (!info) return;
    info.textContent = '';
    var b = document.createElement('b'); b.dir = 'ltr'; b.textContent = a.dataset.code;
    var p = document.createElement('span'); p.textContent = aed + ' ' + a.dataset.price;
    var f = document.createElement('span'); f.textContent = a.dataset.for;
    var w = document.createElement('a'); w.href = a.dataset.wa; w.textContent = ask + ' ' + a.dataset.code + ' →';
    info.append(b, p, f, w);
  }
  steps.forEach(function (a) { a.addEventListener('pointerenter', function () { show(a); }); a.addEventListener('focus', function () { show(a); }); });
  var best = list.querySelector('.lq-step.best [data-lq-step]') || steps[0]; if (best) show(best);
})();

/* Grid behind the ladder: with a real mouse the lines bend away from the pointer and spring back with a small wobble.
   Each grid point is a damped spring pulled toward (its rest place + a push away from the pointer). Runs only while something moves. */
(function () {
  var sec = document.querySelector('[data-lq-grid]');
  if (!sec || !matchMedia('(hover:hover) and (pointer:fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var cv = document.createElement('canvas'); cv.className = 'lq-grid'; cv.setAttribute('aria-hidden', 'true');
  sec.prepend(cv); sec.classList.add('lq-live');
  var g = cv.getContext('2d'), CELL = 48, SUB = 4, R = 190, PUSH = 34, K = .08, DAMP = .86;
  var W = 0, H = 0, dpr = 1, cols = 0, rows = 0, px, py, vx, vy, mx = -9999, my = -9999, raf = 0, seen = false, grad;
  function setup() {
    var r = sec.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var step = CELL / SUB; cols = Math.ceil(W / step) + 1; rows = Math.ceil(H / step) + 1;
    var n = cols * rows; px = new Float32Array(n); py = new Float32Array(n); vx = new Float32Array(n); vy = new Float32Array(n);
    grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, 'rgba(255,255,255,.072)'); grad.addColorStop(.85, 'rgba(255,255,255,0)');
    draw();
  }
  function draw() {
    var step = CELL / SUB;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.strokeStyle = grad; g.lineWidth = 1; g.beginPath();
    for (var j = 0; j < rows; j += SUB) { for (var i = 0; i < cols; i++) { var k = j * cols + i, x = i * step + px[k], y = j * step + py[k] + .5; i ? g.lineTo(x, y) : g.moveTo(x, y); } }
    for (var i2 = 0; i2 < cols; i2 += SUB) { for (var j2 = 0; j2 < rows; j2++) { var k2 = j2 * cols + i2, x2 = i2 * step + px[k2] + .5, y2 = j2 * step + py[k2]; j2 ? g.lineTo(x2, y2) : g.moveTo(x2, y2); } }
    g.stroke();
  }
  function tick() {
    raf = 0; var step = CELL / SUB, moving = false;
    for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
      var k = j * cols + i, rx = i * step, ry = j * step, dx = rx - mx, dy = ry - my, d = Math.sqrt(dx * dx + dy * dy), tx = 0, ty = 0;
      if (d < R && d > .01) { var f = 1 - d / R; f = f * f * PUSH; tx = dx / d * f; ty = dy / d * f; }
      vx[k] = (vx[k] + (tx - px[k]) * K) * DAMP; vy[k] = (vy[k] + (ty - py[k]) * K) * DAMP;
      px[k] += vx[k]; py[k] += vy[k];
      if (!moving && (Math.abs(vx[k]) > .02 || Math.abs(vy[k]) > .02 || Math.abs(px[k] - tx) > .05)) moving = true;
    }
    draw();
    if (moving && seen) raf = requestAnimationFrame(tick);
  }
  function wake() { if (!raf && seen) raf = requestAnimationFrame(tick); }
  sec.addEventListener('pointermove', function (e) { var r = sec.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; wake(); }, { passive: true });
  sec.addEventListener('pointerleave', function () { mx = my = -9999; wake(); });
  new IntersectionObserver(function (es) { seen = es[0].isIntersecting; if (seen) wake(); }).observe(sec);
  var t; new ResizeObserver(function () { clearTimeout(t); t = setTimeout(setup, 120); }).observe(sec);
  setup();
})();
