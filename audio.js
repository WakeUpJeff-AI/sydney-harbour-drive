// All sound is made here from oscillators and noise: no audio files. Nothing looks at the clock by itself;
// the caller passes the time in, so the same code plays live and renders a run to a WAV offline.
import { POPS, POP_LOOP } from './fireworks.js';

const BPM = 116, STEP = 60 / BPM / 4, RATE_HZ = 24000;
const hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
// Chords as [bass, ...notes] in MIDI numbers.
const F = [41, 65, 69, 72], G = [43, 62, 67, 71], Em = [40, 64, 67, 71], Am = [45, 64, 69, 72], C = [36, 64, 67, 72], Bb = [46, 65, 70, 74], C7 = [48, 64, 67, 70], Dm = [38, 65, 69, 74];
const SONGS = {
  harbour: { chords: [F, G, Em, Am], kick: [0, 10], snare: [], hat: [2, 6, 10, 14], bass: [0, 6, 8, 14], arp: [0, 3, 6, 8, 11, 14], pad: 0.5, bright: 1800 },
  bridge: { chords: [F, G, Am, C], kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], bass: [0, 3, 6, 8, 11, 14], arp: [0, 2, 3, 6, 8, 10, 11, 14], pad: 0.8, bright: 2800 },
  city: { chords: [Am, F, C, G], kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bass: [0, 2, 4, 6, 8, 10, 12, 14], arp: [0, 3, 4, 7, 8, 11, 12, 15], pad: 0.7, bright: 2200 },
  eve: { chords: [Dm, Bb, F, C7], kick: [0, 8], snare: [], hat: [2, 6, 10, 14], bass: [0, 8], arp: [0, 2, 4, 6, 8, 10, 12, 14], pad: 1, bright: 1500 },
  party: { chords: [F, C, F, Bb, F, C, Bb, F], kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 3, 6, 8, 10, 11, 14], bass: [0, 2, 4, 6, 8, 10, 12, 14], arp: [0, 2, 4, 6, 8, 10, 12, 14], pad: 1.25, bright: 5200 },
};
// "Auld Lang Syne", a traditional tune: [bar, step, length in steps, note]
const AULD = [[0, 0, 6, 65], [0, 6, 2, 65], [0, 8, 4, 65], [0, 12, 4, 69], [1, 0, 6, 67], [1, 6, 2, 65], [1, 8, 4, 67], [1, 12, 4, 69], [2, 0, 6, 65], [2, 6, 2, 65], [2, 8, 4, 69], [2, 12, 4, 72], [3, 0, 12, 74], [3, 12, 4, 74],
  [4, 0, 6, 72], [4, 6, 2, 69], [4, 8, 4, 69], [4, 12, 4, 65], [5, 0, 6, 67], [5, 6, 2, 65], [5, 8, 4, 67], [5, 12, 4, 69], [6, 0, 6, 65], [6, 6, 2, 62], [6, 8, 4, 62], [6, 12, 4, 60], [7, 0, 12, 65], [7, 12, 4, 74]];
const PENTA = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93];

export function sectionOf(run, count) {
  if (run.party !== null && (run.partyEnd === null || run.time - run.partyEnd < 1.5)) return 'party';
  const d = run.distance % 2640; return d < 430 ? 'harbour' : d < 910 ? 'bridge' : d < 1330 ? 'city' : d < 1530 ? 'eve' : 'city';
}

