// Ties the rules, the picture, the sound and the page together.
import { cleanSave, price, purchase, pickPaint, PAINTS, GOALS, UPGRADES, createRun, move, boost, step, settle, countdown, ready } from './model.js';
import { createWorld, viewOf, posterCam } from './world.js';
import { createAudio, soundView } from './audio.js';
import { createHud, coach } from './hud.js';
import { createGovernor, firstTier } from './quality.js';
import { drawCard, summary, shareText } from './card.js';
import { platform } from './platform.js';

const $ = (id) => document.getElementById(id), all = (q) => Array.from(document.querySelectorAll(q));
const size = () => ({ w: Math.max(1, window.innerWidth), h: Math.max(1, window.innerHeight) });
const phone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let canvas = $('game'), world = null, save = cleanSave(), kept = true, audio = null, run = null, screen_ = 'loading', hud = null, gov = null;
let raf = 0, last = 0, idle = 0, after = 0, stall = 0, ramp = 1, wasReady = false, heard = -1, best = null, shown = null, rebuilt = 0;

/* ---------- saving ---------- */
let saving = Promise.resolve();
function persist() { if (!kept) return; const copy = JSON.parse(JSON.stringify(save)); saving = saving.then(() => platform.save(copy)).then((ok) => { if (!ok && screen_ === 'end') toast('这次的成绩没能存下来，先保存成绩卡吧。'); }).catch(() => {}); }

/* ---------- sound: made after the first tap, as browsers require ---------- */
function wakeAudio() {
  try { if (!audio) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; audio = createAudio(new A({ latencyHint: 'interactive' })); audio.master.gain.value = save.muted ? 0 : 0.9; } if (audio.ctx.state !== 'running' && !save.muted) audio.ctx.resume().catch(() => {}); } catch (e) { audio = null; }
}
const say = (type, o = {}) => { if (audio && !save.muted) audio.event({ type, ...o }, audio.ctx.currentTime); };
const buzz = (kind) => { if (platform.canVibrate && !save.nobuzz) platform.vibrate(kind); };
function setMuted(m) {
  save.muted = m; if (!m) wakeAudio(); if (audio) { const t = audio.ctx.currentTime; audio.master.gain.cancelScheduledValues(t); audio.master.gain.setTargetAtTime(m ? 0 : 0.9, t, 0.03); if (m) setTimeout(() => { if (save.muted && audio) audio.ctx.suspend().catch(() => {}); }, 200); }
  toggles(); persist();
}
function toggles() {
  for (const b of all('.sound')) { b.textContent = '声音：' + (save.muted ? '关' : '开'); b.setAttribute('aria-pressed', String(!save.muted)); }
  for (const b of all('.buzz')) { b.hidden = !platform.canVibrate; b.textContent = '震动：' + (save.nobuzz ? '关' : '开'); b.setAttribute('aria-pressed', String(!save.nobuzz)); }
}

/* ---------- screens ---------- */
function show(name) {
  screen_ = name; $('menu').hidden = name !== 'menu'; $('paused').hidden = name !== 'paused'; $('end').hidden = name !== 'end'; $('hud').hidden = !(name === 'run' || name === 'crash' || name === 'paused'); $('pause').hidden = name !== 'run';
  platform.awake(name === 'run');
}
const NAMES = { shield: '护盾', magnet: '磁铁' };
function garage() {
  $('garage').hidden = !save.runs; $('bank').textContent = save.bank; $('best').textContent = save.best; const g = GOALS[save.goal];
  $('goal').innerHTML = ''; const em = document.createElement('em'), b = document.createElement('b'); em.textContent = g ? `任务 ${save.goal + 1}/${GOALS.length}` : '任务'; b.textContent = g ? ` +${g.prize}` : ''; $('goal').append(em, g ? g.text : '全部做完了，去刷新纪录吧', b);
  for (const k of UPGRADES) { const q = $(k + '-buy'), full = save[k] >= 3; q.textContent = full ? `${NAMES[k]} 满级` : `${NAMES[k]} ${save[k]}/3 · ${price(save[k])} 金币`; q.disabled = full || save.bank < price(save[k]); q.title = k === 'shield' ? '每级多挡一次撞' : '每级吸得更远'; }
  all('#paints button').forEach((q, i) => { const own = !!(save.paints & (1 << i)); q.classList.toggle('on', save.paint === i); q.querySelector('span').textContent = own ? '' : PAINTS[i].cost; q.style.opacity = own || save.bank >= PAINTS[i].cost ? 1 : 0.55; q.setAttribute('aria-label', PAINTS[i].name + (own ? '' : `，${PAINTS[i].cost} 金币`)); q.setAttribute('aria-pressed', String(save.paint === i)); });
}
function toast(m) { $('toast').textContent = m || ''; }
function notice(h, p, button, act) { $('notice').hidden = !h; if (!h) return; $('notice-h').textContent = h; $('notice-p').textContent = p; const b = $('notice-b'); b.hidden = !button; b.textContent = button || ''; b.onclick = act || null; }

