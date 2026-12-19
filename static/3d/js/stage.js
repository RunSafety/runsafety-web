// RUN Safety home page: the 3D shoes on the hero stage (<section class="stage" data-fable="hero-3d"> in templates/home.html).
// The page stays still and the visitor's scroll opens, closes and changes the shoe.
// Closed, the shoe stands where the hero photo stood, next to its words, price tag and buttons. It can be turned all the way
// round at any time (drag, swipe sideways, arrow keys). When it opens, the words step aside, the shoe moves to the middle and
// its layers lift straight up into a neat stack (sole at the bottom, laces on top), each with a small label beside it.
// (2026-12-13: the owner chose this "layers" look, demo B, over the old ring of flying parts.)
// Two ways of driving it:
//   'scroll' (normal)  wheel, trackpad, finger or keys move one number, "target"; nothing plays by itself.
//   'steps'  (reduced motion, weak device, or ?mode=steps)  the page scrolls as usual and Next / Back jump between the same steps.
// Force one for testing with ?mode=scroll or ?mode=steps. ?plain shows the photo hero without 3D.
// The page works without this file: the stage is then the photo hero. html.s3d (set in the page's head) = this browser can
// draw 3D, so the stage is laid out one screen tall; .is-3d (set here) = the 3D shoe is on.
// Words: the #s3d-data JSON that build.py writes from content/shoe-parts.json and content/strings.json (keys s3d_...).
// Shapes and colours: ../shoes-look.js. Prices are never in here: the stage shows the page's own price tags.

import * as THREE from 'three';
import { LOOKS } from '../shoes-look.js';
import { buildShoe, makeStudio, onAssets, MAX_DELAY } from './shoe-builder.js';

const html = document.documentElement, stage = document.querySelector('.stage[data-fable="hero-3d"]'), dataEl = document.getElementById('s3d-data');
const plain = () => { html.classList.remove('s3d', 's3d-front'); if (stage) stage.classList.remove('is-3d', 'is-steps', 'is-wide', 'is-swap'); };   // back to the photo hero
if (!stage || !dataEl || !html.classList.contains('s3d')) plain();
else try { init(JSON.parse(dataEl.textContent)); } catch (e) { plain(); throw e; }

