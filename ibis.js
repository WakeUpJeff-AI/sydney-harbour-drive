// The bin chicken (Australian white ibis) and the bin it lives off. Two versions of the bird share one skeleton:
// a plain one for far away and weak phones, and one with real feathers for close up. Every feather is a small curved
// card; its shaft, barbs and frayed edge are painted here on a canvas. No outside pictures or models.
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/addons/utils/BufferGeometryUtils.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = (h) => new THREE.Color(h), UP = V(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const random = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };

/* ---------- shapes ---------- */
// A smooth curve through rows of numbers.
function row(list, t) { const n = list.length - 1, f = clamp(t) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, g = (k) => list[clamp(k, 0, n)], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)); }
// A round thing swept along a curve in the x-y plane. rows: [x, y, half height, half width].
function ring(rows, t, a) { const e = 1e-3, p = row(rows, t), q = row(rows, t + e), o = row(rows, t - e), l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, tx = (q[0] - o[0]) / l, ty = (q[1] - o[1]) / l; const h = Math.max(1e-4, p[2]) * Math.sin(a), s = rows[rows.length - 1][0] > rows[0][0] ? 1 : -1; return V(p[0] - ty * h * s, p[1] + tx * h * s, Math.max(1e-4, p[3]) * Math.cos(a)); }
function sweep(rows, N, seg, colour, bump) {
  const pos = [], col = [], idx = [], c = new THREE.Color();
  for (let i = 0; i <= N; i++) for (let j = 0; j < seg; j++) { const t = i / N, a = (j / seg) * 6.28319, p = ring(rows, t, a); if (bump) { const m = row(rows, t), k = bump(t, a); p.x = m[0] + (p.x - m[0]) * k; p.y = m[1] + (p.y - m[1]) * k; p.z *= k; } pos.push(p.x, p.y, p.z); c.set(typeof colour === 'function' ? colour(t, a, p) : colour); col.push(c.r, c.g, c.b); }
  for (let i = 0; i < N; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); idx.push(a, a + seg, b, b, a + seg, b + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  // whichever way the curve runs, outside is outside
  const n = g.attributes.normal, m = row(rows, 0.5), k = Math.floor(N / 2) * seg; if ((pos[k * 3] - m[0]) * n.getX(k) + (pos[k * 3 + 1] - m[1]) * n.getY(k) + pos[k * 3 + 2] * n.getZ(k) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  return g.toNonIndexed();
}
function paint(g, color) { g = g.index ? g.toNonIndexed() : g; const c = C(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; }
const orb = (r, c, x, y, z, d = 2) => paint(new THREE.IcosahedronGeometry(r, d).translate(x, y, z), c);
const block = (w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0) => paint(new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))), c);

