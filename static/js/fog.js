/* RUN Safety: a light fog over the first screen of the home page. It drifts slowly; where the cursor (or a finger) moves it
   clears, and it slowly comes back. Cheap on purpose: the fog is drawn on a tiny canvas (at most 160 px wide) that the browser
   stretches over the picture, so it stays soft and costs almost nothing per frame (well above 30 fps on a phone).
   Reduced motion: one still, thin fog, nothing moves. Off screen or in a hidden tab: it stops. */
(function () {
  'use strict';
  var sec = document.querySelector('[data-launch]'), cv = sec && sec.querySelector('.launch-fog');
  // Speed: the first screen is sticky, so without this it stays under the whole page (24 000 px) as a layer of its own and the
  // browser has to keep the full page sheet as one more giant layer above it, all the way down. Once the sheet covers the first
  // screen, html.launch-off takes it out of the picture (run.css); scrolling back up brings it back before it shows.
  if (sec && sec.nextElementSibling) (function () {
    var sheet = sec.nextElementSibling, root = document.documentElement, off = false, q = false;
    var check = function () { q = false; var o = sheet.getBoundingClientRect().top < -40; if (o !== off) { off = o; root.classList.toggle('launch-off', o); } };
    window.addEventListener('scroll', function () { if (!q) { q = true; requestAnimationFrame(check); } }, { passive: true });
    window.addEventListener('resize', check); check();
  })();
  if (!cv || !cv.getContext) return;
  var g = cv.getContext('2d'); if (!g) return;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // a tile of soft noise that repeats seamlessly (two layers: big, slow clouds and smaller wisps)
  var N = 64, tile = new Float32Array(N * N);
  (function () {
    var seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    [[4, .65], [8, .35]].forEach(function (o) {
      var c = o[0], grid = []; for (var i = 0; i < c * c; i++) grid.push(rnd());
      var at = function (x, y) { return grid[((y + c) % c) * c + ((x + c) % c)]; };
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        var fx = x / N * c, fy = y / N * c, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        var a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx, b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
        tile[y * N + x] += (a + (b - a) * ty) * o[1];
      }
    });
  })();
  // the noise as a small picture with its own see-through-ness, made once; every frame only draws it (twice, drifting)
  var MAX = .66;               // the thickest fog; between the clouds the picture shows clearly
  var tc = document.createElement('canvas'); tc.width = tc.height = N;
  (function () {
    var tg = tc.getContext('2d'), im = tg.createImageData(N, N), d = im.data;
    for (var i = 0; i < N * N; i++) { var f = tile[i] * tile[i] * 1.35; if (f > 1) f = 1; d[i * 4] = 236; d[i * 4 + 1] = 238; d[i * 4 + 2] = 240; d[i * 4 + 3] = (.06 + .94 * f) * MAX * 255; }
    tg.putImageData(im, 0, 0);
  })();
  var pat = g.createPattern(tc, 'repeat');
  // where the fog has been cleared: a second small canvas; the cursor paints soft white spots on it, and each frame they fade
  var mc = document.createElement('canvas'), mg = mc.getContext('2d');
  var W = 0, H = 0, scale = 1, img = null;
  function size() {
    var r = sec.getBoundingClientRect(); if (!r.width) return;
    W = Math.max(48, Math.min(160, Math.round(r.width / 8))); H = Math.max(32, Math.round(W * r.height / r.width));
    cv.width = mc.width = W; cv.height = mc.height = H; scale = W / r.width; img = true;
  }
  function stamp(px, py) {
    var R = W * .12, gr = mg.createRadialGradient(px, py, 0, px, py, R);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    mg.globalCompositeOperation = 'source-over'; mg.fillStyle = gr; mg.fillRect(px - R, py - R, R * 2, R * 2);
  }
  var last = null;
  function move(e) {
    if (!img) return;
    var r = sec.getBoundingClientRect(), x = (e.clientX - r.left) * scale, y = (e.clientY - r.top) * scale;
    if (last) { var dx = x - last.x, dy = y - last.y, n = Math.min(8, Math.ceil(Math.hypot(dx, dy) / (W * .05))); for (var s = 1; s <= n; s++) stamp(last.x + dx * s / n, last.y + dy * s / n); }
    else stamp(x, y);
    last = { x: x, y: y }; busyUntil = performance.now() + 4500; wake();
  }

  var t0 = 0, raf = 0, on = true, lastT = 0;
  function layer(k, ox, oy, a) {          // the noise tile, k fog pixels per tile pixel, shifted by (ox, oy) tile pixels
    g.save(); g.globalAlpha = a; g.scale(k, k); g.translate(-(((ox % N) + N) % N), -(((oy % N) + N) % N));
    g.fillStyle = pat; g.fillRect(0, 0, W / k + N, H / k + N); g.restore();
  }
  function draw(t) {
    var drift = t * .0075, k = Math.max(W, H) / 64 / 1.1, dt = Math.min(50, t - lastT); lastT = t;   // a long gap (tab in the background) counts as one frame
    if (dt > 0) {                          // a cleared patch is half back after about 1.4 s
      mg.globalCompositeOperation = 'destination-out'; mg.fillStyle = 'rgba(0,0,0,' + Math.min(1, 1 - Math.pow(.5, dt / 1400)).toFixed(4) + ')'; mg.fillRect(0, 0, W, H);
    }
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    layer(k * 1.7, drift, drift * .3, .85);            // big slow clouds
    layer(k * .8, -drift * 1.6, drift * .45, .5);      // smaller wisps, the other way
    g.globalCompositeOperation = 'destination-out'; g.drawImage(mc, 0, 0);
    g.globalCompositeOperation = 'source-over';
  }
  // Phones: no endless drift (a full-screen layer redrawn every frame competes with the finger's scroll). The fog moves only
  // while a finger has just cleared a patch, until that patch has come back; otherwise it stands still and costs nothing.
  var touch = window.matchMedia('(hover: none), (pointer: coarse)').matches, busyUntil = 0, scrolledAt = 0;
  window.addEventListener('scroll', function () { scrolledAt = performance.now(); }, { passive: true });
  function frame(t) {
    raf = 0; if (!on || document.hidden) return;
    if (t - scrolledAt > 120) draw(t - t0);          // the page is moving: skip the fog for that moment, scrolling comes first
    if (!touch || t < busyUntil || t - scrolledAt <= 120) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && on && !document.hidden && !reduced) raf = requestAnimationFrame(frame); }

  size(); if (!img) return;
  if (reduced) { draw(0); cv.classList.add('on'); return; }
  t0 = performance.now(); lastT = 0; draw(0); cv.classList.add('on');
  sec.addEventListener('pointermove', move, { passive: true });
  sec.addEventListener('pointerleave', function () { last = null; }, { passive: true });
  // the first screen stays pinned while the page slides over it, so "on screen" means: not yet covered by the sheet above it
  var sheet = sec.nextElementSibling;
  var seen = function () { var was = on; on = !sheet || sheet.getBoundingClientRect().top > 80; if (on && !was) wake(); };
  window.addEventListener('scroll', seen, { passive: true }); seen();
  document.addEventListener('visibilitychange', wake);
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { size(); last = null; }, 150); });
  wake();
})();
