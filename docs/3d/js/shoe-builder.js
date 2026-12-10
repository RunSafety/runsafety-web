// RUN Safety: builds one high-ankle safety shoe out of separate parts. No model files: every part is
// generated here from a few curves (the "last", the foot-shaped form a real shoe is built on).
//
// Units: 1 = 10 cm. x runs heel (0) to toe (2.9), y is up, z is across the foot (+z = outer side, with the badge).
// How a real safety boot is layered, inside to outside, and how this file follows it:
//   lining -> stiffeners (steel toe cap in front, heel counter behind) -> leather upper (vamp, two quarters,
//   collar padding, tongue) -> eyelets, laces, badge. Under the foot, top to bottom:
//   footbed -> insole board -> steel midplate -> PU sole (one piece, or soft midsole + hard outsole).
// All upper parts are patches cut out of the same surface, the way leather panels are cut from a pattern.

import * as THREE from 'three';

const HALF_PI = Math.PI / 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// smooth curve through [x, y] points (cubic Hermite)
function curve(pts) {
  const n = pts.length, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), m = new Array(n);
  for (let i = 0; i < n; i++) {
    if (i === 0) m[i] = (ys[1] - ys[0]) / (xs[1] - xs[0]);
    else if (i === n - 1) m[i] = (ys[n - 1] - ys[n - 2]) / (xs[n - 1] - xs[n - 2]);
    else m[i] = ((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) + (ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1])) / 2;
  }
  return x => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

function bisect(f, a, b) {
  let fa = f(a);
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2, fm = f(m); if ((fm > 0) === (fa > 0)) { a = m; fa = fm; } else b = m; }
  return (a + b) / 2;
}

// ---------------------------------------------------------------- geometry writer
class Geo {
  constructor() { this.p = []; this.n = []; this.i = []; }
  v(x, y, z, nx = 0, ny = 0, nz = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); return this.p.length / 3 - 1; }
  // quad a,b,c,d (in loop order), wound so that its face points along (rx,ry,rz)
  quad(a, b, c, d, rx, ry, rz) {
    const p = this.p;
    const ux = p[c * 3] - p[a * 3], uy = p[c * 3 + 1] - p[a * 3 + 1], uz = p[c * 3 + 2] - p[a * 3 + 2];
    const vx = p[d * 3] - p[b * 3], vy = p[d * 3 + 1] - p[b * 3 + 1], vz = p[d * 3 + 2] - p[b * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * rx + ny * ry + nz * rz < 0) this.i.push(a, d, c, a, c, b); else this.i.push(a, b, c, a, c, d);
  }
  quadN(a, b, c, d) {
    const n = this.n;
    this.quad(a, b, c, d, n[a * 3] + n[b * 3] + n[c * 3] + n[d * 3], n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1] + n[d * 3 + 1], n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2] + n[d * 3 + 2]);
  }
  // flat quad with its own four vertices; A..D are [x,y,z]
  flat(A, B, C, D, rx, ry, rz) {
    const ux = C[0] - A[0], uy = C[1] - A[1], uz = C[2] - A[2], vx = D[0] - B[0], vy = D[1] - B[1], vz = D[2] - B[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); if (l < 1e-10) return;
    nx /= l; ny /= l; nz /= l;
    const flip = nx * rx + ny * ry + nz * rz < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const a = this.v(A[0], A[1], A[2], nx, ny, nz), b = this.v(B[0], B[1], B[2], nx, ny, nz), c = this.v(C[0], C[1], C[2], nx, ny, nz), d = this.v(D[0], D[1], D[2], nx, ny, nz);
    if (flip) this.i.push(a, d, c, a, c, b); else this.i.push(a, b, c, a, c, d);
  }
  at(k) { return [this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]]; }
  // make a closed, consistently wound solid face outward
  faceOut(from = 0) {
    const p = this.p, ix = this.i; let vol = 0;
    for (let k = from; k < ix.length; k += 3) {
      const a = ix[k] * 3, b = ix[k + 1] * 3, c = ix[k + 2] * 3;
      vol += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
    }
    if (vol < 0) for (let k = from; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
  }
  build(computeNormals = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    if (!computeNormals) g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setIndex(this.i);
    if (computeNormals) g.computeVertexNormals();
    if (computeNormals && this.sym) {   // the two halves meet on the centre line: no crease there
      const P = g.attributes.position, N = g.attributes.normal;
      for (let k = 0; k < P.count; k++) if (Math.abs(P.getZ(k)) < 1e-6) { const x = N.getX(k), y = N.getY(k), l = Math.hypot(x, y); if (l > 1e-6) N.setXYZ(k, x / l, y / l, 0); }
    }
    return g;
  }
}

// join ready-made three.js geometries (each with a matrix) into one
function merge(items) {
  const pos = [], nor = [], uv = [], idx = []; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { geo, matrix } of items) {
    const base = pos.length / 3, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
    if (matrix) nm.getNormalMatrix(matrix);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (matrix) v.applyMatrix4(matrix); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i); if (matrix) v.applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
      uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < P.count; i++) idx.push(base + i);
    geo.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function basis(X, Y, Z, P) { return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(P); }

// ---------------------------------------------------------------- the last (foot form)
// Every number here was read off the studio photos of the SGR 34 (studio-photos/clean/SGR34-side.png and
// SGR34-sole.png), so the outline of the model is the outline of the real shoe.
// Sole outline seen from below: [share of the length from the heel, half width as a share of the length]
const OUT_LAT = [[0, 0], [.0003, .0093], [.001, .017], [.002, .024], [.004, .034], [.008, .048], [.014, .063], [.022, .078], [.032, .092], [.045, .106], [.06, .117], [.08, .127], [.1, .1332], [.13, .1418], [.16, .1467], [.2, .1509], [.25, .154], [.3, .154], [.35, .154], [.4, .1565], [.45, .162], [.5, .1718], [.55, .184], [.6, .1944], [.65, .1981], [.7, .1975], [.75, .1895], [.8, .1779], [.84, .1663], [.87, .1546], [.9, .1405], [.92, .1289], [.94, .1136], [.955, .0989], [.968, .0824], [.978, .0658], [.986, .0487], [.992, .0309], [.996, .0218], [.998, .0154], [.9993, .0091], [.9998, .0049], [1, 0]];
const OUT_MED = [[0, 0], [.0003, .0099], [.001, .018], [.002, .0255], [.004, .036], [.008, .052], [.014, .069], [.022, .086], [.032, .103], [.045, .12], [.06, .136], [.08, .152], [.1, .1614], [.13, .1675], [.16, .1693], [.2, .1681], [.25, .165], [.3, .1595], [.35, .1558], [.4, .1479], [.45, .1485], [.5, .1528], [.55, .165], [.6, .1803], [.65, .1908], [.7, .1969], [.75, .1987], [.8, .1975], [.84, .1926], [.87, .1871], [.9, .1797], [.92, .173], [.94, .1614], [.955, .1479], [.968, .1381], [.978, .1252], [.986, .1111], [.992, .09], [.996, .0655], [.998, .0463], [.9993, .0274], [.9998, .0147], [1, 0]];
const FLARE = .13, FULL = 3.16;     // the sole outline is 13 mm wider than the foot form each side; the whole shoe is 31.6 cm long
const TOE_P = 5;                    // how square the nose is seen from the side: 2 is a quarter circle, 8 a box. 5 lets the leather round over into the rim of the sole
const SHIFT = .045;                 // the foot form starts this far in front of x = 0 (x = 0 is the back of the leather heel in the photo)
const sx = pts => pts.map(([X, Y]) => [X - SHIFT, Y]);   // photo x  ->  station along the foot form
function makeLast(shape = {}) {
  const L = 2.9, xT = 2.055, xC = 1.035;         // length, throat (bottom of the lacing), front top of the collar
  const yC = shape.yC || 1.7, yT = .86;          // height of the opening edge at those two points
  const shaft = shape.shaftHeight || 1, toeH = shape.toeHeight || 1;
  const up = y => yT + (y - yT) * shaft;

  const oLat = curve(OUT_LAT), oMed = curve(OUT_MED);
  // half width of the outline at t along the length. The traced outline is square on the inner side of the toe and pointed on the
  // outer side, and the two meet in a corner on the centre line. Over the last 15 mm the difference between the sides fades out,
  // so the nose is one round end
  const outW = (side, t) => {
    const a = oLat(t), b = oMed(t), k = sstep(0, .0475, 1 - t);
    if (k >= 1) return side > 0 ? a : b;
    const h = (a + b) / 2, c = (b - a) / 2 * k; return side > 0 ? h - c : h + c;
  };
  // pull an outline in by d: the full d along the sides, less and less toward the blunt ends (the ends move in along x instead)
  const inset = (z, d) => { const u = Math.min(1, z / .33); return Math.max(0, z - d * (u + u * u - u * u * u)); };
  // half width of the foot form. grow > 0 widens the outline all round (sole), grow < 0 insets it (plates inside the shoe)
  // The same for an outline at t. Round the toe the outline turns across the shoe, and there an outline that lies d inside another
  // is hardly narrower at the same t (its end has moved back instead): only the part of d that points across the shoe comes off.
  // Without this the toe box would be a narrow prow inside a broad sole.
  const insetT = (side, t, d) => {
    const z = FULL * outW(side, t), a = inset(z, d), k = sstep(.45, .6, t);
    if (k <= 0) return a;
    const t0 = Math.max(0, t - 2e-3), t1 = Math.min(1, t + 2e-3), sl = (outW(side, t1) - outW(side, t0)) / (t1 - t0);
    return Math.max(0, lerp(a, z - d / Math.sqrt(1 + sl * sl), k));
  };
  const halfW = (side, x, grow = 0) => insetT(side, clamp((x + grow) / (L + 2 * grow), 0, 1), FLARE - grow);

  // heights
  const yBedP = curve(shape.bed || [[-.15, .44], [.4, .43], [.9, .4], [1.3, .33], [1.7, .25], [2.1, .21], [2.5, .215], [2.8, .25], [3.05, .31]]); // top of the sole, under the foot (photo x)
  const yBed = x => yBedP(x + SHIFT);
  const y0 = x => yBed(x) + .014;                                                                                           // bottom edge of the upper
  const slope = (yC - yT) / (xT - xC), lace = x => yC - (x - xC) * slope;
  const rimOpen = curve([...sx(shape.rim || [[0, 1.72], [.12, 1.73], [.3, 1.64], [.55, 1.5], [.75, 1.58], [.95, 1.69]]), [xC, yC], [1.3, lace(1.3)], [1.55, lace(1.55)], [1.8, lace(1.8)], [xT, yT]]);
  const ridge = curve(shape.ridge ? [[xT, yT], ...sx(shape.ridge)] : [[xT, yT], [2.2, .845], [2.36, .805], [2.52, .76], [2.67, .75], [2.75, .735], [2.83, .715], [2.9, .7]]);   // shape.rim, shape.ridge: another shoe's own outline, read off its side photo
  const toeR = x => { const t = clamp((x - (L - .25)) / .25, 0, 1); return Math.pow(Math.max(0, 1 - Math.pow(t, TOE_P)), 1 / TOE_P); };   // a steel toe: the nose is blunt
  // rim = edge of the opening (collar top, then the lace line); in front of the throat it is the top centre line
  const yRim = x => {
    if (x < xT) return up(rimOpen(x));
    const b = y0(x); return b + (ridge(x) + (toeH - 1) * .55 * sstep(xT, xT + .35, x) - b) * toeR(x);
  };
  const zOpen = curve([[0, .3], [.45, .32], [.75, .31], [xC, .25], [1.35, .2], [1.75, .17], [1.95, .16], [xT, .155]]);
  const zRim = x => {
    if (x >= xT) return 0;
    let z = zOpen(x);
    if (x < .4) { const t = 1 - x / .4; z *= Math.pow(Math.max(0, 1 - Math.pow(t, 2.2)), 1 / 2.2); }
    if (x > xT - .2) { const t = (x - (xT - .2)) / .2; z *= Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), 1 / 2.6); }   // round bottom of the U
    return z;
  };
  // the straight lace line, continued past its ends
  const instepY = x => up(yT) + (x - xT) * (up(yC) - up(yT)) / (xC - xT);
  // shape of the back of the heel and ankle (leans the shaft)
  const back = curve([[0, 0], [.75, 0], [1.0, .025], [1.4, .055], [1.75, .08], [2.1, .095]]);
  const warpX = (x, y) => x + SHIFT + back(y) * (1 - sstep(0, 1.3, x));

  // Where the lacing opening closes, its outline runs in to the middle with a round end. A wall that leant on that outline
  // all the way down would get a step there, down the side of the shoe. So over the last 3 cm the wall leans on a line that
  // runs in to the middle gently, and the rim is simply where the opening cuts the wall off: vr says how far up its own
  // curve the wall then goes (1 = to the top), r how far short of the middle it stops.
  const TW = .3;
  const throat = (x, n) => {
    if (x <= xT - TW || x >= xT) return null;
    const zr = zRim(x), zw = zr * (1 - sstep(xT - TW, xT, x)), wm = (halfW(1, x) + halfW(-1, x)) / 2;
    const r = clamp((zr - zw) / Math.max(1e-6, wm - zw), 0, .98);
    return { r, vr: Math.acos(Math.pow(r, n / 2)) / HALF_PI };
  };
  const yFrac = (x, v) => {
    const k = sstep(1.0, 1.7, x), n = lerp(2.2, 2.7, sstep(1.2, 2.4, x)), th = throat(x, n);
    const sn = Math.sin(v * (th ? th.vr : 1) * HALF_PI);
    return lerp(v, sn > 1e-9 ? Math.pow(sn, 2 / n) : 0, k);
  };
  // point on the side wall. v = 0 at the sole line, v = 1 at the rim.
  function wall(side, x, v, out) {
    const b = y0(x), yr = yRim(x), zr = zRim(x), wf = halfW(side, x);
    const k = sstep(1.0, 1.7, x), n = lerp(2.2, 2.7, sstep(1.2, 2.4, x)), th = throat(x, n);
    const cs = Math.cos(v * (th ? th.vr : 1) * HALF_PI), c = cs > 1e-9 ? Math.pow(cs, 2 / n) : 0;
    const zl = th ? (zr - wf * th.r) / (1 - th.r) : zr;   // what the wall leans on (at the rim it is at zr again)
    const zF = zl + (wf - zl) * c;
    const zS = lerp(wf, zr, sstep(.08, .85, v)) + .012 * Math.sin(Math.PI * clamp(v / .5, 0, 1)) * (wf / .43);
    const y = b + (yr - b) * yFrac(x, v);
    return out.set(warpX(x, y), y, side * lerp(zS, zF, k));
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), ds = new THREE.Vector3(), dv = new THREE.Vector3();
  // point P and outward normal N
  const P2 = new THREE.Vector3(), N2 = new THREE.Vector3();
  function wallPN(side, s, v, P, N) {
    if (s > 2.5) {                      // the two halves meet along the top of the toe and at the nose: there they must shade as one surface
      rawPN(-side, s, v, P2, N2); rawPN(side, s, v, P, N);
      const w = 1 - sstep(0, .045, Math.abs(P.z));
      if (w > 0) { N2.add(N); N2.z = 0; if (N2.lengthSq() > 1e-8) N.lerp(N2.normalize(), w).normalize(); }
    } else rawPN(side, s, v, P, N);
  }
  function rawPN(side, s, v, P, N) {
    const e = 2e-3;
    wall(side, Math.max(1e-4, s - e), v, A); wall(side, Math.min(L - 1e-4, s + e), v, B);
    wall(side, s, Math.max(0, v - e), C); wall(side, s, Math.min(1, v + e), D);
    ds.subVectors(B, A); dv.subVectors(D, C); N.crossVectors(ds, dv).multiplyScalar(side);
    const l = N.length(); if (l < 1e-12) N.set(s < 1 ? -1 : 1, 0, 0); else N.multiplyScalar(1 / l);
    wall(side, s, v, P);
  }
  const vAtY = (s, y) => {
    const b = y0(s), yr = yRim(s); if (yr - b < 1e-6) return 1;
    const f = (y - b) / (yr - b); if (f <= 0) return 0; if (f >= 1) return 1;
    let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (yFrac(s, m) < f) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  const wallLen = s => { let len = 0; wall(1, s, 0, A); for (let i = 1; i <= 8; i++) { wall(1, s, i / 8, B); len += A.distanceTo(B); A.copy(B); } return Math.max(len, .05); };
  const vAtDist = (side, s, d) => {
    wall(side, s, 1, C); let lo = 0, hi = 1;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (wall(side, s, m, D).distanceTo(C) > d) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  // The sole outline in photo x. g = 0 is the foot form, g = FLARE the full outline of the photo (-0.13 .. 3.03).
  // Past the two ends an outline at distance g does not simply grow by g: against the leather it does (so the sole touches it),
  // but the widest outline reaches 17.5 mm behind the heel and only 8.5 mm in front of the toe (photo: -0.13 and 3.03).
  const endHeel = curve([[0, 0], [.05, .0505], [.07, .076], [.09, .108], [.11, .148], [.13, .175]]);
  const endToe = curve([[0, 0], [.05, .0505], [.07, .0705], [.09, .082], [.11, .085], [.13, .085]]);
  const soleT = (X, g) => { const xa = SHIFT - endHeel(g), xb = SHIFT + L + endToe(g); return clamp((X - xa) / (xb - xa), 0, 1); };
  const soleS = (X, g) => clamp(soleT(X, g) * L, 1e-4, L - 1e-4);
  const soleW = (side, X, g) => insetT(side, soleT(X, g), FLARE - g);
  // the same outline higher up, where the upper leans in (over the toe, round the heel): keeps the sole rim against the leather
  const soleWy = (side, X, g, y) => {
    const base = soleW(side, X, g), s = soleS(X, g), yb = y0(s), yr = yRim(s);
    if (y <= yb) return base;
    if (y >= yr) { const d = y - yr; return d >= g ? 0 : Math.min(base, zRim(s) + Math.sqrt(g * g - d * d)); }
    wall(side, s, vAtY(s, y), A);
    return Math.min(base, Math.abs(A.z) + g);
  };
  const soleEnds = g => [SHIFT - endHeel(g), SHIFT + L + endToe(g)];   // where the outline at distance g closes, behind the heel and in front of the toe
  return { L, xT, xC, yC, yT, halfW, yBed, yBedP, y0, yRim, zRim, instepY, warpX, wall, wallPN, vAtY, vAtDist, wallLen, up, soleS, soleW, soleWy, soleEnds };
}

// stations along the length, closer together where the outline rounds off (heel and toe ends)
function st(a, b, n, L = 2.9) {
  const out = [], ca = a < .02, cb = b > L - .02;
  for (let i = 0; i <= n; i++) {
    let t = i / n;
    if (ca && cb) t = (1 - Math.cos(Math.PI * t)) / 2; else if (ca) t = Math.pow(t, 1.9); else if (cb) t = 1 - Math.pow(1 - t, 1.9);
    out.push(a + (b - a) * t);
  }
  return out;
}
function keys(sts, ks) {
  const a = sts[0], b = sts[sts.length - 1], out = sts.slice();
  for (const k of ks) if (k > a + 1e-3 && k < b - 1e-3 && !out.some(s => Math.abs(s - k) < 4e-3)) out.push(k);
  return out.sort((p, q) => p - q);
}
// the same, but these stations are sure to be there: a station too near one of them makes way for it
function keysExact(sts, ks) {
  const out = sts.filter((s, i) => i === 0 || i === sts.length - 1 || !ks.some(k => Math.abs(s - k) < 4e-3));
  for (const k of ks) if (!out.some(s => Math.abs(s - k) < 1e-9)) out.push(k);
  return out.sort((p, q) => p - q);
}
const wrap = sts => sts.slice(1).reverse().map(s => -s).concat(sts);   // goes round the back of the heel: inner side, heel, outer side

// A leather-like panel: a patch of the wall with real thickness.
// grids: [{ sig: signed stations (sign = side), lo(s), hi(s) }]   o = how far off the last it sits, t = thickness
function wallPatch(last, grids, o, t, opt = {}) {
  const G = new Geo(), nvAll = opt.nv || 12, puff = opt.puff || null;
  const P = new THREE.Vector3(), N = new THREE.Vector3(), qa = [0, 0, 0], qb = [0, 0, 0], qc = [0, 0, 0], qd = [0, 0, 0];
  for (const g of grids) {
    const nv = g.nv || nvAll, relief = g.relief || null;   // a grid may have its own number of rows, and its own padding: relief(P, N, s, v, side)
    const cols = g.sig.length, rows = nv + 1, cnt = cols * rows;
    const bp = new Float32Array(cnt * 3), bn = new Float32Array(cnt * 3), op = new Float32Array(cnt * 3);
    const io = new Array(cnt), ii = new Array(cnt);
    for (let c = 0; c < cols; c++) {
      const sg = g.sig[c], side = sg < 0 ? -1 : 1, s = Math.abs(sg), lo = g.lo(s, side), hi = Math.max(lo, g.hi(s, side));
      for (let r = 0; r < rows; r++) {
        const q = r / nv, k = (c * rows + r) * 3, v = lo + (hi - lo) * q;
        last.wallPN(side, s, v, P, N);
        bp[k] = P.x; bp[k + 1] = P.y; bp[k + 2] = P.z; bn[k] = N.x; bn[k + 1] = N.y; bn[k + 2] = N.z;
        const d = o + t + (relief ? relief(P, N, s, v, side) : puff ? puff(s, q, side) : 0);
        op[k] = P.x + N.x * d; op[k + 1] = P.y + N.y * d; op[k + 2] = P.z + N.z * d;
      }
    }
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const j = c * rows + r, k = j * 3; let nx = bn[k], ny = bn[k + 1], nz = bn[k + 2];
      if (relief) {   // its own padding: the shading comes from the padded shape itself, measured on the shape and not on this grid, so
                      // that two grids of one piece that meet along a station shade alike there
        const sg = g.sig[c], side = sg < 0 ? -1 : 1, s = Math.abs(sg), lo = g.lo(s, side), hi = Math.max(lo, g.hi(s, side)), v = lo + (hi - lo) * r / nv, e = 2e-3;
        const at = (s2, v2, out) => { s2 = clamp(s2, 1e-4, last.L - 1e-4); v2 = clamp(v2, 0, 1); last.wallPN(side, s2, v2, P, N); const d = o + t + relief(P, N, s2, v2, side); out[0] = P.x + N.x * d; out[1] = P.y + N.y * d; out[2] = P.z + N.z * d; };
        at(s + e, v, qa); at(s - e, v, qb); at(s, v + e, qc); at(s, v - e, qd);
        const ux = qa[0] - qb[0], uy = qa[1] - qb[1], uz = qa[2] - qb[2], vx = qc[0] - qd[0], vy = qc[1] - qd[1], vz = qc[2] - qd[2];
        let px = uy * vz - uz * vy, py = uz * vx - ux * vz, pz = ux * vy - uy * vx; const l = Math.hypot(px, py, pz);
        if (l > 1e-12) { if (px * nx + py * ny + pz * nz < 0) { px = -px; py = -py; pz = -pz; } nx = px / l; ny = py / l; nz = pz / l; }
      } else if (puff) {   // padded surface: take the shading from the padded shape itself
        const c0 = Math.max(0, c - 1), c1 = Math.min(cols - 1, c + 1), r0 = Math.max(0, r - 1), r1 = Math.min(nv, r + 1);
        const a = (c0 * rows + r) * 3, b = (c1 * rows + r) * 3, e = (c * rows + r0) * 3, f = (c * rows + r1) * 3;
        const ux = op[b] - op[a], uy = op[b + 1] - op[a + 1], uz = op[b + 2] - op[a + 2], vx = op[f] - op[e], vy = op[f + 1] - op[e + 1], vz = op[f + 2] - op[e + 2];
        let px = uy * vz - uz * vy, py = uz * vx - ux * vz, pz = ux * vy - uy * vx; const l = Math.hypot(px, py, pz);
        if (l > 1e-10) { if (px * nx + py * ny + pz * nz < 0) { px = -px; py = -py; pz = -pz; } nx = px / l; ny = py / l; nz = pz / l; }
      }
      io[j] = G.v(op[k], op[k + 1], op[k + 2], nx, ny, nz);
      ii[j] = G.v(bp[k] + bn[k] * o, bp[k + 1] + bn[k + 1] * o, bp[k + 2] + bn[k + 2] * o, -bn[k], -bn[k + 1], -bn[k + 2]);
    }
    for (let c = 0; c < cols - 1; c++) for (let r = 0; r < nv; r++) {
      const a = c * rows + r, b = (c + 1) * rows + r, cc = b + 1, d = a + 1;
      G.quadN(io[a], io[b], io[cc], io[d]); G.quadN(ii[a], ii[b], ii[cc], ii[d]);
    }
    // cut edges (the visible thickness of the panel)
    const edge = (j0, j1, k0, k1) => {   // j: on the edge, k: one step inside (gives the outward direction)
      const a = G.at(io[j0]), b = G.at(io[j1]), c = G.at(ii[j1]), d = G.at(ii[j0]), e = G.at(io[k0]), f = G.at(io[k1]);
      G.flat(a, b, c, d, a[0] + b[0] - e[0] - f[0], a[1] + b[1] - e[1] - f[1], a[2] + b[2] - e[2] - f[2]);
    };
    for (let c = 0; c < cols - 1; c++) {
      edge(c * rows, (c + 1) * rows, c * rows + 1, (c + 1) * rows + 1);
      edge(c * rows + nv, (c + 1) * rows + nv, c * rows + nv - 1, (c + 1) * rows + nv - 1);
    }
    for (let r = 0; r < nv; r++) {
      edge(r, r + 1, rows + r, rows + r + 1);
      edge((cols - 1) * rows + r, (cols - 1) * rows + r + 1, (cols - 2) * rows + r, (cols - 2) * rows + r + 1);
    }
  }
  return G.build();
}

