// Cookie banner + Google Analytics 4. Loaded only when site.json has a GA4 ID.
// Nothing is sent to Google and no cookie is set until the visitor clicks Accept. "Cookie settings" in the footer reopens the
// banner; Reject after Accept removes the Google cookies again. The choice is kept in this browser (localStorage, not a cookie).
(function () {
  var D = JSON.parse(document.getElementById('run-data').textContent);
  var KEY = 'run-consent', ID = D.ga, bar = document.querySelector('[data-ck]');
  if (!ID || !bar) return;
  var get = function () { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  var set = function (v) { try { localStorage.setItem(KEY, v); } catch (e) {} };
  var on = false;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  // Google consent mode: everything denied by default; ads are never used on this site
  gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });

  function start() {
    if (on) return; on = true;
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

  function show() { bar.hidden = false; }
  bar.querySelector('[data-ck-yes]').addEventListener('click', function () { set('yes'); bar.hidden = true; start(); });
  bar.querySelector('[data-ck-no]').addEventListener('click', function () { set('no'); bar.hidden = true; stop(); });
  document.querySelectorAll('[data-ck-open]').forEach(function (b) { b.addEventListener('click', show); });

  // WhatsApp taps are the main way buyers contact us: count them
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="https://wa.me/"]');
    if (a) window.runTrack('whatsapp_click', { page: location.pathname });
  }, true);

  var choice = get();
  if (choice === 'yes') start(); else if (choice !== 'no') show();
})();