/* ---------- a run ---------- */
function start() {
  if (!world || screen_ === 'run' || screen_ === 'loading') return; wakeAudio(); run = createRun(save); after = 0; stall = 0; ramp = 1; heard = -1; best = null; wasReady = false; hud.reset(); gov.rest(); show('run'); $('announce').textContent = '出发'; kick();
}
function pause() { if (screen_ !== 'run') return; show('paused'); if (audio) { const a = audio; a.ctx.suspend().catch(() => {}); } draw(); stopLoop(); }
function resume() { if (screen_ !== 'paused') return; wakeAudio(); ramp = 0.2; gov.rest(); show('run'); kick(); }
function quit() { if (screen_ !== 'paused') return; run.status = 'over'; run.cause = null; wakeAudio(); finish(); }
const steer = (d) => { if (screen_ === 'run' && move(run, d)) { say('move', { lane: run.lane }); buzz('light'); } };
const dash = () => { if (screen_ === 'run') boost(run); };

// Keep the state of the prettiest moment; the card is painted from it afterwards.
function remember() {
  const d = run.distance % 2640, show_ = run.party === null ? -1 : run.time - run.party; let v = d > 40 && d < 150 ? 1 : d > 520 && d < 760 ? 2 : d > 990 && d < 1230 ? 2.5 : d > 1370 && d < 1500 ? 3 : 0;
  if (show_ > 1.5 && show_ < 2.4) v = 5; else if (show_ > 4 && run.partyEnd === null) v = 4; if (!v) return; if (run.riderT > 1 && run.riderT < 8) v += 0.6; if (run.boostT > 0.5) v += 0.2; if (best && best.v >= v) return;
  const s = viewOf(run, 0.75, { calm: true }); s.objects = s.objects.map((o) => ({ ...o })); s.events = []; best = { v, s };
}
function react() { // sounds and buzzes for what just happened
  for (const e of run.events) { if (e.t <= heard) continue; say(e.type, e); if (e.type === 'near') buzz(e.tight ? 'medium' : 'light'); else if (e.type === 'smash') { buzz('medium'); stall = Math.max(stall, 0.05); } else if (e.type === 'hit') { buzz('heavy'); stall = 0.11; } else if (e.type === 'boost' || e.type === 'midnight') buzz('medium'); if (e.type === 'sight') $('announce').textContent = e.name; }
  heard = run.time; const r = ready(run); if (r && !wasReady) say('ready'); wasReady = r;
}
function finish() {
  const s = summary(run); settle(save, run); persist(); if (audio) audio.stop(audio.ctx.currentTime); garage();
  // Painting the card takes a moment, so it happens once the car has come to rest.
  const snap = best ? best.s : viewOf(run, 0.75, { calm: true }), low = world.size().tier < 2, pic = world.capture({ ...snap, objects: snap.objects.filter((o) => o.z < -3), paint: PAINTS[save.paint].color, speedBlur: 0.02, slow: 0, boostK: 0, invincible: 0, cam: posterCam(snap) }, low ? 720 : 1080, low ? 960 : 1440);
  const card = drawCard(document.createElement('canvas'), pic, s, { footer: platform.footer, record: run.record }); shown = { card, text: shareText(s) };
  const img = $('card-img'); img.src = card.toDataURL('image/jpeg', 0.88); img.alt = `成绩卡：${s.metres} 米，${s.title}。${s.line}`;
  const p = $('reward'); p.innerHTML = ''; const bit = (t, b) => { const q = document.createElement('b'); q.textContent = b; p.append(t, q); }; bit('金币 ', '+' + run.coins); if (run.goalDone) bit(`　任务完成「${run.goalDone.text}」 `, '+' + run.goalDone.prize); else if (GOALS[save.goal]) { const g = GOALS[save.goal]; bit('　下一个任务：', `${g.text}${g.need > 1 ? ` ${Math.min(g.need, g.of(run))}/${g.need}` : ''}`); }
  toast(kept ? '' : '这里存不了进度，成绩只在这次有效。'); show('end'); $('announce').textContent = `这一趟 ${s.metres} 米，${s.title}`; if (run.record) { if (audio && !save.muted) audio.event({ type: 'record' }, audio.ctx.currentTime + 0.5); } if (!phone()) $('again').focus({ preventScroll: true }); draw(); stopLoop();
}

