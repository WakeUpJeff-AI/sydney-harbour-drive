import { cleanSave, price, purchase, createRun, move, step, settle } from './model.js';
import { createWorld, todAt, chaseCam, LOOP, ZONES } from './world.js';
const $ = (id) => document.getElementById(id), KEY = 'sydney-harbour-drive-v1';
let save; try { save = cleanSave(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { save = cleanSave(); }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode: progress lasts for this visit */ } };
const canvas = $('game'), ratio = () => Math.min(devicePixelRatio || 1, innerWidth * innerHeight > 900000 ? 1.25 : 1.75);
const world = createWorld(canvas, { width: innerWidth, height: innerHeight, pixelRatio: ratio() });
addEventListener('resize', () => world.resize(innerWidth, innerHeight, ratio()));
let run = null, idle = 0, last = performance.now(), muted = false, ac = null, shownCoins = -1, place = '', hitAt = -9;
function tone(f, d = 0.14, type = 'triangle', v = 0.07) { if (muted) return; try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.connect(g); g.connect(ac.destination); o.frequency.value = f; g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d); o.start(); o.stop(ac.currentTime + d); } catch { muted = true; } }
const NAMES = { shield: '护盾', magnet: '磁铁' };
function garage() { $('bank').textContent = save.bank; $('best').textContent = save.best; for (const k of ['shield', 'magnet']) { const b = $(k + '-buy'); b.textContent = save[k] >= 3 ? `${NAMES[k]} 已满级` : `${NAMES[k]} ${save[k]}/3 · ${price(save[k])} 金币`; b.disabled = save[k] >= 3 || save.bank < price(save[k]); } }
for (const k of ['shield', 'magnet']) $(k + '-buy').onclick = () => { if (purchase(save, k)) { persist(); garage(); tone(660); } };
function menu(title, msg, btn) { $('title').textContent = title; $('message').textContent = msg; $('start').textContent = btn; $('menu').hidden = false; $('hud').hidden = $('pause').hidden = true; garage(); }
function start() { if (run?.status === 'paused') run.status = 'running'; else { run = createRun(save); tone(400); } $('menu').hidden = true; $('hud').hidden = $('pause').hidden = false; last = performance.now(); $('announce').textContent = '出发'; }
function pause() { if (run?.status === 'running') { run.status = 'paused'; menu('歇一会儿', '车停好了，随时继续。', '继续'); } else if (run?.status === 'paused') start(); }
const steer = (d) => { if (run?.status === 'running') { const l = run.lane; move(run, d); if (l !== run.lane) tone(260 + run.lane * 40, 0.07, 'sine', 0.04); } };
$('start').onclick = start; $('pause').onclick = pause; $('sound').onclick = () => { muted = !muted; $('sound').textContent = '声音：' + (muted ? '关' : '开'); $('sound').setAttribute('aria-pressed', String(!muted)); };
addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (['arrowleft', 'a', 'arrowright', 'd'].includes(k)) { e.preventDefault(); if (!e.repeat) steer(['arrowleft', 'a'].includes(k) ? -1 : 1); } else if (k === 'p' || k === 'escape') pause(); });
let tx = null; canvas.addEventListener('pointerdown', (e) => { tx = e.clientX; }); canvas.addEventListener('pointerup', (e) => { if (tx === null) return; const dx = e.clientX - tx; steer(Math.abs(dx) > 24 ? Math.sign(dx) : e.clientX < innerWidth / 2 ? -1 : 1); tx = null; });
addEventListener('blur', () => { if (run?.status === 'running') pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && run?.status === 'running') pause(); });
const CN = { HARBOUR: '环形码头', BRIDGE: '海港大桥', CITY: '市区' };
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const tall = innerHeight > innerWidth;
  if (run?.status === 'running') {
    const c = run.coins, sh = run.shields, inv = run.invincible; step(run, dt);
    if (run.coins > c) tone(880 + (run.coins % 5) * 110); if (run.shields < sh) { tone(150, 0.3, 'sawtooth', 0.05); hitAt = run.time; }
    $('distance').textContent = Math.floor(run.distance); if (run.coins !== shownCoins) $('coins').textContent = shownCoins = run.coins; $('shields').hidden = !run.shields; $('shields').textContent = '护盾 × ' + run.shields;
    const d = run.distance % LOOP, z = ZONES.findLast((q) => d >= q.from).name; if (z !== place) { place = z; $('place').textContent = CN[z]; $('place').classList.add('on'); setTimeout(() => $('place').classList.remove('on'), 2600); }
    if (run.status === 'over') { hitAt = run.time; tone(120, 0.5, 'sawtooth', 0.07); settle(save, run); persist(); menu(`${Math.floor(run.distance)} 米`, `捡到 ${run.coins} 枚金币。你的最远纪录是 ${save.best} 米。`, '再来一次'); $('announce').textContent = '这一趟结束'; }
  } else if (!run) idle += dt;
  if (run) { const k = Math.max(0, 1 - (run.time - hitAt) * 3) * (run.status === 'over' ? 0 : 1); world.render({ dist: run.distance, time: run.time, tod: todAt(run.distance), laneX: run.laneX, tilt: run.tilt, objects: run.objects, events: run.events, shields: run.shields, invincible: run.invincible, speedBlur: 0.05 + Math.min(0.07, run.time * 0.001), cam: chaseCam(run.laneX, innerWidth / innerHeight, run.tilt, Math.sin(run.time * 60) * 0.14 * k) }); } else { const a = idle * 0.16 + 0.5; world.render({ dist: 150 + idle * 9, time: idle, tod: 0.24 + idle * 0.003, laneX: 0, cam: { pos: [Math.sin(a) * 7.5, 1.5 + Math.sin(idle * 0.2) * 0.5, Math.cos(a) * 7.5], look: [0, 1.5, 0], fov: tall ? 58 : 42 } }); }
  requestAnimationFrame(frame);
}
garage(); requestAnimationFrame(frame); window.__game = { get run() { return run; }, steer };
