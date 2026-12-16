// The New Year's Eve crowd. Five poses, each one small mesh; clothes, skin and hair are picked per person in the
// shader from where they stand, so two hundred people cost five draw calls and no two neighbours match.
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/addons/utils/BufferGeometryUtils.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
// Colour slots the shader fills in: shirt, trousers, skin, hair, and extra (a bag, a hat, a phone).
const SHIRT = [1, 0, 0], LEGS = [0, 1, 0], SKIN = [0, 0, 1], HAIR = [1, 1, 0], EXTRA = [0, 1, 1], DARK = [1, 0, 1];
const slot = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
const limb = (a, b, r1, r2, c, seg = 5) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r1, d.length(), seg, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); const m = a.clone().add(b).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); return slot(g, c); };
const blob = (p, rx, ry, rz, c, d = 1) => { const g = new THREE.IcosahedronGeometry(1, d); g.scale(rx, ry, rz); g.translate(p.x, p.y, p.z); return slot(g, c); };
function torso(y0, y1, w0, w1, d, c) { const g = new THREE.CylinderGeometry(1, 1, y1 - y0, 8, 3, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = (p.getY(i) + (y1 - y0) / 2) / (y1 - y0), w = w0 + (w1 - w0) * Math.sin(k * 1.45), sh = k > 0.95 ? 0.72 : 1; p.setX(i, p.getX(i) * w * sh); p.setZ(i, p.getZ(i) * d * (0.9 + 0.2 * k) * sh); } g.computeVertexNormals(); g.translate(0, (y0 + y1) / 2, 0); return slot(g, c); }

