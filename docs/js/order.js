/* order: the phone total bar under the price calculator and the order page, and the shoe box that closes when an order is sent.
   run.js draws the rows, the list and the totals; this file only moves things. Brief: demos/sites/BRIEF-build.md */
'use strict';
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- phone total bar: slides up while the rows are on screen and the receipt is not (like the site-board demo) ---------- */
  var phone = window.matchMedia('(max-width: 979px)');
  $$('.ob-board').forEach(function (board) {
    var bar = $('[data-ord-bar]', board), rcpt = $('[data-ord-rcpt]', board), area = $('.ob-main', board) || board;
    if (!bar || !rcpt) return;
    document.body.appendChild(bar);      // fixed to the screen: out of any moving (transformed) parent
    board._bar = bar;
    var go = $('[data-bar-go]', bar);
    if (!('IntersectionObserver' in window)) return;
    var areaIn = false, rcptIn = false;
    function sync() {
      var show = phone.matches && areaIn && !rcptIn && !board.classList.contains('is-empty') && !board.classList.contains('is-done') && !rcpt.hidden;
      bar.classList.toggle('show', show);
      bar.setAttribute('aria-hidden', show ? 'false' : 'true');
      go.tabIndex = show ? 0 : -1;
      document.body.classList.toggle('ob-bar-on', !!$('.ob-mbar.show'));
    }
    new IntersectionObserver(function (es) { areaIn = es[0].isIntersecting; sync(); }).observe(area);
    new IntersectionObserver(function (es) { rcptIn = es[0].isIntersecting; sync(); }, { threshold: 0.15 }).observe(rcpt);
    if (phone.addEventListener) phone.addEventListener('change', sync);
    new MutationObserver(sync).observe(board, { attributes: true, attributeFilter: ['class'] });
  });

  /* ---------- order sent: an open navy RUN box with the shoe in it; the shoe settles in, the lid comes down and closes (about 1.6 s, once).
     Reduced motion: the closed box, still. Then the thanks words and the reference show. ---------- */
  window.runOrderBox = function (dn, o) {
    o = o || {};
    var box = $('[data-ob-box]', dn), shoe = $('[data-ob-shoe]', dn), lid = $('[data-ob-lid]', dn), text = $('[data-ob-text]', dn);
    if (!box) return;
    if (o.img) shoe.src = o.img;
    if (o.code) $('[data-ob-code]', dn).textContent = o.code;
    if (o.ref) $('[data-ob-ref]', dn).textContent = String(o.ref).replace(/^RS-\d{6}-/, '');
    dn.classList.remove('ob-play', 'ob-shut', 'ob-wait');
    if (still || !lid.animate) { dn.classList.add('ob-shut'); return; }
    dn.classList.add('ob-wait');   // hidden for the moment the photo takes to arrive
    var w = box.offsetWidth || 300;
    var ease = 'cubic-bezier(.22,1,.36,1)';
    // start from the open box of the demo (its scroll end state), then run it backwards
    var go = function () {
      dn.classList.remove('ob-wait'); dn.classList.add('ob-play');
      shoe.animate([{ transform: 'translate3d(0,-45%,0)' }, { transform: 'translate3d(0,-45%,0)', offset: 0.34 }, { transform: 'translate3d(0,48%,0)' }],
        { duration: 980, easing: ease, fill: 'both' });
      lid.animate([
        { transform: 'translate3d(' + (0.06 * w).toFixed(1) + 'px,' + (-0.62 * w).toFixed(1) + 'px,0) rotate(-6deg) scale(.92)' },
        { transform: 'translate3d(' + (0.06 * w).toFixed(1) + 'px,' + (-0.62 * w).toFixed(1) + 'px,0) rotate(-6deg) scale(.92)', offset: 0.42 },
        { transform: 'translate3d(0,-3px,0) rotate(0deg) scale(1)', offset: 0.86 },
        { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)' }
      ], { duration: 1500, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'both' });
      var sh = $('.obx-shadow', box);
      if (sh) sh.animate([{ opacity: 0.55 }, { opacity: 0.55, offset: 0.8 }, { opacity: 1, transform: 'scaleX(1.04)', offset: 0.9 }, { opacity: 1 }], { duration: 1500, fill: 'both' });
      var t = text.animate([{ opacity: 0, transform: 'translate3d(0,10px,0)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: 1400, easing: ease, fill: 'both' });
      t.onfinish = function () { dn.classList.add('ob-shut'); };
    };
    // wait for the shoe photo so the box never closes over an empty space
    if (shoe.complete && shoe.naturalWidth) requestAnimationFrame(go);
    else { var once = false, start = function () { if (!once) { once = true; requestAnimationFrame(go); } }; shoe.addEventListener('load', start); shoe.addEventListener('error', start); setTimeout(start, 900); }
  };
})();