function init(D) {
  const $ = s => stage.querySelector(s), $$ = s => Array.from(stage.querySelectorAll(s)), query = new URLSearchParams(location.search);
  const TX = D.t, PARTS = D.parts, ORDER = Object.keys(PARTS);
  const SHOES = D.shoes.map(id => LOOKS.find(l => l.id === id));
  if (!SHOES.length || SHOES.some(s => !s)) return plain();            // a shoe without a 3D look: keep the photos
  const partDetails = (partId, shoeId) => { const p = PARTS[partId]; return (p && ((p.own && p.own[shoeId]) || p.details)) || TX.soon; };
  const rtl = html.dir === 'rtl', head = document.querySelector('.head');
  const canvas = $('.s3d-canvas'), lead = $('.s3d-lead'), leadLine = lead.querySelector('line'), leadDot = lead.querySelector('circle');
  const el = {
    hint: $('[data-hint]'), parts: $('[data-parts]'), list: $('[data-parts-list]'),
    card: $('[data-card]'), cardName: $('[data-card-name]'), cardText: $('[data-card-text]'), skip: $('[data-skip]'),
    steps: $('[data-steps]'), back: $('[data-back]'), next: $('[data-next]'), stepLabel: $('[data-step-label]'),
    media: $('.stage-media'), copy: $('.stage-copy'), texts: $$('.stage-text'), tabs: $$('.stage-switch button'), after: stage.nextElementSibling,
  };
  if (el.texts.length !== SHOES.length || el.tabs.length !== SHOES.length) return plain();
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), smooth = t => t * t * (3 - 2 * t);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(hover: none), (pointer: coarse)').matches;
  const weak = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);

  // ---- can this device draw it, and how well?
  const probe = attrs => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2', attrs) || c.getContext('webgl', attrs); if (!g) return false; const x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return true; } catch (e) { return false; } };
  const fast = probe({ failIfMajorPerformanceCaveat: true });
  if (!fast && !probe({})) return plain();
  const mode = ['scroll', 'steps'].includes(query.get('mode')) ? query.get('mode') : (reduced || weak || !fast ? 'steps' : 'scroll');
  const instant = reduced || mode === 'steps';          // no easing, no gliding: things jump to their place
  stage.classList.toggle('is-steps', mode === 'steps');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: fast, alpha: true, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = false;   // the check makes the page wait for the graphics card on the first frame (a scroll freeze)
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  let dpr = 1, dprLimit = 9;      // dprLimit drops if frames get slow
  const scene = new THREE.Scene();
  scene.environment = makeStudio(renderer);
  const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(-3.5, 6, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xeef2ff, 1.6); rim.position.set(5, 3.5, -6); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dde6, .55));
  const camera = new THREE.PerspectiveCamera(26, 1, .5, 90);
  const size = { w: 1, h: 1 };
  const WAVE = .8;          // how far apart in time the first and the last part leave
  const OPEN_PITCH = .55;   // open, the shoe tips no further than this
  const GAP = .2;           // open, the space between two layers (shoe units: 1 = 10 cm)
  // Two ways to open: on a wide screen (words beside the shoe) the parts fly out round the middle into a ring;
  // on a tall screen (a phone) they lift into a straight stack of layers with labels.
  const SWIRL = -.5;        // ring: the parts curve round the middle as they fly out (radians; minus = anticlockwise)
  const RING_PITCH = .3;    // ring: the tilt the open ring is laid out for
  const NS = 'http://www.w3.org/2000/svg';

  // ---- soft shadow under the sole (one small picture, no shadow maps)
  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    r.addColorStop(0, 'rgba(8,10,22,.9)'); r.addColorStop(.38, 'rgba(8,10,22,.62)'); r.addColorStop(.62, 'rgba(8,10,22,.2)'); r.addColorStop(1, 'rgba(8,10,22,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();

  // ---- shoes (built when first needed)
  const shoes = SHOES.map(def => ({ def, built: null, rig: new THREE.Group(), turn: new THREE.Group(), hold: new THREE.Group(), parts: [], pick: [], all: [], hosts: [], shut: null, open: null, tall: false, H: new THREE.Vector3() }));
  function ensure(i) {
    const s = shoes[i]; if (s.built) return s;
    const b = s.built = buildShoe(s.def, PARTS); s.parts = b.parts;
    s.all = b.parts.flatMap(p => p.pieces); s.hosts = s.all.filter(pc => pc.host === pc);
    for (const pc of s.hosts) pc.slot = new THREE.Vector2();
    s.hold.add(b.group); s.turn.add(s.hold); s.rig.add(s.turn); s.rig.rotation.order = 'XYZ'; s.rig.visible = false; scene.add(s.rig);
    b.group.traverse(o => { if (o.isMesh) s.pick.push(o); });
    s.shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.05), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: .5 }));
    s.shadow.rotation.x = -Math.PI / 2; s.shadow.position.set(1.45, .004, 0); s.shadow.renderOrder = -1; b.group.add(s.shadow);
    s.layers = makeLayers(s);
    measure(s);
    return s;
  }
  // the layers, bottom to top. Every part that is not named here is part of the upper (lining, toe cap and heel counter sit
  // inside it and go up with it). The laces ride a little above the upper instead of flying off on their own.
  const LAYER_IDS = [['outsole'], ['midsole'], ['midplate'], ['board'], ['footbed'], null, ['laces']];
  function makeLayers(s) {
    const byId = Object.fromEntries(s.parts.map(p => [p.id, p])), named = new Set(LAYER_IDS.flat().filter(Boolean)), layers = [];
    for (const ids of LAYER_IDS) {
      const parts = ids ? ids.map(id => byId[id]).filter(Boolean) : s.parts.filter(p => !named.has(p.id));
      if (!parts.length) continue;
      const L = { parts, upper: !ids, ride: ids && ids[0] === 'laces' ? .1 : 0, label: ids ? PARTS[ids[0]].name : TX.upper, box: new THREE.Box3(), e: 0 };
      for (const p of parts) for (const pc of p.pieces) L.box.union(pc.box);
      layers.push(L);
    }
    let top = -1e9;      // open: each layer sits GAP above the top of the one under it
    layers.forEach((L, i) => { L.lift = i === 0 ? 0 : L.ride ? layers[i - 1].lift + L.ride : Math.max(0, top + GAP - L.box.min.y); if (!L.ride) top = L.box.max.y + L.lift; });
    const own = layers.filter(L => !L.ride);        // the top layer leaves first; the laces move with the upper, never on their own
    layers.forEach((L, i) => { L.d = L.ride ? layers[i - 1].d : (own.length - 1 - own.indexOf(L)) / Math.max(1, own.length - 1) * MAX_DELAY; });
    s.stackTop = Math.max(...layers.map(L => L.box.max.y + L.lift));
    const vb = byId.vamp ? byId.vamp.pieces[0].box : null;
    for (const L of layers) {      // where each label's line starts, on the layer itself
      const b = L.box;
      L.anchor = L === layers[0] ? new THREE.Vector3(lerp(b.min.x, b.max.x, .8), (b.min.y + b.max.y) / 2, b.max.z * .92)
        : L.upper && vb ? new THREE.Vector3(lerp(vb.min.x, vb.max.x, .45), lerp(vb.min.y, vb.max.y, .55), vb.max.z * .8)
        : L.ride ? new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2)
        : new THREE.Vector3(lerp(b.min.x, b.max.x, .72), b.max.y, 0);
      L.dot = document.createElementNS(NS, 'circle'); L.dot.setAttribute('r', '3.5'); L.line = document.createElementNS(NS, 'line');
      L.el = document.createElement('span'); L.el.className = 's3d-tag'; L.el.textContent = L.label;
    }
    return layers;
  }
  // how much room the shoe needs. Closed: its widest reach from the turning axis, its lowest and highest point.
  // Open: the box round the ring of parts. The ring has one layout for wide screens and one for tall ones, and is
  // spread a little to use the room there is.
  function measure(s) {
    const piv = s.built.pivot; let r = 0, y0 = 1e9, y1 = -1e9;
    for (const pc of s.all) { y0 = Math.min(y0, pc.box.min.y); y1 = Math.max(y1, pc.box.max.y); }
    if (!s.reach) {     // the circle the shut shoe sweeps when it is turned: from its real outline (the heel and toe are round), found once
      let r2 = 0;
      for (const pc of s.all) pc.obj.traverse(o => {
        const a = o.geometry && o.geometry.attributes.position; if (!a) return;
        for (let i = 0; i < a.count; i += 2) { const dx = a.getX(i) - piv.x, dz = a.getZ(i) - piv.z, d = dx * dx + dz * dz; if (d > r2) r2 = d; }
      });
      s.reach = Math.sqrt(r2);
    }
    r = s.reach;
    s.shut = { r, y0, y1 }; s.H.set(piv.x, (y0 + y1) / 2, 0); s.hold.position.set(-s.H.x, -s.H.y, 0);
    s.ring = true;      // owner: always the ring (the straight stack below is kept, switched off)
    if (s.ring) {       // open: the box round the ring of parts, one layout for wide room and one for tall, spread a little to use the room
      const fr = freeRect(1), asp = fr.w / fr.h, key = (s.tall = asp < 1.25) ? 'p' : 'l';
      const box = (kx, ky, pitch) => {
        const ap = Math.abs(pitch), sp = Math.sin(ap) * lerp(.7, 1, smooth(clamp((ap - RING_PITCH) / (OPEN_PITCH - RING_PITCH), 0, 1))), cp = Math.cos(ap);
        let x0 = 1e9, x1 = -1e9, b0 = 1e9, b1 = -1e9;
        for (const pc of s.hosts) {
          const x = pc.ring[key][0] * kx, y = pc.ring[key][1] * ky, v = pc.hy * cp + pc.spin * sp;
          x0 = Math.min(x0, x - pc.spin); x1 = Math.max(x1, x + pc.spin); b0 = Math.min(b0, y - v); b1 = Math.max(b1, y + v);
        }
        return { x0, x1, y0: b0, y1: b1 };
      };
      const n = box(1, 1, RING_PITCH), nat = (n.x1 - n.x0) / (n.y1 - n.y0), kx = clamp(asp / nat, 1, 1.16), ky = clamp(nat / asp, 1, 1.12), b = box(kx, ky, RING_PITCH);
      for (const pc of s.hosts) pc.slot.set(pc.ring[key][0] * kx, pc.ring[key][1] * ky);
      s.open = { cx: (b.x0 + b.x1) / 2, hw: (b.x1 - b.x0) / 2 + .08, cy: 0, hh: 0 };
      s.openAt = pitch => { const q = box(kx, ky, pitch); s.open.cy = (q.y0 + q.y1) / 2; s.open.hh = (q.y1 - q.y0) / 2 + .08; return s.open; };
      s.openAt(RING_PITCH);
      return;
    }
    // open: the stack of layers, as wide as the shut shoe and as tall as the stack, seen at a tilt
    const top = Math.max(y1, s.stackTop);
    s.open = { cx: 0, hw: r + .06, cy: 0, hh: 0 };
    s.openAt = pitch => { const cp = Math.cos(pitch), sp = Math.abs(Math.sin(pitch)); s.open.cy = ((y0 + top) / 2 - s.H.y) * cp; s.open.hh = ((top - y0) / 2) * cp + r * sp * .6 + .08; return s.open; };
    s.openAt(.3);
  }

  // ---- the timeline, in "scroll pixels"
  const SEG = { enter: 520, intro: 220, open: 1120, hold: 700, close: 900, desc: 760 };   // owner: slower, calmer (was 340/140/680/460/560/520)
  const T = []; { let t = 0; SHOES.forEach((_, i) => { const a0 = t, a1 = a0 + (i ? SEG.enter : 0), a2 = a1 + SEG.intro, a3 = a2 + SEG.open, a4 = a3 + SEG.hold, a5 = a4 + SEG.close, a6 = a5 + SEG.desc; T.push({ a0, a1, a2, a3, a4, a5, a6 }); t = a6; }); }
  const total = T[T.length - 1].a6;
  const stops = []; T.forEach((t, i) => stops.push({ i, p: (t.a1 + t.a2) / 2 }, { i, p: (t.a3 + t.a4) / 2 }, { i, p: t.a5 + SEG.desc * .6 }));
  function locate(p) {
    let i = 0; while (i < T.length - 1 && p >= T[i].a6) i++;
    const t = T[i];
    if (p < t.a1) return { i, phase: 'enter', enter: (p - t.a0) / (t.a1 - t.a0), E: 0, desc: 0 };
    if (p < t.a2) return { i, phase: 'intro', enter: 1, E: 0, desc: 0 };
    if (p < t.a3) return { i, phase: 'opening', enter: 1, E: (p - t.a2) / (t.a3 - t.a2), desc: 0 };
    if (p < t.a4) return { i, phase: 'open', enter: 1, E: 1, desc: 0 };
    if (p < t.a5) return { i, phase: 'closing', enter: 1, E: 1 - (p - t.a4) / (t.a5 - t.a4), desc: 0 };
    return { i, phase: 'desc', enter: 1, E: 0, desc: clamp((p - t.a5) / (t.a6 - t.a5), 0, 1) };
  }
  const uiPhase = st => (st.phase === 'desc' ? 'desc' : st.E > .9 ? 'open' : st.phase === 'closing' ? 'closing' : 'start');

  // ---- state
  let target = 0, shown = 0, vel = 0, skipped = false, stepIndex = 0, live = false;
  let visible = true, raf = 0, lastT = 0, inertia = 0, slow = 0;
  let uy = 0, up = 0, uyT = 0, upT = 0, spinV = 0, cur = null;   // the visitor's own turn: shown, asked for, and still coasting
  let hoverPart = null, selPart = null, activePiece = null, shownPart = null, canPick = false, hoverDirty = false;
  const pointer = new THREE.Vector2(), ray = new THREE.Raycaster(), v3 = new THREE.Vector3();
  const eul = new THREE.Euler(), qInv = new THREE.Quaternion(), tv3 = new THREE.Vector3();
  let uiKey = '', listFor = -1, listH = 0;          // listH: height of the list of parts, once it has been on screen

  const request = () => { if (!raf && live && visible && !document.hidden) raf = requestAnimationFrame(frame); };
  onAssets(request);                                 // draw again when a photo texture has arrived

  // Put every piece where it belongs for "how open" E (0 shut, 1 open): each layer lifts straight up in the shoe's own
  // directions, the top one first. A part that is pointed at slides a little out toward the visitor.
  function setExplode(s, E, yaw, pitch) {
    const span = 1 - MAX_DELAY * WAVE;
    if (s.ring) {       // ring: a piece's place is fixed on the screen; turning the shoe turns the piece about its own middle
      qInv.setFromEuler(eul.set(pitch, yaw, 0, 'XYZ')).invert();        // from the screen back into the shoe's own directions
      const H = s.H;
      for (const p of s.parts) for (const pc of p.pieces) {
        const h = pc.host, e = ease(clamp((E - h.d * WAVE) / span, 0, 1)), sl = h.slot;
        const a = SWIRL * (1 - e), c = Math.cos(a), sn = Math.sin(a);
        let x = (sl.x * c - sl.y * sn) * e, y = (sl.x * sn + sl.y * c) * e, z = 0;
        const pull = p.pull * e, riding = h !== pc;
        if (pull > 0 && !riding) { const l = Math.hypot(sl.x, sl.y); if (l > .01) { x += sl.x / l * .16 * pull; y += sl.y / l * .16 * pull; } z += .34 * pull; }   // pointed at: a little further out and toward the visitor
        tv3.set(x, y, z).applyQuaternion(qInv);
        const bell = Math.sin(Math.PI * e), k = riding ? pull * .22 : 0;   // lifts off the shoe first, then flies; a riding part (laces) stays on the part it sits on
        pc.obj.position.set(
          pc.home.x + (H.x - h.home.x) * e + tv3.x + h.pop.x * bell + pc.out.x * k,
          pc.home.y + (H.y - h.home.y) * e + tv3.y + h.pop.y * bell + pc.out.y * k,
          pc.home.z + (H.z - h.home.z) * e + tv3.z + h.pop.z * bell + pc.out.z * k);
      }
      s.shadow.material.opacity = .5 * (1 - smooth(clamp(E * 3.2, 0, 1)));
      return;
    }
    s.shadow.material.opacity = .5;
    for (const L of s.layers) {
      const e = L.e = ease(clamp((E - L.d * WAVE) / span, 0, 1)), dy = L.lift * e;
      for (const p of L.parts) { const out = p.pull * .22 * e; for (const pc of p.pieces) pc.obj.position.set(pc.home.x, pc.home.y + dy, pc.home.z + out); }
    }
  }

  // the part of the stage that is free for the shoe. k = how open (eased). Closed, it is the place the page keeps for the hero
  // photo (.stage-media: beside the words on a wide screen, above them on a phone). Open, it is all of the stage but the
  // bar at the top and the list of parts at the bottom.
  const rest = { x: 0, y: 0, w: 1, h: 1 };
  let row = false;                                   // true: words beside the shoe (run.css sets --row); false: words under it
  function readLayout() {
    row = getComputedStyle(stage).getPropertyValue('--row').trim() === '1';
    const a = stage.getBoundingClientRect(), b = el.media.getBoundingClientRect();
    if (b.width > 40 && b.height > 40) { rest.x = b.left - a.left; rest.y = b.top - a.top; rest.w = b.width; rest.h = b.height; }
    else { rest.x = 6; rest.y = 104; rest.w = Math.max(120, size.w - 12); rest.h = Math.max(140, size.h * .4); }
  }
  function freeRect(k) {
    const W = size.w, H = size.h, low = mode === 'steps' ? 70 : 14;
    const top = row ? 62 : 104, side = row ? 22 : 4, bottom = low + (row ? Math.max(46, listH) + 12 : 54);
    const tagW = 0;                                  // the stack's labels are off while the ring is used everywhere
    const x0 = lerp(rest.x, side, k) + (rtl ? tagW : 0), x1 = lerp(rest.x + rest.w, W - side, k) - (rtl ? 0 : tagW), y0 = lerp(rest.y, top, k), y1 = lerp(rest.y + rest.h, H - bottom, k);
    return { x: x0, y: y0, w: Math.max(120, x1 - x0), h: Math.max(140, y1 - y0) };
  }
  // the camera backs off until the shoe (or the ring of parts) just fills the free part of the stage
  function frameCamera(s, k, pitch) {
    const fr = freeRect(k), W = size.w, H = size.h, tv = Math.tan(camera.fov * Math.PI / 360), c = s.shut, o = k > 0 ? s.openAt(pitch) : s.open;
    const hwc = c.r + .06, hhc = ((c.y1 - c.y0) / 2) * Math.cos(pitch) + hwc * Math.abs(Math.sin(pitch)) * .6 + .08;
    const hw = lerp(hwc, o.hw, k), hh = lerp(hhc, o.hh, k), cx = o.cx * k, cy = o.cy * k;
    const d = Math.max(hh * H / (fr.h * tv), hw * H / (fr.w * tv)) * lerp(1, 1.015, k) + c.r * lerp(.07, .1, k);
    camera.position.set(0, 0, d);
    const wpp = 2 * d * tv / H;                       // world units per pixel at the shoe
    const ox = fr.x + fr.w / 2 - cx / wpp, oy = fr.y + fr.h / 2 + cy / wpp;   // where the middle of the shoe comes on the screen
    camera.setViewOffset(W, H, W / 2 - ox, H / 2 - oy, W, H);
    return Math.max(ox, W - ox) * wpp + 2.1;          // how far a shoe must slide to be off the stage
  }

  let yawNow = 0, pitchNow = 0;
  function apply() {
    const st = locate(shown), s = ensure(st.i); cur = s;
    const dT = st.phase === 'desc' ? ease(clamp(st.desc / .5, 0, 1)) : 0, k = ease(clamp(st.E / (1 - MAX_DELAY * WAVE), 0, 1));   // the camera makes room as fast as the first part leaves
    // open, the shoe may be tilted less far than shut, so the layers stay readable
    const ringy = s.ring, base = .2 + (ringy ? .1 : .04) * st.E + .06 * dT, lo = lerp(-.5, -.2, k), hi = lerp(1.25, OPEN_PITCH, k);
    upT = clamp(base + upT, lo, hi) - base;
    const pitch = pitchNow = clamp(base + up, lo, hi), yaw = yawNow = -.55 + (ringy ? -.28 : .15) * st.E - .43 * dT + uy; up = pitch - base;
    const slide = frameCamera(s, k, pitch) * (rtl ? -1 : 1);     // in Arabic the next shoe comes in from the left
    const eT = smooth(clamp(st.enter, 0, 1));
    shoes.forEach((o, n) => {
      if (!o.built) return;
      const on = n === st.i || (n === st.i - 1 && st.enter < 1);
      o.rig.visible = on; if (!on) return;
      if (n === st.i) { o.rig.position.x = (1 - eT) * slide; o.rig.rotation.x = pitch; o.turn.rotation.y = yaw; setExplode(o, st.E, yaw, pitch); }
      else { o.rig.position.x = -eT * slide; o.rig.rotation.x = .26; o.turn.rotation.y = -.98; setExplode(o, 0, -.98, .26); }
    });
    canPick = st.E > .9;
    stage.classList.toggle('is-wide', st.E > .1);
    stage.classList.toggle('is-swap', st.phase === 'enter' && st.enter > .03 && st.enter < .88);   // one shoe leaves past the words, the next comes in: the words wait
    if (!canPick && (hoverPart || selPart)) { hoverPart = selPart = null; }
    return st;
  }

  // ---- drawing loop: runs only while something is changing
  function frame(now) {
    raf = 0;
    let dt = (now - lastT) / 1000; lastT = now; const fresh = !(dt > 0 && dt < .1); if (fresh) dt = 1 / 60;
    if (inertia) { target = clamp(target + inertia * dt, gLo, gHi); inertia *= Math.exp(-dt * 3.4); if (Math.abs(inertia) < 30 || target <= gLo || target >= gHi) inertia = 0; }
    // the shoe follows the scroll like a weight on a soft spring: it never jerks, and it never swings past
    if (instant) { shown = target; vel = 0; }
    else {
      const w = 8, x = shown - target, ex = Math.exp(-w * dt), t = (vel + w * x) * dt;
      shown = target + (x + t) * ex; vel = (vel - w * t) * ex;
      if (Math.abs(target - shown) < .25 && Math.abs(vel) < 3) { shown = target; vel = 0; }
    }
    // the visitor's turn: it coasts on after the hand lets go, and what is drawn glides after what was asked for
    if (spinV && !grab && !(tg && tg.mode === 'turn')) { uyT += spinV * dt; spinV *= Math.exp(-dt * 3); if (Math.abs(spinV) < .04) spinV = 0; }
    if (instant) { uy = uyT; up = upT; spinV = 0; }
    else { const g = 1 - Math.exp(-dt * 20); uy += (uyT - uy) * g; up += (upT - up) * g; if (Math.abs(uyT - uy) < 4e-4) uy = uyT; if (Math.abs(upT - up) < 4e-4) up = upT; }

    let moving = shown !== target || inertia !== 0 || spinV !== 0 || uy !== uyT || up !== upT;
    if (cur) {
      const active = hoverPart || selPart;
      for (const p of cur.parts) {
        const goal = p === active ? 1 : 0;
        if (p.pull !== goal) {
          p.pull = instant || Math.abs(goal - p.pull) < .004 ? goal : p.pull + (goal - p.pull) * (1 - Math.exp(-dt * 11));
          for (const m of p.mats) m.emissiveIntensity = p.pull * .22;
          moving = true;
        }
      }
    }
    const st = apply();
    if (up !== upT) moving = true;
    renderer.render(scene, camera);
    drawTags(st);

    if (hoverDirty) { hoverDirty = false; if (canPick && !grab) { const hit = pickAt(pointer); if ((hit ? hit.part : null) !== hoverPart) { hoverPart = hit ? hit.part : null; activePiece = hit ? hit.piece : null; moving = true; } stage.classList.toggle('on-part', !!hit); } else stage.classList.remove('on-part'); }
    updateCard(); updateUi(st);
    if (moving) request();

    // still slow (under ~48 frames a second while it moves)? draw a little less sharp, step by step, down to 1 x
    if (!fresh && moving) { slow = dt > .021 ? slow + 1 : Math.max(0, slow - 1); if (slow > 24 && dpr > 1) { dpr = dprLimit = Math.max(1, dpr - .25); slow = 0; renderer.setPixelRatio(dpr); renderer.setSize(size.w, size.h, false); } }
  }

  // ---- parts: pointing, tapping, the card and its line
  function pickAt(ndc) {
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(cur.pick, false)[0]; if (!hit) return null;
    const part = hit.object.userData.part; if (!part) return null;
    return { part, piece: part.pieces.find(pc => pc.obj === hit.object.parent) || part.pieces[0] };
  }
  const ndcOf = (x, y) => { const r = canvas.getBoundingClientRect(); return pointer.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); };
  function updateCard() {
    const part = canPick ? (hoverPart || selPart) : null;
    if (part !== shownPart) {
      shownPart = part;
      el.card.hidden = !part; lead.classList.toggle('is-on', !!part);
      if (part) { el.cardName.textContent = PARTS[part.id].name; el.cardText.textContent = partDetails(part.id, cur.def.id); }
      for (const b of el.list.children) b.firstChild.setAttribute('aria-pressed', String(!!selPart && b.firstChild.dataset.part === selPart.id));
    }
    if (!part) return;
    const pc = (activePiece && part.pieces.includes(activePiece)) ? activePiece : part.pieces[0];
    pc.obj.getWorldPosition(v3).project(camera);
    const ax = (v3.x * .5 + .5) * size.w, ay = (-v3.y * .5 + .5) * size.h;
    let x2, y2;
    if (row) {
      const cw = 230, ch = el.card.offsetHeight || 84, right = ax + 54 + cw < size.w - 16;
      const x = right ? ax + 54 : ax - 54 - cw, y = clamp(ay - ch - 18, 64, size.h - ch - 20);
      el.card.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
      x2 = right ? x : x + cw; y2 = y + ch / 2;
    } else {
      el.card.style.transform = '';
      x2 = clamp(ax, 40, size.w - 40); y2 = el.card.offsetTop;
    }
    leadLine.setAttribute('x1', ax.toFixed(1)); leadLine.setAttribute('y1', ay.toFixed(1)); leadLine.setAttribute('x2', x2.toFixed(1)); leadLine.setAttribute('y2', y2.toFixed(1));
    leadDot.setAttribute('cx', ax.toFixed(1)); leadDot.setAttribute('cy', ay.toFixed(1));
  }
  // ---- labels beside the open stack: a saffron dot on each layer, a thin line, and its name in a column next to the stack
  // (left of it in Arabic). They fade in as the shoe opens and step back while a part's card is open (stage the focus).
  const tagSvg = document.createElementNS(NS, 'svg'); tagSvg.setAttribute('class', 's3d-tags'); tagSvg.setAttribute('aria-hidden', 'true');
  const tagBox = document.createElement('div'); tagBox.className = 's3d-tagbox'; tagBox.setAttribute('aria-hidden', 'true');
  stage.insertBefore(tagSvg, lead); stage.insertBefore(tagBox, lead);
  let tagsOf = null;
  function drawTags(st) {
    const s = cur && cur.layers && !cur.ring ? cur : null, show = s ? smooth(clamp((st.E - .55) / .4, 0, 1)) * (shownPart ? .25 : 1) : 0;
    tagSvg.style.opacity = tagBox.style.opacity = show.toFixed(3);
    if (!s || show <= 0) return;
    if (s !== tagsOf) {      // put this shoe's labels up and measure them once (again after a resize)
      tagsOf = s; tagSvg.textContent = ''; tagBox.textContent = '';
      for (const L of s.layers) { tagSvg.append(L.line, L.dot); tagBox.append(L.el); }
      for (const L of s.layers) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight || 16; }
    }
    // the column starts just past the shoe's own edge on the screen (its left edge in Arabic)
    let edge = rtl ? 1e9 : -1e9;
    for (const L of s.layers) for (let c = 0; c < 8; c++) {
      const b = L.box; v3.set(c & 1 ? b.max.x : b.min.x, (c & 2 ? b.max.y : b.min.y) + L.lift * L.e, c & 4 ? b.max.z : b.min.z);
      const x = (s.built.group.localToWorld(v3).project(camera).x * .5 + .5) * size.w; edge = rtl ? Math.min(edge, x) : Math.max(edge, x);
    }
    const gap = row ? 36 : 12, colX = rtl ? Math.max(edge - gap, 8) : Math.min(edge + gap, size.w - 8);
    const pts = s.layers.map(L => { v3.copy(L.anchor); v3.y += L.lift * L.e; s.built.group.localToWorld(v3).project(camera); return { L, x: (v3.x * .5 + .5) * size.w, y: (-v3.y * .5 + .5) * size.h }; });
    let last = 1e9;          // from the bottom of the screen up: a label never sits on the one under it
    for (const p of pts.slice().sort((a, b) => b.y - a.y)) { p.ly = Math.min(p.y, last - (p.L.h + 6)); last = p.ly; }
    for (const p of pts) {
      const { L } = p, x = p.x.toFixed(1), y = p.y.toFixed(1);
      L.dot.setAttribute('cx', x); L.dot.setAttribute('cy', y);
      L.line.setAttribute('x1', x); L.line.setAttribute('y1', y); L.line.setAttribute('x2', (colX + (rtl ? 6 : -6)).toFixed(1)); L.line.setAttribute('y2', p.ly.toFixed(1));
      L.el.style.transform = `translate(${Math.round(rtl ? Math.max(4, colX - L.w) : Math.min(colX, size.w - L.w - 4))}px,${Math.round(p.ly - L.h / 2)}px)`;
    }
  }
  function buildList(i) {
    listFor = i; el.list.textContent = '';
    const s = shoes[i], sorted = s.parts.slice().sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));     // the order of content/shoe-parts.json
    for (const p of sorted) {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.textContent = PARTS[p.id].name; b.dataset.part = p.id; b.setAttribute('aria-pressed', 'false');
      const on = () => { if (canPick) { hoverPart = p; activePiece = null; request(); } }, off = () => { if (hoverPart === p) { hoverPart = null; request(); } };
      if (!coarse) { b.addEventListener('pointerenter', on); b.addEventListener('pointerleave', off); }
      b.addEventListener('focus', on); b.addEventListener('blur', off);
      b.addEventListener('click', () => { if (!canPick) return; selPart = selPart === p ? null : p; activePiece = null; if (coarse) hoverPart = null; shownPart = undefined; request(); });
      li.append(b); el.list.append(li);
    }
    sizeList();
  }
  // how tall the list of parts is (it wraps into rows on a wide screen): the ring of parts keeps clear of it
  function sizeList() {
    if (listFor < 0) return;
    const was = el.parts.hidden; el.parts.hidden = false; const h = el.parts.offsetHeight; el.parts.hidden = was;
    if (h && Math.abs(h - listH) > 1) { listH = h; shoes.forEach(s => { if (s.built) measure(s); }); request(); }
  }

  // ---- words on the stage. The words, price tag and buttons of each shoe are the page's own (.stage-text); here only the one
  // that belongs to the shoe on the stage is shown. The model buttons double as the progress line: one piece per shoe.
  const bars = el.tabs.map(b => { const i = document.createElement('i'); i.setAttribute('aria-hidden', 'true'); b.append(i); return i; });
  const touchOr = (a, b) => (coarse && TX[a + '_touch']) || TX[a] || b || '';
  const hints = mode === 'steps'
    ? { start: touchOr('st_start'), open: touchOr('st_open'), closing: '', more: TX.st_more, end: TX.st_end }
    : { start: touchOr('start'), open: touchOr('open'), closing: touchOr('closing'), more: touchOr('more'), end: touchOr('end') };
  function updateUi(st) {
    T.forEach((t, i) => { bars[i].style.transform = `scaleX(${clamp((shown - t.a0) / (t.a6 - t.a0), 0, 1).toFixed(4)})`; });
    // while the next shoe slides in, the words change when it is half way: until then the stage still shows the shoe that leaves
    const ph = uiPhase(st), last = st.i === SHOES.length - 1, said = st.phase === 'enter' && st.enter < .5 ? st.i - 1 : st.i;
    const k = `${st.i}|${said}|${ph}|${skipped}|${stepIndex}|${shown >= total}`;
    if (k === uiKey) return; uiKey = k;
    if (listFor !== st.i) buildList(st.i);
    el.texts.forEach((x, i) => { x.hidden = i !== said; });
    el.tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === said)));
    el.parts.hidden = ph !== 'open';
    if (ph === 'open') sizeList();
    el.hint.textContent = said !== st.i ? hints.more : ph === 'start' ? hints.start : ph === 'open' ? hints.open : ph === 'closing' ? hints.closing : last ? hints.end : hints.more;
    el.hint.hidden = !el.hint.textContent || (skipped && ph === 'desc');
    if (mode === 'steps') {
      el.skip.hidden = true; el.steps.hidden = false;
      el.stepLabel.textContent = TX.step.replace('{n}', stepIndex + 1).replace('{t}', stops.length);
      el.back.disabled = stepIndex === 0; el.next.disabled = stepIndex === stops.length - 1;
    } else {
      el.skip.textContent = skipped ? TX.replay : TX.skip;
      el.skip.hidden = !skipped && shown >= total;
    }
  }

  // ---- scroll mode: when does the stage take the scroll?
  // The page stops where the whole stage is on the screen, under the site's sticky header: on the home page that is the very top.
  const headH = () => (head ? head.offsetHeight : 0);
  const lockY = () => { const r = stage.getBoundingClientRect(), top = r.top + scrollY; return Math.round(clamp(top + r.height - innerHeight, 0, Math.max(0, top - headH()))); };
  const atLock = () => Math.abs(scrollY - lockY()) <= 2;
  const away = () => html.classList.contains('opening') || document.body.classList.contains('menu-open');   // the opening is playing, or the menu is open
  const captures = dir => mode === 'scroll' && live && !skipped && !away() && atLock() && (dir > 0 ? target < total : target > 0);
  const feed = d => { target = clamp(target + d, 0, total); request(); };
  // One swipe or one spin of the wheel never runs past a resting point (shoe fully open, or its description):
  // it stops there, and the next swipe carries on. So the open shoe can always be reached and turned.
  const gates = stops.filter((_, k) => k % 3 !== 0).map(o => o.p);
  let gLo = 0, gHi = total, gT = 0;
  const openGesture = () => { gLo = 0; gHi = total; for (const g of gates) { if (g < target - 1) gLo = g; } for (let k = gates.length - 1; k >= 0; k--) if (gates[k] > target + 1) gHi = gates[k]; };
  // ...but if the visitor keeps scrolling, the resting point holds only half a second, then the next part plays (it never feels stuck)
  let gateAt = 0;
  const feedG = (d, timed) => {
    const n = performance.now(); if (timed && n - gT > 240) openGesture(); gT = n;
    const want = target + d, lo = Math.max(0, gLo), hi = Math.min(total, gHi);
    if ((want > hi && hi < total) || (want < lo && lo > 0)) { if (!gateAt) gateAt = n; else if (n - gateAt > 500) { gateAt = 0; target = want > hi ? hi + 2 : lo - 2; openGesture(); } }
    else gateAt = 0;
    target = clamp(want, gLo, gHi); request();
  };
  let lastY = scrollY, holdUntil = 0;
  function snap(y) {      // stop the page exactly on the stage, and stop any fling that is still running
    window.scrollTo(0, y); lastY = y;
    // touch only: a finger fling keeps going after the finger lifts, so hold the page for a moment. Not with a mouse: there the
    // hold fought the browser's smooth scrolling (the page was pulled back every frame), and hiding the scrollbar made the
    // whole page 15 px wider for a moment (everything shifted and the shoe was wiped by the resize).
    if (coarse) { holdUntil = performance.now() + 260; html.classList.add('s3d-hold'); setTimeout(() => html.classList.remove('s3d-hold'), 140); }
  }
  // A wheel step that would carry the page past the stage glides it exactly onto the stage instead (no overshoot, no pull back).
  let glideRaf = 0;
  function glideTo(L) {
    const from = scrollY, t0 = performance.now(), dur = reduced ? 0 : 240;
    cancelAnimationFrame(glideRaf);
    const stepG = now => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - Math.pow(1 - k, 3);
      const y = L > from ? Math.max(Math.ceil(from), Math.round(from + (L - from) * e)) : Math.min(Math.floor(from), Math.round(from + (L - from) * e));   // never a pixel backwards
      window.scrollTo(0, y); lastY = y;
      if (k < 1) glideRaf = requestAnimationFrame(stepG); else glideRaf = 0;
    };
    glideRaf = requestAnimationFrame(stepG);
  }
  if (mode === 'scroll') {
    window.addEventListener('scroll', () => {
      if (!wheelOn && !glideRaf) { lastY = scrollY; return; }   // far from the stage (see wheelNear below): no measuring while the page scrolls
      const y = scrollY, L = lockY();
      if (!skipped) {
        if (performance.now() < holdUntil) { if (Math.abs(y - L) > 1) window.scrollTo(0, L); lastY = L; return; }
        if ((lastY < L && y >= L && target < total) || (lastY > L && y <= L && target > 0)) { snap(L); return; }
      }
      lastY = y;
    }, { passive: true });
    const onWheel = e => {
      if (e.ctrlKey) return;
      let d = e.deltaY; if (e.deltaMode === 1) d *= 32; else if (e.deltaMode === 2) d *= innerHeight;
      // The stage is close (within about half a screen) and the visitor scrolls towards it: the page glides onto it and the same
      // scroll already starts opening the shoe, so nobody has to stop the page exactly in place first.
      if (live && !skipped && !away() && Math.abs(e.deltaX) <= Math.abs(d)) {
        const L = lockY(), y = scrollY, near = innerHeight * .5;
        const toward = (d > 0 && y < L - 2 && L - y < near && target < total) || (d < 0 && y > L + 2 && y - L < near && target > 0);
        if (toward || (glideRaf && (d > 0 ? target < total : target > 0))) { e.preventDefault(); if (!glideRaf) glideTo(L); inertia = 0; feedG(clamp(d, -260, 260), true); return; }
      }
      if (Math.abs(e.deltaX) > Math.abs(d) * 1.3) {                  // two fingers sideways on a trackpad turn the shoe
        if (live && !skipped && !away() && atLock()) { e.preventDefault(); spinV = 0; uyT += clamp(e.deltaX, -120, 120) * .004; request(); }
        return;
      }
      if (!d || !captures(d > 0 ? 1 : -1)) return;
      e.preventDefault(); inertia = 0; feedG(clamp(d, -260, 260), true);
    };
    // Listen to the wheel only while the stage is near the screen. A wheel listener that can stop scrolling makes the browser wait
    // for this page's code before every scroll step; anywhere else on the page that wait is not needed, so the page scrolls freely.
    let wheelOn = false;
    const wheelNear = on => { if (on === wheelOn) return; wheelOn = on; if (on) window.addEventListener('wheel', onWheel, { passive: false }); else window.removeEventListener('wheel', onWheel); };
    if ('IntersectionObserver' in window) new IntersectionObserver(es => wheelNear(es[0].isIntersecting), { rootMargin: '60% 0px 60% 0px' }).observe(stage);
    else wheelNear(true);
    window.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target, tag = t && t.tagName; if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag || '')) return;
      if (e.key === 'Escape') { if (live && !skipped && !away() && atLock() && target > 0 && target < total) skip(); return; }
      const d = { ArrowDown: 110, ArrowUp: -110, PageDown: 460, PageUp: -460, End: total, Home: -total, ' ': tag === 'BUTTON' ? 0 : e.shiftKey ? -460 : 460 }[e.key];
      if (!d || !captures(d > 0 ? 1 : -1)) return;
      e.preventDefault(); inertia = 0; feed(d);
    });
  }
  // left and right arrow keys turn the shoe
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || !live || !visible || skipped || away() || (mode === 'scroll' && !atLock())) return;
    e.preventDefault(); spinV = 0; uyT += e.key === 'ArrowLeft' ? -.4 : .4; request();
  });
  function skip() {
    skipped = true; target = shown = total; inertia = 0; vel = 0; hoverPart = selPart = null; request();
    if (el.after) window.scrollTo({ top: Math.max(0, el.after.getBoundingClientRect().top + scrollY - headH()), behavior: reduced ? 'auto' : 'smooth' });
  }
  function replay() {
    skipped = false; inertia = 0; vel = 0; hoverPart = selPart = null; uy = up = uyT = upT = spinV = 0;
    if (mode === 'steps') { stepIndex = 0; target = shown = stops[0].p; } else target = shown = 0;
    window.scrollTo(0, lockY()); lastY = scrollY; uiKey = ''; request();
  }
  el.skip.addEventListener('click', () => (skipped ? replay() : skip()));
  // the model buttons (SGR 34, SRF 666): run.js shows that shoe's words; here the stage goes to that shoe, closed
  function jump(i) {
    skipped = false; inertia = 0; vel = 0; hoverPart = selPart = null; uy = up = uyT = upT = spinV = 0;
    if (mode === 'steps') { stepIndex = i * 3; target = shown = stops[stepIndex].p; }
    else { target = shown = i ? (T[i].a1 + T[i].a2) / 2 : 0; if (!atLock()) { window.scrollTo(0, lockY()); lastY = scrollY; } }
    if (!instant && canvas.animate) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
    uiKey = ''; request();
  }
  el.tabs.forEach((b, i) => b.addEventListener('click', () => { if (live) jump(i); }));
  const goStep = k => { stepIndex = clamp(k, 0, stops.length - 1); target = shown = stops[stepIndex].p; vel = 0; hoverPart = selPart = null; request(); };
  el.back.addEventListener('click', () => goStep(stepIndex - 1));
  el.next.addEventListener('click', () => goStep(stepIndex + 1));

  // ---- mouse: drag to turn (any time, all the way round), point to see a part, click to keep it out
  let grab = null;
  const turnBy = (g, dx, dy, kx, ky) => {           // turn, and remember how fast, so the shoe can coast on
    uyT += dx * kx; upT += dy * ky;
    const n = performance.now(), el = Math.max(4, n - g.tl); g.v = lerp(g.v, dx * kx / el * 1000, .45); g.tl = n; request();
  };
  canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.button !== 0) return; grab = { x: e.clientX, y: e.clientY, moved: 0, v: 0, tl: performance.now() }; spinV = 0; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ } });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    if (grab) {
      const dx = e.clientX - grab.x, dy = e.clientY - grab.y; grab.x = e.clientX; grab.y = e.clientY; grab.moved += Math.abs(dx) + Math.abs(dy);
      if (grab.moved > 4) { turnBy(grab, dx, dy, .0075, .006); stage.classList.add('is-turning'); if (hoverPart) hoverPart = null; }
    } else { ndcOf(e.clientX, e.clientY); hoverDirty = true; request(); }
  });
  const endGrab = e => {
    if (e.pointerType === 'touch' || !grab) return;
    const g = grab, click = g.moved <= 4; grab = null; stage.classList.remove('is-turning');
    if (click && canPick && e.type === 'pointerup') { const hit = pickAt(ndcOf(e.clientX, e.clientY)); selPart = hit && hit.part !== selPart ? hit.part : null; activePiece = hit ? hit.piece : null; shownPart = undefined; }
    else if (!click && !instant && performance.now() - g.tl < 90) spinV = clamp(g.v, -9, 9);
    hoverDirty = true; request();
  };
  canvas.addEventListener('pointerup', endGrab); canvas.addEventListener('pointercancel', endGrab);
  canvas.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && hoverPart) { hoverPart = null; stage.classList.remove('on-part'); request(); } });

  // ---- finger: up and down drives the shoe, sideways turns it, a tap picks a part
  let tg = null;
  stage.addEventListener('touchstart', e => {
    if (!live || e.touches.length !== 1 || e.target.closest('a, button, .s3d-parts')) { tg = null; return; }
    const t = e.touches[0]; tg = { x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, t0: performance.now(), tl: performance.now(), v: 0, mode: null }; inertia = 0; spinV = 0;
  }, { passive: true });
  stage.addEventListener('touchmove', e => {
    if (!tg) return;
    const t = e.touches[0], dx = t.clientX - tg.x, dy = t.clientY - tg.y, now = performance.now();
    if (!tg.mode) {
      const ax = Math.abs(t.clientX - tg.x0), ay = Math.abs(t.clientY - tg.y0); if (ax < 2 && ay < 2) return;
      if (ax > ay) { tg.mode = 'turn'; tg.v = 0; }
      else { tg.mode = captures(t.clientY < tg.y0 ? 1 : -1) ? 'seq' : 'page'; if (tg.mode === 'seq') openGesture(); }
    }
    if (tg.mode === 'turn') { e.preventDefault(); turnBy(tg, dx, dy * .5, .009, .007); }
    else if (tg.mode === 'seq') {
      e.preventDefault(); const d = -dy * 1.5; feedG(d, false);
      const el2 = Math.max(1, now - tg.tl); tg.v = lerp(tg.v, d / el2 * 1000, .5); tg.tl = now;
    }
    tg.x = t.clientX; tg.y = t.clientY;
  }, { passive: false });
  const touchEnd = e => {
    if (!tg) return; const g = tg, now = performance.now(); tg = null;
    if (!g.mode && e.type === 'touchend' && now - g.t0 < 450) {
      if (canPick) { const hit = pickAt(ndcOf(g.x0, g.y0)); selPart = hit && hit.part !== selPart ? hit.part : null; hoverPart = null; activePiece = hit ? hit.piece : null; shownPart = undefined; request(); }
    } else if (g.mode === 'seq' && !instant && now - g.tl < 80) { inertia = clamp(g.v, -2600, 2600); request(); }
    else if (g.mode === 'turn' && !instant && now - g.tl < 90) { spinV = clamp(g.v, -9, 9); request(); }
  };
  stage.addEventListener('touchend', touchEnd); stage.addEventListener('touchcancel', touchEnd);

  // ---- size, pausing, start
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    size.w = w; size.h = h;
    // at most 1.5 x sharp: at 2 x a laptop's built-in graphics took ~30 ms a frame (the shoe stuttered); 1.5 x looks the same
    const cap = !fast ? 1 : 1.5; dpr = Math.min(window.devicePixelRatio || 1, cap, dprLimit);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    readLayout();
    listH = 0; sizeList(); tagsOf = null;
    shoes.forEach(s => { if (s.built) measure(s); });
    uiKey = ''; request();
  }
  const ro = new ResizeObserver(resize); ro.observe(stage); ro.observe(el.media);     // the photo's place moves when the words wrap differently
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) request(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }, { threshold: 0 }).observe(stage);
  document.addEventListener('visibilitychange', request);
  // html.s3d-front while the stage fills the screen: the site's "Which shoe?" pop-up waits (it would cover the shoe and its buttons)
  // far from the stage: nothing to measure
  const front = () => { if (!visible && !html.classList.contains('s3d-front')) return; const r = stage.getBoundingClientRect(); html.classList.toggle('s3d-front', live && r.top < innerHeight * .45 && r.bottom > innerHeight * .55); };
  window.addEventListener('scroll', front, { passive: true });
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', request);

  // Warm-up, in a quiet moment long before the visitor reaches the stage: prepare every shoe's shaders (in the background where
  // the browser can) and send its pictures to the graphics card with one draw. Without this, that work lands on the first frame
  // the stage is on screen and the page freezes mid-scroll. compile() skips hidden objects, so the shoes are shown for the call.
  function warm(i) {
    const o = shoes[i]; if (!o || !o.built) return;
    const was = shoes.map(s => s.rig.visible), only = () => shoes.forEach((s, k) => { s.rig.visible = k === i; }), back = () => shoes.forEach((s, k) => { s.rig.visible = was[k]; });
    const draw = () => { if (visible) return request(); only(); renderer.render(scene, camera); back(); request(); };   // on screen already: the normal frame does it
    only();
    const job = renderer.compileAsync ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), Promise.resolve());
    back();
    job.then(() => (window.requestIdleCallback || (f => setTimeout(f, 50)))(draw, { timeout: 1500 }), draw);
  }
  // ---- start. The photo stays until the first shoe is built and its pictures have arrived; then the canvas takes its place.
  function start() {
    if (mode === 'steps') { target = shown = stops[0].p; }
    else if (scrollY > lockY() + 2) { target = shown = total; }
    resize(); ensure(0); measure(shoes[0]);
    let waiting = true;
    const goLive = () => {
      if (!waiting) return; waiting = false; THREE.DefaultLoadingManager.onLoad = () => {};
      live = true; stage.classList.add('is-3d'); lastY = scrollY; resize(); front(); uiKey = ''; request();
      // build the second shoe in a quiet moment, before the visitor reaches it
      const later = window.requestIdleCallback || (f => setTimeout(f, 600));
      // one small job per quiet moment (build a shoe, then warm each shoe), so no single job is long enough to stall the page
      const jobs = []; for (let i = 1; i < shoes.length; i++) jobs.push(() => ensure(i));
      shoes.forEach((_, i) => jobs.push(() => warm(i)));
      const next = () => { const j = jobs.shift(); if (!j) return; j(); later(next, { timeout: 2500 }); };
      later(next, { timeout: 2500 });
    };
    THREE.DefaultLoadingManager.onLoad = goLive; setTimeout(goLive, 3000);
  }
  // the stage sits below "What we sell": build the shoe once the visitor scrolls within about one screen of it (its files are
  // already downloading from the page's head), so it is ready when they arrive. The skeleton holds its place till then.
  // If it is not on 5 s after the build began, html.s3d-late brings the photo back.
  window.runS3dReady = true;
  // Also built in the first quiet moment after the page has loaded (the visitor is reading "What we sell"), whichever comes first.
  let begun = false;
  const begin = () => { if (begun) return; begun = true; start(); setTimeout(() => { if (!live) html.classList.add('s3d-late'); }, 5000); };
  if (!('IntersectionObserver' in window)) begin();
  else { const near = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { near.disconnect(); begin(); } }, { rootMargin: '100% 0px 100% 0px' }); near.observe(stage); }
  const quiet = () => (window.requestIdleCallback || (f => setTimeout(f, 300)))(begin, { timeout: 2500 });
  if (document.readyState === 'complete') quiet(); else window.addEventListener('load', quiet, { once: true });

  // small handle for the rest of the site and for testing. busy: the visitor is in the middle of a shoe
  window.runShoes3d = { skip, replay, jump, seek: p => { target = clamp(p, 0, total); if (instant) shown = target; request(); }, get progress() { return shown; }, get live() { return live; },
    get busy() { return live && mode === 'scroll' && !skipped && target > 0 && target < total && atLock(); },
    turn: (yaw = 0, pitch = 0) => { uy = uyT = yaw; up = upT = pitch; spinV = 0; request(); }, total, mode, T, shoes };
}