/* ---------- the loop: runs only while something on screen is moving ---------- */
function draw() {
  const { w, h } = size(), paint = PAINTS[save.paint].color;
  if (run && screen_ !== 'menu') { const v = viewOf(run, w / h, { after, calm: calm.matches }); v.paint = paint; world.render(v); if (screen_ !== 'end') hud.draw(run, screen_ === 'run' ? coach(run, save.runs > 0) : ''); return; }
  const a = idle * 0.14 + 0.35, tall = h > w, d = 30 + idle * 8; // the start screen: a slow walk around the car by the water
  const v = { dist: d, time: idle, tod: 0.2 + Math.min(0.1, idle * 0.002), bend: [0.0002, 0.0005], laneX: 0, objects: [], events: [], cam: { pos: [Math.sin(a) * 7.2, 1.6 + Math.sin(idle * 0.2) * 0.4, Math.cos(a) * 7.8], look: tall ? [0, -0.5, 0] : [-Math.cos(a) * 1.9, 0.6, Math.sin(a) * 1.9], fov: tall ? 62 : 44 }, paint }; world.render(v);
}
function frame(now) {
  raf = requestAnimationFrame(frame); const ms = now - last; last = now; if (ms <= 0) return; let dt = Math.min(0.05, ms / 1000);
  if (screen_ === 'run') {
    gov.feed(ms); if (stall > 0) { stall -= dt; dt *= 0.12; } if (ramp < 1) { ramp = Math.min(1, ramp + dt * 1.1); dt *= ramp; }
    step(run, dt); react(); remember(); if (audio && !save.muted && audio.ctx.state === 'running') audio.tick(audio.ctx.currentTime, soundView(run, countdown(run)));
    if (run.status === 'over') { after = 0; show('crash'); if (audio) audio.stop(audio.ctx.currentTime); }
  } else if (screen_ === 'crash') { after += dt * (after < 0.5 ? 0.5 : 1); if (after > 1.35) { finish(); return; } }
  else if (screen_ === 'menu') idle += dt;
  draw();
}
function kick() { last = performance.now(); if (!raf) raf = requestAnimationFrame(frame); }
function stopLoop() { cancelAnimationFrame(raf); raf = 0; }

