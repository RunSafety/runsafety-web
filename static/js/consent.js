// Cookie banner + Google Analytics 4.
// The banner shows on every page until the visitor chooses. Nothing is sent to Google and no cookie is set until they click Accept,
// and only when site.json has a GA4 ID (before that, Accept is remembered and statistics start as soon as the ID is added).
// "Cookie settings" in the footer reopens the banner; Reject after Accept removes the Google cookies again.
// The choice is kept in this browser (localStorage, not a cookie), with the date, and asked again after 12 months.
(function () {
  var D = JSON.parse(document.getElementById('run-data').textContent);
  var KEY = 'run-consent', ID = /^G-[A-Z0-9]{4,12}$/.test(D.ga || '') ? D.ga : '', bar = document.querySelector('[data-ck]');
  var YEAR = 365 * 24 * 3600 * 1000;
  if (!bar) return;
  var get = function () {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (v && (v.c === 'yes' || v.c === 'no') && Date.now() - v.t < YEAR) return v.c;
      return null;   // old format, broken, or older than a year: ask again
    } catch (e) { return null; }
  };
  var set = function (c) { try { localStorage.setItem(KEY, JSON.stringify({ c: c, t: Date.now() })); } catch (e) {} };
  var on = false;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  // Google consent mode: everything denied by default; ads are never used on this site
  gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });

  function start() {
    if (on || !ID) return; on = true;
    gtag('consent', 'update', { analytics_storage: 'granted' });
    gtag('js', new Date());
    gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false, cookie_flags: 'SameSite=Lax;Secure' });
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID);
    document.head.appendChild(s);
  }
  function stop() {
    // take the Google Analytics cookies away (on this site's domain and its parent)
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (/^_ga/.test(n)) ['', '; domain=' + location.hostname, '; domain=.' + location.hostname.replace(/^www\./, '')].forEach(function (d) {
        document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
      });
    });
    if (on) location.reload();   // the Google script is already running: a reload stops it
  }
  // run.js / auth.js call this for events (add to order, order sent, login...). Without consent it does nothing.
  window.runTrack = function (name, params) { if (on) gtag('event', name, params || {}); };

  function show() { bar.hidden = false; var y = bar.querySelector('[data-ck-yes]'); if (y) y.focus({ preventScroll: true }); }
  bar.querySelector('[data-ck-yes]').addEventListener('click', function () { set('yes'); bar.hidden = true; start(); });
  bar.querySelector('[data-ck-no]').addEventListener('click', function () { set('no'); bar.hidden = true; stop(); });
  document.querySelectorAll('[data-ck-open]').forEach(function (b) { b.addEventListener('click', show); });

  // WhatsApp taps are the main way buyers contact us: count them
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="https://wa.me/"]');
    if (a) window.runTrack('whatsapp_click', { page: location.pathname });
  }, true);

  var choice = get();
  if (choice === 'yes') start(); else if (choice !== 'no') bar.hidden = false;
})();