// A person 1.75 m tall facing -z. arms: [elbow, hand] for each side, or null for a hand in the pocket.
function person({ arms, hair = 0, skirt = false, bag = false, phone = false, kid = false, lean = 0 }) {
  const P = [], hip = 0.93, sho = 1.43;
  for (const s of [-1, 1]) { const foot = V(s * 0.12, 0.05, s * 0.05), knee = V(s * 0.11, 0.5, -0.03 + s * 0.02); P.push(limb(foot, knee, 0.05, 0.065, skirt ? SKIN : LEGS), limb(knee, V(s * 0.09, hip, 0), 0.07, 0.095, skirt ? SKIN : LEGS), blob(V(s * 0.125, 0.045, -0.05 + s * 0.05), 0.055, 0.05, 0.13, DARK, 0)); }
  if (skirt) { const g = new THREE.CylinderGeometry(0.16, 0.27, 0.5, 8, 1, true); g.translate(0, 0.78, 0); P.push(slot(g, LEGS)); } else P.push(blob(V(0, hip, 0), 0.165, 0.12, 0.115, LEGS));
  P.push(torso(hip - 0.02, sho + 0.03, 0.155, 0.205, 0.115, SHIRT), limb(V(0, sho, 0), V(0, 1.53, -0.01), 0.06, 0.05, SKIN), blob(V(0, 1.625, -0.015), 0.085, 0.112, 0.098, SKIN));
  if (hair === 0) P.push(blob(V(0, 1.665, 0.012), 0.092, 0.092, 0.1, HAIR)); else if (hair === 1) P.push(blob(V(0, 1.66, 0.015), 0.096, 0.096, 0.105, HAIR), blob(V(0, 1.5, 0.06), 0.085, 0.17, 0.055, HAIR, 0)); else { P.push(blob(V(0, 1.685, 0.005), 0.1, 0.062, 0.108, EXTRA)); const g = new THREE.CylinderGeometry(0.17, 0.17, 0.015, 9); g.translate(0, 1.67, -0.015); P.push(slot(g, EXTRA)); }
  arms.forEach((a, i) => { const s = i ? 1 : -1, S = V(s * 0.2, sho - 0.01, 0); P.push(blob(S, 0.07, 0.065, 0.07, SHIRT, 0)); const [e, h] = a || [V(s * 0.29, 1.15, 0.05), V(s * 0.2, 0.93, -0.06)]; P.push(limb(S, e, 0.052, 0.044, SHIRT), limb(e, h, 0.04, 0.032, SKIN), blob(h, 0.042, 0.055, 0.042, SKIN, 0)); });
  if (phone) { const g = new THREE.BoxGeometry(0.16, 0.085, 0.012); g.translate(0, 1.84, -0.33); P.push(slot(g, DARK)); }
  if (bag) P.push(blob(V(0, 1.2, 0.17), 0.14, 0.2, 0.085, EXTRA));
  if (kid) for (const g of person({ arms: [[V(-0.3, 1.62, -0.03), V(-0.34, 1.9, -0.05)], [V(0.3, 1.62, -0.03), V(0.35, 1.88, -0.05)]], hair: 1 })) { g.scale(0.56, 0.5, 0.56); g.translate(0, 1.28, 0.06); P.push(g); }
  if (lean) for (const g of P) g.rotateX(lean);
  return P;
}
const POSES = [
  () => person({ arms: [[V(-0.36, 1.6, -0.04), V(-0.33, 1.92, -0.06)], [V(0.35, 1.62, -0.04), V(0.4, 1.95, -0.02)]], hair: 1, lean: 0.04 }), // both arms up
  () => person({ arms: [[V(-0.3, 1.5, -0.2), V(-0.07, 1.8, -0.31)], [V(0.3, 1.5, -0.2), V(0.07, 1.8, -0.31)]], hair: 0, phone: true, bag: true }), // filming it
  () => person({ arms: [null, [V(0.38, 1.6, -0.05), V(0.31, 1.93, -0.08)]], hair: 2, lean: 0.05 }), // waving, in a hat
  () => person({ arms: [[V(-0.3, 1.36, -0.12), V(-0.16, 1.62, -0.16)], [V(0.3, 1.36, -0.12), V(0.16, 1.62, -0.16)]], hair: 0, kid: true }), // a child up on the shoulders
  () => person({ arms: [null, [V(0.34, 1.5, -0.14), V(0.22, 1.78, -0.28)]], hair: 1, skirt: true }), // pointing
];
export const PERSON_POSES = POSES.length, FILMING = [1]; // which poses hold a lit phone
export const personGeo = (k) => mergeGeometries(POSES[k]());
export const PEOPLE = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    uniform float uTime; float hp(float n){ return fract(sin(n*12.9898)*43758.5453); }
    vec3 pickShirt(float h){ return h < .13 ? vec3(.78,.16,.12) : h < .26 ? vec3(.86,.83,.76) : h < .37 ? vec3(.10,.19,.36) : h < .48 ? vec3(.85,.58,.16) : h < .58 ? vec3(.07,.33,.33) : h < .68 ? vec3(.55,.22,.42) : h < .80 ? vec3(.09,.09,.11) : h < .90 ? vec3(.45,.62,.74) : vec3(.36,.45,.23); }`)
    .replace('#include <color_vertex>', `
    float id = instanceMatrix[3].x*3.71 + instanceMatrix[3].z*1.37; vec3 k = color; vec3 c = pickShirt(hp(id));
    if (k.g > .5 && k.r < .5 && k.b < .5) c = mix(vec3(.05,.06,.10), vec3(.42,.36,.28), step(.6, hp(id+3.))*hp(id+4.)); // trousers: denim, black or chino
    else if (k.b > .5 && k.r < .5 && k.g < .5) c = mix(vec3(.80,.55,.42), vec3(.26,.14,.09), pow(hp(id+5.), 1.6));
    else if (k.r > .5 && k.g > .5) c = mix(vec3(.025,.02,.02), vec3(.30,.17,.07), step(.62, hp(id+6.))*hp(id+7.));
    else if (k.g > .5 && k.b > .5) c = mix(vec3(.80,.72,.55), pickShirt(hp(id+8.)), step(.5, hp(id+9.)));
    else if (k.r > .5 && k.b > .5) c = vec3(.03);
    vColor *= 0.; vColor += 1.; vColor.rgb = c;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
    float ph = hp(instanceMatrix[3].z + 2.)*6.28, beat = uTime*(2.6 + hp(ph)*1.1) + ph, up = smoothstep(.5, 1.9, position.y); transformed.y += abs(sin(beat))*.045*step(.35, hp(ph+1.)); transformed.x += sin(beat*.5)*.05*up; transformed.z += sin(beat*.5 + 1.)*.02*up; if (position.y > 1.6) transformed.x += sin(beat + position.x*4.)*.06*smoothstep(1.6, 1.95, position.y);`);
};
