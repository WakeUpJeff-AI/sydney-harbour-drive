// New Year's Eve. Every spark is worked out in the vertex shader from the show time alone, so a paused,
// resumed or frame-by-frame show always looks the same, and the CPU only fills a few small uniform arrays.
import * as THREE from 'three';

const SHELLS = 30, REFLECT = 6;
const rnd = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// type: 0 peony, 1 willow, 2 ring, 3 heart, 4 mine (a fan thrown up from the bridge), 5 crackle palm
const LIFE = [2.2, 3.8, 2.0, 2.6, 1.9, 2.8], LOOPS = 44;
const GOLD = '#ffb84a', PAL = [['#ff5a5f', '#ffd27a'], ['#5ad1ff', '#b9f0ff'], ['#ff6fd0', '#ffd1f2'], ['#7dff9a', '#eaffc4'], ['#b48bff', '#8fd8ff'], ['#ffb03a', '#fff0b8'], ['#ff8a3c', '#ff4f7b']];

// The programme. x, y, z are metres from the car: right, up, and (negative) ahead.
function programme() {
  const R = rnd(20270101), S = [], add = (t, type, x, y, z, r, c, rise = 1.05) => S.push({ t, type, x, y, z, r, c: c.map((h) => new THREE.Color(h)), rise: type === 4 ? 0 : rise, seed: R() });
  const pal = () => PAL[Math.floor(R() * PAL.length)], gold = [GOLD, '#ffe3a0'];
  const mines = (t, c = gold) => { for (const s of [-1, 1]) add(t, 4, s * 17, 6, -118, 64, c); };
  // Midnight: a ring of bursts opens around the year written in the sky.
  for (const [x, y, t, p] of [[-62, 150, 0.5, 1], [62, 150, 0.5, 1], [0, 168, 0.9, 2], [-66, 84, 1.5, 4], [66, 84, 1.5, 4]]) add(t, 0, x, y, -340, 34, PAL[p], 0.1);
  mines(2.5, ['#ff6fd0', '#ffd27a']); mines(3.6);
  add(3.5, 3, 0, 122, -300, 46, ['#ff3f74', '#ff9ac0']);
  for (let t = 4.8, i = 0; t < LOOPS - 3; t += 0.46 + R() * 0.3, i++) {
    const side = i % 2 ? 1 : -1, beat = i % 12;
    if (i % 3 === 1) for (const s of [-1, 1]) add(t + 0.1 + R() * 0.2, 0, s * (40 + R() * 34), 46 + R() * 22, -330 - R() * 60, 15 + R() * 8, pal(), 0.7); // a low row behind the arch
    if (beat === 0) { add(t, 2, 0, 122, -310, 44, pal()); add(t + 0.12, 0, 0, 122, -310, 24, gold); }
    else if (beat === 3) { for (const s of [-1, 1]) add(t, 1, s * 44, 128 + R() * 14, -320, 46, gold); t += 0.5; }
    else if (beat === 5) mines(t, pal());
    else if (beat === 7) add(t, 5, side * 26, 112, -270, 46, pal());
    else if (beat === 10) { add(t, 3, side * 20, 112, -290, 36, ['#ff3f74', '#ffb0d0']); }
    else add(t, R() < 0.6 ? 0 : R() < 0.5 ? 2 : 5, side * (12 + R() * 54), 78 + R() * 62, -250 - R() * 110, 30 + R() * 18, pal());
  }
  return S.sort((a, b) => a.t - b.t);
}
// The same show seen from out on the water: shells in layers along the whole length of the bridge. z runs along it.
function harbourProgramme() {
  const R = rnd(19320319), S = [], add = (t, type, z, y, x, r, c, rise = 1.05) => S.push({ t, type, x, y, z, r, c: c.map((h) => new THREE.Color(h)), rise: type === 4 ? 0 : rise, seed: R() }), pal = () => PAL[Math.floor(R() * PAL.length)], gold = [GOLD, '#ffe3a0'], arch = (z) => 14 + 62 * (1 - (z / 195) ** 2);
  const fan = (t, z, r, c) => add(t, 4, z, arch(z) + 4, 0, r, c);
  add(0, 0, 0, 214, 30, 112, ['#ffd27a', '#ff5a5f'], 0.02); for (const s of [-1, 1]) { add(0.06, 0, s * 112, 190, 40, 78, PAL[s > 0 ? 1 : 2], 0.02); add(0.16, 0, s * 186, 128, 60, 52, PAL[s > 0 ? 4 : 3], 0.02); }
  for (let i = 0; i < 9; i++) fan(0.3 + Math.abs(i - 4) * 0.07, (i - 4) * 42, 58, gold);
  for (const [t, z, y, r] of [[1.35, -60, 214, 88], [1.5, 70, 226, 92], [1.75, -150, 168, 66], [1.85, 156, 176, 68]]) add(t, 1, z, y, 50, r, gold, 0.9);
  for (let i = 0; i < 8; i++) add(1.5 + i * 0.16, 0, (i % 2 ? 1 : -1) * (30 + i * 22), 92 + R() * 26, 80, 24 + R() * 10, pal(), 0.6);
  for (let i = 0; i < 11; i++) fan(2.9 + i * 0.085, -190 + i * 38, 50, i % 2 ? ['#ff6fd0', '#ffd27a'] : ['#5ad1ff', '#e9fbff']);
  for (let i = 0; i < 9; i++) add(0.62 + i * 0.2, 0, ((i * 5) % 9 - 4) * 40, 150 + R() * 110, 40 + R() * 40, 60 + R() * 26, pal(), 0.75);
  add(3.1, 3, 0, 206, 20, 74, ['#ff3f74', '#ff9ac0'], 0.5);
  for (let t = 3.5, i = 0; t < 40; t += 0.2 + R() * 0.12, i++) { const s = i % 2 ? 1 : -1, k = i % 10; if (k === 2 || k === 7) add(t, 1, s * (20 + R() * 120), 190 + R() * 70, 60, 92 + R() * 26, gold, 0.9); else if (k === 4) { for (let j = 0; j < 5; j++) fan(t + j * 0.06, (j - 2) * 76, 54, pal()); } else if (k === 9) add(t, 5, s * R() * 120, 170, 40, 66, pal()); else if (k % 3 === 0) add(t, 0, s * (60 + R() * 130), 96 + R() * 40, 90, 32 + R() * 14, pal(), 0.7); else add(t, R() < 0.8 ? 0 : 2, s * R() * 170, 160 + R() * 130, 30 + R() * 40, 66 + R() * 30, pal()); }
  return S.sort((a, b) => a.t - b.t);
}