/* ---------- input ---------- */
function controls() {
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase(), b = document.activeElement && document.activeElement.tagName === 'BUTTON';
    if (k === 'arrowleft' || k === 'a' || k === 'arrowright' || k === 'd') { if (screen_ === 'run') e.preventDefault(); if (!e.repeat) steer(k === 'arrowleft' || k === 'a' ? -1 : 1); }
    else if (k === 'enter') { if (!b && !e.repeat && screen_ !== 'run') { if (screen_ === 'paused') resume(); else if (screen_ !== 'crash') start(); } }
    else if (k === ' ' || k === 'arrowup' || k === 'w') { if (screen_ === 'run') { e.preventDefault(); dash(); } else if (k === ' ' && !b && !e.repeat) { e.preventDefault(); if (screen_ === 'paused') resume(); else start(); } }
    else if (k === 'p' || k === 'escape') { if (screen_ === 'run') pause(); else resume(); } else if (k === 'm') setMuted(!save.muted);
  });
  // A tap steers by side; a swipe steers by direction, and up means boost. A tap counts after 70 ms so a swipe can still become one.
  let tap = null; const fire = () => { if (!tap || tap.done) return; tap.done = true; clearTimeout(tap.timer); steer(tap.x < size().w / 2 ? -1 : 1); };
  const pad = document.body; pad.addEventListener('pointerdown', (e) => { if (screen_ !== 'run' || (e.target.closest && e.target.closest('button'))) return; if (tap && !tap.done) fire(); tap = { x: e.clientX, y: e.clientY, id: e.pointerId, done: false }; tap.timer = setTimeout(fire, 70); });
  pad.addEventListener('pointermove', (e) => { if (!tap || tap.done || e.pointerId !== tap.id) return; const dx = e.clientX - tap.x, dy = e.clientY - tap.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return; tap.done = true; clearTimeout(tap.timer); if (Math.abs(dx) >= Math.abs(dy)) steer(dx); else if (dy < 0) dash(); });
  pad.addEventListener('pointerup', fire); pad.addEventListener('pointercancel', () => { if (tap) { clearTimeout(tap.timer); tap.done = true; } });
  const on = (id, f) => $(id).addEventListener('click', f); on('start', start); on('again', start); on('resume', resume); on('quit', quit); on('pause', pause); $('boost').addEventListener('pointerdown', (e) => { e.preventDefault(); dash(); }); on('boost', dash); on('home', () => { run = null; garage(); show('menu'); idle = 0; kick(); });
  for (const b of all('.sound')) b.addEventListener('click', () => setMuted(!save.muted)); for (const b of all('.buzz')) b.addEventListener('click', () => { save.nobuzz = !save.nobuzz; toggles(); buzz('medium'); persist(); });
  for (const k of UPGRADES) on(k + '-buy', () => { if (purchase(save, k)) { wakeAudio(); say('buy'); persist(); garage(); } });
  PAINTS.forEach((p, i) => { const b = document.createElement('button'), c = document.createElement('i'); c.style.background = p.color; b.append(c, document.createElement('span')); b.addEventListener('click', () => { if (pickPaint(save, i)) { wakeAudio(); say('buy'); persist(); garage(); } }); $('paints').append(b); });
  for (const [label, act] of platform.actions()) { const b = document.createElement('button'); b.textContent = label; let busy = false; b.addEventListener('click', async () => { if (busy || !shown) return; busy = true; b.disabled = true; try { toast(await act(shown.card, shown.text)); } catch (e) { toast('没成功，先截个图吧。'); } busy = false; b.disabled = false; }); $('actions').append(b); }
  addEventListener('blur', pause); addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (screen_ === 'run') pause(); else { stopLoop(); if (audio) audio.ctx.suspend().catch(() => {}); } } else if (screen_ === 'menu' || screen_ === 'crash') kick(); });
  let wait = 0; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (!world) return; const { w, h } = size(); world.resize(w, h, devicePixelRatio || 1); gov.rest(); if (!raf) draw(); place(); }, 60); });
}
async function place() { const b = await platform.layout(); if (b) { document.documentElement.style.setProperty('--top', b.top + 'px'); document.documentElement.style.setProperty('--bottom', b.bottom + 'px'); } }