export function createAudio(ctx) {
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
  const bake = (sec, fn) => { const n = Math.floor(sec * RATE_HZ), b = ctx.createBuffer(1, n, RATE_HZ), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = fn(i / RATE_HZ, i, n); return b; };
  const lp = () => { let y = 0; return (x, k) => (y += (x - y) * k); };
  const B = (() => {
    const l1 = lp(), l2 = lp(), l3 = lp(), l4 = lp(), l5 = lp(), l6 = lp(), l7 = lp(); let p1 = 0, p2 = 0, h = 0, crack = 0;
    return {
      kick: bake(0.34, (t) => { p1 += (44 + 118 * Math.exp(-t * 32)) / RATE_HZ; return Math.sin(p1 * 6.283) * Math.exp(-t * 11) * 1.1; }),
      snare: bake(0.22, (t) => (rnd() * 0.7 * Math.exp(-t * 24) + Math.sin(t * 6.283 * 190) * 0.4 * Math.exp(-t * 30))),
      hat: bake(0.07, (t) => { const n = rnd(), o = n - h; h = n; return o * 0.5 * Math.exp(-t * 70); }),
      crash: bake(0.7, (t) => (l1(rnd(), 0.6) * Math.exp(-t * 7) + Math.sin(t * 6.283 * 62) * Math.exp(-t * 12)) * 0.9),
      whoosh: bake(0.42, (t) => l2(rnd(), 0.08 + 0.4 * Math.sin(Math.min(1, t / 0.42) * 3.14)) * Math.sin(Math.min(1, t / 0.42) * 3.14) ** 1.5 * 1.5),
      riser: bake(4, (t) => l3(rnd(), 0.03 + 0.5 * (t / 4) ** 2) * (t / 4) ** 2 * 0.9),
      boom: bake(1.7, (t) => { p2 += (34 + 60 * Math.exp(-t * 9)) / RATE_HZ; return (l4(rnd(), 0.05 + 0.3 * Math.exp(-t * 14)) * 2.2 * Math.exp(-t * 3.6) + Math.sin(p2 * 6.283) * Math.exp(-t * 4.5)) * 0.8; }),
      crackle: bake(1.5, (t) => { if (rnd() > 0.992 - 0.004 * Math.sin(t * 2)) crack = 1; crack *= 0.86; return l5(rnd(), 0.7) * crack * Math.exp(-t * 1.2) * 1.4; }),
      cheer: bake(4, (t) => { const env = Math.min(1, t * 4) * Math.exp(-t * 0.55), n = l6(rnd(), 0.22); return (n - l7(n, 0.05)) * env * (0.75 + 0.25 * Math.sin(t * 37) * Math.sin(t * 23)) * 1.7; }),
      wind: bake(2, (t, i, n) => { const x = rnd(); return l1(x, 0.12) * Math.min(1, i / 2000, (n - i) / 2000); }),
      squawk: bake(0.34, (t) => { const f = 300 * (1 + 0.5 * Math.sin(Math.min(1, t / 0.3) * 2.4)) * (1 - 0.35 * t / 0.34), ph = (t * f) % 1, saw = ph * 2 - 1, buzz = Math.sin(t * 6.283 * 47) > 0 ? 1 : 0.45; return (saw * 0.6 + rnd() * 0.22) * buzz * Math.sin(Math.min(1, t / 0.34) * 3.14) ** 0.6 * (0.6 + 0.4 * Math.sin(t * 6.283 * 1250)); }),
    };
  })();
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18; const master = gain(0.9, ctx.destination); comp.connect(master);
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 15000; const music = gain(0.62); music.connect(tone); tone.connect(comp); const duck = gain(1, music), sfx = gain(0.85, comp);
  // A small echo instead of a costly reverb.
  const echo = ctx.createDelay(1), back = gain(0.34, echo), send = gain(0.3, echo), wet = ctx.createBiquadFilter(); wet.type = 'lowpass'; wet.frequency.value = 2600; echo.delayTime.value = STEP * 3; echo.connect(wet); wet.connect(back); wet.connect(music);

  const shot = (buf, t, v = 1, rate = 1, pan = 0, to = sfx, cut = 0) => { const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; let out = gain(v, pan && ctx.createStereoPanner ? (() => { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(to); return p; })() : to); if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.connect(out); out = f; } s.connect(out); s.start(t); };
  const note = (f, t, len, type, v, to, { cut = 0, att = 0.005, detune = 0, slide = 0, wetness = 0 } = {}) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + len); o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.setTargetAtTime(0.0001, t + Math.max(att, len * 0.55), len * 0.22);
    if (cut) { const q = ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(cut, t); q.frequency.setTargetAtTime(cut * 0.4, t + 0.02, len * 0.5); o.connect(q); q.connect(g); } else o.connect(g);
    g.connect(to); if (wetness) { const w = gain(wetness, send); g.connect(w); } o.start(t); o.stop(t + len * 1.9 + 0.05);
  };

  // Engine and wind run all the time and follow the speed.
  let eng = null; const startEngine = (t) => {
    const out = gain(0, comp), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; f.connect(out); const a = ctx.createOscillator(), b = ctx.createOscillator(); a.type = 'sawtooth'; b.type = 'triangle'; a.connect(f); b.connect(f); a.start(t); b.start(t);
    const w = ctx.createBufferSource(); w.buffer = B.wind; w.loop = true; const wf = ctx.createBiquadFilter(), wg = gain(0, comp); wf.type = 'bandpass'; wf.Q.value = 0.6; w.connect(wf); wf.connect(wg); w.start(t); eng = { out, f, a, b, wf, wg };
  };
  const stopEngine = (t) => { if (!eng) return; const e = eng; eng = null; e.out.gain.setTargetAtTime(0, t, 0.12); e.wg.gain.setTargetAtTime(0, t, 0.2); e.a.stop(t + 1.2); e.b.stop(t + 1.2); };

  let step = 0, next = 0, song = null, prevShow = -1, lastCount = null, ticks = 0, streak = 0, coinAt = -9, playing = false;
  function playStep(t, s, name, heat) {
    const S = SONGS[name], bar = Math.floor(s / 16), i = s % 16, ch = S.chords[bar % S.chords.length], party = name === 'party', full = heat > 0.25 || party;
    if (S.kick.includes(i) && (name !== 'harbour' || heat > 0.02)) { shot(B.kick, t, 0.85, 1, 0, music); duck.gain.setTargetAtTime(0.5, t, 0.008); duck.gain.setTargetAtTime(1, t + 0.07, 0.07); }
    if (S.snare.includes(i)) shot(B.snare, t, party ? 0.55 : 0.4, 1, 0, music); if (S.hat.includes(i) || (heat > 0.6 && i % 2)) shot(B.hat, t, i % 4 === 2 ? 0.3 : 0.16, 1, 0.2, music);
    if (i === 0) { for (const m of ch.slice(1)) for (const d of [-7, 7]) note(hz(m), t, STEP * 16, party ? 'sawtooth' : 'triangle', (party ? 0.032 : 0.05) * S.pad, duck, { cut: S.bright, att: party ? 0.03 : 0.25, detune: d }); }
    if (S.bass.includes(i)) note(hz(ch[0] + (i % 8 === 6 ? 12 : 0)), t, STEP * 1.7, 'sawtooth', 0.17, duck, { cut: 420 + heat * 500 });
    if (S.arp.includes(i)) { const tones = [...ch.slice(1), ch[1] + 12], k = [0, 1, 2, 3, 2, 1, 3, 2][(s >> 1) % 8]; note(hz(tones[k] + (full ? 12 : 0)), t, STEP * 1.5, party ? 'square' : 'triangle', party ? 0.03 : 0.085, music, { cut: S.bright * 1.6, wetness: 0.5 }); }
    if (party) for (const [b, st, len, m] of AULD) if (b === bar % 8 && st === i) { note(hz(m + 12), t, STEP * len * 0.92, 'square', 0.062, music, { cut: 4200, att: 0.012, wetness: 0.4 }); note(hz(m), t, STEP * len * 0.92, 'sawtooth', 0.05, music, { cut: 3000, att: 0.02, detune: 6 }); note(hz(m + 24), t, STEP * 2.2, 'sine', 0.05, music, { wetness: 0.6 }); }
  }
  // view: { section, heat 0..1, speed, boostK, count, show }  show: seconds since midnight, or null
  function tick(t, v) {
    if (!playing) { playing = true; startEngine(t); next = t + 0.03; step = 0; song = null; prevShow = -1; lastCount = null; music.gain.cancelScheduledValues(t); music.gain.setTargetAtTime(0.62, t, 0.05); tone.frequency.cancelScheduledValues(t); tone.frequency.setTargetAtTime(15000, t, 0.05); }
    if (v.section !== song) { const bar = step % 16; if (v.section === 'party') { step = 0; next = t + 0.02; song = v.section; } else if (song === null || bar === 0) song = v.section; }
    if (next < t - 0.3) next = t; while (next < t + 0.16) { if (v.section !== song && step % 16 === 0) song = v.section; playStep(Math.max(t, next), step, song, v.heat); step++; next += STEP; }
    if (ticks++ % 4 === 0 && eng) { const r = 38 + v.speed * 1.05; eng.a.frequency.setTargetAtTime(r, t, 0.06); eng.b.frequency.setTargetAtTime(r * 1.5, t, 0.06); eng.f.frequency.setTargetAtTime(240 + v.speed * 9 + v.boostK * 900, t, 0.08); eng.out.gain.setTargetAtTime(0.05 + v.boostK * 0.05, t, 0.08); eng.wf.frequency.setTargetAtTime(300 + v.speed * 14, t, 0.1); eng.wg.gain.setTargetAtTime(clamp((v.speed - 22) / 60) * 0.34 + v.boostK * 0.2, t, 0.1); }
    if (v.count && v.count !== lastCount) { if (lastCount === null) shot(B.riser, t, 0.5, 0.42); note(hz(v.count <= 3 ? 84 : 77), t, 0.24, 'triangle', 0.2, sfx, { wetness: 0.5 }); } lastCount = v.count;
    if (v.show !== null && v.show !== undefined) { const end = v.showEnd ?? 1e9; for (const [at, loud, type] of POPS) { const a = at + Math.floor(Math.max(0, v.show) / POP_LOOP) * POP_LOOP; if (a > prevShow && a <= v.show && a < end) { const pan = Math.sin(at * 7.7) * 0.7; shot(B.boom, t + 0.12, 0.34 * loud, 0.8 + 0.5 * Math.abs(Math.sin(at * 3.1)), pan, sfx, 1500); if (type === 5 || type === 1) shot(B.crackle, t + 0.45, 0.3 * loud, 1, pan); } } prevShow = v.show; } else prevShow = -1;
  }
  function event(e, t) {
    const pan = e.lane === undefined ? 0 : (e.lane - 1) * 0.5;
    if (e.type === 'coin') { streak = t - coinAt < 0.6 ? streak + 1 : 0; coinAt = t; const m = PENTA[Math.min(9, 2 + (streak % 6))]; note(hz(m + 12), t, 0.12, 'triangle', 0.1, sfx); note(hz(m + 19), t + 0.045, 0.16, 'sine', 0.07, sfx); }
    else if (e.type === 'near') { shot(B.whoosh, t, e.tight ? 0.8 : 0.55, 1.25, pan * 1.6); const k = Math.min(9, e.combo); note(hz(PENTA[k]), t + 0.02, 0.2, 'square', 0.06, sfx, { cut: 3000, wetness: 0.5 }); if (e.tight) note(hz(PENTA[k] + 7), t + 0.08, 0.24, 'square', 0.05, sfx, { cut: 3000, wetness: 0.5 }); }
    else if (e.type === 'smash') { shot(B.crash, t, 0.75, 1.15, pan); note(hz(PENTA[Math.min(9, e.combo)]), t + 0.03, 0.2, 'square', 0.05, sfx, { cut: 3600 }); }
    else if (e.type === 'hit') { shot(B.crash, t, 1.1, 0.72, pan); shot(B.boom, t, 0.6, 1.5); tone.frequency.setValueAtTime(420, t); tone.frequency.setTargetAtTime(15000, t + 0.5, 0.5); }
    else if (e.type === 'boost') { shot(B.whoosh, t, 1, 0.6); shot(B.boom, t, 0.5, 1.3); note(110, t, 0.8, 'sawtooth', 0.1, sfx, { cut: 2400, slide: 4 }); }
    else if (e.type === 'squawk') { shot(B.squawk, t, 0.32, 0.95 + 0.15 * Math.sin(t * 9), pan); shot(B.squawk, t + 0.24, 0.24, 1.1, pan); }
    else if (e.type === 'rider') { for (let i = 0; i < 3; i++) shot(B.squawk, t + 0.5 + i * 0.17, 0.34, 1.2 + i * 0.12); }
    else if (e.type === 'riderOff') shot(B.squawk, t, 0.3, 0.8);
    else if (e.type === 'sight') [0, 4, 7, 12].forEach((k, i) => note(hz(77 + k), t + i * 0.07, 0.5, 'sine', 0.07, sfx, { wetness: 0.6 }));
    else if (e.type === 'midnight') { shot(B.boom, t, 1.1, 0.7); shot(B.cheer, t, 0.7); shot(B.cheer, t + 1.6, 0.4, 1.12, 0.4); shot(B.crackle, t + 0.4, 0.5); }
    else if (e.type === 'move') note(hz(64 + e.lane * 3), t, 0.06, 'sine', 0.05, sfx);
    else if (e.type === 'ready') [0, 7, 12].forEach((k, i) => note(hz(72 + k), t + i * 0.06, 0.16, 'triangle', 0.09, sfx));
    else if (e.type === 'buy') [0, 5, 9, 12].forEach((k, i) => note(hz(69 + k), t + i * 0.06, 0.18, 'triangle', 0.1, sfx));
    else if (e.type === 'record') [0, 4, 7, 12, 16].forEach((k, i) => note(hz(65 + k), t + i * 0.1, 0.4, 'square', 0.06, sfx, { cut: 3200, wetness: 0.5 }));
  }
  function stop(t) { if (!playing) return; playing = false; stopEngine(t); tone.frequency.cancelScheduledValues(t); tone.frequency.setTargetAtTime(260, t, 0.25); music.gain.setTargetAtTime(0, t + 0.5, 0.35); }
  return { tick, event, stop, master, ctx };
}

// What the sound needs to know about a run.
export const soundView = (run, count) => ({ section: sectionOf(run), heat: clamp(run.distance / 3000 + run.combo * 0.04 + run.boostK * 0.2), speed: run.speed, boostK: run.boostK, count, show: run.party === null ? null : run.time - run.party, showEnd: run.partyEnd === null ? null : run.partyEnd - run.party });
