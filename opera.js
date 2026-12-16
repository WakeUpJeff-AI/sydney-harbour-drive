// The Opera House. Each shell is two mirrored pieces of one sphere, as on the real one, so the ribs fan out from
// the foot and the tile lids between them are drawn in the shader. Three meshes: tiles, glass, stone.
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/addons/utils/BufferGeometryUtils.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// One half shell of height 1: foot F, low back of the ridge B, tip T, on a sphere of radius R.
const T = V(0, 1, 0.66), B = V(0, 0.16, -0.5), F = V(0.35, 0, 0.06), R = 1.5;
function sphereThrough(a, b, c, r) { const ab = b.clone().sub(a), ac = c.clone().sub(a), n = ab.clone().cross(ac), d = 2 * n.lengthSq(), p = n.clone().cross(ab).multiplyScalar(ac.lengthSq()).add(ac.clone().cross(n).multiplyScalar(ab.lengthSq())).divideScalar(d), h = Math.sqrt(Math.max(0, r * r - p.lengthSq())); n.normalize(); const o = [1, -1].map((s) => a.clone().add(p).addScaledVector(n, h * s)); return o[0].x < o[1].x ? o[0] : o[1]; }
const O = sphereThrough(F, T, B, R), RR = Math.hypot(T.y - O.y, T.z - O.z), angT = Math.atan2(T.y - O.y, T.z - O.z), angB = Math.atan2(B.y - O.y, B.z - O.z);
const ridge = (u) => { const a = angB + (angT - angB) * u; return V(0, O.y + RR * Math.sin(a), O.z + RR * Math.cos(a)); };
function onRib(u, v, out = 0) { // v: 0 at the foot, 1 on the ridge, along a great circle
  const a = F.clone().sub(O).normalize(), b = ridge(u).sub(O).normalize(), w = Math.acos(Math.min(1, a.dot(b))), s = Math.sin(w); return a.multiplyScalar(Math.sin((1 - v) * w) / s).addScaledVector(b, Math.sin(v * w) / s).multiplyScalar(R + out).add(O);
}
function grid(nu, nv, f) { const pos = [], at = [], idx = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const [p, t] = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); at.push(...t); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = i * (nv + 1) + j, k = q + nv + 1; idx.push(q, q + 1, k, q + 1, k + 1, k); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 4)); g.setIndex(idx); g.computeVertexNormals(); return g; }
function flip(g) { g.scale(-1, 1, 1); const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } g.computeVertexNormals(); return g; }

