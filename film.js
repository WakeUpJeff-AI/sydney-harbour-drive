/* Capture hook for making videos. Web page only: the Xiaohongshu package does not contain this file.

   Open   index.html?film              (optional: &seed=2 &fps=30 &w=1080 &h=1440 &tier=3 &footer=words on the card)
   then   await window.__film.ready    and drive it from a script, e.g. puppeteer:

     __film.frames                     how many frames the scripted run has (at __film.fps)
     __film.seek(n)                    draw exactly frame n of the run; any order, always the same picture
     __film.seek(n, { cam })           the same moment through another camera: { pos: [x,y,z], look: [x,y,z], fov }
     __film.marks                      frame numbers of the good moments: start, opera, boost, rider, countdown,
                                       midnight, bridge, partyEnd, crash, end
     __film.state(n)                   numbers for frame n: distance, speed, coins, combo, events in that frame
     __film.hud(true | false)          the writing on the glass, on or off
     __film.size(w, h)                 canvas size in real pixels (pixel ratio is always 1); set the viewport to match
     __film.shots                      free-camera beats and their lengths in frames: ibis, opera, ride, bridge, card
     __film.shot(name, n)              draw frame n of a beat
     __film.shot(name, n, [x, y])      the same with the lens moved sideways by x, y metres and still aimed at the subject;
                                       average many of these over a small disc and the background goes out of focus
     await __film.wav()                the sound of the whole scripted run as a base64 WAV (44.1 kHz stereo), in sync with seek()

   Screenshot the page after each call. The run is a seeded game played by the built-in pilot with a fixed timestep
   and planned boosts. Two live-only touches are left out: the few milliseconds of freeze on a hit, and quality changes. */
import { createRun, move, boost, ready, step, pilot, seeded, countdown, PAINTS, MIDNIGHT } from './model.js';
import { createWorld, viewOf, posterCam, todAt, LANE } from './world.js';
import { createAudio, soundView } from './audio.js';
import { drawCard, summary } from './card.js';
import { platform } from './platform.js';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? Number(q.get(k)) || d : d);
const STEP = 1 / 60, BOOSTS = [[230, 420], [880, 1240], [1830, 2000], [2280, 2600]], LIMIT = 2900; // where the pilot may boost, and where it lets go of the wheel