// flat-ish plate that follows the foot outline (footbed, insole board, midplate)
function plate(last, grow, top, bot, nx = 46, nz = 8, opt = {}) {
  // opt.bevT, opt.bevB: the top and bottom edges are cut back this far (a hard square edge looks like a drawing, not a made thing)
  // opt.split: gives [top with its bevel, the rest], so the top can be another material than the body
  const bt = opt.bevT || 0, bb = opt.bevB || 0, GT = new Geo(), GR = opt.split ? new Geo() : GT, g = Math.abs(grow), xs = [];
  for (let i = 0; i <= nx; i++) xs.push(g + (last.L - 2 * g) * (1 - Math.cos(Math.PI * i / nx)) / 2);
  const rows = nz + 1, T = [], Bt = [], E = [];
  for (let c = 0; c <= nx; c++) for (let r = 0; r <= nz; r++) {
    const x = xs[c], q = -1 + 2 * r / nz, side = q < 0 ? -1 : 1, zo = q * last.halfW(side, x, grow);
    const zt = bt ? q * last.halfW(side, x, grow - bt) : zo, zb = bb ? q * last.halfW(side, x, grow - bb) : zo;
    const yt = top(x, q), yb = bot(x, q), wx = last.warpX(x, yt);
    T.push(GT.v(wx, yt, zt)); Bt.push(GR.v(wx, yb, zb));
    if (r === 0 || r === nz) E.push([GT.v(wx, yt, zt), GT.v(wx, yt - bt, zo), GR.v(wx, yt - bt, zo), GR.v(wx, yb + bb, zo), GR.v(wx, yb + bb, zo), GR.v(wx, yb, zb)]);
  }
  for (let c = 0; c < nx; c++) {
    for (let r = 0; r < nz; r++) {
      const a = c * rows + r, b = (c + 1) * rows + r;
      GT.quad(T[a], T[b], T[b + 1], T[a + 1], 0, 1, 0); GR.quad(Bt[a], Bt[b], Bt[b + 1], Bt[a + 1], 0, -1, 0);
    }
    for (const k of [0, 1]) {
      const A = E[c * 2 + k], B = E[c * 2 + 2 + k], sg = k ? 1 : -1;
      if (bt) GT.quad(A[0], B[0], B[1], A[1], 0, 1, sg);
      GR.quad(A[2], B[2], B[3], A[3], 0, 0, sg);
      if (bb) GR.quad(A[4], B[4], B[5], A[5], 0, -1, sg);
    }
  }
  return opt.split ? [GT.build(true), GR.build(true)] : GT.build(true);
}

// closed profile swept along the length (sole parts). prof(x) -> [[z, y], ...] same count at every station
function loft(last, xs, prof) {
  const G = new Geo(); let m = 0; const ring = [];
  for (const x of xs) { const pts = prof(x); m = pts.length; for (const [z, y, w, dx] of pts) ring.push(G.v((w ? last.warpX(x, y) : x) + (dx || 0), y, z)); }
  for (let c = 0; c < xs.length - 1; c++) for (let k = 0; k < m; k++) {
    const a = c * m + k, b = c * m + (k + 1) % m, cc = (c + 1) * m + (k + 1) % m, d = (c + 1) * m + k;
    G.i.push(ring[a], ring[b], ring[cc], ring[a], ring[cc], ring[d]);
  }
  G.faceOut(); G.sym = true;
  return G;
}

// A row of machine stitches, as on the real shoe: short lengths of thread about 4 mm apart, each one round on top, lying a
// little askew and going down into the leather at both ends. sample(u, P, N) gives a point and normal for u in 0..1.
// opt.bed (a Geo) takes the dark line the thread pulls into the leather. opt.keep(P, N) can leave stitches out
// (where the side photo already shows them). opt.wide(P, N) can make single stitches wider.
const STITCH = [[-1, .5, -.3, -.9], [-.5, 1, 1, -.3], [.5, 1, 1, .3], [1, .5, -.3, .9]];   // along, width, height, lean of the normal
function stitchRow(G, sample, opt = {}) {
  const n = opt.samples || 60, pitch = opt.pitch || .04, len = opt.len || pitch * .76, w = (opt.w || .011) / 2, h = opt.h || .0052;
  const slant = opt.slant == null ? .2 : opt.slant, cs = Math.cos(slant), sn = Math.sin(slant), bed = opt.bed, bw = (opt.bedW || .019) / 2;
  const P = new THREE.Vector3(), N = new THREE.Vector3(), pts = [], nrm = [], cum = [0];
  for (let i = 0; i <= n; i++) { sample(i / n, P, N); pts.push(P.clone()); nrm.push(N.clone()); if (i) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1])); }
  const total = cum[n]; let seg = 0;
  const at = (d, outP, outN) => { while (seg > 0 && cum[seg] > d) seg--; while (seg < n - 1 && cum[seg + 1] < d) seg++; const t = clamp((d - cum[seg]) / Math.max(1e-9, cum[seg + 1] - cum[seg]), 0, 1); outP.lerpVectors(pts[seg], pts[seg + 1], t); if (outN) outN.lerpVectors(nrm[seg], nrm[seg + 1], t).normalize(); };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), T = new THREE.Vector3(), Bn = new THREE.Vector3(), D =new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Vector3(), V = new THREE.Vector3();
  const put = (g, base, s, up, ns, nn, nd) => { V.set(0, 0, 0).addScaledVector(S, ns).addScaledVector(N, nn).addScaledVector(D, nd).normalize(); return g.v(base.x + S.x * s + N.x * up, base.y + S.y * s + N.y * up, base.z + S.z * s + N.z * up, V.x, V.y, V.z); };
  const gap = (pitch - len) / 2; let prev = null, prevD = -1;
  for (let d = opt.start == null ? pitch * .3 : opt.start; d + len < total; d += pitch) {
    at(d, a, null); at(d + len / 2, P, N); at(d + len, b, null);
    if (opt.keep && !opt.keep(P, N)) continue;
    T.subVectors(b, a); if (T.lengthSq() < 1e-10) continue; const half = T.length() / 2; T.normalize(); Bn.crossVectors(N, T).normalize();
    D.copy(T).multiplyScalar(cs).addScaledVector(Bn, sn); S.copy(Bn).multiplyScalar(cs).addScaledVector(T, -sn);
    let last = null; const ww = opt.wide ? w * opt.wide(P, N) : w;
    for (const [t, wf, hf, lean] of STITCH) {
      C.copy(P).addScaledVector(D, t * half);
      const ring = [put(G, C, -ww * wf, -.001, -.9, .3, lean), put(G, C, 0, h * hf, 0, 1, lean), put(G, C, ww * wf, -.001, .9, .3, lean)];
      if (last) { G.quadN(last[0], ring[0], ring[1], last[1]); G.quadN(last[1], ring[1], ring[2], last[2]); }
      last = ring;
    }
    if (!bed) continue;
    // the bed: a narrow dark ribbon under the stitch, joined to the one before it when that was kept too
    S.copy(Bn); D.copy(T);
    const e0 = prev && Math.abs(prevD + pitch - d) < 1e-6 ? prev : (at(Math.max(0, d - gap), C, null), [put(bed, C, -bw, 0, 0, 1, 0), put(bed, C, bw, 0, 0, 1, 0)]);
    const m = [put(bed, P, -bw, 0, 0, 1, 0), put(bed, P, bw, 0, 0, 1, 0)];
    at(Math.min(total, d + len + gap), C, null);
    const e1 = [put(bed, C, -bw, 0, 0, 1, 0), put(bed, C, bw, 0, 0, 1, 0)];
    bed.quadN(e0[0], m[0], m[1], e0[1]); bed.quadN(m[0], e1[0], e1[1], m[1]);
    prev = e1; prevD = d;
  }
}

