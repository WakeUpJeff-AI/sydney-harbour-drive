// The 3D world: a stylised Sydney that loops under the car. Every frame is a pure function of the state
// passed to render(), so the same code draws the live game and frame-exact replays.
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from './vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from './vendor/three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from './vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/three/addons/postprocessing/OutputPass.js';

import { LOOP, CYCLE, VIEW, MIDNIGHT, PARTY_END, RIDE_TIME, PAINTS } from './model.js';
import { createFireworks, bridgeLights, sparkFall, REFLECT_N } from './fireworks.js';
import { operaHouse } from './opera.js';
import { personGeo, PEOPLE, PERSON_POSES, FILMING } from './people.js';
export { LOOP };
export const LANE = 3.3;
export const ZONES = [{ name: 'HARBOUR', from: 0 }, { name: 'BRIDGE', from: 430 }, { name: 'CITY', from: 910 }];
const ROAD = LANE * 3 + 1.6;
// Where you are sets the time of day. Lap one: morning by the water, sunset on the bridge, night in the city.
// Lap two is New Year's Eve: it stays night all the way round, and dawn breaks as the lap ends.
const track = (keys) => (dist) => { const d = ((dist % CYCLE) + CYCLE) % CYCLE; let i = 0; while (i < keys.length - 2 && d > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], t = (d - a[0]) / (b[0] - a[0]); return a.slice(1).map((x, n) => x + (b[n + 1] - x) * t); };
const DAY = track([[0, 0.03], [260, 0.14], [430, 0.28], [700, 0.36], [900, 0.52], [990, 0.74], [2400, 0.76], [2520, 0.86], [CYCLE, 1.03]]);
export const todAt = (dist) => DAY(dist)[0];
// The road sweeps left and right: [drop over the horizon, sideways curve]. The sweeps are aimed so the sights come into view ahead.
const BEND = track([[0, 0.00016, 0.0004], [150, 0.0002, 0.0006], [290, 0.0003, 0.0003], [430, 0.0005, -0.0001], [560, 0.00046, 0.00028], [760, 0.0005, -0.0002], [910, 0.0006, 0], [1080, 0.0006, 0.00022], [1230, 0.00056, -0.00018], [1330, 0.0003, 0.0003], [1430, 0.00014, 0.00056], [1600, 0.00012, 0.00052], [1740, 0.00018, 0.0001], [1900, 0.0002, 0.0002], [2100, 0.00026, -0.00018], [2250, 0.0005, 0], [CYCLE, 0.00016, 0.0004]]);
export const bendAt = (dist) => BEND(dist);
// 0 to 1: how much of the moment belongs to the sky.
export const skyward = (dist) => { const d = ((dist % CYCLE) + CYCLE) % CYCLE; return smooth(MIDNIGHT - 190, MIDNIGHT - 20, d) * (1 - smooth(PARTY_END - 150, PARTY_END - 10, d)); };
// The driving camera. Narrow screens sit further back so all three lanes stay visible; a boost drops it low and wide.
export function chaseCam({ laneX = 0, tilt = 0, boostK = 0, up = 0, shake = [0, 0] }, aspect) {
  const x = laneX * LANE, n = Math.min(1, Math.max(0, (0.75 - aspect) / 0.3)), wide = aspect > 1;
  return { pos: [x * (0.6 + n * 0.12) + shake[0], (wide ? 3.5 : 4.4) + n * 1.2 - boostK * 0.9 + up * 0.3 + shake[1], (wide ? 7.6 : 9.6) + n * 2.6 - boostK * 0.5 + up * 1.4], look: [x * 0.8, 1.1 + up * (wide ? 2.5 : 3.3) + boostK * 0.5, -14], fov: (wide ? 46 : 54 + n * 8) + boostK * 13 + up * (wide ? 8 : 4), roll: tilt * 0.006 };
}

/* ---------- the world curves away from the camera ---------- */
const uBend = { value: new THREE.Vector2(0.00062, 0) };
const uTime = { value: 0 }, uNight = { value: 0 };
THREE.ShaderChunk.common += '\nuniform vec2 uBend;\n';
THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace('gl_Position = projectionMatrix * mvPosition;',
  'float bz = min(0.0, mvPosition.z + 14.0); mvPosition.y -= uBend.x * bz * bz; mvPosition.x += uBend.y * bz * bz;\ngl_Position = projectionMatrix * mvPosition;');
const BEND_GLSL = 'uniform vec2 uBend; vec4 bend(vec4 p){ float z = min(0.0, p.z + 14.0); p.y -= uBend.x*z*z; p.x += uBend.y*z*z; return p; }';

const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

function std(color, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o });
  return patch(m);
}
function patch(m, extra) {
  m.onBeforeCompile = (s) => { s.uniforms.uBend = uBend; s.uniforms.uTime = uTime; s.uniforms.uNight = uNight; if (extra) extra(s); };
  if (extra) m.customProgramCacheKey = () => extra.toString().slice(0, 400);
  return m;
}
// Give a geometry one flat colour, so many small parts can merge into one mesh.
function paint(g, color) {
  g = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g;
}
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { g.scale(s, s, s); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
const box = (w, h, d, c, x = 0, y = 0, z = 0, r = [0, 0, 0]) => paint(at(new THREE.BoxGeometry(w, h, d), x, y, z, ...r), c);
const cyl = (r1, r2, h, c, x = 0, y = 0, z = 0, r = [0, 0, 0], seg = 14) => paint(at(new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, ...r), c);
const ball = (r, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, d = 2) => { const g = new THREE.IcosahedronGeometry(r, d); g.scale(sx, sy, sz); g.translate(x, y, z); return paint(g, c); };
const merged = (parts, mat, cast = true) => { const m = new THREE.Mesh(mergeGeometries(parts), mat); m.castShadow = cast; m.receiveShadow = true; return m; };
// Fold everything under a group into one mesh per material, so a detailed model costs only a few draw calls.
export function bake(root, keep = []) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = new Map(), gone = [];
  root.traverse((m) => { if (!m.isMesh || m.isInstancedMesh || Array.isArray(m.material) || keep.includes(m)) return; let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); if (m.matrixWorld.determinant() < 0) for (const n of ['position', 'normal']) { const a = g.attributes[n].array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } } for (const n of Object.keys(g.attributes)) if (!(n === 'position' || n === 'normal' || (n === 'color' && m.material.vertexColors))) g.deleteAttribute(n); const e = by.get(m.material) || by.set(m.material, { list: [], cast: m.castShadow }).get(m.material); e.list.push(g); gone.push(m); });
  gone.forEach((m) => m.parent.remove(m)); for (const [mat, e] of by) { const m = new THREE.Mesh(mergeGeometries(e.list), mat); m.castShadow = e.cast; m.receiveShadow = true; root.add(m); } return root;
}
function beam(a, b, t, c) { const d = b.clone().sub(a), g = new THREE.BoxGeometry(t, t, d.length()); const m = new THREE.Matrix4().lookAt(a, b, V(0, 1, 0)); g.applyMatrix4(m); const p = a.clone().add(b).multiplyScalar(0.5); g.translate(p.x, p.y, p.z); return paint(g, c); }

/* ---------- time of day: golden hour, sunset, dusk, night, then dawn ---------- */
const C = (h) => new THREE.Color(h);
const TOD = [
  { t: 0.00, top: '#1c62b8', mid: '#62a8dc', hor: '#ffd9a2', sun: '#ffd9a0', si: 3.6, hs: '#bcd9ee', hg: '#8d7a63', hi: 1.25, fog: '#e9d3b4', el: 0.36, az: -0.55, night: 0.0, bloom: 0.22, exp: 1.0, deep: '#12667f', shal: '#4fb3b4' },
  { t: 0.30, top: '#3b5fa6', mid: '#e79a86', hor: '#ffb35e', sun: '#ffa860', si: 3.9, hs: '#d3a6b4', hg: '#7a5a55', hi: 1.05, fog: '#f3ab7d', el: 0.15, az: -0.35, night: 0.25, bloom: 0.36, exp: 1.02, deep: '#22496f', shal: '#d98a6c' },
  { t: 0.52, top: '#1f2a63', mid: '#8d4f90', hor: '#ff7d5a', sun: '#ff7b54', si: 1.9, hs: '#8a6fae', hg: '#4b3a58', hi: 0.95, fog: '#a4607f', el: 0.035, az: -0.22, night: 0.75, bloom: 0.5, exp: 1.08, deep: '#182a57', shal: '#8a5078' },
  { t: 0.75, top: '#070d2b', mid: '#16245a', hor: '#3a4b8f', sun: '#9fb6ff', si: 0.9, hs: '#4a62b4', hg: '#252343', hi: 0.95, fog: '#1d2b60', el: 0.55, az: 0.5, night: 1.0, bloom: 0.62, exp: 1.15, deep: '#081535', shal: '#1d3a76' },
  { t: 1.00, top: '#1c62b8', mid: '#62a8dc', hor: '#ffd9a2', sun: '#ffd9a0', si: 3.6, hs: '#bcd9ee', hg: '#8d7a63', hi: 1.25, fog: '#e9d3b4', el: 0.36, az: -0.55, night: 0.0, bloom: 0.22, exp: 1.0, deep: '#12667f', shal: '#4fb3b4' },
].map((k) => { for (const n of ['top', 'mid', 'hor', 'sun', 'hs', 'hg', 'fog', 'deep', 'shal']) k[n] = C(k[n]); return k; });
function sky(tod) {
  tod = ((tod % 1) + 1) % 1; let i = 0; while (i < TOD.length - 2 && tod > TOD[i + 1].t) i++;
  const a = TOD[i], b = TOD[i + 1], k = smooth(a.t, b.t, tod), o = {};
  for (const n in a) o[n] = a[n].isColor ? a[n].clone().lerp(b[n], k) : lerp(a[n], b[n], k);
  return o;
}

const SKY_FRAG = `
uniform vec3 top, mid, hor, sunC, flash; uniform vec3 sunD; uniform float night, time, cloud; varying vec3 vD;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(17.,9.); a*=.5; } return s; }
void main(){
  vec3 d = normalize(vD); float y = max(d.y + .06, 0.);
  vec3 c = mix(hor, mid, smoothstep(0., .24, y)); c = mix(c, top, smoothstep(.16, .75, y));
  float sd = max(dot(d, sunD), 0.);
  float low = 1. - night*.85;
  c += sunC * (pow(sd, 900.)*(6. - 4.*smoothstep(.15,.45,night)) + pow(sd, 60.)*(.35 - .2*smoothstep(.15,.45,night)) + pow(sd, 7.)*.22) * mix(.32, 1., low) * (1. - .55*smoothstep(.2,.7,night));
  vec2 p = d.xz/(abs(d.y)+.16); float cl = fbm(p*vec2(1.1,2.6) + vec2(time*.012, time*.004));
  float m = smoothstep(.5, .82, cl) * smoothstep(.02, .2, d.y) * .85 * cloud;
  vec3 cc = mix(mix(hor, vec3(1.), .35), mix(mid, top, .4), smoothstep(.55,.95,cl)); cc += sunC*pow(sd,4.)*.5*low;
  c = mix(c, cc, m*(1.-night*.55));
  vec2 sg = d.xz/(abs(d.y)+.25)*150., g = floor(sg); float st = step(.993, h(g))*(.35+.65*h(g+5.)) * smoothstep(.1,.4,d.y) * smoothstep(.42,.05,length(fract(sg)-.5)) * 1.6;
  c += vec3(.9,.95,1.) * st * smoothstep(.6,1.,night) * (.5+.5*sin(time*2.+h(g+3.)*40.)) * (1.-m);
  c += flash * (.02 + .045*smoothstep(.3,.8,cl)) * smoothstep(-.02,.22,d.y) * (1.-smoothstep(.35,.9,d.y)) * smoothstep(.2,-.6,d.z) * .5;
  gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const WATER_FRAG = `