export function start({ canvas, hud, $ }) {
  const fps = num('fps', 30), sub = Math.max(1, Math.round(60 / fps)), seed = num('seed', 2), paint = PAINTS[num('paint', 0)].color; let W = num('w', 1080), H = num('h', 1440), hudOn = true;
  document.body.classList.add('ready'); $('poster').style.display = 'none'; canvas.style.transition = 'none'; for (const id of ['menu', 'paused', 'end', 'pause']) $(id).hidden = true; $('hud').hidden = false;
  const world = createWorld(canvas, { width: W, height: H, ratio: 1, tier: num('tier', 3), keep: true, year: num('year', 2027), stars: 360 });
  const card = document.createElement('canvas'); Object.assign(card.style, { position: 'fixed', left: 0, top: 0, display: 'none' }); document.body.append(card);

  /* the scripted run: kept as a snapshot every five seconds, so seeking is quick in both directions */
  const fresh = () => { const r = { run: null, random: null, seed, after: 0, i: 0 }; const rnd = seeded(seed); let n = 0; r.random = () => { n++; return rnd(); }; r.drawn = () => n; r.run = createRun({ magnet: 1 }, r.random); return r; };
  function advance(r) {
    r.i++; const s = r.run; if (s.status !== 'running') { r.after += STEP; return; }
    if (s.distance < LIMIT) { if (r.i % 6 === 0) { const d = pilot(s, { brave: s.distance > 120 ? 0.3 : 0 }); if (d) move(s, d); } if (ready(s) && BOOSTS.some(([a, b]) => s.distance > a && s.distance < b)) boost(s); if (s.distance < LIMIT - 200) s.shields = Math.max(1, s.shields); } else { s.shields = 0; }
    step(s, STEP);
  }
  const shelf = []; const keep = (r) => ({ i: r.i, after: r.after, n: r.drawn(), json: JSON.stringify({ ...r.run, random: undefined }) });
  const restore = (k) => { const r = fresh(); const rnd = seeded(seed); let n = 0; r.random = () => { n++; return rnd(); }; r.drawn = () => n; for (let j = 0; j < k.n; j++) r.random(); r.run = { ...JSON.parse(k.json), random: r.random }; r.after = k.after; r.i = k.i; return r; };
  const marks = { start: 0 }, set = (k, i) => { if (marks[k] === undefined) marks[k] = Math.round(i / sub); };
  let r = fresh(); shelf.push(keep(r)); while (r.after < 2.2 && r.i < 60 * 240) { advance(r); const s = r.run; if (r.i % 300 === 0) shelf.push(keep(r)); if (s.distance > 70) set('opera', r.i); if (s.boosts) set('boost', r.i); if (s.riders) set('rider', r.i); if (countdown(s)) set('countdown', r.i); if (s.parties) set('midnight', r.i); if (s.distance > 1750) set('bridge', r.i); if (s.partyEnd !== null) set('partyEnd', r.i); if (s.status === 'over') set('crash', r.i); }
  marks.end = Math.floor(r.i / sub); const frames = marks.end + 1, finalRun = r.run; r = restore(shelf[0]);
  function goto(n) { const i = Math.max(0, Math.min(frames - 1, Math.round(n))) * sub, base = shelf[Math.min(shelf.length - 1, Math.floor(i / 300))]; if (r.i > i || r.i < base.i) r = restore(base); while (r.i < i) advance(r); return r; }

  const fit = () => { const z = W / (innerWidth >= 700 && innerHeight >= 700 ? 520 : 390); Object.assign(canvas.style, { width: W + 'px', height: H + 'px' }); Object.assign($('hud').style, { right: 'auto', bottom: 'auto', width: W / z + 'px', height: H / z + 'px', transform: `scale(${z})` }); };
  function draw(v) { card.style.display = 'none'; v.paint = v.paint || paint; if (lens && v.cam) { const [x, y, z] = v.cam.pos, a = v.cam.look[0] - x, c = v.cam.look[2] - z, l = Math.hypot(a, c) || 1, o = v.cam.open ?? 1; v.cam = { ...v.cam, pos: [x - (c / l) * lens[0] * o, y + lens[1] * o, z + (a / l) * lens[0] * o] }; } world.render(v); }
  function seek(n, { cam = null } = {}) { const k = goto(n), v = viewOf(k.run, W / H, { after: k.after }); if (cam) v.cam = { roll: 0, fov: 50, ...cam }; draw(v); $('hud').hidden = !hudOn || !!cam; if (!$('hud').hidden) hud.draw(k.run, ''); return state(n); }
  function state(n) { const s = goto(n).run; return { frame: n, time: +s.time.toFixed(3), distance: Math.floor(s.distance), speed: +s.speed.toFixed(1), coins: s.coins, combo: s.combo, boost: s.boostT > 0, rider: s.riderT > 0, show: s.party === null ? null : +(s.time - s.party).toFixed(2), over: s.status === 'over', events: s.events.filter((e) => e.t > s.time - sub * STEP - 1e-6).map((e) => e.type) }; }

  /* beats with their own camera; t is seconds, k runs 0 to 1 */
  const mix = (a, b, k) => a + (b - a) * k, soft = (k) => k * k * (3 - 2 * k), clamp = (x) => Math.max(0, Math.min(1, x));
  const BEATS = {
    ibis: { sec: 6, draw(t, k) { // pecks, hears you, stares straight at you, leaves
      const z = soft(clamp((t - 2.2) / 1.2));
      const scare = 3.5, o = { id: 3, kind: 'block', look: 'ibis', lane: 1, x: 0, z: -9, rate: 1, len: 1, see: soft(clamp((t - 2.5) / 0.35)) }; if (t >= scare) o.scare = scare; const f = Math.max(0, t - scare - 0.16) * 0.999, bird = [0.62 + 3.4 * f, 1 + 4.2 * f + 1.6 * f * f, -8.9 - 16 * f], e = soft(clamp((t - scare) / 0.5)); // the camera turns to watch it go
      draw({ dist: 96, time: t, tod: 0.14, bend: [0.0002, 0.0005], laneX: 0, hideCar: true, objects: [o], events: [], cam: { pos: [mix(0.45, 0.42, z), mix(1.35, 1.9, z), mix(-4.9, -6.75, z)], look: [mix(mix(0.2, 0.16, z), bird[0], e), mix(mix(1.22, 1.83, z), bird[1], e), mix(-8.9, bird[2], e)], fov: mix(mix(39, 27, z), 42, e), open: mix(1, 0.5, z) }, speedBlur: 0 }); } },
    opera: { sec: 6, draw(t, k) { const a = mix(-0.62, -0.36, soft(k)), d = 108 + t * 15; draw({ dist: d, time: t, tod: mix(0.17, 0.2, k), bend: [0.0002, 0.0004], laneX: 1, objects: [], events: [], cam: { pos: [LANE - Math.sin(a) * 9, 1.15, Math.cos(a) * 9], look: [-9, 5.2, -22], fov: 50 }, speedBlur: 0.02 }); } },
    ride: { sec: 6, draw(t, k) { const d = 1470 + t * 30, a = mix(0.62, 0.2, soft(k)); draw({ dist: d, time: 20 + t, tod: todAt(d), bend: [0.00014, 0.00054], laneX: 0, objects: [], events: [], rider: { age: 0.2 + t, from: 2 }, show: { t: t - 0.5, end: null }, cam: { pos: [Math.sin(a) * 6.6, 2.0, Math.cos(a) * 6.6], look: [mix(0.55, 1.2, k), mix(2.5, 3.8, k), -4], fov: 68 }, speedBlur: 0.02 }); } },
    bridge: { sec: 14, draw(t, k) { // from out on the water: the whole arch, the opera house, and the harbour reflecting all of it
      const e = soft(k), cz = -40, s = t - 0.5; /* half a second of dark harbour first */ draw({ dist: MIDNIGHT + 420, time: 60 + t, tod: 0.78, bend: [0, 0], laneX: 0, hideCar: true, objects: [], events: [], sea: true, mirror: true, cloud: 0.3, bloom: 0.55, fall: clamp((s - 0.35) / 0.8), show: s < 0 ? null : { t: s, end: null, z: cz, y: -6, wide: true, gain: 0.9 }, cam: { pos: [mix(-300, -345, e), mix(-14, 4, e), cz + mix(84, 40, e)], look: [0, mix(70, 80, e), cz + mix(-6, 6, e)], fov: 62 }, fog: [500, 2200], speedBlur: 0 }); } },
    card: { sec: 3, draw() { const s = viewOf(goto(marks.midnight + Math.round(2 * fps)).run, 0.75, { calm: true }); const pic = world.capture({ ...s, events: [], objects: s.objects.filter((o) => o.z < -3), boostK: 0, invincible: 0, speedBlur: 0.02, paint, cam: posterCam(s) }, 1080, 1440); drawCard(card, pic, summary(finalRun), { footer: q.get('footer') ?? platform.footer, record: true }); card.style.width = W + 'px'; card.style.display = 'block'; } },
  };
  let lens = null;
  function shot(name, n, at = null) { const b = BEATS[name], t = Math.max(0, n) / fps; $('hud').hidden = true; lens = at; b.draw(t, clamp(t / b.sec)); lens = null; }

  async function wav() { // the same run again, heard instead of seen
    const tail = 1, sec = frames / fps + tail, ctx = new OfflineAudioContext(2, Math.ceil(sec * 44100), 44100), audio = createAudio(ctx), k = fresh(); let heard = -1, full = false, done = false;
    while (k.i < (frames - 1) * sub) { advance(k); const s = k.run, t = k.i * STEP; for (const e of s.events) if (e.t > heard) audio.event(e, t); heard = s.time; if (ready(s) && !full) audio.event({ type: 'ready' }, t); full = ready(s); if (s.status === 'running') audio.tick(t, soundView(s, countdown(s))); else if (!done) { done = true; audio.stop(t); } }
    const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), n = b.length; let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); const g = 0.89 / Math.max(0.01, peak), out = new DataView(new ArrayBuffer(44 + n * 4)), str = (o, t) => { for (let i = 0; i < t.length; i++) out.setUint8(o + i, t.charCodeAt(i)); };
    str(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, 44100, true); out.setUint32(28, 176400, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 4, true); for (let i = 0; i < n; i++) { out.setInt16(44 + i * 4, L[i] * g * 32767, true); out.setInt16(46 + i * 4, R[i] * g * 32767, true); }
    const u = new Uint8Array(out.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
  }
  fit(); seek(0);
  window.__film = { ready: Promise.resolve(true), fps, frames, marks, seek, state, shot, shots: Object.fromEntries(Object.entries(BEATS).map(([k, b]) => [k, b.sec * fps])), hud(v) { hudOn = !!v; $('hud').hidden = !hudOn; }, size(w, h) { W = w; H = h; world.resize(w, h, 1); fit(); }, wav, get width() { return W; }, get height() { return H; } };
}