/* ---------- feathers ---------- */
// The picture: four kinds side by side, root at the bottom: body, flight, black lace, straw.
function plumage() {
  const N = 512, w = N / 4, make = (bg) => { const c = document.createElement('canvas'); c.width = c.height = N; const q = c.getContext('2d'); q.fillStyle = bg; q.fillRect(0, 0, N, N); return [c, q]; }, [cc, q] = make('#e9e4da'), [ac, m] = make('#000'), R = random(5);
  const wide = [(t) => 0.93 * Math.min(1, t * 5) ** 0.7 * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.52) / 0.48) ** 2.6)), (t) => 0.9 * Math.min(1, t * 7) ** 0.6 * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.72) / 0.28) ** 2.2)), (t) => (0.34 + 0.6 * smooth(0, 0.45, t)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2)), (t) => 0.55 * Math.min(1, t * 6) * (1 - t) ** 0.55];
  for (let k = 0; k < 4; k++) {
    const x0 = w * (k + 0.5), lace = k === 2, n = lace ? 120 : 420; q.save(); q.beginPath(); q.rect(w * k, 0, w, N); q.clip(); q.fillStyle = ['#ebe6dc', '#eeeae1', '#fff', '#f3e6bf'][k]; q.fillRect(w * k, 0, w, N);
    m.save(); m.beginPath(); m.rect(w * k + 1, 0, w - 2, N); m.clip();
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { // one barb
      const t = (i + R() * 0.8) / n, len = wide[k](t) * (w / 2 - 3) * (1 - (R() < 0.12 ? R() * 0.3 : R() * 0.07)), y = N - 6 - t * (N - 24), rise = len * (lace ? 0.9 : 0.75), L = 200 + R() * 55 - (1 - t) * 44;
      q.strokeStyle = lace ? `rgba(255,255,255,${0.3 + R() * 0.7})` : `rgba(${L},${L - 4},${L - 13},.5)`; q.lineWidth = lace ? 2.4 : 1.5; q.beginPath(); q.moveTo(x0, y); q.quadraticCurveTo(x0 + s * len * 0.5, y - rise * 0.35, x0 + s * len, y - rise); q.stroke();
      m.strokeStyle = '#fff'; m.lineWidth = lace ? 2.1 : 3.4; m.beginPath(); m.moveTo(x0, y); m.quadraticCurveTo(x0 + s * len * 0.5, y - rise * 0.35, x0 + s * len, y - rise); m.stroke();
    }
    if (!lace) { // dark towards the root, where the next feather lies on top, and a worn, dusty tip
      const g = q.createLinearGradient(0, N, 0, 0); g.addColorStop(0, 'rgba(96,84,74,.7)'); g.addColorStop(0.22, 'rgba(140,126,110,.3)'); g.addColorStop(0.42, 'rgba(160,145,125,0)'); g.addColorStop(0.9, 'rgba(150,132,108,0)'); g.addColorStop(1, 'rgba(146,128,104,.34)'); q.fillStyle = g; q.fillRect(w * k, 0, w, N);
      for (const s of [-1, 1]) { const e = q.createLinearGradient(x0 + s * w * 0.28, 0, x0 + s * w * 0.48, 0); e.addColorStop(0, 'rgba(120,100,80,0)'); e.addColorStop(1, 'rgba(122,106,90,.3)'); q.fillStyle = e; q.fillRect(s > 0 ? x0 : w * k, 0, w / 2, N); }
    }
    for (const [c, st, l] of [[q, lace ? '#fff' : '#b9aa92', 3.2], [q, lace ? '#fff' : '#fffaf0', 1.3], [m, '#fff', 4]]) { c.strokeStyle = st; c.lineWidth = l; c.beginPath(); c.moveTo(x0, N); c.lineTo(x0, 26); c.stroke(); }
    q.restore(); m.restore();
  }
  return [cc, ac].map((c, i) => { const t = new THREE.CanvasTexture(c); if (!i) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
}
// Collects feather cards into one mesh.
function Coat() {
  const P = [], N = [], K = [], U = [], c0 = new THREE.Color(), c1 = new THREE.Color();
  return {
    add(root, dir, out, { len = 0.1, wid = 0.05, kind = 0, color = '#fff', tip = null, lift = 0.1, curl = 0.2, camber = 0.3, seg = 2, sway = 0 }) {
      dir = dir.clone().normalize(); const side = dir.clone().cross(out).normalize(), n = side.clone().cross(dir).normalize(), v = []; c0.set(color); c1.set(tip || color);
      for (let i = 0; i <= seg; i++) for (const j of [-1, 0, 1]) { const t = i / seg, y = lift * t - curl * t * t, p = root.clone().addScaledVector(dir, len * t * (1 - curl * curl * t * 0.4)).addScaledVector(n, len * y - Math.abs(j) * camber * wid * 0.5).addScaledVector(side, j * wid * 0.5 + sway * len * t * t), q = n.clone().addScaledVector(side, j * camber * 1.5).addScaledVector(dir, -(lift - 2 * curl * t) * 0.8).normalize(), k = smooth(0.45, 0.8, t); v.push([p, q, [lerp(c0.r, c1.r, k), lerp(c0.g, c1.g, k), lerp(c0.b, c1.b, k)], [(kind + 0.5 + j * 0.49) / 4, t]]); }
      for (let i = 0; i < seg; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; for (const k of [a, a + 1, a + 3, a + 1, a + 4, a + 3]) { const [p, q, c, u] = v[k]; P.push(p.x, p.y, p.z); N.push(q.x, q.y, q.z); K.push(...c); U.push(...u); } }
    },
    geo() { const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['color', K, 3], ['uv', U, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); return g; },
  };
}

/* ---------- the bird, facing -x, feet at 0 ---------- */
const BODY = [[-0.5, 1.05, 0.03, 0.03], [-0.45, 1.04, 0.14, 0.115], [-0.31, 1.01, 0.235, 0.2], [-0.1, 0.985, 0.285, 0.25], [0.14, 0.975, 0.275, 0.245], [0.36, 0.985, 0.215, 0.19], [0.54, 0.995, 0.13, 0.115], [0.66, 0.99, 0.04, 0.04]];
const NECK = [[0.12, -0.1, 0.15, 0.13], [0.0, 0.02, 0.125, 0.112], [-0.09, 0.14, 0.085, 0.078], [-0.11, 0.28, 0.06, 0.056], [-0.065, 0.41, 0.048, 0.045], [-0.02, 0.52, 0.043, 0.04], [-0.028, 0.62, 0.044, 0.041], [-0.055, 0.67, 0.036, 0.036]];
const SKULL = [[0.085, 0.028, 0.012, 0.012], [0.068, 0.036, 0.048, 0.044], [0.025, 0.052, 0.076, 0.068], [-0.035, 0.06, 0.083, 0.076], [-0.09, 0.05, 0.07, 0.064], [-0.14, 0.032, 0.048, 0.043], [-0.19, 0.016, 0.035, 0.031], [-0.27, -0.004, 0.028, 0.025], [-0.36, -0.035, 0.0235, 0.021], [-0.45, -0.088, 0.0195, 0.0175], [-0.525, -0.165, 0.0155, 0.0145], [-0.57, -0.255, 0.0115, 0.0115], [-0.588, -0.34, 0.0075, 0.008], [-0.59, -0.365, 0.0015, 0.0015]];
const JAW = [[0.02, -0.004, 0.016, 0.02], [-0.04, -0.016, 0.02, 0.03], [-0.13, -0.034, 0.0145, 0.022], [-0.22, -0.062, 0.0115, 0.018], [-0.31, -0.11, 0.0095, 0.0145], [-0.385, -0.183, 0.008, 0.012], [-0.435, -0.27, 0.0065, 0.0095], [-0.455, -0.345, 0.0045, 0.0065], [-0.457, -0.37, 0.001, 0.001]];
const LEG = [[0.02, 0.02, 0.05, 0.05], [0.03, -0.12, 0.032, 0.032], [0.052, -0.24, 0.021, 0.021], [0.068, -0.325, 0.023, 0.024], [0.07, -0.36, 0.031, 0.031], [0.06, -0.395, 0.023, 0.023], [0.035, -0.5, 0.0165, 0.018], [0.008, -0.62, 0.018, 0.02], [0.0, -0.672, 0.024, 0.026]];
const TOE = [[0.015, 0.004, 0.016, 0.018], [-0.05, 0.008, 0.0135, 0.0165], [-0.075, 0.009, 0.016, 0.019], [-0.11, 0.004, 0.0115, 0.0145], [-0.135, 0.004, 0.0135, 0.0155], [-0.165, 0.0, 0.009, 0.011], [-0.185, -0.004, 0.0075, 0.007], [-0.215, -0.014, 0.001, 0.001]];
const EYE = [-0.086, 0.075, 0.0515], SKIN = C('#3a3032'), PINK = C('#8a4a44'), HORN = C('#17181b'), SHANK = C('#4b2b2b'), KNEE = C('#7d4740');
const mixed = (a, b, k) => a.clone().lerp(b, clamp(k));

function legs(hi) {
  const P = [], seg = hi ? 12 : 5; for (const s of [-1, 1]) { const x = s > 0 ? -0.05 : 0.07, z = s * 0.105;
    P.push(sweep(LEG, hi ? 56 : 9, seg, (t) => mixed(SHANK, KNEE, smooth(0.14, 0, Math.abs(t - 0.5)) * 0.8 + (hi ? 0.25 * hash(Math.round(t * 56)) : 0)), hi ? (t, a) => 1 + (t > 0.3 ? 0.06 * Math.abs(Math.sin(t * 88)) * (Math.sin(a * 2) * 0.5 + 0.5) : 0) : null).translate(x, 0, z));
    for (const [r, k] of [[-0.5, 0.86], [0, 1], [0.5, 0.86], [Math.PI - 0.2 * s, 0.55]]) P.push(sweep(TOE, hi ? 30 : 5, hi ? 8 : 4, (t) => (t > 0.84 ? HORN : mixed(SHANK, KNEE, 0.35 * Math.abs(Math.sin(t * 9)))), hi ? (t) => 1 + 0.07 * Math.abs(Math.sin(t * 60)) : null).scale(k, 1, 1).rotateY(r).translate(x, -0.68, z)); }
  return mergeGeometries(P);
}
// Bare neck and head: rings of loose skin, and the pink bands every real one has on the back of the neck.
const crinkle = (t, a) => Math.sin(t * 132 + Math.sin(a + t * 9) * 1.8 + 5 * noise(t * 17, a * 1.1)) * (0.35 + 0.65 * noise(t * 21 + 7, a * 0.9));
const folds = (t, a) => 1 + 0.055 * crinkle(t, a) * smooth(0.3, 0.42, t) + 0.08 * (noise(t * 26, a * 1.6) - 0.5);
const neckSkin = (t, a) => { const crease = crinkle(t, a), back = Math.max(0, 1 - Math.abs(a - Math.PI / 2) / 1.5); return mixed(mixed(mixed(SKIN, C('#735b56'), 0.4 - 0.32 * crease), PINK, back * smooth(0.6, 0.95, t) * (crease > 0.2 ? 0.9 : 0.15)), C('#cfc3ae'), smooth(0.33, 0.29, t + 0.02 * crease)); };
function neckGeo(hi) { return sweep(NECK, hi ? 110 : 8, hi ? 26 : 8, hi ? neckSkin : (t) => (t < 0.36 ? '#e2d9c8' : SKIN), hi ? folds : null); }
function skullGeo(hi) { // wrinkles gather at the nape and fade to fine mottled skin over the face
  const bill = 0.46, w = (t, a) => Math.sin(t * 150 + 4 * noise(t * 12, a * 1.4) + Math.sin(a * 2) * 1.2) * smooth(0.26, 0.1, t), spot = (t, a) => noise(t * 46 + 3, Math.cos(a) * 5 + Math.sin(a) * 4) + 0.5 * noise(t * 110, Math.cos(a) * 11 + 9) - 0.75;
  return sweep(SKULL, hi ? 130 : 13, hi ? 40 : 7, (t, a) => { if (!hi) return t < bill ? SKIN : HORN; if (t < bill) return mixed(mixed(SKIN, C('#7a615c'), 0.25 + 0.3 * w(t, a) + 0.7 * spot(t, a)), PINK, smooth(0.22, 0.03, t) * 0.85 * (w(t, a) > 0 ? 0.9 : 0.35)); return mixed(mixed(SKIN, HORN, smooth(bill, bill + 0.08, t)), C('#5d5455'), 0.45 * noise(t * 60, a * 2) + 0.35 * smooth(0.75, 1, t) + (Math.abs(Math.sin(a) - 0.25) < 0.14 ? -0.35 : 0)); },
    hi ? (t, a) => (t < bill ? 1 + 0.02 * w(t, a) + 0.035 * spot(t, a) : 1 - (Math.abs(Math.sin(a) - 0.25) < 0.12 ? 0.1 : 0) + 0.03 * (noise(t * 70, a * 2) - 0.5)) : null);
}
function jawGeo(hi) { const P = [sweep(JAW, hi ? 50 : 8, hi ? 14 : 5, (t) => mixed(HORN, C('#54393a'), 0.5 - 0.3 * t))]; P.push(sweep(JAW.slice(1, 7).map(([x, y, h, w]) => [x, y + h * 0.75, h * 0.4, w * 0.72]), hi ? 20 : 5, 6, '#b3424a')); return mergeGeometries(P); }
const eyesGeo = (hi) => { const P = []; for (const s of [-1, 1]) { const o = V(-0.8, 0.1, 0.6 * s).normalize(), e = V(EYE[0], EYE[1], EYE[2] * s), r = 0.025; P.push(orb(r, '#2a1409', e.x, e.y, e.z, hi ? 4 : 1)); if (hi) { const on = (d, k) => e.clone().addScaledVector(d, r * k), p = on(o, 0.42); P.push(orb(r * 0.66, '#040303', p.x, p.y, p.z, 4)); const g = on(V(-0.72, 0.5, 0.48 * s).normalize(), 0.9), h = on(V(-0.85, -0.3, 0.3 * s).normalize(), 0.94); P.push(orb(0.0064, '#ffffff', g.x, g.y, g.z, 2), orb(0.0026, '#9fb0c8', h.x, h.y, h.z, 1)); } } return mergeGeometries(P); };
// A ring of pale skin round each eye and a heavy upper lid: it has seen everything already.
function lidsGeo(shut) { const P = []; for (const s of [-1, 1]) { const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(-0.62, 0.1, 0.78 * s).normalize()), e = V(EYE[0], EYE[1], EYE[2] * s); if (shut) P.push(orb(0.0285, '#5b4643', e.x, e.y, e.z, 4)); else { P.push(paint(new THREE.TorusGeometry(0.0268, 0.0058, 10, 30).applyQuaternion(q).translate(e.x, e.y, e.z), '#9a7b72')); const l = new THREE.SphereGeometry(0.0288, 24, 12, 0, 6.2832, 0, 1.02); l.rotateZ(0.2).rotateX(0.2 * s).translate(e.x, e.y, e.z); P.push(paint(l, '#54403e')); } } return mergeGeometries(P); }