uniform sampler2D uRefl; uniform mat4 uReflVP; uniform float uMirror; uniform vec4 uF[${REFLECT_N}]; uniform vec3 uFc[${REFLECT_N}]; uniform vec2 uBend;
uniform vec3 deep, shal, hor, sunC, fogC; uniform vec3 sunD; uniform float night, time, dist; varying vec3 vW; varying float vZ;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float w(vec2 p){ return n(p*.22+vec2(time*.35,time*.12))*1.2 + n(p*.55-vec2(time*.5,-time*.3))*.6 + n(p*1.7+vec2(time*.9,time*.7))*.28; }
void main(){
  vec2 p = vec2(vW.x, vW.z - dist); float e=.35;
  float a=w(p), nx=(w(p+vec2(e,0.))-a)/e, nz=(w(p+vec2(0.,e))-a)/e;
  float far = clamp(vZ/260.,0.,1.); vec3 N = normalize(vec3(-nx*(1.-far*.6)*.55, 1., -nz*(1.-far*.6)*.55));
  vec3 E = normalize(cameraPosition - vW); float fr = pow(clamp(1.-dot(N,E),0.,1.), 3.);
  vec3 c = mix(deep, shal, clamp(a*.42-.1,0.,1.)*.55); c = mix(c, hor, clamp(fr*.95+.08,0.,.92));
  vec3 H = normalize(E + sunD); float s = pow(max(dot(N,H),0.), 160.);
  c += sunC * s * mix(3.2, 1.0, night);
  float gl = step(.986, h(floor(p*1.6)+floor(time*3.))) * (1.-far); c += sunC*gl*.35;
  c = mix(c, fogC, smoothstep(120., 520., vZ));
  // Fireworks on the water: each burst lays a broken column of colour towards the viewer.
  float bz = min(0., 14.-vZ); vec2 cp = vec2(vW.x + uBend.y*bz*bz, vW.z) - cameraPosition.xz; float cd = max(length(cp), 1.); vec2 cu = cp/cd;
  float rip = smoothstep(.25,.75, n(vec2(p.x*.16, p.y*.75 + time*1.3))*.62 + n(vec2(p.x*.5, p.y*1.9 - time*1.7))*.38), e1 = (cameraPosition.y+2.6)/cd; vec3 add = vec3(0.);
  for (int i=0;i<${REFLECT_N};i++){ if (uF[i].w > .01) { vec2 lp = uF[i].xz - cameraPosition.xz; float lz = min(0., uF[i].z+14.); lp.x += .25*uBend.y*lz*lz; float ld = max(length(lp), 1.); vec2 lu = lp/ld; float s = cu.x*lu.y-cu.y*lu.x + nx*.02, de = e1 - uF[i].y/ld; if (dot(cu,lu) > 0.) add += uFc[i]*uF[i].w*(exp(-s*s*900.)*1.5 + exp(-s*s*60.)*.22)*exp(-de*de*5.); } }
  float az = atan(cp.x, -cp.y)*34.; c += vec3(1.,.64,.32)*pow(n(vec2(az, 3.5)), 4.)*night*exp(-e1*4.5)*(.06+.9*rip)*smoothstep(8.,40.,cd);
  c += add*(.12 + 1.15*rip)*(1. - uMirror);
  if (uMirror > .5) { // the real thing: the scene from below, broken up by the ripples into long strokes
    vec4 rp = uReflVP*vec4(vW, 1.); vec2 ru = rp.xy/rp.w*.5 + .5; float fr2 = .12 + .88*pow(clamp(1.-abs(E.y), 0., 1.), 3.); vec3 rc = vec3(0.); float rw = 0.; float amp = mix(.030, .010, smoothstep(40., 420., cd));
    for (int i=0;i<14;i++){ float k = (float(i) - 6.5)/6.5, g = exp(-k*k*2.2); float tilt = pow(float(i)/13., 1.6)*(.35 + .65*n(p*vec2(.5,1.6) + float(i)*7.3)); vec2 o = vec2((nx*.35 + (n(p*.9 + float(i)*3.1)-.5)*.6)*amp*(1. + 3.*tilt), nz*.5*amp + tilt*mix(.34, .10, smoothstep(30., 380., cd))); g = 1. - .55*float(i)/13.; rc += min(texture2D(uRefl, clamp(ru + o, .002, .998)).rgb, vec3(7.))*g; rw += g; }
    c = mix(c*.55, rc/rw, fr2*.86) ; }
  gl_FragColor = vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const FINISH = {
  defines: { TAPS: 9 },
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vig: { value: 0.24 }, grain: { value: 0.035 }, speed: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, vig, grain, speed; uniform vec2 res; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))+time)*43758.5453); }
  void main(){ vec2 d=vUv-vec2(.5,.52); float r=dot(d,d); vec3 c=vec3(0.); float t=0.;
    for(int i=0;i<TAPS;i++){ float k=float(i)/float(TAPS-1); vec2 u=vUv-d*k*speed*smoothstep(.02,.4,r)*max(smoothstep(.16,.46,abs(d.x)), smoothstep(.1,.45,d.y)); float wt=1.-k*.6;
      c+=vec3(texture2D(tDiffuse,u+d*r*.006).r, texture2D(tDiffuse,u).g, texture2D(tDiffuse,u-d*r*.006).b)*wt; t+=wt; }
    c/=t; float L=dot(c,vec3(.299,.587,.114)); c=mix(vec3(L),c,1.14); c=mix(c,c*c*(3.-2.*c),.22); c*=1.-vig*smoothstep(.12,.62,r*1.3); c+= (h(gl_FragCoord.xy)-.5)*grain; gl_FragColor=vec4(c,1.); }`,
};

/* ---------- the car: lofted body, dark glass, light bars ---------- */
function loft(stations, seg, pow) {
  // stations: [z, halfWidth, yBottom, yTop]
  const curve = (k) => new THREE.CatmullRomCurve3(stations.map((s) => V(s[0], s[k], 0)), false, 'catmullrom', 0.35);
  const cw = curve(1), cb = curve(2), ct = curve(3), N = 46, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = cw.getPoint(t), b = cb.getPoint(t), c = ct.getPoint(t), my = (b.y + c.y) / 2, hy = (c.y - b.y) / 2;
    for (let j = 0; j < seg; j++) {
      const th = (j / seg) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th), e = 2 / pow;
      pos.push(a.y * Math.sign(cs) * Math.abs(cs) ** e, my + hy * Math.sign(sn) * Math.abs(sn) ** e, a.x);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
  for (const [row, flip] of [[0, true], [N, false]]) { const c = pos.length / 3; pos.push(0, (stations[row ? stations.length - 1 : 0][2] + stations[row ? stations.length - 1 : 0][3]) / 2, stations[row ? stations.length - 1 : 0][0]); for (let j = 0; j < seg; j++) { const a = row * seg + j, b = row * seg + ((j + 1) % seg); flip ? idx.push(c, b, a) : idx.push(c, a, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function buildCar(color = '#f4f6f7') {
  const car = new THREE.Group(), body = new THREE.Group(); car.add(body);
  const shell = patch(new THREE.MeshPhysicalMaterial({ color, roughness: 0.24, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.25, side: THREE.DoubleSide }));
  const glass = patch(new THREE.MeshPhysicalMaterial({ color: '#0a1118', roughness: 0.05, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.9, side: THREE.DoubleSide }));
  const dark = std('#14181d', { roughness: 0.65 }), rim = std('#b9c1c9', { metalness: 0.85, roughness: 0.3 });
  const add = (g, m, p = body) => { const x = new THREE.Mesh(g, m); x.castShadow = true; x.receiveShadow = true; p.add(x); return x; };
  add(loft([[-2.38, 0.66, 0.34, 0.60], [-2.22, 0.84, 0.25, 0.72], [-1.75, 0.94, 0.22, 0.84], [-1.0, 0.95, 0.22, 0.95], [0, 0.95, 0.22, 1.0], [1.0, 0.965, 0.22, 1.03], [1.75, 0.955, 0.25, 1.07], [2.2, 0.88, 0.32, 1.06], [2.36, 0.76, 0.42, 0.98]], 40, 4.6), shell);
  add(loft([[-1.28, 0.70, 0.80, 0.90], [-0.85, 0.765, 0.80, 1.12], [-0.25, 0.755, 0.80, 1.39], [0.35, 0.74, 0.80, 1.46], [1.0, 0.72, 0.80, 1.38], [1.55, 0.69, 0.80, 1.20], [2.0, 0.64, 0.80, 1.02]], 36, 3.4), glass);
  for (const s of [-1, 1]) { // body-colour roof rails, mirrors, sills, handles
    const c = new THREE.CatmullRomCurve3([V(s * 0.79, 0.93, -1.15), V(s * 0.735, 1.22, -0.55), V(s * 0.66, 1.405, 0.1), V(s * 0.655, 1.395, 0.75), V(s * 0.67, 1.24, 1.4), V(s * 0.72, 1.03, 2.0)]);
    add(new THREE.TubeGeometry(c, 40, 0.032, 8), shell);
    add(at(new THREE.SphereGeometry(0.12, 18, 12), 0, 0, 0).scale(1.2, 0.62, 0.8).translate(s * 1.04, 0.98, -0.72), shell);
    add(new THREE.BoxGeometry(0.05, 0.09, 2.5).translate(s * 0.93, 0.27, 0), dark);
    for (const z of [-0.25, 0.75]) add(new THREE.BoxGeometry(0.02, 0.025, 0.2).translate(s * 0.957, 0.83, z), rim);
  }
  add(new THREE.BoxGeometry(1.3, 0.14, 0.1).translate(0, 0.33, -2.33), dark); add(new THREE.BoxGeometry(1.1, 0.12, 0.12).translate(0, 0.4, 2.3), dark);
  const red = patch(new THREE.MeshBasicMaterial({ color: '#ff2a1f' })), white = patch(new THREE.MeshBasicMaterial({ color: '#fff6e2' }));
  const arc = (z, y, w, bow) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-w, y, z - bow), V(-w * 0.6, y + 0.01, z - bow * 0.35), V(0, y + 0.015, z), V(w * 0.6, y + 0.01, z - bow * 0.35), V(w, y, z - bow)]), 40, 0.03, 8);
  const tail = add(arc(2.405, 0.80, 0.86, 0.2), red), head = add(arc(-2.42, 0.55, 0.8, -0.24), white); tail.castShadow = head.castShadow = false;
  const wheels = [];
  for (const [x, z] of [[-0.86, -1.45], [0.86, -1.45], [-0.86, 1.42], [0.86, 1.42]]) {
    add(new THREE.CylinderGeometry(0.415, 0.415, 0.24, 36).rotateZ(Math.PI / 2).translate(x * 1.0, 0.39, z), dark);
    const w = new THREE.Group(); w.position.set(x * 1.03, 0.35, z); car.add(w); wheels.push(w);
    add(new THREE.CylinderGeometry(0.35, 0.35, 0.24, 36).rotateZ(Math.PI / 2), std('#0c0e10', { roughness: 0.9 }), w);
    for (let i = 0; i < 5; i++) { const sp = new THREE.BoxGeometry(0.26, 0.5, 0.06); sp.rotateX((i / 5) * Math.PI); add(sp, rim, w); }
    add(new THREE.TorusGeometry(0.265, 0.022, 8, 30).rotateY(Math.PI / 2).translate(Math.sign(x) * 0.125, 0, 0), rim, w);
  }
  // Headlight beams and a red glow on the road, for night.
  const bc = document.createElement('canvas'); bc.width = 128; bc.height = 256; const bx = bc.getContext('2d'), im = bx.createImageData(128, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) { const t = 1 - y / 255, u = (x / 127 - 0.5) * 2, w = 0.3 + t * 0.62, e = Math.max(0, 1 - Math.abs(u) / w), v = e ** 1.2 * Math.max(0, 1 - t) ** 1.4 * Math.min(1, t * 14), i = (y * 128 + x) * 4; im.data[i] = 255 * v; im.data[i + 1] = 232 * v; im.data[i + 2] = 185 * v; im.data[i + 3] = 255; } bx.putImageData(im, 0, 0);
  const beamMat = patch(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  const beams = new THREE.Mesh(new THREE.PlaneGeometry(7, 22, 2, 24).rotateX(-Math.PI / 2).translate(0, 0.07, -13.2), beamMat); car.add(beams);
  bake(body, [tail, head]); wheels.forEach((w) => bake(w));
  return { car, body, wheels, tail, head, beamMat, shell };
}

/* ---------- pieces of Sydney ---------- */
function bridgeArch(span, rise, x, mat) { // one steel truss arch, along z
  const P = [], n = 28, lo = (i) => V(x, 9 + rise * (1 - (2 * i / n - 1) ** 2), span / 2 - (i / n) * span), hi = (i) => V(x, 9 + 10 + (rise + 3) * (1 - Math.abs(2 * i / n - 1) ** 2.3), span / 2 - (i / n) * span), c = '#5d6f7c';
  for (let i = 0; i < n; i++) { P.push(beam(lo(i), lo(i + 1), 1.5, c), beam(hi(i), hi(i + 1), 1.3, c), beam(i % 2 ? lo(i) : hi(i), i % 2 ? hi(i + 1) : lo(i + 1), 0.55, '#6d808d')); }
  for (let i = 0; i <= n; i++) { P.push(beam(lo(i), hi(i), 0.6, '#6d808d')); if (lo(i).y > 11) P.push(beam(V(x, 0, lo(i).z), lo(i), 0.32, '#7c8f9b')); }
  return merged(P, mat);
}
const WINDOWS = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying float vSeed;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wq = vec4(position,1.); vec3 wn = normal; vSeed = 0.;\n#ifdef USE_INSTANCING\n vec3 is = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vWP = position*is; vSeed = fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.0713);\n#else\n vWP = position;\n#endif\n vWN = wn;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying float vSeed; uniform float uNight;\nfloat hw(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*45758.5453); }')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float side = step(abs(vWN.y), .5); vec2 wuv = abs(vWN.x) > .5 ? vWP.zy : vWP.xy; vec2 cell = vec2(mix(1.25,1.9,vSeed), mix(2.3,3.0,fract(vSeed*7.)));
      vec2 q = wuv/cell + 40.; vec2 id = floor(q), f = fract(q); float band = step(.5, fract(vSeed*13.));
      float win = side * step(mix(.16,.04,band), f.x) * step(f.x, mix(.84,.97,band)) * step(.2, f.y) * step(f.y, .82);
      float lit = step(mix(1.05,.56,uNight), hw(id + floor(vSeed*97.)));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*.24 + vec3(.02,.05,.08), win);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .12, win);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += win*lit*mix(vec3(1.,.58,.24), vec3(.55,.8,1.), step(.86,hw(id+9.)))*(.12+.8*hw(id+3.)*hw(id+5.))*smoothstep(.1,.9,uNight)*1.0;');
};
function buildings(list) { // [x, z, w, h, d, color]
  const m = patch(new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.6, metalness: 0.08 }), WINDOWS), im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, list.length), o = new THREE.Object3D();
  list.forEach(([x, z, w, h, d, c], i) => { o.position.set(x, h / 2, z); o.scale.set(w, h, d); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, C(c)); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; return im;
}
function towerEye() { // Sydney Tower
  return merged([cyl(1.3, 1.6, 92, '#c8b48b', 0, 46), cyl(7.6, 5.2, 4, '#d8a53a', 0, 92), cyl(8.2, 7.6, 3.2, '#f0c256', 0, 95.4), cyl(6.2, 8.2, 4, '#d8a53a', 0, 99), cyl(0.5, 1.6, 8, '#d9dee2', 0, 105), cyl(0.16, 0.4, 22, '#e7ebee', 0, 119), ...Array.from({ length: 8 }, (_, i) => beam(V(Math.cos(i * 0.785) * 6, 22, Math.sin(i * 0.785) * 6), V(Math.cos(i * 0.785 + 0.5) * 3, 90, Math.sin(i * 0.785 + 0.5) * 3), 0.22, '#dfe5e8'))], std('#fff', { vertexColors: true, roughness: 0.4 }));
}
function treeGeo(kind, R) {
  const P = [];
  if (kind === 'palm') { for (let i = 0; i < 7; i++) P.push(cyl(0.2 - i * 0.012, 0.22 - i * 0.012, 1.15, i % 2 ? '#8d7355' : '#7d6549', Math.sin(i * 0.2) * 0.5, 0.55 + i * 1.1, 0, [0, 0, -0.06], 9)); for (let k = 0; k < 17; k++) { const a = (k / 17) * 6.283 + (k % 3) * 0.2, up = [1.5, 0.6, -0.2][k % 3], len = 3.3 - (k % 3) * 0.25, pos = [], idx = [], M = 9;
      for (let j = 0; j <= M; j++) { const t = j / M, r = t * len, y = 8.1 + up * Math.sin(t * 2.2) - t * t * 2.1, w = 0.52 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)), c = Math.cos(a), q = Math.sin(a); pos.push(c * r - q * w, y - 0.2 * (0.3 + t), q * r + c * w, c * r, y, q * r, c * r + q * w, y - 0.2 * (0.3 + t), q * r - c * w); if (j < M) { const i = j * 3; idx.push(i, i + 1, i + 3, i + 1, i + 4, i + 3, i + 1, i + 2, i + 4, i + 2, i + 5, i + 4); } }
      for (const f of [0, 1]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(f ? idx.slice().reverse() : idx); const n = g.toNonIndexed(); n.computeVertexNormals(); P.push(paint(n, ['#4f9455', '#3c7a49', '#69a85c'][k % 3])); } }
    P.push(ball(0.34, '#7a5c3a', 0.1, 7.95, 0)); return P; }
  const leaf = kind === 'jac' ? ['#8a63d2', '#a27fe6', '#7450bd', '#b896f2'] : ['#3f7a4c', '#54915a', '#2f6543', '#6ba765'];
  P.push(cyl(0.18, 0.34, 2.6, '#6d5344', 0, 1.3, 0, [0, 0, 0.04], 9), cyl(0.1, 0.18, 1.8, '#6d5344', 0.5, 2.9, 0.1, [0, 0, -0.7], 7), cyl(0.1, 0.18, 1.8, '#6d5344', -0.5, 2.9, -0.2, [0.3, 0, 0.7], 7));
  for (let i = 0; i < 17; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 2.2, y = 3.5 + R() * 2.3 - r * 0.28; P.push(ball(0.75 + R() * 0.62, leaf[Math.floor(R() * 4)], Math.cos(a) * r, y, Math.sin(a) * r, 1, 0.8, 1, 1)); }
  return P;
}
// Long rows are cut into stretches, so what is behind you or lost in the haze is not drawn.
const CHUNK = 108, chunks = [];
const chunked = (list, zOf, make) => { const by = new Map(), g = new THREE.Group(); for (const e of list) { const k = Math.floor(-zOf(e) / CHUNK); (by.get(k) || by.set(k, []).get(k)).push(e); } for (const [k, l] of by) { const m = make(l); m.userData.near = -k * CHUNK; m.userData.casts = m.castShadow; chunks.push(m); g.add(m); } return g; };
const scatterRow = (geo, mat, list) => chunked(list, (e) => e[1], (l) => scatter(geo, mat, l));
const mergedRow = (parts, mat, cast) => chunked(parts, (g) => { g.computeBoundingBox(); return (g.boundingBox.min.z + g.boundingBox.max.z) / 2; }, (l) => merged(l, mat, cast));
function scatter(geo, mat, list) { const im = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach(([x, z, s, r], i) => { o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = r; o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; return im; }
function ferry() {
  const g = new THREE.Group(); g.add(merged([box(5.2, 1.4, 17, '#1d6b4c', 0, 1), box(3.4, 1.2, 3, '#1d6b4c', 0, 1, -9), box(3.4, 1.2, 3, '#1d6b4c', 0, 1, 9), box(5.4, 0.3, 18, '#f2c14b', 0, 1.8), box(4.5, 1.8, 14, '#f6efd9', 0, 2.8), box(4.8, 0.2, 15, '#1d6b4c', 0, 3.8), box(3.7, 1.5, 8, '#f6efd9', 0, 4.6), box(4, 0.2, 9, '#1d6b4c', 0, 5.4), cyl(0.6, 0.6, 2.2, '#f2c14b', 0, 6.3, 0), ...Array.from({ length: 12 }, (_, i) => box(4.56, 0.8, 0.75, '#31424c', 0, 2.95, -6.2 + i * 1.13))], std('#fff', { vertexColors: true })));
  return g;
}

/* ---------- things on the road ---------- */
const PROP = {
  barrier() {
    const P = [box(2.5, 0.42, 0.1, '#f7f3e8', 0, 1.0, 0), box(2.5, 0.3, 0.1, '#f7f3e8', 0, 0.5, 0)];
    for (let i = 0; i < 5; i++) { P.push(box(0.24, 0.44, 0.12, '#ff6a2b', -1 + i * 0.5, 1.0, 0, [0, 0, 0.35])); P.push(box(0.2, 0.31, 0.12, '#ff6a2b', -1 + i * 0.5, 0.5, 0, [0, 0, 0.35])); }
    for (const x of [-1, 1]) P.push(box(0.1, 1.25, 0.1, '#4a555c', x, 0.62, 0), box(0.16, 0.1, 1.0, '#39434a', x, 0.05, 0), cyl(0.09, 0.09, 0.1, '#39434a', x, 1.28, 0));
    const g = new THREE.Group(); g.add(merged(P, std('#fff', { vertexColors: true, roughness: 0.55 })));
    g.lamps = [-1, 1].map((x) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), patch(new THREE.MeshBasicMaterial({ color: '#ffb02e' }))); m.position.set(x, 1.4, 0); g.add(m); return m; }); return g;
  },
  cones() {
    const P = []; for (const [x, z, s] of [[-0.85, 0, 1], [0, -0.25, 1.15], [0.85, 0.05, 1], [0.35, 0.7, 0.9], [-0.45, 0.65, 0.9]]) P.push(box(0.62 * s, 0.07, 0.62 * s, '#d9481c', x, 0.035, z), cyl(0.17 * s, 0.25 * s, 0.34 * s, '#ff6a2b', x, 0.24 * s, z), cyl(0.125 * s, 0.17 * s, 0.2 * s, '#fff5e6', x, 0.5 * s, z), cyl(0.04 * s, 0.125 * s, 0.38 * s, '#ff6a2b', x, 0.79 * s, z));
    const g = new THREE.Group(); g.add(merged(P, std('#fff', { vertexColors: true, roughness: 0.5 }))); return g;
  },
  ibis() { // the bin chicken: a bin you must not hit, and a bird with opinions
    const g = new THREE.Group(), mat = std('#fff', { vertexColors: true, roughness: 0.7 });
    const bin = [box(0.98, 1.2, 0.98, '#2f6b45', -0.55, 0.72, 0), box(1.08, 0.1, 1.08, '#d7372c', -0.95, 1.5, 0, [0, 0, 0.95]), box(1.04, 0.08, 1.04, '#24533a', -0.55, 1.32, 0), cyl(0.15, 0.15, 1.04, '#1c2227', -0.55, 0.15, 0.4, [0, 0, Math.PI / 2])];
    for (const [x, y, z, c, r] of [[-0.4, 1.42, 0.1, '#e9dcc0', 0.3], [-0.75, 1.46, -0.2, '#d98b4a', 0.8], [-0.5, 1.5, -0.3, '#f4f1e8', 0.2], [0.35, 0.08, 0.7, '#f4f1e8', 0.4], [0.15, 0.06, 0.95, '#c9483a', 1.2]]) bin.push(box(0.34, 0.12, 0.3, c, x, y, z, [r, r * 2, 0]));
    const binMesh = merged(bin, mat); g.add(binMesh); g.bird = buildIbis(mat); g.bird.root.position.set(0.62, 0, 0.1); g.add(g.bird.root); return g;
  },
  taxi() { return traffic([[-2.28, 0.7, 0.34, 0.66], [-2.0, 0.86, 0.26, 0.82], [-1.1, 0.92, 0.24, 0.96], [0, 0.93, 0.24, 1.0], [1.5, 0.92, 0.26, 1.04], [2.1, 0.86, 0.3, 1.02], [2.28, 0.74, 0.4, 0.94]], [[-1.15, 0.7, 0.84, 0.96], [-0.5, 0.76, 0.84, 1.42], [0.3, 0.76, 0.84, 1.5], [0.95, 0.74, 0.84, 1.44], [1.6, 0.7, 0.84, 1.06]], '#f7c325', 2.26, 0.82, (P, L) => { P.push(box(0.16, 0.14, 4.1, '#1d2328', -0.93, 0.62, 0), box(0.16, 0.14, 4.1, '#1d2328', 0.93, 0.62, 0)); L.push(['#ffe9a0', 0.62, 0.17, 0.2, 0, 1.62, 0.2]); }); },
  ute() { // with a surfboard, because of course
    return traffic([[-2.5, 0.74, 0.4, 0.8], [-2.2, 0.92, 0.32, 1.0], [-1.2, 0.97, 0.3, 1.12], [0, 0.98, 0.3, 1.16], [1.6, 0.98, 0.32, 1.12], [2.35, 0.94, 0.36, 1.1], [2.48, 0.86, 0.44, 1.02]], [[-1.2, 0.72, 0.95, 1.06], [-0.6, 0.8, 0.95, 1.66], [0.1, 0.8, 0.95, 1.74], [0.5, 0.78, 0.95, 1.7], [0.62, 0.76, 0.95, 1.1]], '#c9452f', 2.46, 0.92, (P) => { P.push(box(1.6, 0.06, 1.75, '#20262b', 0, 1.15, 1.5), cyl(0.04, 0.04, 1.7, '#d7dde1', 0, 1.82, 0.62, [0, 0, Math.PI / 2], 8)); const b = new THREE.SphereGeometry(1, 20, 10); b.scale(0.3, 0.05, 1.55); b.rotateX(-0.16); b.translate(0.25, 1.62, 1.2); P.push(paint(b, '#fff3d6')); P.push(box(0.05, 0.02, 2.7, '#35b7c9', 0.25, 1.675, 1.2, [-0.16, 0, 0])); }); },
  bus() {
    const P = [box(2.5, 2.5, 9.4, '#2b8fd6', 0, 1.75, 0), box(2.52, 0.5, 9.42, '#f4f7f8', 0, 0.78, 0), box(2.3, 0.18, 8.8, '#e9eef0', 0, 3.08, 0), box(1.5, 0.3, 2.2, '#cfd8dc', 0, 3.24, 2.4), box(2.54, 1.02, 8.2, '#142029', 0, 2.2, -0.3), box(2.1, 0.96, 9.46, '#142029', 0, 2.24, 0), box(2.1, 0.3, 0.1, '#1b2228', 0, 0.62, 4.74)];
    for (let i = 0; i < 6; i++) P.push(box(2.56, 1.06, 0.1, '#2b8fd6', 0, 2.2, -3.6 + i * 1.35)); for (const [x, z] of [[-1.1, -3], [1.1, -3], [-1.1, 2.7], [1.1, 2.7]]) P.push(cyl(0.48, 0.48, 0.34, '#101315', x, 0.48, z, [0, 0, Math.PI / 2], 18));
    const g = new THREE.Group(); g.add(merged(P, std('#fff', { vertexColors: true, roughness: 0.42 }))); tailLights(g, 4.76, 1.05, 1.02, 0.34, 0.22);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const q = cv.getContext('2d'); q.fillStyle = '#0b0d10'; q.fillRect(0, 0, 256, 48); q.fillStyle = '#ffc043'; q.font = '700 32px "PingFang SC", "Noto Sans SC", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('去 歌剧院 →', 128, 26); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.36).translate(0, 2.86, 4.74), patch(new THREE.MeshBasicMaterial({ map: t }))); g.add(m); return g;
  },
};
function tailLights(g, z, y, x, w, h) {
  g.brake = patch(new THREE.MeshBasicMaterial({ color: '#ff2a1f' })); const L = merged([-1, 1].map((s) => box(w, h, 0.06, '#fff', s * (x - w / 2), y, z)), g.brake, false); g.add(L);
  g.blink = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.3).translate(s * (x + 0.02), y + 0.02, z - 0.14), patch(new THREE.MeshBasicMaterial({ color: '#ffa21f' }))); m.visible = false; g.add(m); return m; });
}
function traffic(bodyLoft, cabLoft, color, z, lampY, extra) {
  const P = [paint(loft(bodyLoft, 24, 4.4), color), paint(loft(cabLoft, 22, 3.4), '#131b22')], L = [], g = new THREE.Group(); for (const [x, wz] of [[-0.84, -1.42], [0.84, -1.42], [-0.84, 1.42], [0.84, 1.42]]) P.push(cyl(0.36, 0.36, 0.26, '#0e1113', x, 0.36, wz, [0, 0, Math.PI / 2], 20), cyl(0.2, 0.2, 0.28, '#aab3ba', x, 0.36, wz, [0, 0, Math.PI / 2], 10));
  // A painted roof over the dark glass.
  const top = cabLoft[Math.floor(cabLoft.length / 2)]; P.push(box(top[1] * 1.5, 0.05, 1.1, color, 0, top[3] + 0.005, top[0] + 0.05)); extra(P, L); g.add(merged(P, std('#fff', { vertexColors: true, roughness: 0.36, side: THREE.DoubleSide })));
  for (const [c, w, h, d, x, y, lz] of L) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(x, y, lz), patch(new THREE.MeshBasicMaterial({ color: c }))); g.add(m); g.sign = m.material; } tailLights(g, z, lampY, 0.84, 0.4, 0.15); return g;
}
export function buildIbis(mat) { // faces -x; wings open sideways along z
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const trunk = merged([ball(0.4, '#f6f2ea', 0, 0.98, 0, 1.35, 0.82, 0.8, 6), ball(0.22, '#e9e2d5', 0.42, 1.02, 0, 1.5, 0.6, 0.7, 4), ball(0.14, '#23262b', 0.68, 0.98, 0, 1.4, 0.7, 0.8)], mat); body.add(trunk);
  const legs = merged([cyl(0.028, 0.032, 0.66, '#3a3034', -0.04, 0.36, 0.11), cyl(0.028, 0.032, 0.66, '#3a3034', 0.08, 0.36, -0.11), box(0.26, 0.03, 0.06, '#3a3034', -0.1, 0.03, 0.11), box(0.26, 0.03, 0.06, '#3a3034', 0.02, 0.03, -0.11)].map((g) => g.translate(0, -0.7, 0)), mat); legs.position.y = 0.7; body.add(legs);
  const head = new THREE.Group(); head.position.set(-0.42, 1.1, 0); body.add(head); const P = [], neck = new THREE.CatmullRomCurve3([V(0.08, -0.02, 0), V(-0.12, 0.2, 0), V(-0.06, 0.46, 0), V(-0.18, 0.62, 0)]);
  P.push(paint(new THREE.TubeGeometry(neck, 18, 0.085, 16), '#2a2529'), ball(0.135, '#1d1a1e', -0.2, 0.66, 0, 1.25, 1, 0.95, 5)); const beakU = new THREE.CatmullRomCurve3([V(-0.3, 0.68, 0), V(-0.5, 0.64, 0), V(-0.68, 0.5, 0), V(-0.78, 0.3, 0)]); P.push(paint(new THREE.TubeGeometry(beakU, 18, 0.03, 8), '#16181c'));
  for (const s of [-1, 1]) P.push(ball(0.05, '#fff6df', -0.25, 0.71, 0.1 * s), ball(0.026, '#140f12', -0.275, 0.715, 0.135 * s)); head.add(merged(P, mat));
  const jaw = new THREE.Group(); jaw.position.set(-0.28, 0.63, 0); const beakL = new THREE.CatmullRomCurve3([V(0, 0, 0), V(-0.2, -0.04, 0), V(-0.38, -0.17, 0), V(-0.47, -0.34, 0)]); jaw.add(merged([paint(new THREE.TubeGeometry(beakL, 14, 0.024, 7), '#b3424a')], mat)); head.add(jaw);
  const wings = [-1, 1].map((s) => { const w = new THREE.Group(); w.position.set(-0.02, 1.12, 0.2 * s); const Q = []; for (let i = 0; i < 9; i++) { const t = i / 8, len = 0.62 + 0.28 * Math.sin(t * 2.6), z0 = 0.12 + t * 1.2; Q.push(box(len, 0.03, 0.2, i > 5 ? '#1c1b20' : i % 2 ? '#f6f2ea' : '#e6dfd2', -0.16 + len / 2 - t * 0.06, 0.012 * (i % 2), z0 * s, [0, -s * t * 0.5, 0])); } w.add(merged(Q, mat)); body.add(w); return w; });
  return { root, body, head, jaw, legs, wings };
}
// flap: wing beat (0 = folded), look: head turn, peck: 0 to 1 head in the rubbish, squawk: beak open
function poseIbis(b, { flap = 0, beat = 0, look = 0, peck = 0, squawk = 0, tuck = 0, stretch = 0 }) {
  b.wings.forEach((w, i) => { const s = i ? 1 : -1; w.scale.set(1, 1, Math.max(0.001, flap)); w.visible = flap > 0.02; w.rotation.x = -s * (Math.sin(beat) * 0.95 + 0.15) * flap; }); b.head.rotation.set(0, look, peck); b.head.position.y = 1.1 + stretch * 0.14; b.head.scale.y = 1 + stretch * 0.22; b.jaw.rotation.z = squawk * 0.55; b.legs.rotation.z = tuck * 1.35; b.body.rotation.z = -tuck * 0.12;
}
function coinGeo() { const P = [new THREE.CylinderGeometry(0.56, 0.56, 0.09, 28).rotateX(Math.PI / 2), new THREE.TorusGeometry(0.56, 0.075, 8, 30)], st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.15 : 0.34, a = (i / 10) * 6.283 + Math.PI / 2; i ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); } st.closePath(); P.push(new THREE.ExtrudeGeometry(st, { depth: 0.16, bevelEnabled: false }).translate(0, 0, -0.08)); return mergeGeometries(P.map((g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; })); }

// Quality tiers, best last. The game steps down when frames take too long (see quality.js).
export const TIERS = [
  { name: '最省', ratio: 1, pixels: 0.6e6, post: false, msaa: 0, shadow: 0, stars: 0.26, dust: 0.3, env: 5 },
  { name: '省', ratio: 1.3, pixels: 1.1e6, post: false, msaa: 0, shadow: 1024, stars: 0.4, dust: 0.5, env: 8 },
  { name: '中', ratio: 1.5, pixels: 1.9e6, post: true, msaa: 2, shadow: 1024, stars: 0.6, dust: 0.8, env: 12 },
  { name: '高', ratio: 2, pixels: 3.4e6, post: true, msaa: 4, shadow: 2048, stars: 1, dust: 1, env: 24 },
];
export const pixelRatioFor = (tier, w, h, dpr = 1) => Math.max(0.6, Math.min(dpr, TIERS[tier].ratio, Math.sqrt(TIERS[tier].pixels / Math.max(1, w * h))));

export function createWorld(canvas, { width, height, dpr = 1, tier = 3, ratio = null, keep = false, year, stars } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: keep });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1800); scene.fog = new THREE.Fog('#fff', 60, 520);
  const R = rng(20261003), vc = std('#fff', { vertexColors: true });

  const skyU = { top: { value: C('#000') }, mid: { value: C('#000') }, hor: { value: C('#000') }, sunC: { value: C('#000') }, sunD: { value: V(0, 1, 0) }, flash: { value: C('#000') }, night: uNight, time: uTime, cloud: { value: 1 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1400, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: skyU, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY_FRAG })); dome.renderOrder = -10; scene.add(dome);
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), dome.material));
  const pmrem = new THREE.PMREMGenerator(renderer); let env = null, envKey = null;
  const waterU = { deep: { value: C('#000') }, shal: { value: C('#000') }, hor: skyU.hor, sunC: skyU.sunC, sunD: skyU.sunD, fogC: { value: C('#000') }, night: uNight, time: uTime, dist: { value: 0 }, uBend, uRefl: { value: null }, uReflVP: { value: new THREE.Matrix4() }, uMirror: { value: 0 }, uF: { value: Array.from({ length: REFLECT_N }, () => new THREE.Vector4()) }, uFc: { value: Array.from({ length: REFLECT_N }, () => new THREE.Vector3()) } };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1100, 48, 120).rotateX(-Math.PI / 2).translate(0, -2.6, -420), new THREE.ShaderMaterial({ uniforms: waterU, vertexShader: BEND_GLSL + 'varying vec3 vW; varying float vZ; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 m=viewMatrix*w; vZ=-m.z; gl_Position=projectionMatrix*bend(m); }', fragmentShader: WATER_FRAG })); scene.add(water);

  const hemi = new THREE.HemisphereLight('#fff', '#888', 1), sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 46, bottom: -46, near: 1, far: 260 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(hemi, sun, sun.target);

  /* ----- road, rebuilt by sliding one tile ----- */
  const road = new THREE.Group(); scene.add(road); const TILE = 12, RL = 560;
  const asphalt = patch(new THREE.MeshStandardMaterial({ color: '#39414c', roughness: 0.78, metalness: 0.05 }), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP = (modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP; float hr(vec2 p){ return fract(sin(dot(p, vec2(12.9,78.2)))*43758.5); }').replace('#include <color_fragment>', '#include <color_fragment>\n float gx = hr(floor(vRP.xz*22.)); diffuseColor.rgb *= .9 + gx*.18; float tr = smoothstep(.55,.0,abs(abs(mod(vRP.x+1.65,3.3)-1.65)-.8)); diffuseColor.rgb *= 1.-tr*.16;');
  });
  const seg = (w, x, y, m, h = 0.3) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, RL, 1, 1, 140).translate(x, y - h / 2, -RL / 2 + 50), m); q.receiveShadow = true; road.add(q); return q; };
  seg(ROAD, 0, 0, asphalt); seg(0.5, -ROAD / 2 - 0.25, 0.16, std('#cfc9bb'), 0.46); seg(0.5, ROAD / 2 + 0.25, 0.16, std('#cfc9bb'), 0.46);
  const lines = new THREE.Group(); road.add(lines); const dash = [], paintMat = patch(new THREE.MeshStandardMaterial({ color: '#fff', vertexColors: true, roughness: 0.5, emissive: '#fff', emissiveIntensity: 0.06 }));
  for (let i = 0; i < 46; i++) { for (const x of [-LANE / 2, LANE / 2]) dash.push(box(0.15, 0.02, 4.6, '#fbf7ea', x, 0.012, 40 - i * TILE)); for (const x of [-ROAD / 2 + 0.35, ROAD / 2 - 0.35]) { dash.push(box(0.12, 0.02, TILE, '#fbf7ea', x, 0.011, 40 - i * TILE)); dash.push(box(0.12, 0.06, 0.2, '#ffcf5a', x * 0.965, 0.03, 36 - i * TILE)); } } lines.add(merged(dash, paintMat, false));

  /* ----- the loop: three zones ----- */
  const zone = (from, len) => { const g = new THREE.Group(); g.userData = { from, len }; scene.add(g); return g; };
  const lampPts = []; // [zoneGroup, x, y, z]
  const lampMat = patch(new THREE.MeshBasicMaterial({ color: '#ffd9a0' })), lampGeo = [cyl(0.07, 0.1, 6.4, '#39444c', 0, 3.2), box(1.5, 0.09, 0.12, '#39444c', 0.7, 6.4, 0), box(0.6, 0.1, 0.26, '#39444c', 1.35, 6.36, 0)];
  const lamps = (g, len, x, step) => { const L = []; for (let z = -8; z > -len; z -= step) { L.push([-x, z, 1, 0], [x, z - step / 2, 1, Math.PI]); lampPts.push([g, -x + 1.35, 6.28, z], [g, x - 1.35, 6.28, z - step / 2]); } g.add(scatterRow(mergeGeometries(lampGeo.map((q) => q.clone())), vc, L)); };
  const flat = (g, w, len, x, y, c, o) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 4, len, 1, 1, Math.ceil(len / 8)).translate(x, y - 2, -len / 2), std(c, o)); m.receiveShadow = true; g.add(m); return m; };

  // 1. Foreshore: water and the Opera House on the left, jacarandas and terraces on the right.
  const A = zone(0, 430);
  flat(A, 5, 430, -ROAD / 2 - 3, 0.16, '#d9c3a0'); flat(A, 1, 430, -ROAD / 2 - 5.8, 0.5, '#b89a78'); flat(A, 60, 430, ROAD / 2 + 30.5, 0.16, '#6f9b5c'); flat(A, 4.4, 430, ROAD / 2 + 2.7, 0.18, '#dccaa9');
  const rail = []; for (let z = -2; z > -430; z -= 3) rail.push(box(0.1, 1.1, 0.1, '#f2eee2', -ROAD / 2 - 5.8, 1.0, z)); rail.push(box(0.08, 0.08, 430, '#f2eee2', -ROAD / 2 - 5.8, 1.5, -215), box(0.06, 0.06, 430, '#f2eee2', -ROAD / 2 - 5.8, 1.1, -215)); A.add(merged(rail, vc));
  const jac = treeGeo('jac', R), fig = treeGeo('fig', R), palm = treeGeo('palm', R), J = [], F = [], Pm = [];
  for (let z = -14; z > -425; z -= 13) { J.push([ROAD / 2 + 4.6 + R() * 1.2, z + R() * 3, 1 + R() * 0.45, R() * 6]); if (R() < 0.7) (R() < 0.5 ? F : J).push([ROAD / 2 + 15 + R() * 8, z + R() * 6, 1.2 + R() * 0.7, R() * 6]); if (z > -70 || z < -330) Pm.push([-ROAD / 2 - 3.6, z - 5, 0.95 + R() * 0.2, R() * 6]); }
  A.add(scatterRow(mergeGeometries(jac), vc, J), scatterRow(mergeGeometries(fig), vc, F), scatterRow(mergeGeometries(palm), vc, Pm));
  const petals = []; for (let i = 0; i < 900; i++) { const t = J[Math.floor(R() * J.length)], a = R() * 6.28, r = R() * 3.6; petals.push(box(0.11, 0.015, 0.08, R() < 0.5 ? '#a27fe6' : '#8a63d2', t[0] + Math.cos(a) * r, 0.2, t[1] + Math.sin(a) * r, [0, R() * 6, 0])); } A.add(mergedRow(petals, vc, false));
  const terr = [], cols = ['#f0c7a2', '#e7dcc4', '#cf8d74', '#a9c1bd', '#f3e3b7', '#d9a7a0', '#b7c4d8']; // terrace houses
  for (let i = 0; i < 34; i++) { const x = ROAD / 2 + 29, z = -8 - i * 12.4, c = cols[i % 7], h = 8 + R() * 2; terr.push(box(9, h, 11.4, c, x, h / 2, z), box(9.6, 0.5, 11.8, '#f7f1e4', x, h + 0.1, z), box(2.6, 0.22, 10.6, '#f7f1e4', x - 5.4, h * 0.52, z), box(2.9, 0.22, 11, '#5f6b74', x - 5.4, h * 0.97, z), box(1.2, 2.4, 1.2, '#b36a52', x + 2, h + 1.2, z + 3)); for (let k = 0; k < 4; k++) terr.push(cyl(0.09, 0.09, h * 0.95, '#f7f1e4', x - 6.5, h * 0.48, z - 4.6 + k * 3.07, [0, 0, 0], 6)); for (const y of [0.24, 0.74]) for (const dz of [-3, 0, 3]) terr.push(box(0.1, 2.1, 1.4, '#2c3d49', x - 4.52, h * y, z + dz)); for (let k = 0; k < 9; k++) terr.push(box(0.05, 0.9, 0.07, '#e8e0cf', x - 6.55, h * 0.52 + 0.5, z - 4.8 + k * 1.2)); }
  A.add(mergedRow(terr, vc)); lamps(A, 430, ROAD / 2 + 1.5, 34);
  const opera = operaHouse({ patch, box, merged }); opera.position.set(-80, -3, -262); opera.rotation.y = 4.75; opera.scale.setScalar(1.2); A.add(opera);
  const farB = new THREE.Group(); farB.position.set(-215, 4, -395); farB.rotation.y = 0.72; farB.scale.setScalar(0.62); farB.add(bridgeArch(300, 56, -9, vc), bridgeArch(300, 56, 9, vc), merged([box(20, 2, 420, '#51626e', 0, 9, 0), ...[-1, 1].flatMap((s) => [-1, 1].map((k) => box(9, 46, 12, '#cdb28e', k * 15, 15, s * 158)))], vc)); A.add(farB);
  const boats = [], sailCol = ['#fff9ec', '#ff8a5c', '#ffd15c', '#eaf4f5'], sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([0, 8, -0.2, 0, 1, -0.1, 0.5, 1, 2.6, 0, 7, -0.4, 0.3, 1, -0.5, 0, 1, -2.8], 3)); sg.computeVertexNormals();
  const hulls = new THREE.InstancedMesh(mergeGeometries([box(1.5, 0.7, 5, '#fbf8ee', 0, 0.3, 0), box(1, 0.6, 1.4, '#fbf8ee', 0, 0.3, -2.9), cyl(0.06, 0.06, 8, '#dfe5e6', 0, 4.4, -0.2), ball(0.16, '#fff1b8', 0, 8.5, -0.2, 1, 1, 1, 1)]), vc, 16), sails = new THREE.InstancedMesh(sg, std('#fff', { side: THREE.DoubleSide }), 16);
  for (let i = 0; i < 16; i++) { let bx = -24 - R() * 105, bz = -20 - R() * 400; if (bx > -152 && Math.abs(bz + 262) < 62) bz += bz > -262 ? 100 : -100; boats.push([bx, bz, R() * 6, 0.9 + R() * 0.7, R() * 6]); sails.setColorAt(i, C(sailCol[i % 4])); } A.add(hulls, sails);
  const fer = ferry(); fer.position.set(-42, -2.4, -120); fer.rotation.y = 0.5; fer.scale.setScalar(1.5); A.add(fer);

  // 2. Harbour Bridge.
  const B = zone(430, 480), steel = std('#fff', { vertexColors: true, roughness: 0.55, metalness: 0.25 });
  flat(B, 5.6, 480, -ROAD / 2 - 3.3, 0.16, '#8b969e'); flat(B, 5.6, 480, ROAD / 2 + 3.3, 0.16, '#8b969e');
  for (const x of [-ROAD / 2 - 4.2, ROAD / 2 + 4.2]) { const a = bridgeArch(390, 62, x, steel); a.position.z = -240; B.add(a); }
  const br = [], pf = (i) => 9 + 10 + 65 * (1 - Math.abs(2 * i / 28 - 1) ** 2.3); for (let i = 0; i <= 28; i++) { const z = -45 - (i / 28) * 390, y = pf(i), w = ROAD / 2 + 4.2; br.push(beam(V(-w, y, z), V(w, y, z), 0.8, '#5d6f7c')); if (i < 28) br.push(beam(V(-w, y, z), V(w, pf(i + 1), z - 390 / 28), 0.45, '#6d808d'), beam(V(w, y, z), V(-w, pf(i + 1), z - 390 / 28), 0.45, '#6d808d')); } B.add(merged(br, steel));
  const rl = []; for (const s of [-1, 1]) { const x = s * (ROAD / 2 + 1.1); for (let z = -2; z > -480; z -= 4) rl.push(box(0.12, 1.15, 0.12, '#5d6f7c', x, 0.7, z)); for (const y of [0.55, 0.9, 1.25]) rl.push(box(0.08, 0.08, 480, '#7c8f9b', x, y, -240)); const x2 = s * (ROAD / 2 + 6); for (let z = -2; z > -480; z -= 6) rl.push(box(0.12, 2, 0.12, '#5d6f7c', x2, 1, z)); rl.push(box(0.1, 0.1, 480, '#7c8f9b', x2, 2, -240)); } B.add(merged(rl, steel));
  const py = []; for (const z of [-32, -448]) for (const s of [-1, 1]) { const x = s * (ROAD / 2 + 10.4); py.push(box(9, 40, 14, '#d8bf98', x, 14, z), box(10, 2, 15, '#c9ad84', x, 10, z), box(8, 12, 12.5, '#dcc6a1', x, 39, z), box(9.4, 1.6, 14, '#c9ad84', x, 33.4, z), box(9, 1.4, 13.4, '#c9ad84', x, 45, z), box(1.8, 8, 14.1, '#8f7a5d', x, 22, z), box(9.1, 8, 2.4, '#8f7a5d', x, 22, z)); } B.add(merged(py, std('#fff', { vertexColors: true, roughness: 0.9 }))); lamps(B, 480, ROAD / 2 + 1.1, 40);
  const opera2 = operaHouse({ patch, box, merged }); opera2.position.set(-84, -3, -285); opera2.rotation.y = -1.1; opera2.scale.setScalar(1.2); B.add(opera2); const fer2 = ferry(); fer2.position.set(55, -2.4, -210); fer2.rotation.y = 1.2; fer2.scale.setScalar(1.6); B.add(fer2);
  const flagP = [cyl(0.12, 0.16, 16, '#e9edef', 0, 8), ball(0.28, '#f0c256', 0, 16.1)]; const flag = new THREE.Group(); flag.position.set(0, pf(14), -240); flag.add(merged(flagP, vc)); const cloth = new THREE.Mesh(new THREE.PlaneGeometry(7, 4, 18, 8).translate(3.6, 13.6, 0), patch(new THREE.MeshStandardMaterial({ color: '#f5b62f', side: THREE.DoubleSide, roughness: 0.8 }), (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += sin(position.x*1.1 - uTime*6.)*.14*position.x;'); })); flag.add(cloth); B.add(flag);

  // 3. City: towers close on both sides, awnings and signs.
  const D = zone(910, 410), bl = [], aw = [], signs = [], shop = [], shopMat = patch(new THREE.MeshBasicMaterial({ vertexColors: true })); flat(D, 130, 410, 0, -0.14, '#5a5f68'); flat(D, 6.6, 410, -ROAD / 2 - 3.8, 0.17, '#a8a7a5'); flat(D, 6.6, 410, ROAD / 2 + 3.8, 0.17, '#a8a7a5');
  const fac = ['#8fa3b5', '#c9b79c', '#6d7f93', '#b7a99a', '#9db0b4', '#7a6f78', '#d6c6ad', '#5f7288'];
  for (const s of [-1, 1]) for (let z = -6, i = 0; z > -404; i++) { const d = 13 + R() * 11, h = 24 + R() * 62, w = 17 + R() * 8, x = s * (ROAD / 2 + 7.4 + w / 2), c = fac[Math.floor(R() * 8)]; bl.push([x, z - d / 2, w, h, d - 1, c], [x, z - d / 2, w * 0.7, h * 1.18, (d - 1) * 0.7, c]); if (R() < 0.6) bl.push([x + s * 25, z - d / 2, 20, h * (1.1 + R() * 0.9), d, fac[Math.floor(R() * 8)]]); aw.push(box(3.4, 0.24, d - 1.6, ['#d7372c', '#1f7a6a', '#f2c14b', '#2f4f8f'][i % 4], s * (ROAD / 2 + 5.9), 3.9, z - d / 2, [0, 0, s * -0.05]), box(0.2, 0.7, d - 2, '#22303a', s * (ROAD / 2 + 7.36), 0.5, z - d / 2)); shop.push(box(0.16, 2.6, d - 3, ['#ffb45e', '#ffd9a0', '#7fe0ff', '#ff8f6b'][(i + (s > 0 ? 1 : 0)) % 4], s * (ROAD / 2 + 7.34), 2.2, z - d / 2)); for (let q = 0; q < 5; q++) aw.push(box(0.2, 2.7, 0.14, '#1a242c', s * (ROAD / 2 + 7.26), 2.2, z - 1.4 - q * (d - 2.8) / 4)); signs.push([s * (ROAD / 2 + 6.3), 6.4 + R() * 5, z - d / 2, i + (s > 0 ? 3 : 0)]); z -= d; }
  D.add(buildings(bl), mergedRow(aw, vc), mergedRow(shop, shopMat, false)); lamps(D, 410, ROAD / 2 + 1.5, 30); const T = []; for (let z = -12; z > -400; z -= 21) T.push([-ROAD / 2 - 2.6, z, 0.75, R() * 6], [ROAD / 2 + 2.6, z - 9, 0.75, R() * 6]); D.add(scatterRow(mergeGeometries(treeGeo('fig', R)), vc, T));
  const eye = towerEye(); eye.position.set(34, 0, -330); eye.scale.setScalar(1.25); D.add(eye);
  const neon = ['#ff4f7b', '#35e0ff', '#ffb638', '#8dff6a', '#b07bff', '#ff7a3c'], names = ['咖啡 COFFEE', '面 NOODLES', '茶 TEA', 'FLAT WHITE', '夜市 MARKET', 'PIES', '书 BOOKS', 'GELATO', '海鲜 SEAFOOD', 'VINYL'];
  const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 512; const q = cv.getContext('2d');
  names.forEach((tx, i) => { q.save(); q.translate(i * 128, 0); q.fillStyle = '#1b1b1b'; q.fillRect(0, 0, 128, 512); q.strokeStyle = q.fillStyle = '#fff'; q.lineWidth = 7; q.strokeRect(9, 9, 110, 494); q.translate(64, 256); q.rotate(Math.PI / 2); q.font = '800 62px "Noto Sans SC", "PingFang SC", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; const k = Math.min(1, 430 / q.measureText(tx).width); q.scale(k, k); q.fillText(tx, 0, 4); q.restore(); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const faces = [], sides = [];
  for (const [x, y, z, i] of signs) { const sx = x - Math.sign(x) * 0.2, f = new THREE.PlaneGeometry(1.3, 5.2).translate(sx, y, z + 0.12).toNonIndexed(), uv = f.attributes.uv, c = C(neon[i % 6]), n = uv.count, a = new Float32Array(n * 3); for (let v = 0; v < n; v++) { uv.setX(v, (uv.getX(v) + (i % 10)) / 10); c.toArray(a, v * 3); } f.setAttribute('color', new THREE.BufferAttribute(a, 3)); faces.push(f); sides.push(box(1.3, 5.2, 0.22, '#1a2028', sx, y, z), box(0.9, 0.08, 0.08, '#1a2028', x + Math.sign(x) * 0.8, y + 2, z)); }
  const signMat = patch(new THREE.MeshBasicMaterial({ map: tex, vertexColors: true })), signMesh = new THREE.Mesh(mergeGeometries(faces), signMat); D.add(signMesh, merged(sides, vc));

  // New Year's Eve: people along the rail with their phones up, and the bridge dressed in lights.
  const bz = (i) => -45 - (i / 28) * 390, bw = ROAD / 2 + 4.2, lowY = (i) => 9 + 62 * (1 - (2 * i / 28 - 1) ** 2), chord = (x, f) => Array.from({ length: 29 }, (_, i) => [x, f(i), bz(i)]);
  const lights = bridgeLights([chord(-bw - 1.1, (i) => pf(i) + 0.9), chord(bw + 1.1, (i) => pf(i) + 0.9), chord(-bw - 1.1, lowY), chord(bw + 1.1, lowY), [[-ROAD / 2 - 6, 2.15, 0], [-ROAD / 2 - 6, 2.15, -480]], [[ROAD / 2 + 6, 2.15, 0], [ROAD / 2 + 6, 2.15, -480]]], uBend, uTime), falls = sparkFall([chord(-bw - 0.6, lowY).slice(1, -1), chord(bw + 0.6, lowY).slice(1, -1)], uBend, uTime); B.add(lights.mesh, falls.mesh);
  const crowdMat = patch(new THREE.MeshStandardMaterial({ color: '#fff', vertexColors: true, roughness: 0.8 }), PEOPLE); crowdMat.customProgramCacheKey = () => 'people';
  const crowd = [], phones = [], gather = (g, n, spot) => { const per = Math.ceil(n / PERSON_POSES); for (let k = 0; k < PERSON_POSES; k++) { const list = Array.from({ length: per }, () => { const [x, z, r] = spot(); return [x, z, 0.94 + R() * 0.14, r + (R() - 0.5) * 0.7]; }); const m = scatterRow(personGeo(k), crowdMat, list); m.children.forEach((q) => { q.userData.casts = q.castShadow = false; }); g.add(m); crowd.push([m, g]); if (FILMING.includes(k)) for (const [x, z, sc, r] of list) phones.push([g, x - 0.35 * sc * Math.sin(r), 1.85 * sc, z - 0.35 * sc * Math.cos(r)]); } };
  gather(A, 190, () => [-ROAD / 2 - 1.5 - R() * 3.6, -20 - R() * 400, 0]); gather(B, 170, () => { const q = R() < 0.5 ? -1 : 1; return [q * (ROAD / 2 + 1.9 + R() * 3.4), -10 - R() * 460, 0]; });

  // What you only see from out on the water: the piers, headlands, boats, and the gold curtain off the deck. Built on first use.
  let under = null; const SEA = 27; function buildUnder() {
    under = new THREE.Group(); const P = [], st = std('#fff', { vertexColors: true, roughness: 0.9 }), w = ROAD / 2 + 4.2;
    for (const z of [-32, -448]) for (const s of [-1, 1]) { const x = s * (ROAD / 2 + 10.4); P.push(box(10.5, 26, 16, '#cdb38c', x, -15, z), box(13, 5, 19, '#b59a74', x, -26, z), box(11.2, 1.4, 16.8, '#bfa47c', x, -4, z)); }
    for (const z of [-32, -448]) P.push(box(30, 22, 9, '#b89d77', 0, -16, z)); for (const s of [-1, 1]) { P.push(box(0.9, 1.1, 480, '#55656f', s * w, -1.2, -240), box(0.8, 0.9, 480, '#55656f', s * w, -6.4, -240)); for (let i = 0; i < 80; i++) { const z = -i * 6; P.push(beam(V(s * w, -1.2, z), V(s * w, -6.4, z - 3), 0.4, '#667781'), beam(V(s * w, -6.4, z - 3), V(s * w, -1.2, z - 6), 0.4, '#667781')); } P.push(beam(V(s * w, 9, -45), V(s * w, -19, -39.5), 2.2, '#5d6f7c'), beam(V(s * w, 9, -435), V(s * w, -19, -440.5), 2.2, '#5d6f7c'), beam(V(s * w, 19, -45), V(s * w, 9, -45), 1.6, '#5d6f7c'), beam(V(s * w, 19, -435), V(s * w, 9, -435), 1.6, '#5d6f7c')); }
    P.push(box(26, 1.6, 480, '#46545d', 0, -1.4, -240)); const hl = []; for (const [z0, dir] of [[8, 1], [-488, -1]]) for (let i = 0; i < 34; i++) { const d = R() * 210, x = -70 + R() * 190, h = 12 + R() * 16; hl.push([x, z0 + dir * d, 14 + R() * 26, h, 14 + R() * 22, '#3c3a44']); }
    for (const [z0, dir] of [[8, 1], [-488, -1]]) P.push(box(260, 23, 230, '#4b4650', 30, -16, z0 + dir * 115)); const town = buildings(hl); town.position.y = -9; const cl = []; for (let i = 0; i < 120; i++) { const z = -240 + (R() + R() - 1) * 520, k = Math.exp(-(((z + 330) / 190) ** 2)); cl.push([210 + R() * 190, z, 13 + R() * 17, 14 + R() * 26 + k * (30 + R() * 74), 13 + R() * 17, fac[Math.floor(R() * 8)]]); } const cbd = buildings(cl); cbd.position.y = -SEA; under.add(cbd, new THREE.Mesh(new THREE.BoxGeometry(260, 6, 1300).translate(320, -SEA - 2, -240), st), town, merged(P, st));
    const deck = sparkFall([[[-ROAD / 2 - 6.4, -0.4, -40], [-ROAD / 2 - 6.4, -0.4, -440]], [[ROAD / 2 + 6.4, -0.4, -40], [ROAD / 2 + 6.4, -0.4, -440]]], uBend, uTime, 30, 56, -SEA - 2, 1); under.add(deck.mesh); under.userData.deck = deck;
    const fl = []; for (let i = 0; i < 9; i++) { const f = ferry(); f.position.set(-40 - R() * 130, 0.4 - SEA - 2.4, -60 - R() * 400); f.rotation.y = R() * 6; f.scale.setScalar(0.9 + R() * 0.5); under.add(f); const win = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.9, 13), under.userData.win ??= patch(new THREE.MeshBasicMaterial({ color: '#ffc680' }))); win.position.y = 2.95; f.add(win); fl.push(f); }
    under.traverse((m) => { m.frustumCulled = false; }); B.add(under);
  }
  let mirrorRT = null; const mirrorCam = new THREE.PerspectiveCamera(), mVP = new THREE.Matrix4();
  function mirror(level) { // the scene as the water sees it
    const rw = Math.round(W * pr * 0.75), rh = Math.round(H * pr * 0.75); if (!mirrorRT || mirrorRT.width !== rw || mirrorRT.height !== rh) { mirrorRT?.dispose(); mirrorRT = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, samples: 4 }); }
    mirrorCam.copy(camera); mirrorCam.fov = (Math.atan(Math.tan((camera.fov * Math.PI) / 360) * 1.8) * 360) / Math.PI; mirrorCam.updateProjectionMatrix(); mirrorCam.position.y = 2 * level - camera.position.y; const q = new THREE.Vector3(); camera.getWorldDirection(q); q.y *= -1; mirrorCam.up.set(0, 1, 0); mirrorCam.lookAt(q.add(mirrorCam.position)); mirrorCam.updateMatrixWorld(); mVP.multiplyMatrices(mirrorCam.projectionMatrix, mirrorCam.matrixWorldInverse); waterU.uReflVP.value.copy(mVP);
    const was = water.visible; water.visible = false; waterU.uRefl.value = null; renderer.setRenderTarget(mirrorRT); renderer.clear(); renderer.render(scene, mirrorCam); renderer.setRenderTarget(null); water.visible = was; waterU.uRefl.value = mirrorRT.texture;
  }

  // Skyline that never leaves the horizon.
  const far = new THREE.Group(); scene.add(far); const sl = []; for (let i = 0; i < 90; i++) { const x = 60 + R() * 330, z = -330 - R() * 130, h = 20 + R() * 78 * (1 - Math.abs(x - 190) / 260); sl.push([x, z, 12 + R() * 16, h, 14, fac[Math.floor(R() * 8)]]); } for (let i = 0; i < 46; i++) sl.push([-130 - R() * 420, -470 - R() * 50, 14 + R() * 26, 7 + R() * 20, 14, fac[Math.floor(R() * 8)]]); far.add(buildings(sl)); const e2 = towerEye(); e2.position.set(170, 0, -330); far.add(e2); const land = new THREE.Mesh(new THREE.BoxGeometry(1100, 5, 60, 80, 1, 1).translate(-60, -1.2, -480), std('#5f7f5c')); far.add(land);

  // Lamp bulbs, light pools and dust.
  const bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.06, 0.2), lampMat, lampPts.length), poolTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), g = q.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,210,140,1)'); g.addColorStop(0.5, 'rgba(255,180,90,.32)'); g.addColorStop(1, 'rgba(255,160,70,0)'); q.fillStyle = g; q.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const poolMat = patch(new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 13).rotateX(-Math.PI / 2), poolMat, lampPts.length), glowMat = patch(new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6), glowMat, lampPts.length);
  bulbs.frustumCulled = pools.frustumCulled = glows.frustumCulled = false; scene.add(bulbs, pools, glows);
  const dustN = 420, dustG = new THREE.BufferGeometry(), dustBase = Array.from({ length: dustN }, () => [(R() - 0.5) * 34, R() * 9, R() * 70, R() * 6.28]); dustG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dustN * 3), 3)); const dustM = patch(new THREE.PointsMaterial({ map: poolTex, size: 0.2, transparent: true, depthWrite: false, opacity: 0.75, color: '#d8b8ff' })), dust = new THREE.Points(dustG, dustM); dust.frustumCulled = false; scene.add(dust);

  const hero = buildCar(); scene.add(hero.car);
  const headLight = new THREE.SpotLight('#ffe6b8', 0, 60, 0.5, 0.7, 1.2); headLight.position.set(0, 1.1, -2); headLight.target.position.set(0, 0, -22); hero.car.add(headLight, headLight.target);
  const lampLight = new THREE.PointLight('#ffc27a', 0, 26, 1.4); lampLight.position.set(-3.4, 5.6, 0); scene.add(lampLight); const rimLight = new THREE.DirectionalLight('#7fa0ff', 0); rimLight.position.set(6, 9, 14); scene.add(rimLight, rimLight.target);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, hue: { value: V(0.35, 0.95, 1) }, time: uTime, uBend }, vertexShader: BEND_GLSL + 'varying vec3 N; varying vec3 E; varying vec3 P; void main(){ P=position; vec4 m=modelViewMatrix*vec4(position,1.); N=normalize(normalMatrix*normal); E=normalize(-m.xyz); gl_Position=projectionMatrix*bend(m); }', fragmentShader: 'uniform float k,time; uniform vec3 hue; varying vec3 N,E,P; void main(){ float f=pow(max(0.,1.-abs(dot(normalize(N),normalize(E)))),2.4); float b=.5+.5*sin(P.y*26.-time*7.); gl_FragColor=vec4(hue*(f*1.3+b*.06),1.)*k;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' })); shield.scale.set(1.75, 1.25, 3.1); shield.position.y = 0.75; hero.car.add(shield);

  // Boost: two flames and streaks of air.
  const flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, time: uTime, uBend }, vertexShader: BEND_GLSL + 'uniform float k,time; varying float t; void main(){ t = position.z; vec3 p=position; float w=.82+.18*sin(time*70.+position.x*9.); p.xy *= (1.-t*.82)*(.7+.3*w); p.z *= 2.6*k*w; gl_Position=projectionMatrix*bend(modelViewMatrix*vec4(p,1.)); }', fragmentShader: 'uniform float k; varying float t; void main(){ vec3 c = mix(vec3(1.6,1.9,2.4), mix(vec3(.25,.6,2.2), vec3(1.3,.25,1.6), t), smoothstep(0.,.4,t)); gl_FragColor=vec4(c*(1.-t)*(1.-t)*k,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
  const flameA = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 14, 8, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), flameMat), flameB = flameA.clone(); flameA.position.set(-0.52, 0.44, 2.36); flameB.position.set(0.52, 0.44, 2.36); hero.car.add(flameA, flameB);
  const airN = 44, air = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.035, 7), patch(new THREE.MeshBasicMaterial({ color: '#bfe4ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), airN), airP = Array.from({ length: airN }, () => { const a = R() * 3.5 - 0.18, r = 8 + R() * 9; return [Math.cos(a) * r, 0.5 + Math.abs(Math.sin(a)) * r * 0.75, R() * 110]; }); air.frustumCulled = false; scene.add(air);

  const coins = new THREE.InstancedMesh(coinGeo(), patch(new THREE.MeshStandardMaterial({ color: '#ffc53a', metalness: 0.9, roughness: 0.22, emissive: '#a35a00', emissiveIntensity: 0.55 })), 90); coins.castShadow = true; coins.frustumCulled = false; scene.add(coins);
  const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), g = q.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(8,8,20,.9)'); g.addColorStop(0.55, 'rgba(8,8,20,.5)'); g.addColorStop(1, 'rgba(8,8,20,0)'); q.fillStyle = g; q.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), patch(new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })), 40); blobs.frustumCulled = false; blobs.renderOrder = 1; scene.add(blobs);
  const rider = buildIbis(vc); rider.root.rotation.y = -Math.PI / 2; rider.root.visible = false; scene.add(rider.root);
  const pool = { barrier: [], ibis: [], cones: [], taxi: [], ute: [], bus: [] }; const take = (k, i) => pool[k][i] ??= (() => { const g = PROP[k](); g.traverse((m) => { m.frustumCulled = false; }); scene.add(g); return g; })();
  for (const [k, n] of [['barrier', 4], ['cones', 4], ['ibis', 4], ['taxi', 2], ['ute', 2], ['bus', 2]]) for (let i = 0; i < n; i++) take(k, i).visible = false;
  const sparkN = 26, sparks = []; for (let e = 0; e < 6; e++) { const g = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.09, 0), patch(new THREE.MeshBasicMaterial({ color: '#ffd25a' })), sparkN); g.frustumCulled = false; scene.add(g); sparks.push(g); }
  const sparkDir = Array.from({ length: sparkN }, () => { const a = R() * 6.283, u = R() * 2 - 1, q = Math.sqrt(1 - u * u); return [q * Math.cos(a), Math.abs(u), q * Math.sin(a), 0.5 + R()]; });
  const fire = createFireworks(scene, uBend, year, stars, stars > 200 ? 22 : 8);
  for (const z of [A, B, D, far, road]) z.traverse((m) => { m.frustumCulled = false; }); // the curve moves things further than the culling boxes know
  const phoneMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.34), patch(new THREE.MeshBasicMaterial({ map: poolTex, color: '#dfeeff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), phones.length); phoneMesh.frustumCulled = false; scene.add(phoneMesh);

  /* ----- quality: everything that can be turned down without changing the game ----- */
  let composer = null, bloom, finish, W = width, H = height, DPR = dpr, Q = null, pr = 1;
  function dropComposer() { if (!composer) return; composer.passes.forEach((p) => p.dispose?.()); composer.dispose(); composer = null; }
  function setTier(t, fixedRatio = ratio) {
    tier = t; Q = TIERS[t]; pr = fixedRatio || pixelRatioFor(t, W, H, DPR); renderer.setPixelRatio(pr); renderer.setSize(W, H, false); dropComposer();
    sun.castShadow = Q.shadow > 0; if (Q.shadow && sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    if (Q.post) { const rt = new THREE.WebGLRenderTarget(W * pr, H * pr, { type: THREE.HalfFloatType, samples: Q.msaa }); composer = new EffectComposer(renderer, rt); composer.setPixelRatio(pr); composer.setSize(W, H); composer.addPass(new RenderPass(scene, camera)); bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.4, 0.75, 0.92); bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); if (any(isnan(texel)) || any(isinf(texel))) texel = vec4(0.); texel = clamp(texel, 0., 60.);'); /* one broken pixel would otherwise black out the whole picture */ composer.addPass(bloom); composer.addPass(new OutputPass()); finish = new ShaderPass(FINISH); finish.material.defines.TAPS = t > 2 ? 9 : 5; composer.addPass(finish); }
    dustG.setDrawRange(0, Math.floor(dustN * Q.dust)); envKey = null; camera.aspect = W / H;
  }
  function resize(w, h, d = DPR) { if (w < 2 || h < 2 || (w === W && h === H && d === DPR)) return; W = w; H = h; DPR = d; const n = ratio || pixelRatioFor(tier, w, h, d); pr = n; renderer.setPixelRatio(n); renderer.setSize(w, h, false); camera.aspect = w / h; composer?.setPixelRatio(n); composer?.setSize(w, h); }
  setTier(tier); const rows = chunks.splice(0);

  const o3 = new THREE.Object3D(), tmpV = V(0, 0, 0), tmpC = C('#000'), wire = new THREE.MeshBasicMaterial({ wireframe: true, color: '#1f9fc0' }), clay = std('#d9dde2', { roughness: 0.95 }); patch(wire);
  const wrap = (x) => ((x % LOOP) + LOOP) % LOOP, ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  // Every frame is drawn from this state alone. viewOf() builds it from a run.
  // s: { dist, time, tod, bend, laneX, tilt, objects, events, shields, invincible, boostK, rider, crash, show, up, paint, cam: { pos, look, fov, roll }, speedBlur, mode, hideCar }
  const px_ = () => (H * pr) / 2 / Math.tan((camera.fov * Math.PI) / 360);
  function render(s) {
    const dist = s.dist || 0, time = s.time || 0, k = sky(s.tod ?? 0), boostK = s.boostK || 0; uTime.value = time; uNight.value = k.night; uBend.value.set(s.bend?.[0] ?? 0.00062, s.bend?.[1] ?? 0);
    const c = s.cam; camera.position.set(...c.pos); camera.fov = c.fov || 50; camera.up.set(Math.sin(c.roll || 0), Math.cos(c.roll || 0), 0); camera.lookAt(tmpV.set(...c.look)); camera.updateProjectionMatrix(); dome.position.copy(camera.position); const sea = s.sea ? SEA : 0; if (sea && !under) buildUnder(); if (under) { under.visible = sea > 0; under.userData.deck.uPx.value = px_(); under.userData.deck.uK.value = s.fall ?? 0; } opera2.position.y = -3 - sea; opera2.rotation.y = sea ? 0.32 : -1.1; fer2.position.y = -2.4 - sea; water.position.set(camera.position.x, -sea, Math.max(0, camera.position.z - 20)); const px = px_(); waterU.uMirror.value = s.mirror ? 1 : 0; skyU.cloud.value = s.cloud ?? 1;
    const night = Math.floor((dist + 60) / LOOP) % 2 === 1, party = s.show ? clamp(s.show.t / 1.2) * (s.show.end == null ? 1 : 1 - clamp((s.show.t - s.show.end) / 4)) : 0;
    fire.update(s.show, px, Q.stars, Q.post ? 0.5 : 0.6); for (let i = 0; i < REFLECT_N; i++) { waterU.uF.value[i].copy(fire.reflect.pos[i]); waterU.uFc.value[i].copy(fire.reflect.col[i]); } skyU.flash.value.copy(fire.flash);
    for (const n of ['top', 'mid', 'hor']) skyU[n].value.copy(k[n]); skyU.sunC.value.copy(k.sun); const dir = V(Math.sin(k.az) * Math.cos(k.el), Math.sin(k.el), -Math.cos(k.az) * Math.cos(k.el)).normalize(); skyU.sunD.value.copy(dir); waterU.deep.value.copy(k.deep); waterU.shal.value.copy(k.shal); waterU.fogC.value.copy(k.fog); waterU.dist.value = dist; scene.fog.color.copy(k.fog); scene.fog.near = s.fog?.[0] ?? 70; scene.fog.far = s.fog?.[1] ?? lerp(820, 560, smooth(0.1, 0.5, k.night));
    const ek = Math.round((s.tod ?? 0) * Q.env); if (ek !== envKey) { envKey = ek; const f = skyU.flash.value.clone(); skyU.flash.value.setRGB(0, 0, 0); env?.dispose(); env = pmrem.fromScene(envScene, 0.02); scene.environment = env.texture; skyU.flash.value.copy(f); } scene.environmentIntensity = lerp(0.55, 0.9, k.night);
    hemi.color.copy(k.hs); hemi.groundColor.copy(k.hg); hemi.intensity = k.hi; hemi.color.r += fire.flash.r * 0.05; hemi.color.g += fire.flash.g * 0.05; hemi.color.b += fire.flash.b * 0.05; sun.color.copy(k.sun); sun.intensity = k.si; const focus = s.focus ? V(...s.focus) : V(0, 0, -20); sun.target.position.copy(focus); const ld = dir.clone(); ld.y = Math.max(ld.y, 0.2); ld.normalize(); sun.position.copy(focus).addScaledVector(ld, 120); renderer.toneMappingExposure = (s.exposure ?? 1) * k.exp;

    lines.position.z = dist % TILE;
    for (const g of [A, B, D]) { let z = dist - g.userData.from; z = wrap(z + (LOOP - 420)) - (LOOP - 420); g.position.z = z > g.userData.len + 70 ? z - LOOP : z; g.visible = g.position.z > -560 && g.position.z < g.userData.len + 70; }
    for (const m of rows) { const z = m.parent.parent.position.z + m.userData.near; m.visible = z - CHUNK < 24 && z > -520; m.castShadow = m.userData.casts && z > -90; }
    const inCity = D.visible ? smooth(-260, -30, D.position.z) * (1 - smooth(D.userData.len - 60, D.userData.len + 40, D.position.z)) : 0; far.position.x = -Math.sin((dist / LOOP) * 6.283) * 60 - 20; far.position.y = -2 - sea; far.visible = inCity < 0.98 || sea > 0;
    boats.forEach(([x, z, p, sc, yaw], i) => { o3.position.set(x, -2.5 + Math.sin(time * 1.1 + p) * 0.18, z); o3.rotation.set(0, yaw, Math.sin(time * 0.9 + p) * 0.05); o3.scale.setScalar(sc); o3.updateMatrix(); hulls.setMatrixAt(i, o3.matrix); sails.setMatrixAt(i, o3.matrix); }); hulls.instanceMatrix.needsUpdate = sails.instanceMatrix.needsUpdate = true;
    fer.position.x = -42 - Math.sin(time * 0.1) * 14; fer.position.y = -2.4 + Math.sin(time * 1.3) * 0.12;
    // The second lap is New Year's Eve: crowd, phones, party lights on the arch.
    const eve = (g) => Math.round((dist - g.position.z - g.userData.from) / LOOP) % 2 === 1; farB.visible = !eve(A); crowd.forEach(([m, g]) => { m.visible = eve(g); }); const wantPhones = night || eve(A); phoneMesh.visible = wantPhones && (A.visible || B.visible);
    if (phoneMesh.visible) { phones.forEach(([g, x, y, z], i) => { const wz = z + g.position.z; if (!g.visible || !eve(g) || wz > 12 || wz < -220) { phoneMesh.setMatrixAt(i, ZERO); return; } o3.rotation.set(0, 0, 0); o3.position.set(x + Math.sin(time * 1.6 + i) * 0.12, y + Math.sin(time * 3.2 + i) * 0.05, wz); o3.scale.setScalar(0.7 + 0.4 * Math.sin(i * 3.7)); o3.updateMatrix(); phoneMesh.setMatrixAt(i, o3.matrix); }); phoneMesh.instanceMatrix.needsUpdate = true; }

    const on = smooth(0.2, 0.7, k.night); shopMat.color.setScalar(0.3 + on * 0.9); for (const q of [opera, opera2]) { q.userData.uParty.value = party; q.userData.lamps.color.set('#ffd9a0').multiplyScalar(0.3 + on * 2.2); } lampMat.color.set('#ffdca6').multiplyScalar(0.25 + on * 2.4); poolMat.color.setScalar(on * 0.5); glowMat.color.setScalar(on * 0.55); signMat.color.setScalar(0.55 + on * 0.75 * (Math.sin(time * 9) > -0.985 ? 1 : 0.6));
    lights.uK.value = on; lights.uShow.value = eve(B) ? Math.max(party, 0.0) : 0; lights.uPx.value = falls.uPx.value = px; falls.uK.value = party; falls.mesh.visible = party > 0.02; lights.mesh.visible = on > 0.02;
    lampPts.forEach(([g, x, y, z], i) => { const wz = z + g.position.z, v = g.visible && wz < 40 && wz > -300; if (!v) { bulbs.setMatrixAt(i, ZERO); glows.setMatrixAt(i, ZERO); pools.setMatrixAt(i, ZERO); return; } o3.rotation.set(0, 0, 0); o3.scale.setScalar(1); o3.position.set(x, y, wz); o3.updateMatrix(); bulbs.setMatrixAt(i, o3.matrix); glows.setMatrixAt(i, o3.matrix); o3.position.y = 0.2; o3.updateMatrix(); pools.setMatrixAt(i, o3.matrix); }); bulbs.instanceMatrix.needsUpdate = pools.instanceMatrix.needsUpdate = glows.instanceMatrix.needsUpdate = true;
    const dp = dustG.attributes.position, dn = Math.floor(dustN * Q.dust); for (let i = 0; i < dn; i++) { const [x, y, z, p] = dustBase[i]; const zz = ((z + dist * 1.0 + time * 1.5) % 70 + 70) % 70 - 62; dp.setXYZ(i, x + Math.sin(time * 0.8 + p) * 0.9, ((y - time * 0.5) % 9 + 9) % 9, zz); } dp.needsUpdate = true; const za = A.visible && A.position.z > -60 && A.position.z < 450 ? 1 : 0; dustM.color.set(za ? '#c9a4ff' : k.night > 0.5 ? '#ffcf9a' : '#fff3da'); dustM.opacity = za ? 0.85 : 0.4; dustM.size = za ? 0.24 : 0.12;

    const cr = s.crash || 0, spin = cr ? 1 - Math.exp(-cr * 4.5) : 0, cx = (s.laneX || 0) * LANE, tilt = clamp(s.tilt || 0, -6, 6); hero.car.visible = !s.hideCar; hero.car.position.set(cx + spin * 0.5 * (s.laneX > 0.4 ? -1 : 1), (s.carY || 0), s.carZ || 0); hero.car.rotation.y = -tilt * 0.055 + (s.carYaw || 0) + spin * 0.85 * (s.laneX > 0.4 ? 1 : -1); hero.body.rotation.z = tilt * 0.018 + (cr ? Math.sin(cr * 16) * Math.exp(-cr * 5) * 0.09 : 0); hero.body.rotation.x = -boostK * 0.035 + (s.slow || 0) * 0.05 + (cr ? Math.sin(cr * 13) * Math.exp(-cr * 4) * 0.08 : 0); hero.body.position.y = Math.sin(time * 17) * 0.006 + Math.sin(time * 7.3) * 0.008 + boostK * 0.03; hero.wheels.forEach((w, i) => { w.rotation.x = -dist / 0.35; w.rotation.y = i < 2 ? -tilt * 0.05 : 0; });
    const braking = cr > 0 || (s.slow || 0) > 0.3; hero.tail.material.color.set('#ff2a1f').multiplyScalar(0.9 + on * 1.5 + (braking ? 1.6 : 0) + boostK); hero.head.material.color.set('#fff3d8').multiplyScalar(0.9 + on * 1.4); hero.beamMat.opacity = on * 0.6; headLight.intensity = on * 60; hero.shell.color.set(s.paint || PAINTS[0].color);
    { const u = ((dist + 8) % 17) / 17, side = Math.floor((dist + 8) / 17) % 2 ? 1 : -1; lampLight.position.set(side * 4.4, 5.8, -8 + u * 17); lampLight.intensity = on * 34 * Math.sin(u * Math.PI); rimLight.color.set('#7fa0ff'); if (party > 0.05) rimLight.color.lerp(tmpC.copy(fire.flash).multiplyScalar(1 / Math.max(1, fire.flash.r, fire.flash.g, fire.flash.b)), Math.min(0.8, party)); rimLight.position.set(6, 9, party > 0.1 ? -14 : 14); rimLight.intensity = on * 1.1; }
    shield.material.uniforms.k.value = boostK > 0.1 ? boostK * 0.42 : s.invincible > 0 ? 0.9 + 0.5 * Math.sin(time * 40) : 0; shield.material.uniforms.hue.value.set(...(boostK > 0.1 ? [0.75, 0.5, 1.3] : [0.35, 0.95, 1])); shield.visible = shield.material.uniforms.k.value > 0.01 && !cr;
    flameA.visible = flameB.visible = boostK > 0.03; flameMat.uniforms.k.value = boostK; air.visible = boostK > 0.04; if (air.visible) { air.material.color.set('#bfe4ff').multiplyScalar(boostK * 0.5); airP.forEach(([x, y, z], i) => { o3.position.set(x, y, ((z + dist * 1.6) % 110) - 112); o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 0.5 + boostK); o3.updateMatrix(); air.setMatrixAt(i, o3.matrix); }); air.instanceMatrix.needsUpdate = true; }

    /* things on the road */
    const used = { barrier: 0, ibis: 0, cones: 0, taxi: 0, ute: 0, bus: 0 }; let nc = 0, nb = 0; const blob = (x, z, w, l, a = 1) => { if (nb < 40 && a > 0.02) { o3.position.set(x, 0.035, z); o3.rotation.set(0, 0, 0); o3.scale.set(w * a, 1, l * a); o3.updateMatrix(); blobs.setMatrixAt(nb++, o3.matrix); } };
    if (!s.hideCar) blob(hero.car.position.x, s.carZ || 0, 3.1, 6.4);
    for (const o of s.objects || []) {
      const z = o.z; if (z < -VIEW || z > 24 || o.used) continue; const pop = smooth(-VIEW, -VIEW + 22, z), x = o.x * LANE;
      if (o.kind === 'coin') { if (nc >= 90) continue; o3.position.set(x, 1.05 + Math.sin(time * 3 + o.at * 0.3) * 0.1, z); o3.rotation.set(0, time * 3.2 + o.at * 0.12, 0); o3.scale.setScalar(Math.max(0.001, pop * 1.02)); o3.updateMatrix(); coins.setMatrixAt(nc++, o3.matrix); continue; }
      const g = take(o.look, used[o.look]++); g.visible = true; g.position.set(x, 0, z); g.rotation.set(0, 0, 0); g.scale.setScalar(Math.max(0.001, pop * (o.rate < 1 ? 1 : 1.08)));
      if (o.smash !== undefined) { const a = Math.max(0, time - o.smash), side = o.lane === 1 ? (o.id % 2 ? 1 : -1) : o.lane - 1, heavy = o.rate < 1 ? 0.75 : 1; g.position.set(x + side * 7 * a * heavy, Math.max(0, 7.5 * a * heavy - 9 * a * a), z - (cr ? 16 * (1 - Math.exp(-a * 3)) : 34 * a)); g.rotation.set(-a * 5 * heavy, a * 2.5 * side, a * 6 * side * heavy); if (a > 1.6) g.visible = false; }
      else blob(x, z, o.rate < 1 ? 3 : 3.2, o.rate < 1 ? o.len * 1.35 : 1.9, pop);
      if (g.lamps) g.lamps.forEach((l, i) => l.material.color.set('#ffb02e').multiplyScalar(Math.sin(time * 8 + i * 3.1 + o.id) > 0 ? 3 : 0.35));
      if (g.brake) { g.brake.color.set('#ff2a1f').multiplyScalar(0.7 + on * 1.4); const w = o.from !== undefined && z > -100 && z < -30; g.blink.forEach((m, i) => { m.visible = w && (i ? o.lane > o.from : o.lane < o.from) && Math.sin(time * 22) > 0; m.material.color.set('#ffa21f').multiplyScalar(3); }); if (g.sign) g.sign.color.set('#ffe9a0').multiplyScalar(0.5 + on * 1.6); if (w) g.rotation.y = -(o.lane - o.from) * 0.1 * smooth(-64, -56, z) * (1 - smooth(-44, -35, z)); }
      if (g.bird) { // peck, notice you, complain, leave
        const b = g.bird, a = o.scare === undefined ? -1 : time - o.scare, r = b.root; r.visible = !o.ride; r.position.set(0.62, 0, 0.1); r.rotation.set(0, 0, 0);
        if (s.ibisPose) poseIbis(b, s.ibisPose); else if (a < 0) { const see = o.see ?? smooth(-75, -52, z); poseIbis(b, { look: 1.3 * see + Math.sin(time * 1.7 + o.id) * 0.2 * see, peck: (1 - see) * (0.55 * Math.max(0, Math.sin(time * 5 + o.id)) + 0.1 * Math.sin(time * 11 + o.id)), stretch: see }); }
        else { const f = Math.max(0, a - 0.16), side = o.lane === 1 ? (o.id % 2 ? 1 : -1) : o.lane - 1; r.position.set(0.62 + side * 3.4 * f, 4.2 * f + 1.6 * f * f, 0.1 - f * 16); r.rotation.y = (-Math.PI / 2 + side * -0.55) * smooth(0, 0.35, f); r.rotation.z = 0.25 * smooth(0, 0.2, f); poseIbis(b, { flap: smooth(0, 0.14, a), beat: time * 24, squawk: a < 1.1 ? 0.55 + 0.45 * Math.sin(time * 40) : 0, stretch: 1 - smooth(0.2, 0.5, a), look: 1.3 * (1 - smooth(0.1, 0.4, a)), tuck: smooth(0.1, 0.4, a) }); } }
    }
    for (const kd in pool) for (let i = used[kd]; i < pool[kd].length; i++) pool[kd][i].visible = false; coins.count = nc; coins.instanceMatrix.needsUpdate = true; blobs.count = nb; blobs.instanceMatrix.needsUpdate = true; blobs.material.opacity = Q.shadow ? 0.3 + on * 0.35 : 0.8;
    // The hitch-hiker.
    { const r = s.rider; rider.root.visible = !!r; if (r) { const car = hero.car.position, perch = smooth(0, 0.7, r.age), off = r.off || 0, flap = off ? 1 : Math.max(1 - smooth(0.6, 0.95, r.age), clamp(Math.sin(time * 1.5) * 4 - 3.2), clamp(Math.abs(tilt) * 0.3), boostK * 0.8); rider.root.scale.setScalar(0.92); rider.root.position.set(lerp((r.from - 1) * LANE, car.x, perch) + off * 3.4, lerp(2.4, 1.38, perch) + Math.sin(perch * Math.PI) * 1.7 + off * 4 + off * off * 2 + boostK * 0.16 + hero.body.position.y, lerp(5, 0.35, perch) + off * 5); rider.root.rotation.set(0, -Math.PI / 2 - tilt * 0.06, 0); poseIbis(rider, { flap, beat: time * 23, look: off ? 0 : Math.sin(time * 0.8) > 0.35 ? 2.5 : Math.sin(time * 2.1) * 0.5, squawk: r.age < 0.5 || boostK > 0.3 || off ? 0.5 + 0.5 * Math.sin(time * 38) : 0, stretch: boostK * 0.5, tuck: off ? smooth(0, 0.3, off) : (1 - perch) }); } }
    sparks.forEach((m) => { m.visible = false; }); (s.events || []).filter((e) => e.lane !== undefined && e.type !== 'squawk' && e.type !== 'rider' && time - e.t < 0.8 && time >= e.t).slice(-6).forEach((e, i) => { const a = time - e.t, m = sparks[i], big = e.type === 'hit' || e.type === 'smash', near = e.type === 'near'; m.visible = true; m.material.color.set(e.type === 'coin' ? '#ffd25a' : near ? '#bff4ff' : '#ff7a4d').multiplyScalar(2); const ox = near ? (cx + (e.lane - 1) * LANE) / 2 : e.type === 'coin' ? cx : (e.lane - 1) * LANE; sparkDir.forEach((d, j) => { if (e.type === 'coin' && j > 9) { m.setMatrixAt(j, o3.matrix.makeScale(0, 0, 0)); return; } const sp = d[3] * (big ? 8.5 : near ? 3 : 4.2); o3.position.set(ox + d[0] * sp * a, (near ? 0.7 : 1) + d[1] * sp * a - 5 * a * a, d[2] * sp * a * (near ? 2.4 : 1) + a * 6); o3.scale.setScalar(Math.max(0.001, (1 - a / 0.8) * (big ? 2 : near ? 1.2 : 0.75))); o3.rotation.set(a * 9, j, 0); o3.updateMatrix(); m.setMatrixAt(j, o3.matrix); }); m.instanceMatrix.needsUpdate = true; });

    scene.overrideMaterial = s.mode === 'wire' ? wire : s.mode === 'clay' ? clay : null; dome.visible = !s.mode; water.visible = s.mode !== 'wire'; const bg = scene.background; if (s.mode) scene.background = C(s.mode === 'wire' ? '#061019' : '#6f6488'); dust.visible = pools.visible = glows.visible = blobs.visible = !s.mode; if (s.mirror) mirror(-2.6 - sea);
    if (composer) { bloom.strength = s.mode === 'wire' ? 0.1 : s.mode ? 0.08 : k.bloom * (s.bloom ?? 1) * (1 - party * 0.35); bloom.threshold = s.mode === 'wire' ? 0.1 : 0.92; finish.uniforms.time.value = (time * 13.7) % 10; finish.uniforms.speed.value = s.speedBlur || 0; composer.render(); } else renderer.render(scene, camera); scene.background = bg;
  }
  const size = () => ({ width: W, height: H, ratio: pr, tier });
  // Paint one state at another size and hand back a copy, then put the window back as it was.
  function capture(s, w, h) {
    const keepW = W, keepH = H, keepR = pr, fit = (cw, ch, r) => { W = cw; H = ch; pr = r; renderer.setPixelRatio(r); renderer.setSize(cw, ch, false); camera.aspect = cw / ch; composer?.setPixelRatio(r); composer?.setSize(cw, ch); };
    fit(w, h, 1); render(s); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(renderer.domElement, 0, 0); fit(keepW, keepH, keepR); return c;
  }
  function dispose() { dropComposer(); mirrorRT?.dispose(); env?.dispose(); pmrem.dispose(); scene.traverse((m) => { m.geometry?.dispose(); }); renderer.dispose(); }
  return { render, resize, capture, setTier, size, dispose, restored() { envKey = null; }, renderer, scene, camera, hero, fire };
}

/* ---------- from a run to a picture ---------- */
// The score card's camera: lower, off to one side, with more sky.
export function posterCam(v) { const x = (v.laneX || 0) * LANE, side = v.laneX > 0.3 ? -1 : 1, up = skyward(v.dist); return { pos: [x + side * 3.6, 2.9, 11.5 + up * 1.5], look: [x - side * 1.6, 0.2 + up * 0.9, -14], fov: 60 + up * 6, roll: 0 }; }
// after: seconds since the crash, so the last moment can play out while the rules stand still.
export function viewOf(run, aspect, { after = 0, calm = false } = {}) {
  const time = run.time + after, dist = run.distance + 2.6 * (1 - Math.exp(-after * 4)), up = skyward(dist); let k = 0, off = 0;
  for (const e of run.events) { const a = time - e.t; if (a < 0) continue; if (e.type === 'hit') k = Math.max(k, Math.exp(-a * 5)); else if (e.type === 'smash') k = Math.max(k, 0.5 * Math.exp(-a * 7)); else if (e.type === 'near' && e.tight) k = Math.max(k, 0.14 * Math.exp(-a * 7)); else if (e.type === 'riderOff' && a < 1.8) off = a; }
  if (calm) k *= 0.15; k += calm ? 0 : run.boostK * 0.05;
  const cam = chaseCam({ laneX: run.laneX, tilt: calm ? 0 : run.tilt, boostK: run.boostK * (calm ? 0.4 : 1), up, shake: [Math.sin(time * 61) * k * 0.34, Math.sin(time * 73 + 1) * k * 0.22] }, aspect);
  if (after > 0) { const t = smooth(0, 1.5, after), x = run.laneX * LANE, side = run.laneX > 0.4 ? -1 : 1, to = { pos: [x + side * 4.4, 2.5, 6.6], look: [x, 1.1 + up * 1.6, -2.5] }; cam.pos = cam.pos.map((v, i) => lerp(v, to.pos[i], t)); cam.look = cam.look.map((v, i) => lerp(v, to.look[i], t)); cam.fov = lerp(cam.fov, aspect > 1 ? 44 : 56, t); cam.roll = (cam.roll || 0) * (1 - t); }
  const from = [...run.events].reverse().find((e) => e.type === 'rider');
  return { dist, time, tod: todAt(dist), bend: bendAt(dist), laneX: run.laneX, tilt: run.status === 'over' ? 0 : run.tilt, objects: run.objects, events: run.events, shields: run.shields, invincible: run.invincible, boostK: run.boostK, slow: run.slow, crash: after,
    rider: run.riderT > 0 ? { age: RIDE_TIME - run.riderT, from: from?.lane ?? 1 } : off ? { age: 9, from: 1, off } : null,
    show: run.party === null ? null : { t: time - run.party, end: run.partyEnd === null ? null : run.partyEnd - run.party }, speedBlur: 0.04 + Math.min(0.06, run.time * 0.001) + run.boostK * 0.2, cam };
}