const COMMON = `
uniform vec2 uBend; uniform float uPx, uGain, uSide, uThin;
vec4 place(vec3 c, vec3 off){ if (uSide > .5) off = vec3(-off.z, off.y, off.x); vec4 m = viewMatrix*vec4(c,1.); float z=min(0.,m.z+14.); m.y -= uBend.x*z*z; m.x += .25*uBend.y*z*z; m.xyz += mat3(viewMatrix)*off; return m; }
float h1(float n){ return fract(sin(n*91.345)*47453.545); }`;
const SPARK_VERT = `${COMMON}
attribute vec3 aDir; attribute vec4 aK; uniform vec4 uS[${SHELLS}]; uniform vec4 uA[${SHELLS}]; uniform vec4 uB[${SHELLS}]; varying vec3 vC; varying float vSoft;
void main(){
  int i = int(aK.x + .5); vec4 S = uS[i], A = uA[i], B = uB[i]; float type = B.w, r = aK.z, a = r*6.28318, age = S.w; vec3 off = vec3(0.); float life = 0., bright = 0., size = 2.4;
  float L = type < .5 ? ${LIFE[0].toFixed(2)} : type < 1.5 ? ${LIFE[1].toFixed(2)} : type < 2.5 ? ${LIFE[2].toFixed(2)} : type < 3.5 ? ${LIFE[3].toFixed(2)} : type < 4.5 ? ${LIFE[4].toFixed(2)} : ${LIFE[5].toFixed(2)};
  vSoft = 0.; vec3 col = A.rgb;
  if (aK.w > 3.5) { // smoke: a few slow puffs that the burst itself, and then its neighbours, light up
    float t = max(age, 0.), q = aK.w - 4.; off = (vec3(h1(q + S.x), h1(q*3.1 + S.y), h1(q*5.3 + S.z)) - .5)*A.w*1.25 + vec3(0., -2., 0.)*t; bright = age < 0. ? 0. : (.030*exp(-t*1.1) + .012*exp(-t*.35))*min(1., t*5.)*(type > 3.5 && type < 4.5 ? .7 : 1.); col = mix(A.rgb, vec3(1.,.8,.62), .35); size = A.w*(1.1 + .25*t); vSoft = 2. + fract(q*.37 + S.y*.01);
  } else if (aK.w > 1.5) { // two big soft sprites per shell: the flash, and the glow it leaves in the smoke
    float t = max(age, 0.); bool glow = aK.w > 2.5; bright = age < 0. ? 0. : (glow ? .075*exp(-t*1.5)*min(1., t*10.) : .55*exp(-t*13.))*(1. - .55*uSide*step(3.5, type)*step(type, 4.5)); size = A.w*(glow ? 2.4 : .7); if (type > 3.5 && type < 4.5) size *= .3; vSoft = 1.;
  } else if (age < 0.) { // rising: one bright head with a tail
    float up = -age - aK.y*-.22; if (aK.w > .5 && up < 1.2) { float k = clamp(up/1.2, 0., 1.); off = vec3(sin(up*21.)*.5, -(S.y - 4.)*k*k*(2.-k)*.82, 0.); bright = (1.-aK.y)*1.3; col = vec3(1.,.72,.38); size = 1.5; }
  } else {
    float tail = type > .5 && type < 1.5 ? .46 : type > 3.5 ? .34 : .26, t = age - aK.y*tail*min(1., age*1.6); vec3 d = aDir; float drag = 2.6, g = 7.;
    if (type > .5 && type < 1.5) { drag = 1.7; g = 13.; d *= .75 + .35*r; }
    else if (type > 1.5 && type < 2.5) { d = normalize(vec3(cos(a), sin(a)*.42, sin(a)*.9)); d.y += d.x*.22; }
    else if (type > 2.5 && type < 3.5) { float s = sin(a), c = cos(a); d = vec3(16.*s*s*s, 13.*c-5.*cos(2.*a)-2.*cos(3.*a)-cos(4.*a)+2., 0.)/15.; d *= .96 + .06*h1(aK.z*7.); g = 2.6; drag = 3.; }
    else if (type > 3.5 && type < 4.5) { d = normalize(vec3(aDir.x*.42, 1., aDir.z*.16))*(.35 + .75*h1(r*13.)); drag = 1.9; g = 12.; }
    else if (type > 4.5) { float q = floor(r*11.)/11.*6.28318; d = normalize(vec3(cos(q), .35 + .5*h1(q), sin(q))) + (aDir*.06); d *= .6 + .4*h1(r*31.); drag = 2.2; g = 8.; }
    else d *= .9 + .12*r;
    if (t > 0.) { off = d*A.w*(1. - exp(-drag*t)); off.y -= g*t*t*.5; float f = clamp(age/L, 0., 1.); bright = (1. - smoothstep(.45, 1., f))*(1. - aK.y*.88)*2.1*uThin;
      col = mix(A.rgb, B.rgb, smoothstep(.12, .6, f)); if (type > .5 && type < 1.5) col = mix(col, vec3(1.,.42,.1), f*.6);
      float tw = h1(r*57. + floor(age*16.)); if (type > 4.5 || f > .6) bright *= .35 + 1.5*step(.5, tw); if (age < .12) col = mix(vec3(1.4,1.3,1.1), col, age/.12); size = (type > .5 && type < 1.5 ? 1.15 : 1.5)*(1. - aK.y*.55)*(1. + .35*uSide); }
  }
  vC = col*bright*uGain; vec4 m = place(S.xyz, off); gl_Position = projectionMatrix*m; gl_PointSize = bright <= .004 ? 0. : clamp(size*uPx/max(1., -m.z), vSoft > .5 ? 0. : 1.6, 500.); if (bright <= .004) gl_Position = vec4(2.,2.,2.,1.);
}`;
const SPARK_FRAG = `varying vec3 vC; varying float vSoft; float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); } float nn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); } float fb(vec2 p){ return nn(p)*.55 + nn(p*2.1+7.)*.3 + nn(p*4.3+3.)*.15; } void main(){ vec2 p = gl_PointCoord*2.-1.; float d = dot(p,p); if (d > 1.) discard; float k = vSoft > 1.5 ? pow(1.-d, 1.5)*smoothstep(.22, .8, fb(p*2.1 + vSoft*37.)) : vSoft > .5 ? pow(1.-d, 2.4) : pow(1.-d, 1.4); gl_FragColor = vec4(vC*k, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const points = (geo, vert, uniforms) => { const m = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: SPARK_FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.frustumCulled = false; m.renderOrder = 5; return m; };
const attr = (geo, name, list, n) => geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), n));

// The new year, drawn as sparks. The shape comes from the browser's own font, so nothing is downloaded.
function yearPoints(text) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 110; const q = c.getContext('2d', { willReadFrequently: true }); q.fillStyle = '#fff'; q.font = '900 112px "Arial Black", "PingFang SC", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(text, 160, 58, 312);
  const im = q.getImageData(0, 0, 320, 110).data, R = rnd(7), out = []; for (let y = 0; y < 110; y += 4) for (let x = 0; x < 320; x += 4) if (im[(y * 320 + x) * 4 + 3] > 120) out.push([(x - 160) / 160 + (R() - 0.5) * 0.008, (55 - y) / 160 + (R() - 0.5) * 0.008]); return out;
}
const YEAR_VERT = `${COMMON}
attribute vec2 aP; attribute vec2 aR; uniform float uT; uniform vec3 uAt; varying vec3 vC; varying float vSoft;
void main(){ float t = uT - aR.x*.12, open = 1. - exp(-max(t,0.)*5.5), fade = 1. - smoothstep(2.5 + aR.y*.9, 4.2 + aR.y*.7, t); vec3 off = vec3(aP.x*58.*open, aP.y*58.*open - max(0., t-2.4)*max(0., t-2.4)*(3. + aR.x*7.), 0.);
  float b = step(0., t)*fade*(.75 + .5*h1(aR.x*31. + floor(uT*14.))); vC = mix(vec3(1.5,1.35,1.1), mix(vec3(1.,.62,.2), vec3(1.,.35,.5), smoothstep(-.5,.5,aP.x)), smoothstep(0., .5, t))*b*2.1*uGain; vSoft = 0.;
  vec4 m = place(uAt, off); gl_Position = b > .01 ? projectionMatrix*m : vec4(2.,2.,2.,1.); gl_PointSize = max(1.6, 1.3*uPx/max(1., -m.z)); }`;

export function nextYear(now = new Date()) { return now.getFullYear() + (now.getMonth() > 5 ? 1 : 0); }

export function createFireworks(scene, uBend, year = nextYear(), STARS = 170, TRAIL = 8) {
  const list = programme(), wide = harbourProgramme(), R = rnd(99), dir = [], k = [], vec4s = () => Array.from({ length: SHELLS }, () => new THREE.Vector4(0, 0, 0, -99));
  // Stars first, shell by shell, so a lower quality tier can draw fewer of them.
  for (let star = 0; star < STARS; star++) for (let s = 0; s < SHELLS; s++) { const u = R() * 2 - 1, a = R() * 6.28318, q = Math.sqrt(1 - u * u), r = R(); for (let j = 0; j < TRAIL; j++) { dir.push(q * Math.cos(a), u, q * Math.sin(a)); k.push(s, j / TRAIL, r, star === 0 ? 1 : 0); } }
  const soft = []; for (const w of [2, 3, 4, 5, 6]) for (let s = 0; s < SHELLS; s++) soft.push(s, 0, 0, w);
  const px = { value: 1000 }, gain = { value: 1 }, side = { value: 0 }, thin = { value: 1 }, U = { uThin: thin, uBend, uPx: px, uGain: gain, uSide: side, uS: { value: vec4s() }, uA: { value: vec4s() }, uB: { value: vec4s() } };
  const g = new THREE.BufferGeometry(); attr(g, 'position', new Array(dir.length).fill(0), 3); attr(g, 'aDir', dir, 3); attr(g, 'aK', k, 4); const sparks = points(g, SPARK_VERT, U);
  const g2 = new THREE.BufferGeometry(), n2 = soft.length / 4; attr(g2, 'position', new Array(n2 * 3).fill(0), 3); attr(g2, 'aDir', new Array(n2 * 3).fill(0), 3); attr(g2, 'aK', soft, 4); const glows = points(g2, SPARK_VERT, U); glows.renderOrder = 4;
  const yp = yearPoints(String(year)), g3 = new THREE.BufferGeometry(); attr(g3, 'position', new Array(yp.length * 3).fill(0), 3); attr(g3, 'aP', yp.flatMap ? yp.reduce((o, p) => (o.push(p[0], p[1]), o), []) : [], 2); attr(g3, 'aR', yp.reduce((o) => (o.push(R(), R()), o), []), 2);
  const UY = { uThin: thin, uBend, uPx: px, uGain: gain, uSide: side, uT: { value: -1 }, uAt: { value: new THREE.Vector3(0, 104, -300) } }, yearMesh = points(g3, YEAR_VERT, UY);
  const root = new THREE.Group(); root.add(glows, sparks, yearMesh); root.visible = false; scene.add(root);
  // What the water and the road see: the brightest few bursts as plain lights.
  const reflect = { pos: Array.from({ length: REFLECT }, () => new THREE.Vector4()), col: Array.from({ length: REFLECT }, () => new THREE.Vector3()) }, flash = new THREE.Color(0, 0, 0), pops = [];

  // show: { t: seconds since midnight, end: seconds since midnight when the last shell may go up, x: sideways shift, zoom }
  function update(show, pxPerMetre, stars = 1, glow = 1) {
    flash.setRGB(0, 0, 0); for (let i = 0; i < REFLECT; i++) { reflect.pos[i].w = 0; reflect.col[i].set(0, 0, 0); }
    root.visible = !!show && show.t > -1.4 && (show.end === null || show.end === undefined || show.t < show.end + 5); if (!root.visible) return;
    px.value = pxPerMetre; gain.value = (show.gain ?? 1) * glow; const T = show.t, end = show.end ?? 1e9; let n = 0; const lights = [];
    side.value = show.wide ? 1 : 0; const lap = Math.max(0, Math.floor(T / LOOPS));
    for (const L of lap ? [lap - 1, lap] : [0]) for (const s of show.wide ? wide : list) {
      const t0 = s.t + L * LOOPS, age = T - t0 - s.rise; if (age < -s.rise || age > LIFE[s.type] || t0 > end || (L && s.t < 0.9) || n >= SHELLS) continue;
      const i = n++, x = s.x + (show.x || 0), z = s.z + (show.z || 0) + (show.wide ? 0 : Math.max(0, age) * 9); U.uS.value[i].set(x, s.y + (show.y || 0), z, age); U.uA.value[i].set(s.c[0].r, s.c[0].g, s.c[0].b, s.r); U.uB.value[i].set(s.c[1].r, s.c[1].g, s.c[1].b, s.type);
      if (age >= 0) { const b = Math.exp(-age * 1.5) * Math.min(1, age * 14) * (s.type === 4 ? 0.35 : 1); lights.push([b, x, s.y, z, s.c[0]]); }
    }
    for (let i = n; i < SHELLS; i++) U.uS.value[i].w = -99;
    thin.value = Math.min(1.1, (770 / (Math.floor(STARS * stars) * TRAIL)) ** 0.42); /* more sparks, each a little dimmer */ sparks.geometry.setDrawRange(0, Math.floor(STARS * stars) * SHELLS * TRAIL); glows.geometry.setDrawRange(0, SHELLS * (stars > 0.5 ? 5 : 2));
    const ty = T; UY.uT.value = ty; yearMesh.visible = ty < 5.4 && !show.wide; if (!show.wide && ty >= 0 && ty < 4.4) lights.push([0.7 * Math.min(1, ty * 6) * Math.max(0, 1 - ty / 4.4), show.x || 0, 104, -300, yearTint]);
    lights.sort((a, b) => b[0] - a[0]).slice(0, REFLECT).forEach(([b, x, y, z, c], i) => { reflect.pos[i].set(x, y, z, b); reflect.col[i].set(c.r, c.g, c.b); }); for (const [b, , , , c] of lights) { flash.r += c.r * b; flash.g += c.g * b; flash.b += c.b * b; }
  }
  // When shells burst, for the sound: [seconds since midnight, loudness, type].
  for (const s of list) pops.push([s.t + s.rise, s.type === 4 ? 0.35 : s.r / 46, s.type]);
  return { update, reflect, flash, pops, loop: LOOPS, root };
}
const yearTint = new THREE.Color('#ff9a4a');

// The burst times without any drawing, for rendering the sound on its own.
export const POPS = programme().map((s) => [s.t + s.rise, s.type === 4 ? 0.35 : Math.min(1, s.r / 46), s.type]), POP_LOOP = LOOPS;
export const REFLECT_N = REFLECT;

/* ---------- lights strung along the bridge, and sparks falling off its arches ---------- */
export function bridgeLights(paths, uBend, uTime) { // paths: lists of [x, y, z]
  const pos = [], k = [], R = rnd(5); paths.forEach((p, pi) => { let run = 0; for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(len / 3.4)); for (let j = 0; j < n; j++) { const t = j / n; pos.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); k.push(run + len * t, pi, R()); } run += len; } });
  const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'aL', k, 3); const uK = { value: 0 }, uPx = { value: 1000 }, uShow = { value: 0 };
  const m = points(g, `uniform vec2 uBend; uniform float uPx, uK, uShow, uTime; attribute vec3 aL; varying vec3 vC; varying float vSoft;
    vec3 hue(float h){ return clamp(abs(fract(h + vec3(0., .667, .333))*6. - 3.) - 1., 0., 1.); }
    void main(){ vec4 m = modelViewMatrix*vec4(position,1.); float z=min(0.,m.z+14.); m.y -= uBend.x*z*z; m.x += uBend.y*z*z; gl_Position = projectionMatrix*m; float w = .5+.5*sin(aL.x*.09 - uTime*3.6 + aL.y);
    vec3 warm = vec3(1.,.74,.4), party = mix(hue(aL.x*.0022 + aL.y*.13 + uTime*.06), vec3(1.), .12); vC = mix(warm*.75, party*(.35+1.35*w*w), uShow)*uK*1.5; vSoft = 0.; gl_PointSize = uK < .02 ? 0. : clamp(.8*uPx/max(1.,-m.z), 2.2, 26.); if (uK < .02) gl_Position = vec4(2.,2.,2.,1.); }`, { uBend, uPx, uK, uShow, uTime });
  return { mesh: m, uK, uPx, uShow };
}
export function sparkFall(paths, uBend, uTime, drop = 26, per = 9, floor = 0.3, thread = 0) {
  const pos = [], k = [], R = rnd(17); for (const p of paths) for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 1.5); for (let j = 0; j < n; j++) for (let q = 0; q < per; q++) { const t = (j + (thread ? 0.5 + (R() - 0.5) * 0.12 : R())) / n; pos.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); k.push(q / per + R() / per, R(), R()); } }
  const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'aF', k, 3); const uK = { value: 0 }, uPx = { value: 1000 };
  const m = points(g, `uniform vec2 uBend; uniform float uPx, uK, uTime; attribute vec3 aF; varying vec3 vC; varying float vSoft;
    void main(){ float t = fract(uTime*.55 + aF.x), y = t*(.35+.65*t); vec3 p = position; p.y = max(${floor.toFixed(1)}, p.y - y*${drop.toFixed(1)}*(.6+.6*aF.y)); p.x += (aF.y-.5)*t*${thread ? '1.2' : '2.2'}; p.z += (aF.z-.5)*t*${thread ? '.5' : '2.6'}; vec4 m = modelViewMatrix*vec4(p,1.); float z=min(0.,m.z+14.); m.y -= uBend.x*z*z; m.x += uBend.y*z*z;
    float b = uK*(1.-t)*(1.-t)*(.5+.9*step(.45, fract(sin(aF.y*91.+floor(uTime*18.))*4375.))); vC = mix(vec3(1.5,1.05,.45), vec3(1.,.4,.08), t)*b*3.2; vSoft = 0.; gl_Position = b < .01 ? vec4(2.,2.,2.,1.) : projectionMatrix*m; gl_PointSize = clamp(.62*uPx/max(1.,-m.z), 2., 18.); }`, { uBend, uPx, uK, uTime });
  return { mesh: m, uK, uPx };
}