const surface = (u, a) => ring(BODY, u, a), outward = (u, a) => { const e = 0.004, p = surface(u, a), q = surface(u, a + e).sub(p).cross(surface(Math.min(1, u + e), a).sub(p)).normalize(), m = row(BODY, u); return q.dot(V(p.x - m[0], p.y - m[1], p.z)) < 0 ? q.negate() : q; }, backward = (u, a) => surface(Math.min(1, u + 0.01), a).sub(surface(u - 0.01, a)).normalize();
const WHITE = C('#fffdf8'), DUST = C('#d9ccb2'), MUD = C('#937b5a'), STRAW = C('#d8be7c'), INK = C('#15161a');
// White once. Dust everywhere, mud underneath and down the front, where the bin juice goes.
const grubby = (p, R) => mixed(mixed(WHITE, DUST, 0.06 + 0.7 * noise(p.x * 7 + 3, p.y * 9 + p.z * 5) * R() + 0.2 * R()), MUD, 0.62 * smooth(0.83, 0.67, p.y) * (0.4 + 0.6 * R()) + 0.35 * smooth(-0.3, -0.5, p.x) * R() + (R() < 0.05 ? 0.35 : 0));
function coats() {
  const R = random(11), trunk = Coat(), folded = Coat(), ruff = Coat(), thigh = Coat(), wing = [Coat(), Coat()];
  for (let u = 0.95; u > 0.02; u -= u > 0.3 ? 0.029 : 0.021) { const m = row(BODY, u), n = Math.max(7, Math.round((6.283 * (m[2] + m[3]) * 0.5) / lerp(0.027, 0.037, smooth(0.1, 0.5, u)))), off = R() * 6.283; for (let i = 0; i < n; i++) { const a = off + ((i + 0.35 * R()) / n) * 6.283, p = surface(u, a), o = outward(u, a), up = Math.sin(a), len = lerp(0.085, 0.165, smooth(0.08, 0.6, u)) * (1 + 0.15 * up) * (0.75 + 0.5 * R()); trunk.add(p, backward(u, a).addScaledVector(V(0, -1, 0), 0.18 * R()).addScaledVector(V(0, 0, 1), (R() - 0.5) * 0.42), o, { len, wid: len * (0.4 + 0.2 * R()), color: grubby(p, R), lift: 0.1 + 0.13 * R(), curl: 0.14 + 0.1 * R(), camber: 0.3, sway: (R() - 0.5) * 0.35 }); } }
  // long straw-coloured plumes hanging from the front of the neck
  for (let i = 0; i < 46; i++) { const a = 1.57 + (R() - 0.5) * 3.4, u = 0.07 + R() * 0.11, p = surface(u, a), o = outward(u, a); p.y = Math.min(p.y, 1.13); trunk.add(p.addScaledVector(o, 0.012), V(0.18 + 0.3 * R(), -1, (R() - 0.5) * 0.5 + p.z * 1.4), V(-1, 0.1, p.z * 2), { len: 0.17 + 0.13 * R(), wid: 0.03, kind: 3, color: mixed(STRAW, WHITE, R() * 0.7), lift: 0.2, curl: 0.24, seg: 3, sway: (R() - 0.5) * 0.3 }); }
  // the bustle: stiff white tail, then the black lace that falls over it
  for (let i = 0; i < 9; i++) { const k = i / 8 - 0.5; trunk.add(V(0.5, 1.0 - Math.abs(k) * 0.04, k * 0.12), V(1, -0.16, k * 0.85), V(0.1, 1, 0), { len: 0.34, wid: 0.1, kind: 1, color: mixed(WHITE, DUST, 0.5 * R()), lift: 0, curl: 0.12, seg: 3 }); }
  for (let i = 0; i < 64; i++) { const k = R() * 2 - 1, f = R(), p = surface(lerp(0.68, 0.93, f), 1.57 - k * 1.05).addScaledVector(V(0, 1, 0), 0.015 + 0.03 * R()); trunk.add(p, V(1, 0.2 - 0.3 * f + (R() - 0.5) * 0.35, k * 0.55 + (R() - 0.5) * 0.3), V(0.15, 1, k * 0.8), { len: 0.27 + 0.2 * R(), wid: 0.1 + 0.05 * R(), kind: 2, color: mixed(INK, C(R() < 0.5 ? '#2c3350' : '#3a2f2c'), R()), lift: 0.22 * R(), curl: 0.42 + 0.3 * R(), seg: 4, sway: (R() - 0.5) * 0.3 }); }
  // closed wings, from the long feathers underneath to the small ones over the shoulder
  for (const s of [-1, 1]) { const A = (d) => (s > 0 ? d : Math.PI - d), put = (u, d, out, len, wid, o) => { u += (R() - 0.5) * 0.035; const a = A(d + (R() - 0.5) * 0.07), p = surface(u, a), n = outward(u, a); p.addScaledVector(n, out); folded.add(p, backward(u, a).multiplyScalar(1).add(V(0, o.drop || 0, 0)), n, { len: len * (0.82 + 0.34 * R()), wid: wid * (0.85 + 0.3 * R()), color: mixed(WHITE, DUST, 0.15 + 0.45 * R() * R()), lift: 0.03 + 0.05 * R(), curl: 0.06, camber: 0.22, sway: (R() - 0.5) * 0.16, ...o }); };
    for (let i = 0; i < 5; i++) put(0.55 + i * 0.012, 0.3 + i * 0.1, 0.02 + i * 0.004, 0.46 - i * 0.02, 0.075, { kind: 1, tip: INK, seg: 4, drop: -0.05 + i * 0.03 });
    for (let i = 0; i < 9; i++) put(0.42 + i * 0.018, -0.08 + i * 0.125, 0.034 + i * 0.003, 0.36 - i * 0.008, 0.085, { kind: 1, seg: 3, drop: 0.05 - i * 0.016 });
    for (let i = 0; i < 11; i++) put(0.32 + i * 0.012, -0.16 + i * 0.12, 0.05, 0.2, 0.078, { kind: 1, seg: 3 });
    for (let r = 0; r < 5; r++) for (let i = 0; i < 11; i++) put(0.3 - r * 0.035 + i * 0.006, -0.16 + (i + (r % 2) * 0.5) * 0.12, 0.054 + r * 0.004, 0.115 - r * 0.012, 0.066 - r * 0.005, { color: mixed(WHITE, DUST, 0.1 + 0.5 * R()), lift: 0.05 + 0.07 * R(), sway: (R() - 0.5) * 0.3 }); }
  // the collar: white feathers run out raggedly up the bare neck
  for (let t = 0.02; t < 0.46; t += 0.016) { const m = row(NECK, t), n = Math.round((6.283 * m[3]) / 0.021), keep = 1 - smooth(0.35, 0.47, t); for (let i = 0; i < n; i++) { if (R() > keep + 0.03) continue; const a = ((i + R()) / n) * 6.283, p = ring(NECK, t, a), o = V(p.x - m[0], p.y - m[1], p.z).normalize(), down = ring(NECK, Math.max(0, t - 0.02), a).sub(p).normalize(); ruff.add(p.addScaledVector(o, 0.007), down.add(V((R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3)), o, { len: lerp(0.15, 0.055, t / 0.46) * (0.7 + 0.6 * R()), wid: lerp(0.062, 0.034, t / 0.46), kind: R() < 0.2 ? 3 : 0, color: mixed(grubby(V(p.x - 0.42, 1.05, p.z), R), DUST, 0.1 + 0.2 * R()), lift: 0.22 * R() + 0.08, curl: 0.25 }); } }
  for (const s of [-1, 1]) for (let t = 0.3; t > -0.02; t -= 0.024) { const m = row(LEG, t), r = lerp(0.1, 0.034, smooth(0, 0.3, t)), n = Math.round((6.283 * r) / 0.019); for (let i = 0; i < n; i++) { const a = ((i + R()) / n) * 6.283, o = V(Math.cos(a), 0, Math.sin(a)), p = V((s > 0 ? -0.05 : 0.07) + m[0] + o.x * r * 1.25, m[1] + 0.05, s * 0.105 + o.z * r); thigh.add(p, V(-o.x * 0.35 + (R() - 0.5) * 0.35, -1, -o.z * 0.35 + (R() - 0.5) * 0.35), o, { len: 0.06 + 0.06 * R(), wid: 0.03 + 0.016 * R(), color: mixed(grubby(V(p.x, 0.78, p.z), R), MUD, 0.3 * R()), lift: 0.12, curl: 0.15 }); } }
  // open wings, in the x-z plane: long black-tipped ones first, then two rows over their roots
  [-1, 1].forEach((s, w) => { const on = (t) => V(lerp(-0.2, -0.06, t * t) - 0.1 * Math.sin(t * 3.1), 0, s * (0.02 + t * 1.12)); for (let i = 0; i < 21; i++) { const t = i / 20, k = smooth(0.45, 1, t); wing[w].add(on(t), V(lerp(1, 0.42, k), 0, s * lerp(0.05, 1, k)), UP, { len: lerp(0.5, 0.62, Math.sin(t * 2.6)), wid: 0.115, kind: 1, color: mixed(WHITE, DUST, 0.4 * R()), tip: t > 0.42 ? INK : null, lift: 0, curl: 0.1, camber: 0.15, seg: 4 }); }
    for (const [n, len, y, wid] of [[18, 0.27, 0.014, 0.1], [20, 0.16, 0.026, 0.085], [22, 0.09, 0.034, 0.07]]) for (let i = 0; i < n; i++) { const t = i / n, k = smooth(0.5, 1, t); for (const f of [1, -1]) wing[w].add(on(t).add(V(0, y * f, 0)), V(lerp(1, 0.6, k), 0, s * lerp(0.05, 0.8, k)), V(0, f, 0), { len, wid, kind: 1, color: mixed(WHITE, DUST, 0.5 * R()), lift: 0.03, curl: 0.06, camber: 0.2 }); } });
  return { trunk: trunk.geo(), folded: folded.geo(), ruff: ruff.geo(), thigh: thigh.geo(), wing: wing.map((w) => w.geo()) };
}
function plain() { // the far-away bird: the same outline in solid colour
  const body = [sweep(BODY, 12, 10, (t, a, p) => (p.y < 0.82 ? '#cfc0a2' : t > 0.86 ? '#2a2a30' : '#efe9dc'))], wing = [-1, 1].map((s) => mergeGeometries(Array.from({ length: 9 }, (_, i) => { const t = i / 8, len = 0.62 + 0.28 * Math.sin(t * 2.6); return block(len, 0.03, 0.2, i > 5 ? '#1c1b20' : i % 2 ? '#f6f2ea' : '#e6dfd2', -0.16 + len / 2 - t * 0.06, 0.012 * (i % 2), (0.12 + t * 1.2) * s, 0, -s * t * 0.5, 0); })));
  for (let i = 0; i < 7; i++) { const k = i / 3 - 1; body.push(sweep([[0.34, 1.16, 0.02, 0.03], [0.56, 1.13, 0.045, 0.06], [0.76, 1.03 - 0.04 * Math.abs(k), 0.035, 0.055], [0.88, 0.9 - 0.05 * (i % 2), 0.004, 0.01]], 4, 5, i % 2 ? '#17181d' : '#24252d').rotateY(-k * 0.3).translate(0, 0, k * 0.05)); }
  for (const s of [-1, 1]) body.push(sweep([[-0.3, 1.07, 0.03, 0.01], [-0.12, 1.05, 0.15, 0.03], [0.2, 1.03, 0.13, 0.03], [0.46, 1.02, 0.07, 0.02], [0.66, 0.99, 0.012, 0.008]], 8, 6, (t) => (t > 0.8 ? '#25252b' : '#f6f1e6')).rotateY(s * 0.09).translate(0, 0, s * 0.235));
  return { body: mergeGeometries(body), wing };
}

/* ---------- put together ---------- */
const store = {}, once = (k, f) => (store[k] ??= f());
const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; return o; };
function rig(hi, mats) {
  const body = new THREE.Group(), neck = new THREE.Group(), skull = new THREE.Group(), jaw = new THREE.Group(), leg = new THREE.Group(), K = hi ? 'hi' : 'lo', skin = hi ? mats.skin : mats.flat, r = { body, neck, skull, jaw, legs: leg };
  neck.position.set(-0.42, 1.1, 0); skull.position.set(-0.045, 0.63, 0); jaw.position.set(-0.13, 0.012, 0); leg.position.y = 0.7; body.add(neck, leg); neck.add(skull); skull.add(jaw);
  leg.add(mesh(once('legs' + K, () => legs(hi)), skin)); neck.add(mesh(once('neck' + K, () => neckGeo(hi)), skin)); skull.add(mesh(once('skull' + K, () => skullGeo(hi)), skin)); jaw.add(mesh(once('jaw' + K, () => jawGeo(hi)), skin));
  r.eyes = mesh(once('eyes' + K, () => eyesGeo(hi)), hi ? mats.eye : mats.flat, false); skull.add(r.eyes); r.fry = mesh(once('fry', () => mergeGeometries([block(0.018, 0.018, 0.17, '#f0c04a', -0.586, -0.318, 0.012, 0.12, 0.1, 0.5), block(0.0185, 0.0185, 0.02, '#c98a2c', -0.578, -0.329, 0.092, 0.12, 0.1, 0.5)])), skin); skull.add(r.fry);
  if (hi) { const F = once('coats', coats), f = mats.feather; body.add(mesh(once('core', () => sweep(BODY, 30, 20, '#8d7f6d')), skin), mesh(F.trunk, f, false)); r.folded = mesh(F.folded, f, false); body.add(r.folded); neck.add(mesh(F.ruff, f, false)); leg.add(mesh(F.thigh, f, false)); r.lids = mesh(once('lids', () => lidsGeo(false)), skin, false); r.shut = mesh(once('shut', () => lidsGeo(true)), skin, false); skull.add(r.lids, r.shut); r.wings = F.wing.map((g) => mesh(g, f, false)); }
  else { const F = once('plain', plain); body.add(mesh(F.body, mats.flat)); r.wings = F.wing.map((g) => mesh(g, mats.flat)); }
  r.wings.forEach((w, i) => { w.position.set(-0.02, 1.12, i ? 0.14 : -0.14); body.add(w); }); return r;
}
export function ibisMaterials(patch, flat) {
  const [map, alphaMap] = plumage();
  return { flat, skin: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 })), eye: patch(new THREE.MeshBasicMaterial({ vertexColors: true })), feather: patch(new THREE.MeshStandardMaterial({ vertexColors: true, map, alphaMap, alphaTest: 0.45, alphaToCoverage: true, roughness: 0.86, side: THREE.DoubleSide })) };
}
export function buildIbis(mats) { const root = new THREE.Group(), b = { root, mats, rigs: [rig(false, mats), null], on: 0 }; root.add(b.rigs[0].body); return b; }
// near: feathers and all. The good one is put together the first time it is wanted.
export function detailIbis(b, near) { const k = near ? 1 : 0; if (near && !b.rigs[1]) { b.rigs[1] = rig(true, b.mats); b.root.add(b.rigs[1].body); } b.on = k; b.rigs.forEach((r, i) => { if (r) r.body.visible = i === k; }); }
// flap: wing beat (0 = folded), look: head turn, peck: 0 to 1 head in the rubbish, squawk: beak open, tilt: head on one side
export function poseIbis(b, { flap = 0, beat = 0, look = 0, peck = 0, squawk = 0, tuck = 0, stretch = 0, tilt = 0, blink = 0, fry = false }) {
  const r = b.rigs[b.on], up = 1 + stretch * 0.22;
  r.wings.forEach((w, i) => { const s = i ? 1 : -1; w.scale.set(1, 1, Math.max(0.001, flap)); w.visible = flap > 0.02; w.rotation.x = -s * (Math.sin(beat) * 0.95 + 0.15) * flap; }); if (r.folded) r.folded.visible = flap < 0.3;
  r.neck.rotation.set(0, look * 0.4, peck); r.neck.position.y = 1.1 + stretch * 0.1; r.neck.scale.y = up; r.skull.scale.y = 1 / up; r.skull.rotation.set(0, look * 0.6, peck * 0.35, 'YXZ'); r.skull.rotation.x = tilt;
  r.jaw.rotation.z = squawk * 0.5 + (fry ? 0.035 : 0); { const bow = peck * 0.2; r.body.rotation.z = bow - tuck * 0.12; r.body.position.set(0.7 * Math.sin(bow), 0.7 * (1 - Math.cos(bow)), 0); r.legs.rotation.z = tuck * 1.35 - bow; } r.fry.visible = fry; if (r.shut) { r.shut.visible = blink > 0.5; r.lids.visible = r.eyes.visible = blink <= 0.5; }
}