const TILES = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; varying vec4 vT; varying vec3 vOW; varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aT; vOW = position; vON = normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec4 vT; varying vec3 vOW, vON; uniform float uNight, uTime, uParty; float ho(vec2 p){ return fract(sin(dot(p, vec2(41.7,289.3)))*45758.5453); }
    float noo(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ho(i),ho(i+vec2(1,0)),f.x),mix(ho(i+vec2(0,1)),ho(i+vec2(1,1)),f.x),f.y); }
    vec3 hueo(float h){ return clamp(abs(fract(h + vec3(0., .667, .333))*6. - 3.) - 1., 0., 1.); }`)
    .replace('#include <color_fragment>', `
    float kind = vT.w; // 0 tiles, 1 bare concrete edge
    vec2 q = vec2(vT.x*vT.z, vT.y); float fx = fract(q.x) - .5, lidN = vT.z*1.15, run = q.y*lidN - abs(fx)*.9; vec2 lid = vec2(floor(q.x), floor(run));
    float wx = max(fwidth(q.x), 1e-4), wy = max(fwidth(q.y*lidN), 1e-4) + wx*.9, near = 1. - smoothstep(.16, .6, max(wx, wy));
    float rib = 1. - smoothstep(.05, .05 + wx*1.2, .5 - abs(fx)), joint = 1. - smoothstep(.04, .04 + wy*1.2, min(fract(run), 1. - fract(run)));
    float border = 1. - smoothstep(.13, .13 + wx*1.5, .5 - abs(fx)), line = max(rib, joint*.75);
    // the small tiles inside a lid, only close up
    vec2 tq = vec2((fx + fract(run)*.5)*9., (fract(run) - fx*.5)*9.); float tw = max(fwidth(tq.x), fwidth(tq.y)); float tile = (1. - smoothstep(.25, .9, tw)) * (1. - smoothstep(.05, .05 + tw, min(min(fract(tq.x), 1.-fract(tq.x)), min(fract(tq.y), 1.-fract(tq.y)))));
    vec3 glossy = mix(vec3(.93,.92,.885), vec3(.985,.975,.945), ho(lid)), cream = vec3(.80,.74,.63); vec3 tc = mix(glossy, cream, border*.95*near + .1*(1.-near)); tc *= 1. - line*mix(.08, .44, near) - tile*.12;
    bool inner = !gl_FrontFacing; if (inner || kind > .5) { float fan = smoothstep(.30, .5, abs(fx)); tc = mix(vec3(.66,.57,.47), vec3(.42,.35,.29), fan*near); }
    diffuseColor.rgb = tc*mix(1., .42, uNight);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = (inner || kind > .5) ? .9 : mix(mix(.24, .62, max(border, line)*near), .42, 1.-near);')
    .replace('#include <emissivemap_fragment>', `
    // After dark: floodlights from the podium, and on New Year's Eve colour washing over the lids.
    float foot = exp(-vOW.y*.045), wash = .30 + .70*foot; vec3 flood = vec3(1., .86, .66)*wash;
    float pt = noo(vec2(vOW.z*.05 + uTime*.35, vOW.y*.07 - uTime*.2) + vT.z), cell = ho(lid + floor(uTime*1.2 + ho(lid)*3.)); vec3 show = mix(hueo(.54 + pt*.50 + .04*sin(uTime*.5)), vec3(1.), .18)*(.35 + .65*smoothstep(.25,.75,pt))*(.72 + .5*cell*near);
    vec3 em = mix(flood*.62, show*.95 + flood*.10, uParty); if (inner) em = vec3(1.,.66,.34)*(.12 + .7*exp(-vOW.y*.07)); totalEmissiveRadiance += tc*em*uNight*(kind > .5 ? .6 : 1.);`);
};
const GLASS = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; varying vec4 vT; varying vec3 vOV;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aT; vOV = (modelViewMatrix*vec4(position,1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT; varying vec3 vOV; uniform float uNight, uTime; float hg(vec2 p){ return fract(sin(dot(p, vec2(12.7,78.3)))*43758.5453); }')
    .replace('#include <color_fragment>', `
    // vT: metres across and up this glass wall, its height, and a seed
    vec2 g = vec2(vT.x/1.5, vT.y/2.3), w = max(fwidth(g), vec2(1e-4)); vec2 e = min(fract(g), 1. - fract(g)); float near = 1. - smoothstep(.2, .7, max(w.x, w.y));
    float bars = max(1. - smoothstep(.06, .06 + w.x*1.3, e.x), 1. - smoothstep(.035, .035 + w.y*1.3, e.y)); bars = mix(.12, bars, near);
    float floorY = fract(vT.y/5.4), slab = 1. - smoothstep(.07, .07 + fwidth(vT.y/5.4)*1.5, floorY); vec2 pane = floor(g);
    diffuseColor.rgb = mix(vec3(.045,.06,.075), vec3(.30,.20,.12), bars);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.06, .6, bars);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(.55, .1, bars);')
    .replace('#include <emissivemap_fragment>', `
    // The foyer behind the glass: warm floors, stairs climbing across them, dark gaps, brighter low down.
    float up = vT.y/max(vT.z, 1.), stairs = smoothstep(.12, .0, abs(fract(vT.x*.035 + vT.y*.06 + vT.w) - .5) - .16), room = .35 + .65*hg(floor(vec2(vT.x/4.5 + .5, vT.y/5.4)) + vT.w);
    vec3 warm = mix(vec3(1.,.60,.26), vec3(1.,.80,.52), room)*(.28 + .95*room*room)*(1.15 - .85*up)*(.75 + .35*stairs)*(.8 + .2*hg(pane)); warm *= 1. - slab*.55; warm += vec3(1.,.85,.6)*smoothstep(.86,.97,floorY)*.6*(1.-up);
    totalEmissiveRadiance += warm*(1. - bars*.86)*mix(.10, 1.25, smoothstep(.15,.9,uNight));`);
};
const STONE = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP, vSN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSP = position; vSN = normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP, vSN; uniform float uNight; float hs(vec2 p){ return fract(sin(dot(p, vec2(17.1,91.7)))*43758.5453); }')
    .replace('#include <color_fragment>', `#include <color_fragment>
    // Precast granite panels with open joints.
    vec2 sp = abs(vSN.y) > .5 ? vSP.xz/vec2(1.8,1.8) : vec2(abs(vSN.x) > .5 ? vSP.z : vSP.x, vSP.y*.36)/vec2(1.25,1.25); vec2 sw = max(fwidth(sp), vec2(1e-4)), se = min(fract(sp), 1.-fract(sp)); float sn = 1. - smoothstep(.2,.7,max(sw.x,sw.y)); float jn = max(1.-smoothstep(.008,.008+sw.x,se.x), 1.-smoothstep(.008,.008+sw.y,se.y))*sn;
    diffuseColor.rgb *= (.95 + .1*hs(floor(sp))*sn)*(1. - jn*.28);`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.68,.4)*uNight*(.05 + .22*exp(-max(0., 9. - vSP.y)*.28)*step(abs(vSN.y), .5)); if (vColor.r < .2) totalEmissiveRadiance += mix(vec3(1.,.55,.22), vec3(1.,.78,.5), hs(floor(vSP.xz/3.2)))*(.35 + .65*hs(floor(vSP.xz/3.2)+7.))*uNight*.85;');
};

export function operaHouse({ patch, box, merged }) {
  const tiles = [], glass = [], uParty = { value: 0 };
  // a shell of height h standing at (x, y, z), opening towards ry
  const shell = (h, x, y, z, ry, sx = 1) => {
    const ribs = Math.max(6, Math.round(h * 0.52)), nu = Math.max(14, Math.round(h * 0.95)), m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(h * sx, h, h));
    const outer = () => grid(nu, 14, (u, v) => [onRib(u, v), [u, v, ribs, 0]]), lip = () => grid(14, 2, (v, k) => [onRib(1, v, -0.05 * k).add(V(0, 0, k ? -0.004 : 0)), [0.5, v, ribs, 1]]), tail = () => grid(8, 1, (v, k) => [onRib(0, 1 - v, -0.035 * k), [0.5, v, ribs, 1]]);
    for (const make of [outer, lip, tail]) for (const g of [make(), flip(make())]) tiles.push(g.applyMatrix4(m));
    // glass: hangs a little behind the front edge, swelling outwards at the bottom like the real foyers
    const seed = (h * 7.31 + x) % 10, wall = (back) => grid(12, 10, (u, v) => { const e = onRib(1, Math.min(0.985, v), -0.045), s = u * 2 - 1, belly = back ? 0 : (1 - s * s) * (1 - v) ** 1.6 * 0.15, p = V(e.x * s, e.y * (1 - 0.12 * s * s * v), e.z - 0.05 + belly); return [p, [p.x * h * sx, p.y * h, h, seed]]; });
    const g = wall(false); const nrm = g.attributes.normal; if (nrm.getZ(Math.floor(nrm.count / 2)) < 0) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } g.computeVertexNormals(); } glass.push(g.applyMatrix4(m));
  };
  // One hall: a shell looking back over the steps, then three opening to the harbour, each lower than the last.
  const hall = (x, k, ry) => { const c = Math.cos(ry), s = Math.sin(ry), put = (h, z, a) => shell(h * k, x + s * z * k, 8.4, 2 + c * z * k, ry + a); put(17.5, -25.5, Math.PI); put(28, -12, 0); put(21, 4.5, 0); put(13.5, 18, 0); };
  hall(-14, 1, -0.045); hall(14.5, 0.86, 0.06);
  shell(10.5, -24, 2.9, -35, 0.2); shell(8.2, -25, 2.9, -40.5, Math.PI + 0.2); // the restaurant
  const st = '#bfa294', dk = '#5d463c', P = [box(64, 5.6, 88, st, 0, 0, 0), box(60, 2.9, 66, '#c8ac9d', 0, 4.2, 6), box(50, 2.8, 56, '#cfb5a6', 0, 7, 8), box(74, 1.6, 100, '#a98873', 0, -1.6, 2)];
  for (let i = 0; i < 14; i++) P.push(box(44, 0.42, 1.5, i % 2 ? '#d3bbad' : '#bb9f90', 3, 8.1 - i * 0.42, -21.5 - i * 1.4)); // the great steps
  for (const q of [-1, 1]) { P.push(box(0.5, 1.5, 62, dk, q * 30, 4.3, 6), box(0.5, 1.2, 50, dk, q * 25, 7.3, 8)); for (let i = 0; i < 20; i++) P.push(box(0.9, 1.7, 0.5, st, q * 30.1, 4.3, -24 + i * 3.2)); for (let i = 0; i < 14; i++) P.push(box(1.4, 3.4, 0.55, '#b98f76', q * 32.1, 0.9, -40 + i * 6)); }
  for (let i = 0; i < 15; i++) P.push(box(0.55, 1.7, 0.9, st, -28 + i * 4, 4.3, 39.1)); P.push(box(58, 1.5, 0.5, dk, 0, 4.3, 39)); for (const q of [-1, 1]) P.push(box(0.12, 0.9, 96, '#efe6da', q * 36.4, -0.3, 2)); P.push(box(72, 0.9, 0.12, '#efe6da', 0, -0.3, 51.6));
  const tileMat = patch(new THREE.MeshStandardMaterial({ color: '#fff', side: THREE.DoubleSide, roughness: 0.3, envMapIntensity: 0.9 }), (s) => { s.uniforms.uParty = uParty; TILES(s); }), glassMat = patch(new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.1, metalness: 0.5, side: THREE.DoubleSide }), GLASS), stoneMat = patch(new THREE.MeshStandardMaterial({ color: '#fff', vertexColors: true, roughness: 0.82 }), STONE);
  tileMat.customProgramCacheKey = () => 'opera-tile'; glassMat.customProgramCacheKey = () => 'opera-glass'; stoneMat.customProgramCacheKey = () => 'opera-stone';
  // Lamps along the promenade give the eye something of a known size.
  const bulbs = []; for (let i = 0; i < 13; i++) for (const q of [-1, 1]) bulbs.push(box(0.55, 0.55, 0.55, '#fff', q * 35.4, 2.2, -42 + i * 7.4)); for (let i = 0; i < 8; i++) bulbs.push(box(0.55, 0.55, 0.55, '#fff', -31 + i * 8.9, 2.2, 50.6)); const lampMat = patch(new THREE.MeshBasicMaterial({ color: '#ffd9a0' }));
  const g = new THREE.Group(), t = new THREE.Mesh(mergeGeometries(tiles), tileMat), gl = new THREE.Mesh(mergeGeometries(glass), glassMat); t.castShadow = t.receiveShadow = true; g.add(t, gl, merged(P, stoneMat), merged(bulbs, lampMat, false));
  g.userData = { uParty, lamps: lampMat }; return g;
}