/* ---------- starting up, and picking the picture up again if the system takes it away ---------- */
const supported = () => { try { const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) return false; const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return true; } catch (e) { return false; } };
const later = () => new Promise((ok) => setTimeout(ok, 0)), painted = () => new Promise((ok) => { let done = false; const f = () => { if (!done) { done = true; ok(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 250); });
function build(tier) {
  const { w, h } = size(), made = createWorld(canvas, { width: w, height: h, dpr: devicePixelRatio || 1, tier }); let timer = 0;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stopLoop(); const back = screen_; if (back === 'run') show('paused'); notice('画面断了一下', '正在接回来，这一趟的进度还在。'); timer = setTimeout(() => rebuild(), 3500); });
  canvas.addEventListener('webglcontextrestored', () => { clearTimeout(timer); world.restored(); notice(''); draw(); if (screen_ === 'menu' || screen_ === 'crash') kick(); });
  return made;
}
function rebuild() { // the browser did not give the context back: start a fresh canvas, at most twice
  if (rebuilt++ >= 2) return notice('画面没能接回来', `金币和纪录都存好了。重新打开就能继续玩。`, '重新载入', () => location.reload());
  try { const c = canvas.cloneNode(false); canvas.replaceWith(c); canvas = c; world = build(Math.max(0, gov.tier - 1)); notice(''); draw(); if (screen_ === 'menu' || screen_ === 'crash') kick(); } catch (e) { rebuild(); }
}
async function boot() {
  hud = createHud($('hud')); const film = platform.film && platform.film(); if (film) { (await film).start({ canvas, hud, $ }); return; }
  toggles(); controls(); place(); await painted(); const btn = $('start');
  const load = platform.load().catch(() => ({ ok: false, data: null })), got = await Promise.race([load, new Promise((ok) => setTimeout(() => ok(null), 1500))]);
  const take = (r) => { kept = r.ok; const extra = save.bank; save = cleanSave(r.data); save.bank += extra; }; if (got) take(got); else { kept = false; load.then((r) => { take(r); garage(); toggles(); }); }
  garage(); toggles();
  if (!supported()) { btn.textContent = '这里开不了车'; notice('浏览器画不出 3D', '游戏需要 WebGL 2。换成最新的 Safari、Chrome 或 Edge 打开就行；如果已经是新版，看看有没有关掉硬件加速。'); return; }
  try {
    const tier = firstTier({ phone: phone(), memory: navigator.deviceMemory || 8, saved: save.tier }); btn.textContent = '正在架桥…'; await later(); world = build(tier); gov = createGovernor(tier, (t) => { world.setTier(t); save.tier = t; persist(); }, { top: tier });
    // Draw each part of the city once behind the poster, so nothing stutters the first time you drive into it.
    btn.textContent = '正在点灯…'; const ghost = createRun({}, () => 0.5); for (const d of [60, 600, 1050, 1620, 1900]) { ghost.distance = d; ghost.party = d > 1530 ? -2.6 : null; ghost.boostK = d === 600 ? 1 : 0; ghost.riderT = d === 60 ? 5 : 0; const v = viewOf(ghost, size().w / size().h); v.objects = ['barrier', 'cones', 'ibis', 'taxi', 'ute', 'bus', 'coin'].map((look, i) => ({ id: i, kind: look === 'coin' ? 'coin' : 'block', look, lane: i % 3, x: (i % 3) - 1, at: d + 20, z: -20 - i * 8, rate: i > 2 ? 0.5 : 1, len: 5 })); world.render(v); await later(); }
  } catch (e) { console.error(e); btn.textContent = '没能启动'; notice('没能启动', '画面初始化失败了，再试一次。', '重试', () => location.reload()); return; }
  show('menu'); draw(); document.body.classList.add('ready'); btn.disabled = false; btn.textContent = '出发'; kick(); setTimeout(() => { $('poster').style.display = 'none'; }, 900);
}
window.__game = { get run() { return run; }, get screen() { return screen_; }, get save() { return save; }, get world() { return world; }, get gov() { return gov; }, steer, dash, start, pause, resume };
boot();