/* ---------- the bin: a council wheelie bin, lid thrown back, overfull ---------- */
function binSkin() { // plain side on the left, the side with the notice on the right
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const q = c.getContext('2d'), R = random(23); q.fillStyle = '#2c6444'; q.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 2600; i++) { q.fillStyle = `rgba(${R() < 0.5 ? '10,30,18' : '120,170,130'},${0.05 * R()})`; q.fillRect(R() * 1024, R() * 512, 2 + R() * 26, 1 + R() * 3); }
  for (let k = 0; k < 2; k++) { const x0 = k * 512; for (const x of [96, 256, 416]) { q.fillStyle = 'rgba(8,24,15,.5)'; q.fillRect(x0 + x - 4, k ? 330 : 70, 5, k ? 170 : 420); q.fillStyle = 'rgba(150,200,165,.28)'; q.fillRect(x0 + x + 1, k ? 330 : 70, 3, k ? 170 : 420); } }
  for (let i = 0; i < 46; i++) { const x = R() * 1024, y = R() * 120, l = 60 + R() * 300, g = q.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(58,44,26,${0.15 + 0.3 * R()})`); g.addColorStop(1, 'rgba(58,44,26,0)'); q.fillStyle = g; q.fillRect(x, y, 3 + R() * 12, l); } // what ran down it
  { const g = q.createLinearGradient(0, 512, 0, 300); g.addColorStop(0, 'rgba(74,62,44,.8)'); g.addColorStop(1, 'rgba(74,62,44,0)'); q.fillStyle = g; q.fillRect(0, 300, 1024, 212); }
  q.save(); q.translate(768, 196); q.rotate(-0.035); q.fillStyle = '#e9c23c'; q.beginPath(); q.rect(-150, -92, 300, 196); q.fill(); q.fillStyle = '#23211c'; q.fillRect(-142, -84, 284, 180); q.fillStyle = '#e9c23c'; q.fillRect(-137, -79, 274, 170); q.fillStyle = '#23211c'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '900 62px "PingFang SC", "Noto Sans SC", sans-serif'; q.fillText('请勿喂鸟', 0, 50); // the notice nobody reads
  q.lineWidth = 9; q.lineCap = 'round'; q.strokeStyle = '#23211c'; q.beginPath(); q.ellipse(10, -24, 27, 15, 0, 0, 6.3); q.fill(); q.beginPath(); q.moveTo(-10, -30); q.quadraticCurveTo(-30, -40, -20, -54); q.quadraticCurveTo(-32, -60, -42, -38); q.stroke(); q.lineWidth = 4; q.beginPath(); q.moveTo(6, -10); q.lineTo(4, 10); q.moveTo(17, -10); q.lineTo(16, 10); q.stroke(); q.strokeStyle = '#b3261c'; q.lineWidth = 8; q.beginPath(); q.arc(0, -26, 45, 0, 6.3); q.moveTo(-32, -58); q.lineTo(32, 6); q.stroke(); q.restore();
  q.lineCap = 'round'; for (let i = 0; i < 90; i++) { const x = R() * 1024, y = 60 + R() * 440, a = (R() - 0.5) * 1.4, l = 8 + R() * R() * 90; q.strokeStyle = `rgba(${R() < 0.7 ? '176,205,180' : '14,30,20'},${0.15 + 0.4 * R()})`; q.lineWidth = 0.8 + R() * 2; q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); q.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function rounded(y0, y1, h0, h1, n = 1) { // four soft corners, a little wider at the top; the notice faces +z
  const P = [], N = [], U = [], M = 32, at = (a, k) => { const h = lerp(h0, h1, k), c = Math.cos(a), s = Math.sin(a), e = 0.24; return [h * Math.sign(c) * Math.abs(c) ** e, lerp(y0, y1, k), h * Math.sign(s) * Math.abs(s) ** e, h]; };
  for (let j = 0; j < n; j++) for (let i = 0; i < M; i++) { const a = [i, i + 1].map((v) => ((v + 0.5) / M) * 6.28319 - 0.0982), q = [at(a[0], j / n), at(a[1], j / n), at(a[1], (j + 1) / n), at(a[0], (j + 1) / n)], mx = (q[0][0] + q[1][0]) / 2, mz = (q[0][2] + q[1][2]) / 2, front = mz > Math.abs(mx); for (const k of [0, 2, 1, 0, 3, 2]) { const [x, y, z, h] = q[k], ang = k === 0 || k === 3 ? a[0] : a[1], nx = Math.sign(Math.cos(ang)) * Math.abs(Math.cos(ang)) ** 2.4, nz = Math.sign(Math.sin(ang)) * Math.abs(Math.sin(ang)) ** 2.4, l = Math.hypot(nx, nz); P.push(x, y, z); N.push(nx / l, 0, nz / l); const u = (Math.abs(mz) > Math.abs(mx) ? x : z) / h / 2 + 0.5; U.push((front ? 0.5 : 0) + clamp(u, 0.01, 0.99) * 0.5, (y - y0) / (y1 - y0)); } }
  const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); return g;
}
const place = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(s, s, s)));
const plainBox = (y0, y1, h0, h1, c) => paint(rounded(y0, y1, h0, h1), c);
function chips(spill) { // a red carton with a curved mouth, chips standing in it; spill: lying down, chips on the ground
  const P = [], R = random(spill ? 3 : 8), sh = new THREE.Shape(); sh.moveTo(-0.085, 0); sh.lineTo(0.085, 0); sh.lineTo(0.125, 0.2); sh.quadraticCurveTo(0, 0.11, -0.125, 0.2); sh.closePath(); const back = new THREE.Shape(); back.moveTo(-0.085, 0); back.lineTo(0.085, 0); back.lineTo(0.125, 0.2); back.quadraticCurveTo(0, 0.3, -0.125, 0.2); back.closePath();
  const ex = (s, z, c) => paint(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, z), c); P.push(ex(sh, 0.04, '#d02a20'), ex(back, -0.048, '#b3221a')); for (const s of [-1, 1]) P.push(block(0.008, 0.2, 0.085, '#bb241b', s * 0.104, 0.1, 0, 0, 0, -s * 0.2)); for (const x of [-0.05, 0, 0.05]) P.push(block(0.018, 0.1, 0.003, '#fff1d8', x * 1.1, 0.056, 0.0495, 0, 0, -x * 1.6));
  for (let i = 0; i < 17; i++) P.push(block(0.021, 0.2 + 0.07 * R(), 0.021, R() < 0.3 ? '#d99a35' : '#f2c650', -0.085 + (i % 9) * 0.021, 0.2 + 0.05 * R(), i < 9 ? -0.02 : 0.01, (R() - 0.5) * 0.12, R() * 0.3, -((i % 9) - 4) * 0.055 + (R() - 0.5) * 0.14)); return mergeGeometries(P);
}
const pail = () => { const P = [], w = rounded(0, 0.24, 0.085, 0.125); P.push(paint(w, '#f7f3ea')); for (const s of [-1, 1]) { P.push(block(0.2, 0.1, 0.006, '#fffaf0', 0, 0.28, s * 0.12, s * 0.5, 0, 0), block(0.006, 0.07, 0.2, '#e9e2d2', s * 0.13, 0.27, 0, 0, 0, -s * 0.6)); } P.push(paint(new THREE.CylinderGeometry(0.048, 0.048, 0.005, 22).rotateX(Math.PI / 2 + 0.166).translate(0, 0.13, 0.11), '#c8342a')); for (const s of [-1, 1]) P.push(block(0.011, 0.36, 0.011, '#b9472f', 0.03 + s * 0.013, 0.36, -0.02, -0.25, 0, -0.3 + s * 0.05)); const a = new THREE.TorusGeometry(0.13, 0.004, 5, 18, Math.PI); P.push(paint(a.rotateX(0.7).translate(0, 0.22, 0), '#8f979c')); for (let i = 0; i < 6; i++) P.push(paint(new THREE.TorusGeometry(0.045, 0.008, 5, 12, 4).rotateX(1.2 + i).rotateY(i * 1.1).translate(-0.05 + i * 0.02, 0.25, 0.02 * (i % 3)), '#e6bf6a')); return mergeGeometries(P); };
const cup = () => mergeGeometries([cylinder(0.055, 0.04, 0.17, '#f3ece0', 0.085), cylinder(0.0565, 0.049, 0.07, '#8a5a35', 0.09), cylinder(0.06, 0.06, 0.018, '#2a2c30', 0.176), cylinder(0.05, 0.056, 0.014, '#2a2c30', 0.19)]);
function cylinder(a, b, h, c, y) { return paint(new THREE.CylinderGeometry(a, b, h, 16).translate(0, y, 0), c); }
function bag() { const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.07 * Math.sin(a * 9 + y * 3) * Math.max(0, y + 0.3) + 0.12 * (noise(x * 3 + 5, z * 3 + y * 2) - 0.5), top = Math.max(0, y - 0.72); p.setXYZ(i, x * k * (1 - top * 2.4), y * 0.72 + top * 0.9, z * k * (1 - top * 2.4)); } g.deleteAttribute('uv'); const q = g.toNonIndexed ? g : g; q.computeVertexNormals(); return paint(q, '#24262c'); }
function binParts() {
  const G = '#24553a', P = [plainBox(1.24, 1.34, 0.505, 0.515, G), plainBox(1.335, 1.34, 0.44, 0.44, '#14241b'), block(0.9, 0.05, 0.05, G, 0, 1.3, -0.6), block(0.05, 0.05, 0.12, G, -0.42, 1.3, -0.55), block(0.05, 0.05, 0.12, G, 0.42, 1.3, -0.55)]; // rim, dark inside, handle
  for (const [x, w] of [[-0.43, 0.06], [0.43, 0.06]]) for (const z of [-0.47, 0.47]) P.push(block(w, 0.06, 0.07, G, x, 1.2, z * 1.02));
  for (const s of [-1, 1]) P.push(paint(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 24).rotateZ(Math.PI / 2).translate(s * 0.49, 0.17, -0.36), '#17191c'), paint(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 16).rotateZ(Math.PI / 2).translate(s * 0.49, 0.17, -0.36), '#5d666b'), paint(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8).rotateZ(Math.PI / 2).translate(s * 0.49, 0.17, -0.36), '#23272a')); P.push(block(0.96, 0.05, 0.05, '#2b3034', 0, 0.17, -0.36));
  // the lid, thrown back on its hinge: rim, panel, raised middle, a scuffed edge
  const L = [plainBox(0, 0.07, 0.53, 0.52, '#c8372c'), paint(new THREE.BoxGeometry(1.0, 0.02, 1.0).translate(0, 0.066, 0), '#b32e25'), paint(new THREE.BoxGeometry(0.98, 0.02, 0.98).translate(0, 0.03, 0), '#8f241d'), plainBox(0.07, 0.1, 0.4, 0.37, '#d4443a'), paint(new THREE.BoxGeometry(0.72, 0.01, 0.72).translate(0, 0.1, 0), '#cf3f35')]; for (const x of [-0.3, 0, 0.3]) L.push(block(0.05, 0.02, 0.86, '#7c1f19', x, 0.014, 0)); P.push(place(mergeGeometries(L), 0, 1.86, -0.72, -1.88, 0, 0));
  const R = random(4); P.push(place(bag(), -0.16, 1.34, -0.12, 0.1, 0.4, 0.2, 0.33), place(bag(), 0.24, 1.26, -0.24, 0, 2, -0.2, 0.27)); // two bags, and on top of them dinner
  P.push(place(chips(false), 0.24, 1.35, 0.385, -0.25, -0.15, -0.3, 1.25), place(pail(), -0.18, 1.36, 0.35, 0.28, 0.35, 0.22, 1.15), place(cup(), 0.36, 1.3, -0.06, 0.2, 0, -0.75, 1.3), block(0.5, 0.05, 0.5, '#c99a63', -0.36, 1.5, -0.16, 0.5, 0.5, 0.62), block(0.34, 0.006, 0.34, '#b5392d', -0.374, 1.528, -0.148, 0.5, 0.5, 0.62));
  return mergeGeometries(P);
}
function litter() { const R = random(9), P = [place(chips(true), 0.18, 0.06, 0.95, -1.45, 0.2, 0.5, 1.2), place(cup(), 0.75, 0.07, 0.72, Math.PI / 2, 0, 0.7, 1.2)]; for (let i = 0; i < 9; i++) P.push(block(0.022, 0.022, 0.15, '#eec04c', 0.1 + R() * 0.8, 0.02, 0.62 + R() * 0.6, 0, R() * 3.1, 0)); return mergeGeometries(P); }
export function buildBin(mats, patch) {
  const g = new THREE.Group(), b = new THREE.Group(), skin = once('binSkin', () => patch(new THREE.MeshStandardMaterial({ map: binSkin(), roughness: 0.58 })));
  b.add(mesh(once('binBody', () => rounded(0.1, 1.25, 0.4, 0.49, 1)), skin), mesh(once('binParts', binParts), mats.flat)); b.position.set(-0.62, 0, 0); b.rotation.y = 0.3; g.add(b, mesh(once('litter', litter), mats.flat)); return g;
}
