// RUN Safety login (Firebase Authentication): e-mail + password, Google, sign up, or go on as a guest.
// Loaded only on the login and order pages, and only when site.json has the Firebase settings (build.py decides).
// Firebase keeps the passwords; this site never sees or stores one. The files are pinned and checked by their hash (importmap).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification,
  sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup, signOut, updateProfile, getAdditionalUserInfo
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const D = JSON.parse(document.getElementById('run-data').textContent), S = D.s;
const auth = getAuth(initializeApp(D.fb));
auth.languageCode = D.lang;
const $ = (s, r) => (r || document).querySelector(s);
const track = (n, p) => { if (window.runTrack) window.runTrack(n, p || {}); };
// Tell the order inbox that someone logged in or made an account, so it shows in the admin dashboard (Logins).
// Only the short-lived login token is sent: the inbox asks Google who it belongs to, so nobody can report a login for someone else.
const report = async (kind, method) => {
  if (!D.endpoint || !auth.currentUser) return;
  try {
    const token = await auth.currentUser.getIdToken();
    await fetch(D.endpoint, { method: 'POST', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ type: 'login', kind, method, lang: D.lang, token }) });
  } catch (e) { /* the login itself already worked; the report is only for statistics */ }
};

// for run.js (checkout): who is logged in, and a short-lived token the order inbox checks
window.runAuth = { user: null, token: () => auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve('') };

// where to go after logging in: only a page of this site (never another website)
const nextUrl = (() => {
  const n = new URLSearchParams(location.search).get('next') || '';
  return /^\/(?!\/)[\w\-./]*$/.test(n) ? n : D.pre + '/order.html';
})();

onAuthStateChanged(auth, (u) => {
  window.runAuth.user = u;
  try {
    if (u) localStorage.setItem('run-user', JSON.stringify({ n: u.displayName || u.email || '' }));
    else localStorage.removeItem('run-user');
  } catch (e) {}
  document.dispatchEvent(new CustomEvent('run-auth'));
  showState(u);
});

/* ---------- login page ---------- */
const box = $('[data-auth]');
function showState(u) {
  if (!box) return;
  $('[data-auth-out]', box).hidden = !!u;
  $('[data-auth-in]', box).hidden = !u;
  if (u) {
    $('[data-auth-name]', box).textContent = u.displayName || u.email; $('[data-auth-next]', box).href = nextUrl;
    $('[data-auth-verify]', box).hidden = !!u.emailVerified;
  }
}
if (box) {
  const form = $('[data-auth-form]', box), msg = $('[data-auth-msg]', box), go = $('[data-go]', box);
  let mode = 'in', busy = false;
  $('[data-guest]', box).href = nextUrl;
  const say = (t, good) => { msg.textContent = t || ''; msg.classList.toggle('ok', !!good); };
  // Firebase error codes -> plain words (no raw error text is ever shown)
  const words = (e) => {
    const c = (e && e.code) || '';
    if (/invalid-credential|wrong-password|user-not-found|invalid-email|missing-password/.test(c)) return S.lg_err;
    if (/weak-password/.test(c)) return S.lg_err_weak;
    if (/email-already-in-use/.test(c)) return S.lg_err_used;
    if (/too-many-requests/.test(c)) return S.lg_err_many;
    return S.lg_err_gen;
  };
  const setMode = (m) => {
    mode = m;
    box.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    box.querySelectorAll('[data-up-only]').forEach((x) => { x.hidden = m !== 'up'; });
    form.password.autocomplete = m === 'up' ? 'new-password' : 'current-password';
    go.textContent = m === 'up' ? S.lg_go_up : S.lg_head;
    $('[data-forgot]', box).hidden = m === 'up';
    say('');
  };
  box.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  // progress bar while signing in: starts at 20%, jumps to 70% fast, then creeps slower and slower towards 95%; full on success
  const bar = $('[data-auth-bar]', box), fill = bar && bar.firstElementChild;
  let crawl = 0;
  const barSet = (p, ms) => { if (!fill) return; fill.style.transitionDuration = ms + 'ms'; fill.style.transform = 'scaleX(' + p + ')'; };
  const barStart = () => {
    if (!bar) return; clearInterval(crawl); bar.classList.add('on'); barSet(.2, 0);
    let p = .2; requestAnimationFrame(() => requestAnimationFrame(() => { p = .7; barSet(p, 450); }));
    crawl = setInterval(() => { p += (.95 - p) * .12; barSet(p, 600); }, 600);
  };
  const barEnd = (ok) => {
    if (!bar) return; clearInterval(crawl);
    if (ok) { barSet(1, 250); setTimeout(() => bar.classList.remove('on'), 450); } else bar.classList.remove('on');
  };
  const run = async (fn) => {
    if (busy) return; busy = true; go.disabled = true; say(''); barStart();
    let ok = true;
    try { await fn(); } catch (e) { ok = false; if (!/popup-closed|cancelled-popup/.test((e && e.code) || '')) say(words(e)); }
    barEnd(ok); busy = false; go.disabled = false;
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = form.email.value.trim(), pass = form.password.value, name = form.name.value.trim().slice(0, 80);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say(S.lg_err); form.email.focus(); return; }
    if (pass.length < 8) { say(mode === 'up' ? S.lg_err_weak : S.lg_err); form.password.focus(); return; }
    run(async () => {
      if (mode === 'up') {
        const r = await createUserWithEmailAndPassword(auth, email, pass);
        if (name) await updateProfile(r.user, { displayName: name });
        await sendEmailVerification(r.user);
        track('sign_up', { method: 'password' });
        await report('sign_up', 'password');
        say(S.lg_verify_sent, true);
      } else {
        await signInWithEmailAndPassword(auth, email, pass);
        track('login', { method: 'password' });
        await report('login', 'password');
        location.href = nextUrl;
      }
    });
  });
  $('[data-forgot]', box).addEventListener('click', () => {
    const email = form.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say(S.lg_email + '?'); form.email.focus(); return; }
    // the same answer whether or not the e-mail has an account, so nobody can test which e-mails are registered
    run(async () => { try { await sendPasswordResetEmail(auth, email); } catch (e) { if (/too-many/.test(e.code || '')) throw e; } say(S.lg_reset_sent, true); });
  });
  $('[data-google]', box).addEventListener('click', () => run(async () => {
    const r = await signInWithPopup(auth, new GoogleAuthProvider());
    const isNew = !!(getAdditionalUserInfo(r) || {}).isNewUser;
    track(isNew ? 'sign_up' : 'login', { method: 'google' });
    await report(isNew ? 'sign_up' : 'login', 'google');
    location.href = nextUrl;
  }));
  $('[data-logout]', box).addEventListener('click', async () => { await signOut(auth); setMode('in'); });
}