// ---------------------------------------------------------------- materials
// Surface grain without any picture files: one small relief map of leather pebbles is worked out once
// (pebbles with creases between them) and laid over every part from three sides, so the pebbles keep the same
// size everywhere and there are no seams. Being a real texture it has mip levels, so it stays calm (no sparkle)
// when the shoe is small on a phone.
const GRAIN_CELLS = 26;
let grainTex = null;
function grainMap() {
  if (grainTex) return grainTex;
  const S = 512, n = GRAIN_CELLS, cell = S / n, px = new Float32Array(n * n), py = new Float32Array(n * n);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n * n; i++) { px[i] = .03 + .94 * rnd(); py[i] = .03 + .94 * rnd(); }
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const gy = y / cell, cy = Math.floor(gy);
    for (let x = 0; x < S; x++) {
      const gx = x / cell, cx = Math.floor(gx); let f1 = 9, f2 = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const ax = cx + i, ay = cy + j, k = ((ay + n) % n) * n + (ax + n) % n;
        const dx = ax + px[k] - gx, dy = ay + py[k] - gy, d = dx * dx + dy * dy;
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
      f1 = Math.sqrt(f1); f2 = Math.sqrt(f2);
      const t = Math.min(1, (f2 - f1) / .36);                    // 0 in the crease between two pebbles
      h[y * S + x] = t * t * (3 - 2 * t) * (1 - .3 * f1 * f1);   // a low dome with a soft crease around it
    }
  }
  const data = new Uint8Array(S * S * 4), k = cell * .5 * .2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, xl = (x + S - 1) % S, xr = (x + 1) % S, yu = (y + S - 1) % S, yd = (y + 1) % S;
    data[o] = clamp(128 - (h[y * S + xr] - h[y * S + xl]) * k * 127, 0, 255);
    data[o + 1] = clamp(128 - (h[yd * S + x] - h[yu * S + x]) * k * 127, 0, 255);
    data[o + 2] = h[y * S + x] * 255; data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (grainTex = t);
}
// Cloth uses the same relief shader with a small map of its own. 'mesh' is the knitted lining: rows of small pits, each row
// half a step along from the one before. 'cloth' is a plain weave, the threads going over and under each other in turn.
// One tile holds 8 x 8 pits or threads.
const weaves = {}, ONE = { value: 1 };
function weaveMap(kind) {
  if (weaves[kind]) return weaves[kind];
  const S = 128, n = 8, cell = S / n, h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + .5) / cell, v = (y + .5) / cell; let t;
    if (kind === 'mesh') {
      const r = Math.floor(v), fu = u + (r & 1) * .5, dx = fu - Math.floor(fu) - .5, dy = v - r - .5;
      t = sstep(.14, .4, Math.hypot(dx, dy * 1.1)) * (.86 + .14 * Math.cos(Math.PI * 2 * (fu + v)));   // a pit in each cell, the yarn between slightly ribbed
    } else {
      const cu = Math.floor(u), cv = Math.floor(v), a = Math.cos(Math.PI * (u - cu - .5)), b = Math.cos(Math.PI * (v - cv - .5));
      const up = a * (.55 + .45 * b), across = b * (.55 + .45 * a);
      t = (cu + cv) & 1 ? Math.max(up, across * .5) : Math.max(across, up * .5);
    }
    h[y * S + x] = t;
  }
  const data = new Uint8Array(S * S * 4), k = cell * .5 * .2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, xl = (x + S - 1) % S, xr = (x + 1) % S, yu = (y + S - 1) % S, yd = (y + 1) % S;
    data[o] = clamp(128 - (h[y * S + xr] - h[y * S + xl]) * k * 127, 0, 255);
    data[o + 1] = clamp(128 - (h[yd * S + x] - h[yu * S + x]) * k * 127, 0, 255);
    data[o + 2] = h[y * S + x] * 255; data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (weaves[kind] = { value: t });
}
// Shared by every material: the relief map and how big one tile of it is. It starts as the worked-out map above
// and is swapped for a patch of the real SGR 34 leather (assets/leather-grain.png) as soon as that has loaded.
const GRAIN = { value: null }, GRAIN_UNIT = { value: 1 / GRAIN_CELLS };
const asset = f => new URL('../assets/' + f, import.meta.url).href;
const loader = new THREE.TextureLoader();
let assetCb = null, grainAsked = false;
export function onAssets(fn) { assetCb = fn; }          // the stage asks to be told when a picture has arrived
const blank = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; })();
function realGrain() {
  if (grainAsked) return; grainAsked = true;
  loader.load(asset('leather-grain.png'), t => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
    GRAIN.value = t; GRAIN_UNIT.value = 1 / 16.7; if (assetCb) assetCb();
  });
}
// The real side photo of the shoe, laid onto the model from the side (both sides get it, mirrored).
// The mask says where the photo may be used: red = shoe without laces and D-rings, green = the badge.
// A small soft copy of the photo's leather, with the background, the laces and the badge filled in from the leather beside them.
// It gives the colour of the faces the side photo cannot show (top of the toe, back of the heel) without the white backdrop bleeding in.
function toneMap(img, mask, plain) {      // plain: leave coloured thread out, so that red stitching does not tint the leather
  const S = 256, N = 64, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, S, S); const a = g.getImageData(0, 0, S, S).data;
  g.clearRect(0, 0, S, S); g.drawImage(mask, 0, 0, S, S); const k = g.getImageData(0, 0, S, S).data;
  let lv = { n: N, d: new Float32Array(N * N * 4) };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4; if (k[i] < 215 || k[i + 1] > 40 || k[i + 2] > 40) continue;
    if (plain && Math.max(a[i], a[i + 1], a[i + 2]) - Math.min(a[i], a[i + 1], a[i + 2]) > 14) continue;
    const o = ((y >> 2) * N + (x >> 2)) * 4; lv.d[o] += a[i]; lv.d[o + 1] += a[i + 1]; lv.d[o + 2] += a[i + 2]; lv.d[o + 3]++;
  }
  const pyr = [lv];
  while (lv.n > 1) {
    const n = lv.n >> 1, d = new Float32Array(n * n * 4), src = lv;
    for (let y = 0; y < src.n; y++) for (let x = 0; x < src.n; x++) { const i = (y * src.n + x) * 4, o = ((y >> 1) * n + (x >> 1)) * 4; for (let q = 0; q < 4; q++) d[o + q] += src.d[i + q]; }
    lv = { n, d }; pyr.push(lv);
  }
  for (let l = pyr.length - 2; l >= 0; l--) {                       // an empty cell takes the colour of the coarser level
    const lo = pyr[l], hi = pyr[l + 1];
    for (let y = 0; y < lo.n; y++) for (let x = 0; x < lo.n; x++) {
      const o = (y * lo.n + x) * 4; if (lo.d[o + 3] > 0) continue;
      const h = ((y >> 1) * hi.n + (x >> 1)) * 4, w = hi.d[h + 3]; if (!w) continue;
      lo.d[o] = hi.d[h] / w; lo.d[o + 1] = hi.d[h + 1] / w; lo.d[o + 2] = hi.d[h + 2] / w; lo.d[o + 3] = 1;
    }
  }
  const f = pyr[0].d, px = new Float32Array(N * N * 3), out = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < N * N; i++) { const w = f[i * 4 + 3] || 1; for (let q = 0; q < 3; q++) px[i * 3 + q] = f[i * 4 + q] / w; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let q = 0; q < 3; q++) {   // one soft pass
    let sum = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const wt = dx || dy ? 1 : 2; sum += px[(Y * N + X) * 3 + q] * wt; n += wt; }
    out[(y * N + x) * 4 + q] = sum / n; out[(y * N + x) * 4 + 3] = 255;
  }
  c.width = c.height = N; c.getContext('2d').putImageData(new ImageData(out, N, N), 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
}
function photoSet(ph) {
  const set = { tex: { value: blank }, mask: { value: blank }, tone: { value: blank }, rect: { value: new THREE.Vector4(ph.x0, ph.y0, 1 / ph.w, 1 / ph.h) }, ks: [], gain: ph.gain || 1 };
  let n = 0; const done = () => { if (++n < 2) return; try { set.tone.value = toneMap(set.tex.value.image, set.mask.value.image, !!ph.plainTone); } catch (e) { set.tone.value = set.tex.value; } for (const k of set.ks) k.value.y = 1; if (assetCb) assetCb(); };
  loader.load(asset(ph.side), t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; set.tex.value = t; done(); });
  loader.load(asset(ph.mask), t => { t.colorSpace = THREE.NoColorSpace; set.mask.value = t; done(); });
  // The back of the heel, which the side photo cannot show: the soft shade of the leather round the heel edge, carried on past
  // the photo's outline (heel), and the grain cut from clean pieces of the same leather (heelGrain: red = collar leather, green = quarter leather).
  if (ph.heel && ph.heelGrain) {
    set.back = { heel: { value: blank }, grain: { value: blank }, rect: { value: new THREE.Vector4(ph.heelRect[0], ph.heelRect[1], 1 / ph.heelRect[2], 1 / ph.heelRect[3]) }, size: ph.heelGrainSize, ks: [], ready: false };
    let h = 0; const hdone = () => { if (++h < 2) return; set.back.ready = true; for (const k of set.back.ks) k.value.y = 1; if (assetCb) assetCb(); };
    loader.load(asset(ph.heel), t => { t.colorSpace = THREE.SRGBColorSpace; set.back.heel.value = t; hdone(); });
    loader.load(asset(ph.heelGrain), t => { t.colorSpace = THREE.NoColorSpace; t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8; set.back.grain.value = t; hdone(); });
  }
  return set;
}
const GRAIN_GLSL = /* glsl */`
varying vec3 vOP; varying vec3 vON; varying vec3 vNM0; varying vec3 vNM1; varying vec3 vNM2;
uniform vec3 uGrain; uniform float uGrainUnit; uniform sampler2D uGrainMap; float gShade = 1.; float gProj = 0.; float gRim = 1.;
#ifdef RUN_PHOTO
uniform sampler2D uPhoto; uniform sampler2D uPMask; uniform sampler2D uPTone; uniform vec4 uPRect; uniform vec4 uPK;
#endif
#ifdef RUN_BACK
uniform sampler2D uPHeel; uniform sampler2D uPHGrain; uniform vec4 uPHRect; uniform vec4 uPHK;
#endif
#ifdef RUN_RIM
uniform sampler2D uRim; uniform vec4 uRimK; uniform vec4 uSoleK;
#endif`;
// scale = pebbles per shoe unit (30 = pebbles of about 3 mm), strength = how deep, crease = how much the creases dull the shine
// photo = { set, badge } lays the side photo over the part (badge: 1 hides the badge and the side panel in the photo, 0 shows both,
//         2 shows the side panel only: the mask marks the badge green and the panel blue)
// photo.back = 0 or 1 gives the part the made back of the heel as well, in the collar leather (0) or the quarter leather (1)
// weave = 'mesh' or 'cloth' for a fabric instead of leather; scale is then tiles per shoe unit (8 pits or threads to a tile)
// coat = true for a coated or bare hard surface (steel plate, board): its top face keeps its sheen, which leather and cloth lose
function grain(params, scale, strength, crease = .3, photo = null, weave = null, coat = false) {
  const m = new THREE.MeshStandardMaterial(Object.assign({ metalness: 0, emissive: 0x8d97bd, emissiveIntensity: 0 }, params));
  if (!GRAIN.value) GRAIN.value = grainMap();
  realGrain();
  const u = { value: new THREE.Vector3(scale, strength, crease) };
  let pk = null, rk = null, hk = null;
  const rim = photo && photo.rim ? photo.rim : null;
  if (photo && !photo.set) photo = null;
  m.defines = {};
  if (coat) m.defines.RUN_COAT = '';
  if (photo) { m.defines.RUN_PHOTO = ''; pk = { value: new THREE.Vector4(photo.set.gain, photo.set.tex.value === blank ? 0 : 1, photo.badge, photo.tone || 0) }; photo.set.ks.push(pk); }
  const back = photo && photo.back != null && photo.set.back ? photo.set.back : null;
  if (back) { m.defines.RUN_BACK = ''; hk = { value: new THREE.Vector4(photo.back, back.ready ? 1 : 0, 1 / back.size[0], 1 / back.size[1]) }; back.ks.push(hk); }
  // rim = the line where the sole meets the leather. kind 1: a part of the upper, -1: a part of the sole
  if (rim) { m.defines.RUN_RIM = ''; rk = { value: new THREE.Vector4(rim.x0, 1 / rim.w, rim.kind, rim.shade) }; }
  m.onBeforeCompile = sh => {
    sh.uniforms.uGrain = u; sh.uniforms.uGrainMap = weave ? weaveMap(weave) : GRAIN; sh.uniforms.uGrainUnit = weave ? ONE : GRAIN_UNIT;
    if (rim) { sh.uniforms.uRim = rim.map; sh.uniforms.uRimK = rk; sh.uniforms.uSoleK = { value: new THREE.Vector4(...(rim.sole || [.2, .36, 1]), 0) }; }
    if (back) { sh.uniforms.uPHeel = back.heel; sh.uniforms.uPHGrain = back.grain; sh.uniforms.uPHRect = back.rect; sh.uniforms.uPHK = hk; }
    if (photo) { sh.uniforms.uPhoto = photo.set.tex; sh.uniforms.uPMask = photo.set.mask; sh.uniforms.uPTone = photo.set.tone; sh.uniforms.uPRect = photo.set.rect; sh.uniforms.uPK = pk; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; varying vec3 vNM0; varying vec3 vNM1; varying vec3 vNM2;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal; vNM0 = normalMatrix[0]; vNM1 = normalMatrix[1]; vNM2 = normalMatrix[2];');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GRAIN_GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
        #ifdef RUN_RIM
        float rd = vOP.y - texture2D(uRim, vec2((vOP.x + .05 * normalize(vON).x * step(0., uRimK.z) - uRimK.x) * uRimK.y, .5)).r;   // height above the top edge of the sole. Round the nose and the heel the edge that covers the leather stands 5 mm further out than the leather
        #endif
        #ifdef RUN_PHOTO
        { vec3 pn = normalize(vON);
          float pToe = step(1.5, vOP.x);
          float pSide = max(pn.z * sign(vOP.z), 0.);                              // faces sideways, outer face only
          float pEnd = max(pn.x * (pToe * 2. - 1.), 0.), pUp = max(pn.y, 0.);     // faces out of the back or the front; faces up
          float pz = pSide;
          #ifdef RUN_RIM
          if (uRimK.z < 0.) pz /= max(length(pn.xz), .4);                         // sole: a face that tilts up or down still takes the photo
          #endif
          float pw = smoothstep(.3, .7, pz);
          vec2 puv = (vOP.xy - uPRect.xy) * uPRect.zw;
          vec4 pm = texture2D(uPMask, puv);
          pw *= min(pm.r, smoothstep(.72, .97, texture2D(uPMask, puv, 3.).r)) * (1. - pm.g * min(uPK.z, 1.)) * (1. - pm.b * step(.5, uPK.z) * step(uPK.z, 1.5)) * uPK.y;   // keep a millimetre or two inside the photo's outline: its very edge is half backdrop
          #ifdef RUN_RIM
          pw *= uRimK.z > 0. ? smoothstep(.006, .03, rd) : smoothstep(-.004, -.024, rd);   // the photo never draws the join: leather keeps to leather, sole to sole
          #endif
          vec3 pc = texture2D(uPhoto, puv).rgb;
          // The photo only shows the side. Faces it cannot show (back of the heel, front and top of the toe) take its colour
          // from a blurred copy, read a little way inside the outline, so they match the sides; their grain is the relief map.
          vec2 qp = vOP.xy + vec2((1. - 2. * pToe) * .12 * pEnd, -.12 * pUp);
          #ifdef RUN_RIM
          { float qr = texture2D(uRim, vec2((qp.x - uRimK.x) * uRimK.y, .5)).r; qp.y = uRimK.z > 0. ? max(qp.y, qr + .1) : min(qp.y, qr - .09); }   // leather from leather, sole from sole
          #endif
          vec2 quv = (qp - uPRect.xy) * uPRect.zw;
          vec3 qc = texture2D(uPTone, quv).rgb;
          float qw = uPK.w * uPK.y * smoothstep(.05, .35, length(vec3(pSide, pEnd, pUp)));
          #ifdef RUN_RIM
          if (uRimK.z < 0.) { pw *= 1. - smoothstep(uSoleK.x, uSoleK.y, max(pc.r, max(pc.g, pc.b))); qw *= 1. - smoothstep(uSoleK.x, uSoleK.y, max(qc.r, max(qc.g, qc.b))); qw *= 1. - uSoleK.w * smoothstep(.15, .5, -pn.y); }   // a pixel paler than the sole can be is the studio floor (uSoleK: where that begins, per shoe). uSoleK.w: the side photo knows nothing of the tread underneath, so faces that look down keep the sole's own colour
          #endif
          qc *= 1. - .5 * pUp;                                                    // the photo's colours are already lit from above: a face that looks up would be lit twice
          float bw = 0.; vec3 bc = vec3(0.);
          #ifdef RUN_BACK
          // The back of the heel. The side photo is stretched thin there and stops at its outline, so the faces that look backward
          // take the made back instead: the photo's own shade at this spot (carried on past the outline) times a grain of the same leather.
          { float be = max(-pn.x, 0.) / max(length(pn.xz), .4);
            vec2 hp = vOP.xy;
            #ifdef RUN_RIM
            hp.y = max(hp.y, texture2D(uRim, vec2((hp.x - uRimK.x) * uRimK.y, .5)).r + .03);
            #endif
            vec2 huv = (hp - uPHRect.xy) * uPHRect.zw;
            bw = uPHK.y * (1. - pToe) * smoothstep(.5, .8, be) * step(0., huv.y) * step(huv.y, 1.);
            vec4 hg = texture2D(uPHGrain, vec2(vOP.z * uPHK.z + .5, vOP.y * uPHK.w));
            float hd = mix(hg.r, hg.g, uPHK.x);
            bc = texture2D(uPHeel, huv).rgb * (6. * hd * hd) * (1. - .5 * pUp); }
          #endif
          pw *= 1. - bw; qw *= 1. - bw;
          diffuseColor.rgb = mix(diffuseColor.rgb, qc * uPK.x, qw * (1. - pw));
          diffuseColor.rgb = mix(diffuseColor.rgb, pc * uPK.x, pw);
          diffuseColor.rgb = mix(diffuseColor.rgb, bc * uPK.x, bw); gProj = max(pw, bw); }
        #endif
        #ifdef RUN_RIM
        { float ra = uRimK.z > 0. ? smoothstep(-.012, .075, rd) : smoothstep(.004, -.036, rd);   // the crease of the join is in shadow
          if (uRimK.z < 0.) ra = max(ra, uSoleK.w * smoothstep(.15, .5, -normalize(vON).y));              // not the tread underneath, where the toe turns up to that line
          gRim = mix(1. - uRimK.w, 1., ra); diffuseColor.rgb *= gRim; }
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 gw = abs(normalize(vON)); gw = gw * gw; gw = gw * gw; gw /= (gw.x + gw.y + gw.z);
          vec3 gp = vOP * uGrain.x * uGrainUnit;
          vec4 gx = texture2D(uGrainMap, gp.zy), gy = texture2D(uGrainMap, gp.xz + .37), gz = texture2D(uGrainMap, gp.xy + .71);
          vec2 ga = gx.xy * 2. - 1., gb = gy.xy * 2. - 1., gc = gz.xy * 2. - 1.;
          vec3 go = vec3(0., ga.y, ga.x) * gw.x + vec3(gb.x, 0., gb.y) * gw.y + vec3(gc.x, gc.y, 0.) * gw.z;
          float gh = gx.z * gw.x + gy.z * gw.y + gz.z * gw.z;
          vec3 gv = vNM0 * go.x + vNM1 * go.y + vNM2 * go.z;
          gv -= normal * dot(gv, normal);
          float gk = 1. - .8 * gProj;                                            // the photo already carries its own grain
          normal = normalize(normal + gv * uGrain.y * 2.2 * gk);
          roughnessFactor = clamp(roughnessFactor + uGrain.z * (1. - gh) * gk + .14 * gProj, .04, 1.);
          gShade = mix(1., smoothstep(-.1, .5, gh), clamp(uGrain.y * 1.6, 0., .85) * gk) * gRim;
          #ifdef RUN_RIM
          if (uRimK.z < 0.) {                                                    // sole: four ribs moulded across the back of the heel (back photo)
            float rb = uSoleK.z * smoothstep(.45, .85, -normalize(vON).x) * (1. - smoothstep(0., .1, vOP.x));
            float ry = (vOP.y - .115) / .07, rf = fract(ry); rb *= step(0., ry) * step(ry, 4.);
            float rh = smoothstep(.06, .26, rf) * (1. - smoothstep(.56, .76, rf));
            float rs = (smoothstep(.06, .26, rf + .03) * (1. - smoothstep(.56, .76, rf + .03)) - smoothstep(.06, .26, rf - .03) * (1. - smoothstep(.56, .76, rf - .03))) / .06;
            vec3 rv = vNM1 * (-rs * .3 * rb); rv -= normal * dot(rv, normal);
            normal = normalize(normal + rv);
            gShade *= mix(1., .55 + .45 * rh, rb);
          }
          #endif
        }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { float gUp = smoothstep(.1, .9, normalize(vON).y), gTop = 1. - .76 * gUp;
          #ifdef RUN_RIM
          if (uRimK.z < 0.) gTop = 1. - .86 * smoothstep(.1, .9, normalize(vON).y);        // matt rubber: the floor of the open sole stays dark
          #endif       // faces that look straight up mirror the soft box above; real grained leather scatters most of that
          #ifdef RUN_COAT
          gTop = 1. - .45 * gUp; gUp *= .5;
          #endif
          reflectedLight.indirectSpecular *= gShade * gTop; reflectedLight.directSpecular *= gShade * (1. - .45 * gUp);
          reflectedLight.indirectDiffuse *= gShade * gTop; reflectedLight.directDiffuse *= gShade; }`);
  };
  m.customProgramCacheKey = () => 'run-grain25' + (photo ? 'p' : '') + (rim ? 'r' : '') + (back ? 'b' : '') + (coat ? 'c' : '');
  return m;
}
const plain = params => new THREE.MeshStandardMaterial(Object.assign({ metalness: 0, emissive: 0x8d97bd, emissiveIntensity: 0 }, params));

function laceTexture(base, fleck) {
  // One tile is 28 mm of cord (across the picture) by once round it (down the picture). The cord is braided: strands cross it
  // both ways at 45 degrees, each going over one and under the next. A strand here is 32 px wide and climbs the whole picture
  // in 320 px, so the pattern meets itself at every edge.
  const W = 512, H = 256, P = 16, RUN = 320, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  const strand = (k, dir, y0, y1) => { const x = y => (dir > 0 ? k * P + (H - y) * RUN / H : k * P + y * RUN / H); g.beginPath(); g.moveTo(x(y0), y0); g.lineTo(x(y1), y1); g.stroke(); };
  g.lineCap = 'butt';
  for (const dir of [1, -1]) for (let k = -22; k < 34; k++) {
    g.strokeStyle = 'rgba(255,255,255,.04)'; g.lineWidth = 7; strand(k, dir, -2, H + 2);            // the round of each strand
    g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 3; strand(k + .5, dir, -2, H + 2);             // the gap between two strands
  }
  // pale flecks (top-opening photo): three short stripes side by side along the cord, each one a run of small slanted ticks,
  // every 14 mm, by turns on one side of the cord and the other
  g.strokeStyle = fleck; g.lineWidth = 6; g.lineCap = 'round';
  for (const [x, y] of [[30, 64], [286, 64], [158, 192], [414, 192]]) for (let r = -1; r <= 1; r++) for (let i = 0; i < 7; i++) {
    const cx = x + r * 12 + i * 11, cy = y + r * 21;
    g.beginPath(); g.moveTo(cx - 3, cy + 6); g.lineTo(cx + 3, cy - 6); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function badgeTexture(bg, ink) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 128; const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const draw = () => {
    g.fillStyle = bg; g.fillRect(0, 0, 320, 128);
    g.strokeStyle = ink; g.globalAlpha = .55; g.lineWidth = 3; g.strokeRect(9, 9, 302, 110); g.globalAlpha = 1;
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'italic 800 104px "Saira Extra Condensed", "Saira Condensed", "Arial Narrow", sans-serif';
    g.fillText('RUN', 160, 70);
    t.needsUpdate = true;
  };
  draw();
  if (document.fonts && document.fonts.load) document.fonts.load('800 104px "Saira Extra Condensed"').then(draw).catch(() => {});
  return t;
}

// the word RUN as it is printed on the footbed and woven on the tongue label. bg null = letters only, on clear
function runTexture(ink, bg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const draw = () => {
    g.clearRect(0, 0, 512, 256);
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 512, 256); }
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'italic 800 ' + (bg ? 178 : 236) + 'px "Saira Extra Condensed", "Saira Condensed", "Arial Narrow", sans-serif';
    g.fillText('RUN', 250, bg ? 136 : 138);
    if (bg) {                                    // a woven label: fine ribs across it, and a folded edge
      g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < 256; y += 5) g.fillRect(0, y, 512, 2);
      g.fillStyle = 'rgba(0,0,0,.09)'; for (let x = 0; x < 512; x += 6) g.fillRect(x, 0, 2, 256);
      g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 246);
    }
    t.needsUpdate = true;
  };
  draw();
  if (document.fonts && document.fonts.load) document.fonts.load('italic 800 178px "Saira Extra Condensed"').then(draw).catch(() => {});
  return t;
}
// a small sheet laid on a surface: at(u, v, P, N) gives the point and normal; the picture's left edge is u = 0, its top v = 1
function decal(nu, nv, at) {
  const pos = [], nor = [], uv = [], idx = [], P = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { at(i / nu, j / nv, P, N); pos.push(P.x, P.y, P.z); nor.push(N.x, N.y, N.z); uv.push(i / nu, j / nv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); return g;
}
const sticker = params => Object.assign(plain(params), { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });

// ---------------------------------------------------------------- where each part goes when the shoe is open
// The shoe opens in a ring. The lining stays in the middle and every other part flies out to a place of its own around it,
// facing the visitor. In its place each part turns with the shoe, so the visitor can look at every part from all sides.
//   l, p = the part's place on a wide screen and on a tall one: [right, up] from the middle of the lining, in shoe units.
//          The places are set from the parts' real sizes (the bigger of the two shoes) so that no two parts touch, however far
//          round the shoe is turned and up to the tilt the open shoe allows (OPEN_PITCH in stage.js). They are packed close:
//          before moving one, check it against its neighbours again.
//   d    = when it leaves (0 first). The order runs round the ring, outer parts before the ones inside them.
//   pop  = which way it first lifts off the shoe, before it flies to its place (shoe directions: x toe, y up, z outer side)
//   to   = a small part that stays on a bigger one (eyelets and badge on their quarter); out = which way it comes off when pointed at
const EX = {
  outsole:    { l: [-.05, -1.46],   p: [0, -3.46],    d: 0,   pop: [0, -.2, 0] },
  midsole:    { l: [3.4, -1.82], p: [0, -3.36],     d: .03, pop: [0, -.3, 0] },
  quarterL:   { l: [-2.94, -.3],  p: [1.19, 3.15],  d: .05, pop: [0, 0, -.5] },
  quarterR:   { l: [-3.07, 1.46],   p: [-1.19, 3.15], d: .1,  pop: [0, 0, .5] },
  eyeletsR:   { to: 'quarterR', out: [0, .5, 1] },
  eyeletsL:   { to: 'quarterL', out: [0, .5, -1] },
  badge:      { to: 'quarterR', out: [0, 0, 1] },
  sidePanelR: { to: 'quarterR', out: [0, 0, 1] },
  sidePanelL: { to: 'quarterL', out: [0, 0, -1] },
  collar:     { l: [-1.02, 1.52],  p: [-1.7, 1.55],   d: .15, pop: [-.1, .3, 0] },
  lining:     { l: [0, 0],        p: [0, 0],        d: .2 },
  laces:      { l: [.48, 1.42],   p: [.35, -1.36],     d: .19, pop: [.15, .3, 0] },
  tongue:     { l: [1.8, 1.66],  p: [1.67, 1.6],  d: .23, pop: [.15, .25, 0] },
  vamp:       { l: [3.5, 1.4],    p: [.08, 1.6],    d: .28, pop: [.25, .2, 0] },
  toecap:     { l: [2.72, .5],   p: [1.68, -1.33],  d: .33, pop: [.3, 0, 0] },
  footbed:    { l: [3.2, -.5],    p: [0, -2.1],     d: .38, pop: [0, -.35, 0] },
  board:      { l: [3.25, -.9], p: [0, -2.48],     d: .42, pop: [0, -.4, 0] },
  midplate:   { l: [3.3, -1.28],  p: [0, -2.84],     d: .46, pop: [0, -.45, 0] },
  counter:    { l: [-2.48, -1.6], p: [-1.75, -1.32],  d: .5,  pop: [-.3, 0, 0] },
};
export const MAX_DELAY = .5;

// ---------------------------------------------------------------- build one shoe
export function buildShoe(def, PARTS) {
  const look = def.look, shape = look.shape || {}, last = makeLast(shape);
  const { L, xT, xC } = last, want = new Set(def.parts);
  const group = new THREE.Group(); group.name = def.id;
  const byId = {}, parts = [];
  const P = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Vector3();

  const mesh = (geo, mat) => new THREE.Mesh(geo, mat);
  function piece(id, key, meshes) {
    if (!want.has(id) || !PARTS[id]) return;
    let p = byId[id];
    if (!p) { p = byId[id] = { id, name: PARTS[id].name, pieces: [], mats: [], pull: 0, order: def.parts.indexOf(id) }; parts.push(p); }
    const g = new THREE.Group(); g.name = key;
    for (const m of meshes) { g.add(m); m.userData.part = p; for (const mt of [].concat(m.material)) if (!p.mats.includes(mt)) p.mats.push(mt); }
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3());
    for (const m of meshes) m.position.sub(c);          // so the piece turns about its own middle
    g.position.copy(c); group.add(g);
    const ex = Object.assign({}, EX[key], look.cut && look.cut.ride && look.cut.ride[key] ? { to: look.cut.ride[key] } : null, look.cut && look.cut.slots ? look.cut.slots[key] : null);
    p.pieces.push({
      obj: g, key, home: c.clone(), box, d: ex.d || 0, ring: ex.l ? { l: ex.l, p: ex.p } : null, ride: ex.to || null, host: null,
      pop: new THREE.Vector3(...(ex.pop || [0, 0, 0])), out: new THREE.Vector3(...(ex.out || [0, 0, 0])).normalize(),
      spin: Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2,     // the circle it sweeps when it turns in its place
      hy: (box.max.y - box.min.y) / 2,
    });
  }

  // ---- pattern lines on the upper (read off the side photo)
  // bottom edge of the collar = top edge of the quarter leather (in the photo: 3.4 mm above the upper row of the double seam)
  const cbY = curve(sx([[0, 1.159], [.072, 1.1286], [.17, 1.089], [.27, 1.0484], [.37, 1.01], [.477, .9696], [.687, .9104], [.859, .894], [1.057, .9218], [1.207, .9867], [1.3, 1.03], [1.5, 1.13]]));
  const lift = shape.collarLift || 0;
  const dF = .32;                                  // width of the eyelet strip (facing), measured along the length
  const O = .02, T_V = .022, T_Q = .026;           // leather sits 2 mm off the last; vamp 2.2 mm, quarters 2.6 mm (so they overlap it)
  const memo = f => { const m = new Map(); return s => { let v = m.get(s); if (v === undefined) m.set(s, v = f(s)); return v; }; };
  const onWall = (side, s, v, off, outP, outN) => { last.wallPN(side, s, v, outP, outN); outP.addScaledVector(outN, off); };
  const dvOf = (s, d) => d / last.wallLen(s);
  // A shoe with its own cutting pattern (look.cut in shoes-config.js) gives the pattern's lines as [x, y] points read off its side photo.
  //   pline: such a line, straight from point to point and carried on straight past its two ends
  //   pdist: how far a point is from it
  //   vOn:   the height (v) at which the surface of the leather at station s lies on the line, so a cut edge sits on the photo's own edge
  //   locate: the place on the wall whose leather shows at a point of the photo
  const pline = pts => x => { let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const a = pts[i], b = pts[i + 1]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
  const pdist = (pts, x, y) => {
    let m = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0] - ax, by = pts[i + 1][1] - ay, t = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by), 0, 1), dx = x - ax - bx * t, dy = y - ay - by * t;
      m = Math.min(m, dx * dx + dy * dy);
    }
    return Math.sqrt(m);
  };
  const vOn = (line, off = O + T_Q) => {
    const p = new THREE.Vector3(), n = new THREE.Vector3(), g = (s, v) => { onWall(1, s, v, off, p, n); return p.y - line(p.x); };
    return memo(s => { if (g(s, 0) >= 0) return 0; if (g(s, 1) <= 0) return 1; let a = 0, b = 1; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (g(s, m) < 0) a = m; else b = m; } return (a + b) / 2; });
  };
  const locate = (sd, x, y, off = O + T_Q) => {
    const p = new THREE.Vector3(), n = new THREE.Vector3(); let s = x - SHIFT, v = last.vAtY(s, y);
    for (let i = 0; i < 10; i++) { onWall(sd, s, v, off, p, n); s = clamp(s + x - p.x, 1e-3, L - 1e-3); v = clamp(v + (y - p.y) / last.wallLen(s), 0, 1); }
    return [s, v];
  };
  const cut = look.cut || null, CUT_BASE = .041;   // CUT_BASE: how far off the last the outside of a cut collar lies where it is not padded
  const vCB = cut ? vOn(pline(cut.collarEdge)) : s => last.vAtY(s, cbY(s) + lift);
  const vE = cut ? vOn(pline(cut.stay.edge)) : s => last.vAtY(s, last.instepY(s + dF) + 6 * Math.max(0, 1.055 - s)); // back edge of the facing
  const vEt = cut ? vOn(pline(cut.stay.end)) : null;                               // (cut) the slanting top end of the facing; the collar runs on above it
  const sJ = bisect(s => vE(s) - vCB(s), cut ? 1.3 : 1.1, cut ? 1.72 : 1.93);       // where collar seam and facing meet
  const sE = cut ? bisect(s => vEt(s) - vE(s), .93, 1.12) : bisect(s => vE(s) - .999, .85, 1.07);   // where the facing reaches the collar top (cut: its back top corner)
  const sR = cut ? bisect(s => vEt(s) - .9995, sE + .03, 1.45) : sE;               // (cut) where the facing's top end reaches the lace line
  const vSeam = cut ? vOn(pline(cut.seam)) : null;                                  // (cut) the slanting seam along which the vamp's wing lies on the quarter
  const sV = cut ? cut.seam[cut.seam.length - 1][0] - SHIFT : Math.max(1.575, sJ + .06);   // side seam between vamp and quarter (cut: where the slanting seam meets the tab)
  const photo = look.photo ? photoSet(look.photo) : null;
  const rimMap = { value: blank }, RIM_X0 = -.2, RIM_W = 3.4;               // filled in where the sole is built
  // what a surface material needs to know: the photo (badge 1 hides the badge in it) and the join line (kind 1 upper, -1 sole, 0 neither)
  const soleLook = shape.sole || {}, SOLE_K = [...(look.photo && look.photo.floor ? look.photo.floor : [.2, .36]), soleLook.ribs === false ? 0 : 1, soleLook.tread ? 1 : 0];
  const PH = (badge = 1, kind = 1, tone = 1, back = null) => ({ set: photo, badge, tone, back, rim: kind ? { map: rimMap, x0: RIM_X0, w: RIM_W, kind, shade: kind > 0 ? .6 : .7, sole: SOLE_K } : null });
  const leather = () => Object.assign(grain({ color: look.leather, roughness: look.gloss || .36 }, look.grain || 30, look.pebble, .12, PH(1, 1, 1, 1)), { envMapIntensity: look.shine || 1 });
  const thread = () => plain({ color: look.stitch, roughness: .86 });
  const thread2 = () => plain({ color: look.stitch2 != null ? look.stitch2 : look.stitch, roughness: .86 });   // the second row of a double seam, when it is another colour
  // the line a row of stitches presses into the leather: dark and dull, lying on the surface under the thread
  const seamBed = () => Object.assign(plain({ color: 0x020203, roughness: 1, transparent: true, opacity: .6, depthWrite: false }), { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // the side photo already shows the stitching on the two sides; made stitches only go where it cannot: the strip down the
  // back of the heel, which lies outside the photo's outline
  const unseen = p => Math.abs(p.z) < BACK_Z && p.x < .6;
  // the size of the photo's own stitches, so the made ones match them where the two meet: the double seams, the quilting
  const SEAM = { pitch: .034, len: .027, w: .009, h: .0046, bedW: .015 }, QUILT = { pitch: .042, len: .027, w: .008, h: .0042, bedW: .014 };
  const BACK_S = .04, BACK_Z = .3, TOP_Z = .37;
  // stitch rows measured in the side photo (shoes-config.js): the made stitches round the back of the heel follow them
  const tracks = look.photo && look.photo.rows ? { quilt: (look.photo.rows.quilt || []).map(curve), under: (look.photo.rows.under || []).map(curve) } : null;
  const yOnLine = (s, line) => { let y = line(s + SHIFT); for (let i = 0; i < 4; i++) y = line(last.warpX(s, y)); return y; };   // the height at which a line drawn in the side photo crosses station s

  // ---- the bottom of the lacing: the two quarters run together in a tab that lies over the vamp
  const fbY = curve(sx([[1.4, 1.08], [1.69, .91], [1.92, .82], [2.0, .805]]));     // its bottom edge when there is no photo to read it off
  const sF = 2.0 - SHIFT, vF0 = last.vAtY(sF, fbY(sF));
  // With a photo the edge of the tab is read off it (shoes-config.js). Where the photo shows the edge, the edge of the leather
  // lies exactly under it; from there it carries on over the top of the shoe, which the photo cannot see, and crosses the
  // middle at tab.top. One fit for each side, as the two sides of the foot form are not quite alike.
  const tabLine = (look.photo && look.photo.rows && look.photo.rows.tab) || null;
  const fitLine = (sd, pts, top) => {
    const Y = curve(pts), X1 = pts[pts.length - 2][0], off = O + T_Q, P = new THREE.Vector3(), N = new THREE.Vector3();
    const xAt = (s, v) => { onWall(sd, s, v, off, P, N); return P.x; };
    // lower part: at each station, the height at which the leather meets the photo's line
    const low = memo(s => {
      let a = .15, b = 1; onWall(sd, s, b, off, P, N); if (P.y < Y(P.x)) return 1;
      for (let i = 0; i < 26; i++) { const m = (a + b) / 2; onWall(sd, s, m, off, P, N); if (P.y < Y(P.x)) a = m; else b = m; }
      return (a + b) / 2;
    });
    const s1 = bisect(s => xAt(s, low(s)) - X1, 2.0, 2.3), v1 = low(s1), sTop = bisect(s => xAt(s, 1) - top, s1, s1 + .12);
    // upper part: on over the top to the middle, leaving in the direction the line had and crossing the middle squarely
    const m0 = Math.min(.002 / Math.max(1e-6, v1 - low(s1 - .002)), 2.8 * (sTop - s1) / (1 - v1));
    const up = v => { const h = 1 - v1, t = clamp((v - v1) / h, 0, 1); return s1 + (sTop - s1) * t * t * (3 - 2 * t) + m0 * h * t * (1 - t) * (1 - t); };
    const edge = memo(s => (s <= s1 ? low(s) : s >= sTop ? 1 : bisect(v => up(v) - s, v1, 1)));
    return { low, edge, up, s1, v1, sTop };
  };
  // the tab's two seams are fitted the same way, each on its own line in the photo
  const tabFit = tabLine && [1, -1].map(sd => Object.assign(fitLine(sd, tabLine.edge, tabLine.top), { seams: tabLine.seams.map(q => fitLine(sd, q.line, q.top)) }));
  const xF = tabFit ? tabFit[0].sTop : xT + .16;                                    // tip of the tab, on the middle line
  const Aedge = (s, sd = 1) => (tabFit ? tabFit[sd > 0 ? 0 : 1].edge(s) : s < sF ? last.vAtY(s, fbY(s)) : lerp(vF0, 1, Math.pow(clamp((s - sF) / (xF - sF), 0, 1), 2)));
  const A0 = Aedge(sV);

  // ---- lining (the inner sock)
  {
    const hiL = s => 1 - .1 * sstep(xC - .15, xC + .05, s) * (1 - sstep(xT - .1, xT + .02, s));
    const body = wallPatch(last, [{
      sig: wrap(keys(st(0, L, 60), [xC, xT - .2, xT - .16, xT - .12, xT - .08, xT - .05, xT - .028, xT - .012, xT])), lo: () => 0, hi: hiL,
    }], -.008, .01, { nv: 14 });
    // How a lining sock is put together, so that it reads as a sewn thing and not a moulded one: the two quarter linings
    // are closed down the back of the heel, the vamp lining is joined to them across each side, and the top edge is
    // turned over and bound with a tape that is stitched down.
    const G = new Geo(), B = new Geo(), offL = .002 + .0007, TH = { pitch: .03, len: .022, w: .0075, h: .0036, bedW: .013, bed: B };
    for (const sd of [1, -1]) {
      stitchRow(G, (u, p, n) => { const sb = .02; onWall(sd, sb, lerp(.07, hiL(sb) - dvOf(sb, .05), u), offL, p, n); }, Object.assign({ samples: 40 }, TH));          // back seam, a row each side of the join
      stitchRow(G, (u, p, n) => { const sj = sV + .05 - .32 * u; onWall(sd, sj, lerp(.05, hiL(sj) - dvOf(sj, .05), u), offL, p, n); }, Object.assign({ samples: 50 }, TH)); // vamp lining to quarter lining
      stitchRow(G, (u, p, n) => { const sj = sV + .085 - .32 * u; onWall(sd, sj, lerp(.05, hiL(sj) - dvOf(sj, .05), u), offL, p, n); }, Object.assign({ samples: 50 }, TH));
    }
    // the binding tape round the top edge, from the throat on one side round the heel to the throat on the other, and its stitch row
    const S1 = xT - .14, tapeW = .034, along = x => lerp(Math.pow(x, 2.2), x, sstep(.3, .7, x));
    const tape = decal(120, 3, (a, b, p, n) => {
      const t = 2 * a - 1, sd = t < 0 ? -1 : 1, sj = Math.max(2e-4, S1 * along(Math.abs(t))), e = sstep(0, .03, S1 - sj);
      onWall(sd, sj, hiL(sj) - dvOf(sj, tapeW * b * e), .002 + (b > 0 && b < 1 ? .0032 : .0012) * e, p, n);
    });
    tape.computeVertexNormals();
    stitchRow(G, (u, p, n) => { const t = 2 * u - 1, sd = t < 0 ? -1 : 1, sj = Math.max(2e-4, (S1 - .03) * along(Math.abs(t))); onWall(sd, sj, hiL(sj) - dvOf(sj, tapeW * .62), .002 + .0036, p, n); }, Object.assign({ samples: 220 }, TH, { bed: null }));
    const lc = new THREE.Color(look.lining);
    piece('lining', 'lining', [mesh(body, grain({ color: look.lining, roughness: .97 }, 5.4, .5, .03, null, 'mesh')),   // knitted mesh, pits about 2.3 mm apart
      mesh(tape, grain({ color: lc.clone().multiplyScalar(.62), roughness: .9, side: THREE.DoubleSide }, 9, .3, .03, null, 'cloth')),
      mesh(G.build(), plain({ color: lc.clone().multiplyScalar(2.3).addScalar(.05), roughness: .85 })), mesh(B.build(), seamBed())]);
  }

  // ---- steel toe cap (dome with a flat lip under the toes)
  {
    const lo = s => (s < 2.34 ? .55 * Math.pow(1 - (s - 2.2) / .14, 2) : 0);
    // (it stands 6 mm clear of the foot form, so that its flat facets never cut through the lining inside it)
    const dome = wallPatch(last, [1, -1].map(sd => ({ sig: st(2.2, L, 34).map(s => s * sd), lo, hi: () => 1 })), .006, .012, { nv: 20 });
    const G = new Geo(), xs = st(2.36, L + .004, 22, L + .004), a = [], b = [];
    for (const x of xs) for (const sd of [1, -1]) {
      const zo = sd * last.halfW(sd, x, .004), zi = sd * last.halfW(sd, x, -.085), y = last.y0(x);
      const wx = last.warpX(x, y);
      a.push(G.v(wx, y + .012, zo), G.v(wx, y + .012, zi)); b.push(G.v(wx, y - .004, zo), G.v(wx, y - .004, zi));
    }
    for (let c = 0; c < xs.length - 1; c++) for (const k of [0, 2]) {
      const i = c * 4 + k, j = i + 4;
      G.quad(a[i], a[j], a[j + 1], a[i + 1], 0, 1, 0); G.quad(b[i], b[j], b[j + 1], b[i + 1], 0, -1, 0);
      G.quad(a[i + 1], a[j + 1], b[j + 1], b[i + 1], 0, 0, k ? 1 : -1);
    }
    // pressed steel with the dull, even skin it leaves the press with: a soft broad shine, not a mirror
    const steel = Object.assign(plain({ color: 0x979ca4, metalness: 1, roughness: .46 }), { envMapIntensity: .78 });
    piece('toecap', 'toecap', [mesh(dome, steel), mesh(G.build(true), steel)]);
  }

  // ---- heel counter (stiff cup round the heel)
  {
    const cup = wallPatch(last, [{
      sig: wrap(st(0, 1.0, 20)), lo: () => 0, hi: s => last.vAtY(s, lerp(1.0, last.y0(s) + .02, Math.pow(s, 1.7))),
    }], .003, .015, { nv: 8 });
    // its bottom edge is turned in flat under the heel (the lasting margin), widest at the back and running out to nothing at the front ends
    const G = new Geo(), xs = st(-.012, 1.0, 26), a = [], b = [];
    for (const x of xs) for (const sd of [1, -1]) {
      const w = .115 * (1 - sstep(.5, .98, x)) + .012 * (1 - sstep(.98, 1.0, x));
      const zo = sd * last.halfW(sd, x, .012), zi = sd * Math.min(Math.abs(zo), last.halfW(sd, x, -w)), y = last.y0(Math.max(0, x));
      const wx = last.warpX(x, y);
      a.push(G.v(wx, y + .013, zo), G.v(wx, y + .013, zi)); b.push(G.v(wx, y - .003, zo), G.v(wx, y - .003, zi));
    }
    for (let c = 0; c < xs.length - 1; c++) for (const k of [0, 2]) {
      const i = c * 4 + k, j = i + 4;
      G.quad(a[i], a[j], a[j + 1], a[i + 1], 0, 1, 0); G.quad(b[i], b[j], b[j + 1], b[i + 1], 0, -1, 0);
      G.quad(a[i + 1], a[j + 1], b[j + 1], b[i + 1], 0, 0, k ? 1 : -1);
    }
    const stiff = grain({ color: 0x8b867d, roughness: .9 }, 58, .42, .08);     // pressed fibre board: dull, with a fine fleck
    piece('counter', 'counter', [mesh(cup, stiff), mesh(G.build(true), stiff)]);
  }

  // ---- vamp (front of the upper, with wings running back under the quarters)
  {
    // (cut) behind the tab the vamp ends in a wing that lies on the quarter: its edge is the slanting seam, and it stands a hair proud
    // of the quarter there. Just before the tab it dips under the quarter instead, as the tab lies over the vamp
    const hi = (s, sd) => (cut && s < sV ? Math.min(1, vSeam(s) + dvOf(s, .03) * sstep(sV - .05, sV - .012, s)) : Math.min(1, Aedge(Math.max(s, sV), sd) + .04));
    const relief = cut ? (P, N, s) => .0055 * (1 - sstep(sV - .07, sV - .02, s)) : null;
    // the vamp must have stations at the tip of the tab and close behind it: its top edge has to stay under the tab right up to the tip
    const sts = keysExact(keys(st(cut ? cut.seam[0][0] - SHIFT - .012 : sV - .07, L, cut ? 52 : 44), [sV, xT - .2, xT - .16, xT - .12, xT - .08, xT - .05, xT - .028, xT - .012, xT]), [xF - .045, xF - .03, xF - .02, xF - .012, xF - .006, xF - .0025, xF]);
    piece('vamp', 'vamp', [mesh(wallPatch(last, [1, -1].map(sd => ({ sig: sts.map(s => s * sd), lo: () => 0, hi, relief })), O, T_V, { nv: 16 }), leather())]);
  }

  // ---- quarters (side walls: body, the eyelet strip, and its top end)
  for (const sd of [1, -1]) {
    const id = sd > 0 ? 'quarterR' : 'quarterL';
    if (!want.has(id)) continue;
    const m = a => a.map(s => s * sd);
    const thr = [xT - .2, xT - .16, xT - .12, xT - .08, xT - .05, xT - .028, xT - .012, xT];
    // the tab: with a photo its end is a round corner and then straight over the top, so the stations crowd together there
    const stsTab = tabFit ? keys(st(sV, xF - .03, 17), thr).concat([.024, .019, .015, .0115, .0085, .006, .004, .0025, .0012, 0].map(d => xF - d)) : keys(st(sV, xF, 18), thr);
    // (cut) the quarter stops at the slanting seam, a little way under the vamp's wing, and its eyelet strip has a slanting top end
    const qLo = cut ? s => clamp(vSeam(s) - dvOf(s, .02) * (1 - sstep(sV - .05, sV - .012, s)), 0, 1) : () => 0;
    const geo = wallPatch(last, [
      { sig: m(st(0, sJ, cut ? 44 : 26)), lo: qLo, hi: s => vCB(s) },
      { sig: m(st(sJ, sV, 5)), lo: qLo, hi: () => 1 },
      { sig: m(stsTab), lo: (s, side) => Aedge(s, side), hi: () => 1 },
      { sig: m(cut ? keys(st(sE, sJ, 16), [sR]) : st(sE, sJ, 14)), lo: s => vE(s), hi: cut ? s => Math.min(1, vEt(s)) : () => 1 },
    ], O, T_Q, { nv: 12 });
    const G = new Geo(), G2 = new Geo(), B = new Geo(), off = O + T_Q + .0006;
    let GG = G;                                       // the row being sewn goes into this one
    const row = (sF, vF, o) => stitchRow(GG, (u, p, n) => { const s = sF(u); onWall(sd, s, clamp(vF(s, u), 0, 1), off, p, n); }, Object.assign({ bed: B }, o));
    // A seam of the tab: from the middle of the shoe, where it meets the other quarter's, round the corner and back along the
    // bottom edge, on the line fitted to the photo. Only as far as the side photo does not show the seam itself (the photo
    // fades out where the leather turns to face upward); from there on the photo's own stitches carry on along the same line.
    // There the photo, laid on from the side, shows its stitches drawn out wide across the leaning leather, so the made ones
    // begin as wide as those and come down to their true width over the top. Their thread is as bright as the photo's is here.
    const GT = new Geo(), GT2 = new Geo();
    const tabSeam = (f, GT) => {
      const wc = .3, sEnd = sF - .1; let on = true;
      stitchRow(GT, (u, p, n) => {
        let s, v; if (u < wc) { v = lerp(1, f.v1, u / wc); s = f.up(v); } else { s = lerp(f.s1, sEnd, (u - wc) / (1 - wc)); v = f.low(s); }
        onWall(sd, s, v, off, p, n);
        if (!u) p.z = 0;                               // starts on the middle line, so the two quarters' seams meet with one ordinary gap between them
      }, Object.assign({ bed: B, samples: 200, keep: (p, n) => on && (on = n.z * sd < .5), wide: (p, n) => 1 + .7 * sstep(.2, .5, n.z * sd), start: (SEAM.pitch - SEAM.len) / 2 }, SEAM));
    };
    for (const k of [.03, .058]) {
      GG = k < .04 ? G : G2;
      // round the bottom of the lacing. With a photo, the photo brings the seams on the sides; these rows are only for the top, which the side photo cannot see
      // (in the photo the seam lies 2 mm nearer the edge of the leather where it comes up the side, so the rows start there and ease over)
      const kt = s => (photo ? k - .024 * (1 - sstep(sF - .02, sF + .16, s)) : k);
      if (tabFit) tabSeam(tabFit[sd > 0 ? 0 : 1].seams[k < .04 ? 0 : 1], k < .04 ? GT : GT2);
      else row(u => lerp(photo ? sF - .12 : sV - k, xF - .05, u), s => Aedge(s) + dvOf(s, kt(s)) * (1 + 2.5 * sstep(xT - .2, xF, s)), { samples: 80, keep: photo ? (p => Math.abs(p.z) < TOP_Z) : (p => Math.abs(p.z) > .006) });   // (without a photo: the two quarters' rows stop where they meet on the middle line)
      // under the collar: with a photo only round the back of the heel, where the two rows carry on from one side to the other
      const kc = photo ? (k < .04 ? .014 : .037) : k;
      const under = photo && tracks ? tracks.under[k < .04 ? 0 : 1] : null;
      if (under) stitchRow(cut && k < .04 ? G2 : G, (u, p, n) => {          // on the photo's own row, so the two meet (cut: the upper row is the pale one)
        const s = lerp(2e-4, sJ - .04, u * u * u); let v = last.vAtY(s, yOnLine(s, under));
        for (let i = 0; i < 3; i++) { onWall(sd, s, clamp(v, 0, 1), off, p, n); v += (under(p.x) - p.y) / last.wallLen(s); }
        onWall(sd, s, clamp(v, 0, 1), off, p, n);
        if (!u) p.z = 0;                              // the row starts on the centre line of the heel, so the two quarters' rows meet with one ordinary gap between them
      }, Object.assign({ bed: B, samples: 120, keep: unseen, start: (SEAM.pitch - SEAM.len) / 2 }, SEAM));
      else row(u => lerp(photo ? 2e-4 : .07, sJ - .04, u * u * u), s => vCB(s) - dvOf(s, kc), { samples: 120, keep: photo && unseen, start: photo ? .005 : null });
      if (!photo) row(() => sV - k, (s, u) => lerp(.22, A0 + dvOf(s, k), u), { samples: 24 });              // side seam
    }
    GG = G;
    if (!photo) {
      row(() => BACK_S, (s, u) => lerp(.24, vCB(BACK_S) - .04, u), { samples: 24 });                        // back seam
      row(u => lerp(sE + .04, sJ - .03, u), s => vE(s) + dvOf(s, .03), { samples: 50 });                    // back edge of the eyelet strip
    }
    const ms = [mesh(geo, leather()), mesh(G.build(), thread()), mesh(G2.build(), thread2()), mesh(B.build(), seamBed())];
    if (tabFit) {   // (cut: the tab's outer seam is the pale thread, its inner one the red)
      const tc = c => plain({ color: new THREE.Color(c).multiplyScalar(1.2), roughness: .8 });
      ms.push(mesh(GT.build(), tc(cut && look.stitch2 != null ? look.stitch2 : look.stitch)), mesh(GT2.build(), tc(look.stitch)));
    }
    piece(id, id, ms);
  }

  // ---- collar padding (soft band round the ankle, quilted in rolls that run together at the front)
  if (cut) {
    // A collar whose quilting is read off the photo (look.cut): two valleys of stitching run round it and cross on each side.
    // Above them and between them the leather is padded into rolls; below them it is a flatter band, and in front of where
    // they cross it lies smooth, where the badge sits. The piece reaches down to the strap and the heel piece, forward under
    // the eyelet strip, and round the front of the top edge above the strip's top end.
    const VA = cut.valleys[0].line, VB = cut.valleys[1].line, fA = pline(VA), fB = pline(VB), xX = cut.cross;
    const cbL = pline(cut.collarEdge), stayPts = [cut.stay.end[1], ...cut.stay.edge], wl = memo(s => last.wallLen(s));
    const o = .003, NVC = 36, UL = .014;              // UL: how far the piece runs on under its neighbours
    const lo = memo(s => Math.max(0, vCB(s) - UL / wl(s)));
    const hi = memo(s => (s < sE - 1e-6 ? 1 : Math.min(1, vE(s) + UL / wl(s))));
    const loF = memo(s => Math.max(0, vEt(s) - UL / wl(s)));
    const relief = (P, N, s, v) => {
      const X = P.x + N.x * .06, Y = P.y + N.y * .06, a = fA(X), b = fB(X), u = Y - Math.max(a, b), l = Y - Math.min(a, b);
      const H = u > 0 ? .034 : l < 0 ? .013 : X < xX ? .03 : .002, W = H > .02 ? .08 : .045;        // top roll, lower band, middle roll, smooth front
      const k = clamp((Math.min(pdist(VA, X, Y), pdist(VB, X, Y)) - .012) / W, 0, 1), dT = (1 - v) * wl(s);
      return H * Math.sqrt(1 - (1 - k) * (1 - k)) * sstep(0, .035, Y - cbL(X)) * sstep(.004, .034, pdist(stayPts, X, Y)) * (.3 + .7 * Math.sqrt(1 - Math.pow(1 - Math.min(1, dT / .06), 2)));
    };
    const geo = wallPatch(last, [{ sig: wrap(keysExact(st(0, sJ, 48), [sE - 2e-5, sE])), lo, hi, relief },
      // (the front lobe starts in a point a hair behind the strip's corner, so that it closes the gap the main part leaves there; a wider step shows as a line)
      ...[1, -1].map(sd => ({ sig: [sE - 2e-5, ...st(sE, sR, 10)].map(s => s * sd), lo: s => (s < sE - 1e-6 ? 1 : loF(s)), hi: () => 1, relief, nv: 10 }))], o, CUT_BASE - o, { nv: NVC });
    const meshes = [mesh(geo, Object.assign(grain({ color: look.collar, roughness: (look.gloss || .36) + .04 }, look.grain || 30, look.pebble, .2, PH(1, 1, 1, 0)), { envMapIntensity: look.shine || 1 }))];
    const Pq = new THREE.Vector3(), Nq = new THREE.Vector3();
    const pad = (sd, s, v) => { last.wallPN(sd, s, v, Pq, Nq); return CUT_BASE + relief(Pq, Nq, s, v); };
    // the padded surface as the rows of the mesh really have it (a stitch must lie on that, not on the ideal shape between two rows)
    const padRow = (sd, s, v) => { const a = lo(s), b = Math.max(a + 1e-4, hi(s)), r = clamp((v - a) / (b - a), 0, 1) * NVC, r0 = Math.min(NVC - 1, Math.floor(r)); return lerp(pad(sd, s, a + (b - a) * r0 / NVC), pad(sd, s, a + (b - a) * (r0 + 1) / NVC), r - r0); };
    {
      // the quilting: a pale row and a red row in each valley. The photo shows them on the two sides; made stitches carry them round the back of the heel
      const G = new Geo(), G2 = new Geo(), B = new Geo();
      for (const val of cut.valleys) for (const up of [1, -1]) {
        const line = pline(val.line.map(([x, y]) => [x, y + up * val.gap / 2]));
        stitchRow(up > 0 ? G2 : G, (u, p, n) => {
          const t = 2 * u - 1, sd = t < 0 ? -1 : 1, s = lerp(2e-4, .6, Math.abs(t * t * t)); let v = last.vAtY(s, yOnLine(s, line));
          for (let k = 0; k < 4; k++) { v = clamp(v, 0, 1); onWall(sd, s, v, padRow(sd, s, v) + .0006, p, n); v += (line(p.x) - p.y) / wl(s); }
          v = clamp(v, 0, 1); onWall(sd, s, v, padRow(sd, s, v) + .0006, p, n);
        }, Object.assign({ samples: 240, bed: B, keep: unseen }, QUILT));
      }
      meshes.push(mesh(G.build(), thread()), mesh(G2.build(), thread2()), mesh(B.build(), seamBed()));
    }
    {
      // the lining cloth is turned over the top edge as a narrow piping (side photo): out of the lining, over the edge and 2 mm down the outside
      const band = [[-.0095, 0, .002], [.008, 0, .011], [.034, 0, .012], [.058, 0, .005], [.0625, .009, 0], [.0612, .019, 0]], S1 = sR - .01, LZ = .03;
      const along = x => lerp(Math.pow(x, 2.2), 1 - (1 - x) * (1 - x), sstep(.5, 1, x));
      const cuff = decal(112, band.length - 1, (a, b, p, n) => {
        const t = 2 * a - 1, sd = t < 0 ? -1 : 1, s = Math.max(2e-4, S1 * along(Math.abs(t)));
        const e = Math.pow(Math.max(0, 1 - Math.pow(clamp((s - (S1 - LZ)) / LZ, 0, 1), 2.2)), .6);   // the cut end closes over the last 3 mm
        const [off, down, up] = band[Math.round(b * (band.length - 1))];
        const v = 1 - dvOf(s, down * e), T = pad(sd, s, 1), oo = off > .06 ? pad(sd, s, v) + (off - .058) : off > 0 ? off * T / .058 : off;
        last.wallPN(sd, s, v, p, n);
        p.addScaledVector(n, lerp(T + .0012, oo, e)); p.y += up * e + .0012 * (1 - e);
      });
      cuff.computeVertexNormals();
      meshes.push(mesh(cuff, grain({ color: look.cuff != null ? look.cuff : look.lining, roughness: .95, side: THREE.DoubleSide }, 7, .3, .03, null, 'cloth')));
    }
    piece('collar', 'collar', meshes);
  } else {
    const two = shape.rolls === 2;
    const lo = s => Math.max(0, vCB(s) - .02), hi = s => Math.min(1, vE(s));
    // the valleys between the rolls: where the photo's quilting rows run, when they were measured
    const lines = tracks && !two ? tracks.quilt : null;
    const qLine = line => memo(s => { const a = lo(s), b = Math.max(a + 1e-4, hi(s)); return clamp((last.vAtY(s, yOnLine(s, line)) - a) / (b - a), .08, .92); });
    const qa = lines && qLine(lines[0]), qb = lines && qLine(lines[1]);
    const q1 = s => (two ? .5 : lines ? qa(s) : lerp(.35, .43, sstep(0, .6, s)));
    const q2 = s => (two ? 1 : lines ? lerp(qb(s), q1(s) + .02, sstep(.8, .95, s)) : lerp(.67, q1(s) + .02, sstep(.74, 1.0, s)));
    const fade = s => 1 - sstep(.9, 1.04, s);
    const puff = (s, q) => {
      const a = q1(s), b = q2(s), f = q < a ? q / a : q < b ? (q - a) / Math.max(.02, b - a) : (q - b) / Math.max(.02, 1 - b);
      const roll = Math.pow(Math.abs(Math.sin(Math.PI * clamp(f, 0, 1))), .55), k = fade(s);
      return (.008 + .032 * (roll * k + .55 * (1 - k) * Math.pow(Math.sin(Math.PI * q), .5))) * (1 - sstep(sJ - .3, sJ - .02, s));
    };
    const geo = wallPatch(last, [{ sig: wrap(keys(st(0, sJ, 34), [sE])), lo, hi }], .003, .047, { nv: 24, puff });
    const meshes = [mesh(geo, Object.assign(grain({ color: look.collar, roughness: look.shine ? look.gloss + .04 : .46 }, look.shine ? look.grain : 46, look.shine ? look.pebble : .32, .2, PH(1, 1, 1, 0)), { envMapIntensity: look.shine || 1 }))];
    {
      // the quilting: one row of stitches in each valley between the rolls. With a photo, only round the back of the heel
      const G = new Geo(), B = new Geo();
      // each row runs in one go from the inner side round the back of the heel to the outer side
      for (const [i, qf] of (two ? [q1] : [q1, q2]).entries()) {
        stitchRow(G, (u, p, n) => {
          const t = 2 * u - 1, s = lerp(2e-4, .95, Math.abs(t * t * t)), a = lo(s), b = Math.max(a + 1e-4, hi(s));
          const at = q => {
            const r = clamp(q, 0, 1) * 24, r0 = Math.min(23, Math.floor(r)), pf = lerp(puff(s, r0 / 24), puff(s, (r0 + 1) / 24), r - r0);   // the padding as the 24 rows of the surface really have it
            onWall(t < 0 ? -1 : 1, s, a + (b - a) * q, .003 + .047 + pf + .0006, p, n);
          };
          let q = qf(s); at(q);
          if (lines) for (let k = 0; k < 3; k++) { q += (lines[i](p.x) - p.y) / (last.wallLen(s) * (b - a)); at(q); }   // exactly on the photo's row
        }, Object.assign({ samples: 240, bed: B, keep: photo && unseen }, photo ? QUILT : null));
      }
      meshes.push(mesh(G.build(), thread()), mesh(B.build(), seamBed()));
    }
    if (photo || look.cuff != null) {
      // the black cloth that binds the top of the collar (side and 3/4 photos): it comes up out of the lining, over the top edge and
      // a little way down the outside. It keeps its full width all the way to the front corner of the collar, where it runs
      // over the top end of the eyelet strip, as in the side photo. Across the band: [out from the wall, down the outside, up]
      const band = [[-.0095, 0, .002], [.008, 0, .011], [.034, 0, .012], [.058, 0, .005], [.0625, .028, 0], [.0605, .055, 0]], S1 = xC + .02, LZ = .03;
      // along its length the rows crowd together at the back of the heel and at its two ends
      const along = x => lerp(Math.pow(x, 2.2), 1 - (1 - x) * (1 - x), sstep(.5, 1, x));
      const onStrip = s => sstep(sE - .015, sE + .02, s);                       // 0 where the padding reaches the top, 1 where the eyelet strip does
      const topOff = s => lerp(.05 + puff(s, 1), O + T_Q + .002, onStrip(s));   // how far out the top edge under the binding stands
      // the surface the outside of the binding lies on: the padding, or the leather of the eyelet strip above the padding's edge
      const under = (s, v) => {
        const v0 = lo(s), v1 = hi(s), r = clamp((v - v0) / Math.max(1e-6, v1 - v0), 0, 1) * 24, r0 = Math.min(23, Math.floor(r));
        const pad = .05 + lerp(puff(s, r0 / 24), puff(s, (r0 + 1) / 24), r - r0);
        return lerp(pad, O + T_Q + .002, sstep(-1, 1, (v - v1) / dvOf(s, .008)));
      };
      const cuff = decal(112, band.length - 1, (a, b, p, n) => {
        const t = 2 * a - 1, s = Math.max(2e-4, S1 * along(Math.abs(t)));
        const e = Math.pow(Math.max(0, 1 - Math.pow(clamp((s - (S1 - LZ)) / LZ, 0, 1), 2.2)), .6);   // the cut end closes over the last 3 mm
        const [off, down, lift] = band[Math.round(b * (band.length - 1))];
        const v = 1 - dvOf(s, down * e), T = topOff(s);
        last.wallPN(t < 0 ? -1 : 1, s, v, p, n);
        const o = off > .06 ? under(s, v) + (off - .058) : off > 0 ? off * T / .058 : off;
        p.addScaledVector(n, lerp(T + .0012, o, e)); p.y += lift * e + .0012 * (1 - e);
      });
      cuff.computeVertexNormals();
      meshes.push(mesh(cuff, photo ? grain({ color: look.cuff || 0x121214, roughness: .97, side: THREE.DoubleSide }, 6.2, .5, .03, null, 'mesh')
        : grain({ color: look.cuff, roughness: .95, side: THREE.DoubleSide }, 7, .3, .03, null, 'cloth')));   // SRF 666: the grey lining cloth, rolled over the top edge
    }
    piece('collar', 'collar', meshes);
  }

  // ---- side panel (SRF 666): a strip laid over each side
  for (const sd of [1, -1]) {
    if (!want.has('sidePanel') || look.panel == null) continue;
    if (cut) {
      // (cut) the grey panel is the small four-sided piece between the strap, the smooth leather under the badge, the eyelet strip
      // and the vamp's wing. It lies on the quarter and shows its own part of the photo.
      const pTop = vOn(pline(cut.panel.top)), pBot = vOn(pline(cut.panel.bottom));
      const g = wallPatch(last, [{ sig: st(cut.panel.top[0][0] - SHIFT, sV + .012, 22).map(s => s * sd), lo: s => Math.max(pBot(s), vSeam(s)), hi: s => Math.min(pTop(s), vE(s)) }], O + T_Q + .0004, .0036, { nv: 6 });
      piece('sidePanel', sd > 0 ? 'sidePanelR' : 'sidePanelL', [mesh(g, grain({ color: look.panel, roughness: .62 }, 70, .3, .15, PH(2, 0, 0)))]);
      continue;
    }
    const lo = s => clamp(1.5 * (s - 1.46), 0, .7), hi = s => clamp(1.5 * (s - 1.24), 0, .7);
    const geo = wallPatch(last, [{ sig: st(1.24, 1.92, 18).map(s => s * sd), lo, hi }], O + T_Q + .0005, .008, { nv: 5 });
    const G = new Geo(), B = new Geo();
    const G2 = new Geo();
    for (const e of [.1, .9, .24, .76]) stitchRow(e > .2 && e < .8 ? G2 : G, (u, p, n) => { const s = lerp(1.3, 1.86, u), a = lo(s), b = hi(s); onWall(sd, s, a + (b - a) * e, O + T_Q + .009, p, n); }, { samples: 40, bed: B });
    piece('sidePanel', sd > 0 ? 'sidePanelR' : 'sidePanelL', [mesh(geo, grain({ color: look.panel, roughness: .62 }, 70, .3, .15)), mesh(G.build(), thread()), mesh(G2.build(), thread2()), mesh(B.build(), seamBed())]);
  }

  // ---- tongue (padded strip under the laces)
  const dirI = new THREE.Vector3(xC - xT, last.yRim(xC) - last.yRim(xT), 0).normalize();   // up the lace line
  const nrmI = new THREE.Vector3(dirI.y, -dirI.x, 0);                                      // out of the instep
  {
    const cl = [];
    for (let i = 0; i <= 12; i++) { const x = lerp(xT + .2, xC, i / 12); last.wall(1, x, 1, P); cl.push(new THREE.Vector3(P.x, P.y, 0)); }
    const top = cl[cl.length - 1];
    // above the lacing it stands up, a little forward of the collar (photo: its top is at about x 1.11, y 1.91)
    cl.push(top.clone().add(Q.set(-.02, .06, 0)), top.clone().add(Q.set(-.02, .12, 0)), top.clone().add(Q.set(-.005, .165, 0)));
    const path = new THREE.CatmullRomCurve3(cl), n = 52, m = 12, G = new Geo(), GB = look.tongueBack != null ? new Geo() : G, Tg = new THREE.Vector3(), Nn = new THREE.Vector3();
    // one point of the tongue: u along it (0 at the vamp, 1 at the top), q across (-1..1); k = 1 top face, 0 underside
    const at = (u, q, k, out) => {
      path.getPointAt(u, P); path.getTangentAt(u, Tg); Nn.set(Tg.y, -Tg.x, 0).normalize();
      const zr = P.x < xT ? last.zRim(clamp(P.x, xC, xT)) : 0;
      // at the bottom of the lacing it is wider than the opening and runs on well under the tab, so that nothing but tongue shows there
      const low = 1 - sstep(.3, .6, u);
      let w = clamp(zr + .06 + .045 * low, .1 + .05 * low, .33) * lerp(.88, 1, sstep(0, .18, u));
      const tt = clamp((u - .88) / .12, 0, 1), se = Math.pow(Math.max(0, 1 - Math.pow(tt, 2.2)), 1 / 2.2);
      w *= lerp(1, .8, sstep(.72, 1, u)) * se;                                                               // narrower toward the top, rounded corners
      const sag = .03 * q * q * se * se;                                                                     // (the sides hang back less as the top runs in)
      const pad = (.038 + .008 * sstep(.74, .9, u)) * Math.pow(Math.max(0, 1 - q * q * q * q), .5) * sstep(0, .2, u) * Math.pow(Math.max(0, 1 - tt * tt * tt * tt), .5)   // padded, most near the top; flat at the rim all round
        - .0035 * Math.sin(u * 58) * sstep(.12, .3, u) * (1 - sstep(.68, .8, u)) * (1 - q * q)                // soft creases where the laces press
        - .006 * Math.exp(-Math.pow((u - .9) / .012, 2));                                                    // the stitch line sinks in
      const d = k ? pad - sag - .004 : -.026 - sag;
      out[0] = P.x + Nn.x * d; out[1] = P.y + Nn.y * d; out[2] = q * w; return out;
    };
    // rows along it: evenly up to where the top begins to round, then closer and closer together round the corners,
    // so the top closes as a round, thin lip (the last row is the very tip, where the two faces meet in one edge)
    const KT = 12, uOf = i => (i <= n - KT ? .88 * i / (n - KT) : .88 + .12 * Math.sin((i - (n - KT)) / KT * HALF_PI));
    const tp = [], bt = [], tn = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const u = uOf(i), q = -1 + 2 * j / m; tp.push(at(u, q, 1, [])); bt.push(at(u, q, 0, [])); tn.push([Nn.x, Nn.y, 0]);
    }
    const rows = m + 1, it = [], ib = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const k = i * rows + j, i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(m, j + 1);
      const a = tp[i0 * rows + j], b = tp[i1 * rows + j], c = tp[i * rows + j0], d = tp[i * rows + j1];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      if (nx * tn[k][0] + ny * tn[k][1] < 0) { nx = -nx; ny = -ny; nz = -nz; }
      if (i === n) {   // the tip: both faces turn to look along the tongue, out of its end
        const tx = -tn[k][1], ty = tn[k][0];
        it.push(G.v(tp[k][0], tp[k][1], tp[k][2], (tn[k][0] + tx) * Math.SQRT1_2, (tn[k][1] + ty) * Math.SQRT1_2, 0)); ib.push(GB.v(bt[k][0], bt[k][1], bt[k][2], (tx - tn[k][0]) * Math.SQRT1_2, (ty - tn[k][1]) * Math.SQRT1_2, 0));
        continue;
      }
      it.push(G.v(tp[k][0], tp[k][1], tp[k][2], nx / l, ny / l, nz / l)); ib.push(GB.v(bt[k][0], bt[k][1], bt[k][2], -tn[k][0], -tn[k][1], 0));
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * rows + j, b = a + rows; G.quadN(it[a], it[b], it[b + 1], it[a + 1]); GB.quadN(ib[a], ib[b], ib[b + 1], ib[a + 1]); }
    // the edge all round: a narrow wall between the two faces. It faces outward wherever the outline runs (sideways down the
    // sides, along the tongue round the top corners), and leans toward each face where it meets it, so the edge reads as rounded
    for (const j of [0, m]) {
      const wt = [], wb = [], sg = j ? 1 : -1;
      for (let i = 0; i <= n; i++) {
        const k = i * rows + j, a = tp[Math.max(0, i - 1) * rows + j], b = tp[Math.min(n, i + 1) * rows + j], tx = -tn[k][1], ty = tn[k][0];
        const da = (b[0] - a[0]) * tx + (b[1] - a[1]) * ty, dz = b[2] - a[2];
        let ox = -sg * dz * tx, oy = -sg * dz * ty, oz = sg * da; const l = Math.hypot(ox, oy, oz) || 1; ox /= l; oy /= l; oz /= l;
        if (i === n) { ox = tx; oy = ty; oz = 0; }
        for (const [f, pts, ids] of [[.6, tp, wt], [-.6, bt, wb]]) {
          const x = ox + f * tn[k][0], y = oy + f * tn[k][1], h = Math.hypot(x, y, oz);
          ids.push(G.v(pts[k][0], pts[k][1], pts[k][2], x / h, y / h, oz / h));
        }
      }
      for (let i = 0; i < n; i++) G.quadN(wt[i], wt[i + 1], wb[i + 1], wb[i]);
    }
    for (let j = 0; j < m; j++) G.flat(tp[j], tp[j + 1], bt[j + 1], bt[j], 1, -1, 0);
    // the stitch line across the top of the tongue
    const SG = new Geo(), SB = new Geo(), sp = [];
    stitchRow(SG, (uu, p, nn) => { at(.9, lerp(-.8, .8, uu), 1, sp); p.set(sp[0], sp[1], sp[2]); nn.set(Nn.x, Nn.y, 0); p.addScaledVector(nn, .0012); }, { samples: 30, bed: SB });
    // and a row down each edge of the tongue (top-opening photo)
    for (const q of [-.8, .8]) stitchRow(SG, (uu, p, nn) => { at(lerp(.24, .885, uu), q, 1, sp); p.set(sp[0], sp[1], sp[2]); nn.set(Nn.x, Nn.y, 0); p.addScaledVector(nn, .0012); }, { samples: 40, bed: SB });
    // smooth coated leather, finer and glossier than the pebbled upper
    const tm = look.photo
      ? Object.assign(grain({ color: look.tongue, roughness: .36 }, 85, .07, .1), { envMapIntensity: .95 })
      : Object.assign(grain({ color: look.tongue, roughness: .46 }, 46, .32, .2), { envMapIntensity: 1 });
    // the woven RUN label under the stitch line (top-opening photo): it reads across the tongue, its top toward the top of the tongue
    const lp = [], label = decal(8, 5, (a, b, p, nn) => { at(lerp(.755, .872, b), lerp(.5, -.5, a), 1, lp); p.set(lp[0], lp[1], lp[2]); nn.set(Nn.x, Nn.y, 0); p.addScaledVector(nn, .003); });
    const tms = [mesh(G.build(), tm), mesh(SG.build(), thread()), mesh(SB.build(), seamBed()), mesh(label, sticker({ map: runTexture(...(look.tongueLabel || ['#aeb1b9', '#17171a'])), roughness: .8 }))];
    if (GB !== G) tms.push(mesh(GB.build(), grain({ color: look.tongueBack, roughness: .95 }, 7, .3, .03, null, 'cloth')));   // the underside of the tongue, lined in its own cloth
    piece('tongue', 'tongue', tms);
  }

  // ---- eyelets (four D-rings each side) and the points the laces run through
  const anchor = { 1: [], '-1': [] };
  {
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), R = new THREE.Vector3();
    // the tab seen from above: square at the ring, drawn to a rounded point at the other end (a shield)
    const tabShape = new THREE.Shape();
    tabShape.moveTo(.02, -.043); tabShape.lineTo(.02, .043); tabShape.lineTo(-.055, .043);
    tabShape.quadraticCurveTo(-.108, .034, -.116, 0); tabShape.quadraticCurveTo(-.108, -.034, -.055, -.043); tabShape.closePath();
    const TILT = .42;                                  // the ring lifts off the leather toward the laces
    for (const sd of [1, -1]) {
      const tabs = [], rings = [];
      for (let i = 0; i < 4; i++) {
        const [s, v] = cut ? locate(sd, cut.rings[i][0], cut.rings[i][1]) : [lerp(xT - .2, xC + .16, i / 3), 0];   // (cut: where the photo shows each ring)
        const vv = cut ? v : last.vAtDist(sd, s, .074);
        last.wallPN(sd, s, vv, P, N); last.wall(sd, s, 1, R);
        X.subVectors(R, P); X.addScaledVector(N, -X.dot(N)).normalize();                                     // X: over the leather toward the lace line
        if (cut) { Y.copy(dirI).addScaledVector(N, -dirI.dot(N)).normalize(); Q.crossVectors(Y, N); if (Q.dot(X) < 0) Q.negate(); X.copy(Q).normalize(); }   // (cut: square to the lace line, as the photo shows the rings)
        Y.crossVectors(N, X).normalize();
        const base = P.clone().addScaledVector(N, O + T_Q + .001);
        const loc = (x, y, h) => base.clone().addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(N, h);
        const tabGeo = new THREE.ExtrudeGeometry(tabShape, { depth: .009, bevelEnabled: true, bevelThickness: .004, bevelSize: .004, bevelSegments: 2, curveSegments: 8 });
        if (cut) {
          // (cut) here the rings sit high on the instep, where the leather is strongly curved: the tab is laid onto the leather
          // point by point, so that its tip does not stand off it
          const e = 1e-3, Ts = new THREE.Vector3(), Tv = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), P2 = new THREE.Vector3(), N2 = new THREE.Vector3();
          last.wall(sd, s + e, vv, A); last.wall(sd, s - e, vv, B); Ts.subVectors(A, B).multiplyScalar(.5 / e);
          last.wall(sd, s, Math.min(1, vv + e), A); last.wall(sd, s, vv - e, B); Tv.subVectors(A, B).multiplyScalar(1 / (Math.min(1, vv + e) - (vv - e)));
          const ss = Ts.dot(Ts), sv = Ts.dot(Tv), tv = Tv.dot(Tv), det = ss * tv - sv * sv, pos = tabGeo.attributes.position;
          for (let k = 0; k < pos.count; k++) {
            D.set(0, 0, 0).addScaledVector(X, pos.getX(k)).addScaledVector(Y, pos.getY(k));
            const ds = D.dot(Ts), dv = D.dot(Tv), a = (ds * tv - dv * sv) / det, b = (dv * ss - ds * sv) / det, v2 = vv + b;
            last.wallPN(sd, clamp(s + a, 1e-3, L - 1e-3), clamp(v2, 0, 1), P2, N2);
            P2.addScaledVector(N2, O + T_Q + .001 + pos.getZ(k)).addScaledVector(Tv, Math.max(0, v2 - 1));
            pos.setXYZ(k, P2.x, P2.y, P2.z);
          }
          tabGeo.computeVertexNormals();
          tabs.push({ geo: tabGeo });
        } else tabs.push({ geo: tabGeo, matrix: basis(X, Y, N, base) });
        tabs.push({ geo: new THREE.CylinderGeometry(.0135, .0135, .088, 10, 1), matrix: basis(X, Y, N, loc(.021, 0, .0125)) });                    // the fold that holds the ring
        const pts = [];
        for (const y of [.036, .018, 0, -.018, -.036]) pts.push(loc(.021, y, .0125));                                                              // straight bar, inside the fold
        for (let k = 0; k <= 10; k++) { const t = -Math.PI / 2 + Math.PI * k / 10, x = .07 * Math.cos(t); pts.push(loc(.021 + x, .041 * Math.sin(t), .0125 + x * TILT)); }
        rings.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', .3), 44, .0088, 6, true) });
        anchor[sd].push(loc(.064, 0, .0125 + .043 * TILT + .004));
      }
      piece('eyelets', sd > 0 ? 'eyeletsR' : 'eyeletsL', [
        mesh(merge(tabs), Object.assign(plain({ color: 0x0b0b0d, roughness: .3 }), { envMapIntensity: .9 })),
        mesh(merge(rings), plain({ color: look.ring != null ? look.ring : 0x17171a, metalness: .9, roughness: .28 })),
      ]);
    }
  }

  // ---- laces (criss-cross through the rings, a knot and a bow with its two ends)
  {
    const A = anchor['-1'], B = anchor[1], tubes = [], tips = [], R = .027;
    const tube = (curve, seg) => { const g = new THREE.TubeGeometry(curve, seg, R, 8, false), uv = g.attributes.uv, k = curve.getLength() * 3.6; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * k); tubes.push({ geo: g }); };
    // from ring to ring over the tongue: it leaves each ring along the ring, then lies over the tongue
    const span = (a, b, h) => {
      const mid = a.clone().add(b).multiplyScalar(.5).addScaledVector(nrmI, h);
      tube(new THREE.CatmullRomCurve3([a, a.clone().lerp(mid, .32).addScaledVector(nrmI, h * .45), mid, b.clone().lerp(mid, .32).addScaledVector(nrmI, h * .45), b], false, 'catmullrom', .5), 16);
    };
    span(A[0], B[0], .02);
    for (let i = 0; i < 3; i++) { span(A[i], B[i + 1], .022); span(B[i], A[i + 1], .08); }
    const K = A[3].clone().add(B[3]).multiplyScalar(.5).addScaledVector(nrmI, .085).addScaledVector(dirI, .035);
    span(A[3], K, .012); span(B[3], K, .012);
    const Z = new THREE.Vector3(0, 0, 1), at = (z, n, d) => K.clone().addScaledVector(Z, z).addScaledVector(nrmI, n).addScaledVector(dirI, d);
    const Tn = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    for (const g of [1, -1]) {
      tube(new THREE.CatmullRomCurve3([at(g * .01, 0, 0), at(g * .14, .06, -.03), at(g * .3, .01, -.12), at(g * .4, -.09, -.26), at(g * .33, -.11, -.36), at(g * .17, -.01, -.22), at(g * .03, .025, -.03)]), 34);   // loop of the bow
      const end = new THREE.CatmullRomCurve3([at(g * .01, .012, 0), at(g * .1, .06, -.1), at(g * .21, .04, -.26), at(g * .33, -.05, -.42), at(g * .42, -.18, -.52)]);
      tube(end, 24);                                                                                                                                                              // loose end ...
      end.getTangentAt(1, Tn); end.getPointAt(1, P);
      tips.push({ geo: new THREE.CylinderGeometry(R * .82, R * .74, .1, 10, 1), matrix: new THREE.Matrix4().compose(P.clone().addScaledVector(Tn, .045), new THREE.Quaternion().setFromUnitVectors(UP, Tn), new THREE.Vector3(1, 1, 1)) });   // ... with its tip
    }
    // the knot: the cord wound once round itself
    tubes.push({ geo: new THREE.TorusGeometry(.034, R * .95, 8, 14), matrix: basis(nrmI, dirI, Z, K.clone().addScaledVector(nrmI, .012)) });
    tubes.push({ geo: new THREE.SphereGeometry(.036, 10, 8), matrix: new THREE.Matrix4().makeScale(1.15, .85, 1.3).setPosition(K) });
    const lt = laceTexture(look.lace, look.laceFleck);
    piece('laces', 'laces', [mesh(merge(tubes), plain({ map: lt, bumpMap: lt, bumpScale: 1.4, roughness: .82 })),mesh(merge(tips), Object.assign(plain({ color: 0x0c0c0e, roughness: .22 }), { envMapIntensity: 1 }))]);
  }

  // ---- RUN badge (outer side, just under the eyelet strip, where it is in the photo)
  {
    let s = 1.555 - SHIFT, v = last.vAtY(s, .935), bw = .34, bh = .115, off = O + T_Q + .008, X = dirI.clone().multiplyScalar(-1);
    if (cut) {   // where, how big and at what slant the photo shows it; it sits on the smooth front of the collar
      [s, v] = locate(1, cut.badge.at[0], cut.badge.at[1], CUT_BASE); [bw, bh] = cut.badge.size; off = CUT_BASE + .01;
      const a = cut.badge.angle * Math.PI / 180; X = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    }
    last.wallPN(1, s, v, P, N);
    X.addScaledVector(N, -X.dot(N)).normalize();
    const Y = new THREE.Vector3().crossVectors(N, X).normalize();
    const geo = new THREE.BoxGeometry(bw, bh, .016);
    geo.applyMatrix4(basis(X, Y, N, P.clone().addScaledVector(N, off)));
    if (photo) piece('badge', 'badge', [mesh(geo, grain({ color: look.badgeBg, roughness: .4 }, 60, 0, 0, PH(0, 0, 0)))]);
    else {
      const side = plain({ color: look.badgeBg, roughness: .45 }), face = plain({ map: badgeTexture(look.badgeBg, look.badgeText), roughness: .4 });
      piece('badge', 'badge', [mesh(geo, [side, side, side, side, face, side])]);
    }
  }

  // ---- under the foot: footbed, insole board, steel midplate
  {
    const bed = last.yBed;
    const fbTop = (x, q) => bed(x) + .069 + .05 * Math.pow(Math.abs(q), 3) * (1 - sstep(.8, 1.5, x)) + (q < 0 ? .035 * q * q * sstep(.9, 1.3, x) * (1 - sstep(1.5, 1.95, x)) : 0);
    const [fbCloth, fbFoam] = plate(last, -.028, fbTop, x => bed(x) + .039, 46, 10, { bevT: .013, bevB: .005, split: true });
    piece('footbed', 'footbed', [mesh(fbCloth, grain({ color: look.footbed, roughness: .96 }, 7, .42, .03, null, 'cloth')),   // woven top cloth, threads about 1.8 mm apart
      mesh(fbFoam, grain({ color: new THREE.Color(look.footbed).multiplyScalar(1.35).addScalar(.012), roughness: 1 }, 95, .5, .02)),   // the foam body under the cloth: its cut edge and underside
      // RUN printed under the heel (top-opening photo). It reads from heel to toe
      mesh(decal(14, 6, (a, b, p, nn) => {
        const x = lerp(.3, 1.13, a), z = lerp(.2, -.2, b), sd = z < 0 ? -1 : 1, q = z / last.halfW(sd, x, -.028), y = fbTop(x, q) + .003;
        p.set(last.warpX(x, y), y, z); nn.set(0, 1, 0);
      }), sticker({ map: runTexture('#5f626b', null), transparent: true, depthWrite: false, roughness: .95 }))]);
    piece('board', 'board', [mesh(plate(last, -.03, x => bed(x) + .037, x => bed(x) + .015, 46, 8, { bevT: .006, bevB: .006 }), grain({ color: 0x625d55, roughness: 1 }, 64, .5, .06))]);   // pressed fibre board, edges eased
    // the steel midplate is powder coated against rust: an even satin black skin with the fine orange-peel ripple that powder
    // leaves when it is baked on (pits about 1 mm apart), and a soft, broad sheen instead of the mirror of bare steel
    piece('midplate', 'midplate', [mesh(plate(last, -.055, x => bed(x) + .013, x => bed(x) + .001, 46, 8, { bevT: .0042, bevB: .0042 }), Object.assign(grain({ color: 0x0a0b0d, roughness: .43 }, 105, .22, .12, null, null, true), { envMapIntensity: .85 }))]);
  }

  // ---- sole. Its side view is the side photo: the rim that climbs at the heel and over the toe, the hump under the arch,
  // the raised arch underneath and the row of tread blocks. A cup that the upper sits in (the soft midsole on SRF 666)
  // and a tread layer under it.
  {
    const xs = []; for (let i = 0; i <= 72; i++) xs.push(-FLARE - .002 + (L + 2 * FLARE + .004) * (1 - Math.cos(Math.PI * i / 72)) / 2);
    const rimY = curve(soleLook.rim || [[-.135, .36], [-.124, .4], [-.09, .565], [-.065, .69], [-.05, .728], [0, .75], [.168, .614], [.295, .563], [.476, .523], [.622, .509], [.767, .532], [.912, .547], [1.021, .532],
      [1.13, .496], [1.293, .433], [1.475, .369], [1.657, .327], [1.929, .296], [2.201, .287], [2.474, .309], [2.655, .351], [2.8, .424], [2.91, .542], [2.973, .64], [3.01, .632], [3.04, .6]]);
    const gnd = curve(soleLook.gnd || [[-.14, .32], [-.1, .13], [-.05, .045], [.02, 0], [.3, 0], [2.3, 0], [2.6, .03], [2.8, .07], [2.9, .14], [2.97, .24], [3.04, .36]]);
    const ground = x => Math.max(0, gnd(x));                                                                              // heel rounding and toe spring
    const lugH = soleLook.lug || .1, arch = soleLook.arch || [.7, .8, 1.24, 1.38];
    const lugD = x => lugH * sstep(-.1, .06, x) * (1 - sstep(2.84, 3.0, x));                                             // depth of the tread
    const botY = x => ground(x) + lugD(x) + .065 * sstep(arch[0], arch[1], x) * (1 - sstep(arch[2], arch[3], x));           // underside without lugs (raised arch)
    const int0 = curve(soleLook.int || [[-.14, .42], [-.05, .3], [.1, .22], [.5, .25], [.7, .33], [.875, .39], [1.05, .33], [1.2, .25], [1.47, .225], [1.75, .2], [2.4, .19], [2.75, .22], [2.9, .3], [3.04, .46]]);
    const intY = x => Math.max(int0(x), botY(x) + .035);                                                                   // line between the two sole layers
    const gIn = O + T_Q + .004, gR = .088, ROLL = .036;                                                                                 // inside of the cup; how far the rim stands out past the foot form
    const W = (sd, x, g) => last.soleW(sd, x, g), Wy = (sd, x, g, y) => last.soleWy(sd, x, g, y);
    // top of the rim: as in the photo, but over the toe it may not climb higher than the leather it leans on
    const toeRim = shape.toeRim == null ? 1 : shape.toeRim, rimT = x => { const y = rimY(x); return toeRim < 1 && x > 2.2 ? lerp(Math.min(y, lerp(.29, .37, sstep(2.2, 3.04, x))), y, toeRim) : y; };
    const topY = x => { const s = last.soleS(x, gR); return s > xT ? Math.min(rimT(x), last.yRim(Math.min(s, L - .03)) + .012) : rimT(x); };
    // top of the sole at a station: where there is a foot inside it, the rim stands at least 6 mm above the footbed
    const yrOf = x => (Math.max(W(1, x, gIn), W(-1, x, gIn)) > 1e-4 ? Math.max(topY(x), last.yBedP(x) + .06) : topY(x));
    {   // tell the materials where the join line runs
      const n = 512, d = new Uint16Array(n);
      for (let i = 0; i < n; i++) { const x = RIM_X0 + RIM_W * (i + .5) / n; d[i] = THREE.DataUtils.toHalfFloat(yrOf(x)); }
      const t = new THREE.DataTexture(d, n, 1, THREE.RedFormat, THREE.HalfFloatType);
      t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; rimMap.value = t;
    }
    {   // the outlines are blunt at both ends: an outline opens to its width within a millimetre or two of where it starts.
        // Put stations close together there, or the rim would close in a point (a notch behind the heel and at the nose).
      const lo = xs[0], hi = xs[xs.length - 1];
      for (const g of [gIn, gIn + .004, gIn + .004 + ROLL * .44, gIn + .004 + ROLL * .79, gIn + .004 + ROLL, .1, FLARE - .017, .118, .124, .128, FLARE]) {
        const [a, b] = last.soleEnds(g);
        for (const d of [0, .0005, .002, .006, .013, .022]) xs.push(a + d, b - d);
      }
      xs.sort((p, q) => p - q);
      for (let i = xs.length - 1; i > 0; i--) if (xs[i] - xs[i - 1] < 3e-4 || xs[i] > hi || xs[i] < lo) xs.splice(i, 1);
    }
    const bT = last.y0(L - .02), rT = last.yRim(L - .08);
    const cup = loft(last, xs, x => {
      const yr = yrOf(x), yb = Math.min(last.yBedP(x), yr - .02), yi = Math.min(intY(x), yr - .05), gc = gIn + .004;
      const bead = Math.min(.056, (yr - yi) * .5), half = sd => {
        const zi = W(sd, x, gIn);
        // the roll along the top edge: half a circle that starts on the leather
        const roll = [90, 64, 38, 12, -14, -40, -66, -88].map(a => { const t = a * Math.PI / 180, y = yr - bead / 2 + bead / 2 * Math.sin(t); return [Wy(sd, x, gc + ROLL * Math.cos(t), y), y]; });
        const pts = [[Math.max(0, zi - .05), yb], [Math.max(0, zi - .012), yb + .012], [Wy(sd, x, gIn, yb + .05), Math.min(yb + .05, yr - .01)], [Wy(sd, x, gIn + .001, yr - .006), yr - .006],
          ...roll, [Wy(sd, x, gc + .014, yr - bead - .01), yr - bead - .01], [W(sd, x, .118), (yr - bead + yi) / 2], [W(sd, x, .126), yi + .012], [W(sd, x, .128), yi]];
        // behind the heel and in front of the toe the inner lines have closed on the centre line. A closed line may not stand higher than
        // the next one out, or it would leave a blade standing on the centre line: it comes down to it as it closes (the rounded end of the rim)
        for (let k = pts.length - 2; k >= 0; k--) if (pts[k][0] < .03 && pts[k][1] > pts[k + 1][1]) pts[k][1] = lerp(pts[k + 1][1], pts[k][1], sstep(0, .03, pts[k][0]));
        return pts.map(p => [p[0] * sd, p[1]]);
      };
      // the nose of the leather leans back as it rises (a dome). At the very front the rim leans back with it, or a hollow would open between them
      const lean = (z, y) => {
        if (x < 2.86) return 0;
        const h = clamp((y - bT) / (rT - bT), 0, .985);
        return -.25 * (1 - Math.pow(1 - Math.pow(h, TOE_P), 1 / TOE_P)) * (1 - sstep(.34, .52, Math.abs(z))) * sstep(2.86, 2.97, x);
      };
      return [[0, yb], ...half(1), [0, yi], ...half(-1).reverse()].map(p => [p[0], p[1], 0, lean(p[0], p[1])]);
    });
    const tray = loft(last, xs, x => {
      const yb = botY(x), yi = Math.max(yb + .02, Math.min(intY(x), yrOf(x) - .05)), yk = yb - lugD(x) * (soleLook.tread ? 0 : .62), half = sd => [[W(sd, x, .128), yi], [W(sd, x, FLARE), yi - .012], [W(sd, x, FLARE), (yi + yb) / 2], [W(sd, x, .124), yb + .018], [W(sd, x, .1), yb],
        [W(sd, x, .1) * .57, yb], [W(sd, x, .1) * .5, yk]].map(p => [p[0] * sd, p[1]]);
      return [[0, yi], ...half(1), [0, yk], ...half(-1).reverse()];
    });
    // tread blocks, in the rhythm of the photo: three under the heel, seven under the forefoot
    const LG = new Geo(), block = shape.lug === 'block';
    const lug = (sd, pts) => {       // pts: [x, fraction of the half width]
      const top = pts.map(([x, f]) => [x, botY(x) + .006, sd * f * last.soleW(sd, x, .1)]);
      const cx = top.reduce((a, p) => a + p[0], 0) / top.length, cz = top.reduce((a, p) => a + p[2], 0) / top.length;
      const bot = top.map(p => { const x = cx + (p[0] - cx) * .86; return [x, ground(x), cz + (p[2] - cz) * .86]; });
      for (let k = 0; k < top.length; k++) { const j = (k + 1) % top.length; LG.flat(top[k], top[j], bot[j], bot[k], (top[k][0] + top[j][0]) / 2 - cx, 0, (top[k][2] + top[j][2]) / 2 - cz); }
      LG.flat(bot[0], bot[1], bot[2], bot[3], 0, -1, 0);
    };
    const rowsX = soleLook.rows || [[.15, .105], [.4, .095], [.655, .1], [1.46, .1], [1.74, .09], [1.985, .09], [2.21, .08], [2.43, .08], [2.635, .08], [2.82, .07]];
    let floor = null;
    if (soleLook.tread) {
      // The tread as it is on the sole photo: every block is an outline traced on that picture. A point of the picture is brought
      // onto the sole by how far along it lies (the grooves between the side lugs fall where the side photo has them) and how far
      // across, from one edge of the sole to the other.
      const T = soleLook.tread, [ea, eb] = last.soleEnds(FLARE), [ta, tb] = last.soleEnds(.1);
      const xOf = pline([[T.ends[1], eb], ...T.along, [T.ends[0], ea]]), eL = pline(T.left), eR = pline(T.right);
      const at = ([px, py]) => {
        const x = clamp(xOf(py), ta + .012, tb - .012), t = (px - eL(py)) / (eR(py) - eL(py)), zo = W(1, x, FLARE), zi = W(-1, x, FLARE);
        return [x, clamp(zo - t * (zo + zi), -W(-1, x, .1) * .985, W(1, x, .1) * .985)];
      };
      // a long edge is cut into short ones first, so that it follows the curve of the sole
      const outline = pts => pts.flatMap((p, k) => { const q = pts[(k + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 45)); return Array.from({ length: n }, (_, j) => at([lerp(p[0], q[0], j / n), lerp(p[1], q[1], j / n)])); });
      const yTop = x => botY(x) + .006, yBot = (x, depth) => (depth ? botY(x) - depth : Math.min(ground(x), botY(x) - .016));
      const mid = pts => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
      // the face that meets the ground is smaller than the foot of the block: its sides slope (dir -1: they slope away from the middle)
      const face = (pts, c, depth, inset, dir = 1) => pts.map(([x, z]) => { const d = Math.hypot(c[0] - x, c[1] - z) || 1, k = dir * Math.min(.3, inset / d), X = x + (c[0] - x) * k; return [X, yBot(X, depth), z + (c[1] - z) * k]; });
      const walls = (top, bot, c, dir = 1) => { for (let k = 0; k < top.length; k++) { const j = (k + 1) % top.length; LG.flat(top[k], top[j], bot[j], bot[k], dir * ((top[k][0] + top[j][0]) / 2 - c[0]), 0, dir * ((top[k][2] + top[j][2]) / 2 - c[1])); } };
      const solid = (px, depth = 0, inset = .013) => {
        const pts = outline(px), c = mid(pts), top = pts.map(([x, z]) => [x, yTop(x), z]), bot = face(pts, c, depth, inset), cb = [c[0], yBot(c[0], depth), c[1]];
        walls(top, bot, c);
        for (let k = 0; k < bot.length; k++) { const j = (k + 1) % bot.length; LG.flat(cb, bot[k], bot[j], bot[j], 0, -1, 0); }
      };
      for (const b of T.blocks) solid(b);
      for (const [d, b] of T.low || []) solid(b, d, .008);
      if (T.oval) { const [ox, oy, rx, ry, d] = T.oval; solid(Array.from({ length: 18 }, (_, k) => [ox + rx * Math.cos(k * Math.PI / 9), oy + ry * Math.sin(k * Math.PI / 9)]), d, .01); }
      for (const [o, n] of T.rings || []) {
        const po = o.map(at), pi = n.map(at), c = mid(po), to = po.map(([x, z]) => [x, yTop(x), z]), ti = pi.map(([x, z]) => [x, yTop(x), z]), bo = face(po, c, 0, .012), bi = face(pi, c, 0, .007, -1);
        walls(to, bo, c); walls(ti, bi, c, -1);
        for (let k = 0; k < bo.length; k++) { const j = (k + 1) % bo.length; LG.flat(bo[k], bo[j], bi[j], bi[k], 0, -1, 0); }
      }
      // the bottom of the grooves lies in shadow
      floor = loft(last, xs.filter(x => x > ta + .006 && x < tb - .006), x => { const yb = botY(x), a = W(1, x, .1) * .992, b = W(-1, x, .1) * .992; return [[0, yb + .004], [a, yb + .004], [a, yb - .0012], [0, yb - .0012], [-b, yb - .0012], [-b, yb + .004]]; });
    } else for (const [xc, hl] of rowsX) for (const sd of [1, -1]) {
      if (last.soleW(sd, xc, .1) < .2) continue;
      if (block) {
        lug(sd, [[xc - hl, .64], [xc + hl, .64], [xc + hl, 1], [xc - hl, 1]]);
        lug(sd, [[xc - hl + .01, .06], [xc + hl + .005, .06], [xc + hl - .025, .55], [xc - hl - .005, .55]]);
      } else {
        lug(sd, [[xc - hl, .6], [xc + hl - .02, .68], [xc + hl + .01, 1], [xc - hl + .02, 1]]);
        lug(sd, [[xc - hl + .08, .04], [xc + hl + .08, .04], [xc + hl - .02, .52], [xc - hl - .02, .52]]);
      }
    }
    const top = () => grain({ color: look.soleTop, roughness: .62 }, 62, .4, .2, PH(1, -1)), bottom = () => grain({ color: look.soleBottom, roughness: .66 }, 62, .4, .2, PH(1, -1));
    const shade = () => (floor ? [mesh(floor.build(true), grain({ color: new THREE.Color(look.soleBottom).multiplyScalar(.42), roughness: .85 }, 62, .4, .2))] : []);
    if (want.has('midsole')) {
      piece('midsole', 'midsole', [mesh(cup.build(true), top())]);
      const m = bottom(); piece('outsole', 'outsole', [mesh(tray.build(true), m), mesh(LG.build(), m), ...shade()]);
    } else {
      const m = bottom(); piece('outsole', 'outsole', [mesh(cup.build(true), m), mesh(tray.build(true), m), mesh(LG.build(), m), ...shade()]);
    }
  }

  parts.sort((a, b) => a.order - b.order);
  // small parts that ride on a bigger one take its place in the ring
  const all = parts.flatMap(p => p.pieces);
  for (const pc of all) { pc.host = (pc.ride && all.find(o => o.key === pc.ride)) || pc; if (!pc.host.ring) pc.host.ring = { l: [0, 0], p: [0, 0] }; }
  if (want.has('midsole')) { const o = all.find(q => q.key === 'outsole'); if (o) o.ring = { l: o.ring.l, p: [0, -4] }; }   // two sole layers: the outsole hangs lower on a tall screen
  return { def, group, parts, pivot: new THREE.Vector3(1.45, .95, 0) };
}

// soft studio light for reflections (two soft boxes and a pale room), made once
export function makeStudio(renderer) {
  const scene = new THREE.Scene(), box = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(c, c, c * 1.02) })); m.position.set(x, y, z); scene.add(m); };
  const room = new THREE.Mesh(new THREE.BoxGeometry(40, 24, 40), new THREE.MeshBasicMaterial({ color: 0x34363c, side: THREE.BackSide })); scene.add(room);
  box(18, .2, 12, 6, 0, 10.5, 2);     // big soft box above
  box(.2, 11, 14, 4.2, -16, 4, 5);      // large key panel, front left
  box(.2, 9, 3.5, 9, 16, 5, -9);        // narrow bright strip behind on the right (rim light)
  box(12, 6, .2, 1.6, 3, 4, 17);        // soft fill from the front
  box(7, 4, .2, 5, -6, 6, -17);         // kicker behind
  box(40, .2, 40, 1.15, 0, -5, 0);      // pale floor, like the page ground
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(scene, .035).texture;
  pm.dispose(); scene.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
  return tex;
}
