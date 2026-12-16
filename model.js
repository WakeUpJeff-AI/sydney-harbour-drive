// Game rules. No drawing in here: the same rules drive the game, the tests, the bot and the film.
// Everything is in metres along the road. An object meets the car when run.distance reaches object.at.
export function seeded(seed = 1) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

/* ---------- the route ---------- */
// One lap is harbour, bridge, city. Two laps make a cycle: a day lap, then New Year's Eve.
export const LOOP = 1320, CYCLE = LOOP * 2, VIEW = 155;
export const MIDNIGHT = 1530, PARTY_END = 2320;
export const SIGHTS = [
  { at: 190, name: '悉尼歌剧院' }, { at: 455, name: '海港大桥' }, { at: 935, name: '霓虹市区' }, { at: 1190, name: '悉尼塔' },
  { at: 1345, name: '除夕夜的海港' }, { at: MIDNIGHT, name: '跨年烟花' }, { at: 1780, name: '烟花下的大桥' }, { at: 2625, name: '新年第一个日出' },
];
export const sightsPassed = (run) => Math.min(SIGHTS.length, run.sights);

/* ---------- what you keep between runs ---------- */
export const UPGRADES = ['shield', 'magnet'];
export const price = (level) => 80 * (level + 1);
export const PAINTS = [
  { name: '珍珠白', color: '#f4f6f7', cost: 0 }, { name: '渡轮绿', color: '#1d7a55', cost: 80 }, { name: '蓝花楹紫', color: '#8a63d2', cost: 150 },
  { name: '落日橙', color: '#ff7a3c', cost: 220 }, { name: '海港蓝', color: '#1c5fc4', cost: 300 }, { name: '跨年金', color: '#ffc02e', cost: 500 },
];
export const GOALS = [
  { text: '开上海港大桥', need: 1, of: (r) => +(r.distance >= 430), prize: 30 },
  { text: '一趟擦边 3 次', need: 3, of: (r) => r.near, prize: 40 },
  { text: '用一次冲刺', need: 1, of: (r) => r.boosts, prize: 40 },
  { text: '看到跨年烟花', need: 1, of: (r) => r.parties, prize: 80 },
  { text: '连擦 5 下不断', need: 5, of: (r) => r.bestCombo, prize: 60 },
  { text: '让白鹮搭一次车', need: 1, of: (r) => r.riders, prize: 60 },
  { text: '一趟吓飞 5 只白鹮', need: 5, of: (r) => r.scared, prize: 60 },
  { text: '一趟撞飞 8 个障碍', need: 8, of: (r) => r.smashed, prize: 80 },
  { text: '开到新年日出', need: 1, of: (r) => +(r.distance >= 2625), prize: 120 },
  { text: '连擦 10 下不断', need: 10, of: (r) => r.bestCombo, prize: 120 },
  { text: '一趟开 4000 米', need: 4000, of: (r) => Math.floor(r.distance), prize: 150 },
  { text: '一趟跨两次年', need: 2, of: (r) => r.parties, prize: 200 },
];
export function cleanSave(v) {
  v = v && typeof v === 'object' ? v : {};
  const n = (k, max) => Math.max(0, Math.min(max, Math.floor(Number(v[k]) || 0)));
  const s = { bank: n('bank', 1e9), best: n('best', 1e9), bestCombo: n('bestCombo', 1e6), shield: n('shield', 3), magnet: n('magnet', 3), runs: n('runs', 1e9), goal: n('goal', GOALS.length), paints: n('paints', 63) | 1, paint: n('paint', PAINTS.length - 1), muted: v.muted === true, nobuzz: v.nobuzz === true, tier: Number.isInteger(v.tier) && v.tier >= 0 && v.tier <= 3 ? v.tier : null };
  if (!(s.paints & (1 << s.paint))) s.paint = 0;
  return s;
}
export function purchase(s, key) {
  if (!UPGRADES.includes(key) || s[key] >= 3 || s.bank < price(s[key])) return false;
  s.bank -= price(s[key]); s[key]++; return true;
}
export function pickPaint(s, i) {
  if (!PAINTS[i]) return false;
  if (!(s.paints & (1 << i))) { if (s.bank < PAINTS[i].cost) return false; s.bank -= PAINTS[i].cost; s.paints |= 1 << i; }
  s.paint = i; return true;
}
export function settle(save, run) {
  if (run.settled || run.status !== 'over') return false;
  run.settled = true; save.bank += run.coins; run.record = Math.floor(run.distance) > save.best && save.runs > 0;
  save.best = Math.max(save.best, Math.floor(run.distance)); save.bestCombo = Math.max(save.bestCombo, run.bestCombo); save.runs++;
  const g = GOALS[save.goal]; run.goalDone = null;
  if (g && g.of(run) >= g.need) { save.bank += g.prize; save.goal++; run.goalDone = g; }
  return true;
}

/* ---------- a run ---------- */
export const STATIC = ['barrier', 'ibis', 'cones'], TRAFFIC = { taxi: 4.6, ute: 5, bus: 9.6 };
export const RATE = 0.5; // traffic drives at half your speed, so you close on it at half the rate
const FRONT = -1.9; // where the car's nose is
export const BOOST_TIME = 3.2, RIDE_TIME = 9, COMBO_TIME = 6;
export const speedAt = (t) => 28 + Math.min(34, t * 0.25); // metres per second
const speedNear = (at) => Math.min(62, Math.sqrt(28 * 28 + 2 * 0.25 * at)); // about how fast you will be going there
export function createRun(up = {}, random = Math.random) {
  return { status: 'running', lane: 1, laneX: 0, tilt: 0, distance: 0, speed: 28, time: 0, coins: 0, random, id: 0,
    shields: 1 + (up.shield || 0) + (up.runs < 8 && up.best < MIDNIGHT ? 1 : 0), // one spare for newcomers until they have seen the fireworks
    magnet: up.magnet || 0, invincible: 0, slow: 0,
    objects: [], rows: [], events: [], row: 0, rowAt: 62, safe: 1, convoy: null,
    meter: 0, boostT: 0, boostK: 0, boosts: 0, combo: 0, bestCombo: 0, comboT: 0, near: 0, smashed: 0, overtaken: 0,
    scared: 0, riderT: 0, riders: 0, left: { lane: -1, t: -9 }, sights: 0, sight: null, party: null, partyEnd: null, parties: 0, cause: null };
}
const say = (s, type, o = {}) => { s.events.push({ type, t: s.time, ...o }); if (s.events.length > 40) s.events.shift(); };
export function move(s, d) {
  if (s.status !== 'running') return false;
  const to = clamp(s.lane + Math.sign(d), 0, 2); if (to === s.lane) return false;
  s.left = { lane: s.lane, t: s.time }; s.lane = to; return true;
}
export function boost(s) {
  if (s.status !== 'running' || s.meter < 1 || s.boostT > 0) return false;
  s.meter = 0; s.boostT = BOOST_TIME; s.boosts++; say(s, 'boost'); return true;
}
// Seconds of road between rows: roomy at first, tighter later.
const gapAt = (at) => 1.55 - 0.55 * smooth(150, 2400, at) - 0.2 * smooth(2400, 6500, at);
const isCalm = (at) => { const d = at % CYCLE; return d > MIDNIGHT - 30 && d < MIDNIGHT + 330; }; // look up, it is midnight

// Plan one row. Every row keeps a safe lane, and the safe lane carries coins.
// Traffic closes in slowly, so the lanes it uses are kept clear for the rows before it: it never drives through a barrier.
export function spawn(s) {
  const at = s.rowAt, v = speedNear(at), hard = smooth(250, 2800, at), early = at < 520, calm = isCalm(at);
  if (!s.convoy && at > 330 && !calm && s.random() < 0.3 + hard * 0.35) {
    const lanes = [0, 1, 2]; lanes.splice(Math.floor(s.random() * 3), 1);
    s.convoy = { from: s.row + 4, rows: 1 + Math.floor(s.random() * (1 + hard * 2.4)), lanes, pair: s.random() < hard * 0.8, flip: Math.floor(s.random() * 2) };
  }
  const c = s.convoy, here = c && s.row >= c.from, put = (o) => { s.objects.push({ id: s.id++, at, x: o.lane - 1, z: -999, rate: 1, ...o }); };
  const taken = new Set();
  if (here) {
    const i = s.row - c.from, kinds = ['taxi', 'taxi', 'ute', 'bus'], kind = () => kinds[Math.floor(s.random() * 4)];
    if (c.pair && i % 2 === 0) { for (const lane of c.lanes) { const look = kind(); put({ lane, kind: 'block', look, rate: RATE, len: TRAFFIC[look] }); taken.add(lane); } }
    else {
      const lane = c.lanes[(i + c.flip) % 2], other = c.lanes[(i + c.flip + 1) % 2], look = kind();
      const weave = c.rows === 1 && Math.abs(lane - other) === 1 && look !== 'bus' && s.random() < 0.55;
      put({ lane, kind: 'block', look, rate: RATE, len: TRAFFIC[look], ...(weave ? { from: other } : {}) }); taken.add(lane);
    }
  }
  // The safe lane never jumps two lanes early on; later it may, with extra road to do it in.
  let open = [0, 1, 2].filter((l) => !taken.has(l)); const near = open.filter((l) => Math.abs(l - s.safe) <= 1);
  if (near.length && (early || s.random() < 0.75)) open = near;
  const safe = open[Math.floor(s.random() * open.length)], reach = Math.abs(safe - s.safe);
  const density = calm ? 0.16 : early ? 0.5 : 0.5 + hard * 0.42; let blocks = taken.size;
  for (const lane of [0, 1, 2]) {
    if (lane === safe || taken.has(lane) || (c && s.row > c.from - 5 && c.lanes.includes(lane))) continue;
    if ((early || calm) && blocks) continue; // one thing at a time while you find your feet
    if (s.random() < density) { put({ lane, kind: 'block', look: STATIC[Math.floor(s.random() * 3)], len: 1 }); blocks++; }
  }
  const n = calm ? 5 : 3; for (let i = 0; i < n; i++) s.objects.push({ id: s.id++, at: at + (i - (n - 1) / 2) * 6, lane: safe, x: safe - 1, z: -999, rate: 1, kind: 'coin' });
  s.rows.push({ at, safe, blocks: [0, 1, 2].filter((l) => s.objects.some((o) => o.kind === 'block' && o.at === at && o.lane === l)) });
  if (here && s.row >= c.from + c.rows - 1) s.convoy = null;
  s.row++; s.safe = safe; s.rowAt += v * (gapAt(at) + (here ? 0.22 : 0) + (reach > 1 ? 0.3 : 0));
  return safe;
}
export const ready = (s) => s.meter >= 1 && s.boostT <= 0;
function chain(s) { s.combo++; s.comboT = COMBO_TIME; s.bestCombo = Math.max(s.bestCombo, s.combo); }
function crash(s, o) {
  if (s.boostT > 0) { o.smash = s.time; s.smashed++; chain(s); s.coins += 2; say(s, 'smash', { lane: o.lane, look: o.look, combo: s.combo }); return; }
  if (s.invincible > 0) { o.ghost = true; return; }
  say(s, 'hit', { lane: o.lane, look: o.look }); s.combo = 0; s.comboT = 0; o.smash = s.time;
  if (s.shields > 0) { s.shields--; s.invincible = 1.8; s.slow = 1; } else { s.status = 'over'; s.cause = o.look; s.overAt = s.time; }
}
function passed(s, o) { // it went by without touching you: how close was it?
  if (o.look === 'ibis') s.scared++;
  const gap = Math.abs(o.x - s.laneX), late = s.left.lane === o.lane ? s.time - s.left.t : 9;
  if (gap < 0.94 || late < 0.5) {
    const tight = gap < 0.8 || late < 0.24; chain(s); s.near++; const bonus = Math.min(8, s.combo); s.coins += bonus;
    s.meter = Math.min(1, s.meter + (tight ? 0.5 : 0.34)); say(s, 'near', { lane: o.lane, look: o.look, tight, combo: s.combo, bonus });
    if (o.look === 'ibis' && s.riderT <= 0) { s.riderT = RIDE_TIME; s.riders++; o.ride = true; say(s, 'rider', { lane: o.lane }); }
  } else if (o.rate < 1) { s.overtaken++; s.meter = Math.min(1, s.meter + 0.05); }
}
export function step(s, dt) {
  if (s.status !== 'running') return;
  dt = Math.min(0.05, Math.max(0, dt)); s.time += dt;
  const ease = (r) => 1 - Math.exp(-dt * r);
  if (s.boostT > 0) { s.boostT = Math.max(0, s.boostT - dt); if (s.boostT === 0) s.invincible = Math.max(s.invincible, 1.4); }
  s.boostK += ((s.boostT > 0 ? 1 : 0) - s.boostK) * ease(s.boostT > 0 ? 7 : 3);
  s.slow *= Math.exp(-dt * 1.6); s.invincible = Math.max(0, s.invincible - dt);
  s.speed = speedAt(s.time) * (1 + 0.75 * s.boostK) * (1 - 0.45 * s.slow);
  const before = s.distance; s.distance += dt * s.speed;
  if (s.comboT > 0) { s.comboT -= dt; if (s.comboT <= 0) { s.comboT = 0; s.combo = 0; } }
  if (s.riderT > 0) { s.riderT -= dt; if (s.riderT <= 0) { s.riderT = 0; say(s, 'riderOff'); } }
  const was = s.laneX; s.laneX += (s.lane - 1 - s.laneX) * ease(10);
  s.tilt += ((s.laneX - was) / Math.max(dt, 1e-4) - s.tilt) * ease(10);

  // Landmarks, the countdown and midnight.
  const lap = Math.floor(s.distance / CYCLE) * CYCLE, crossed = (m) => before < lap + m && s.distance >= lap + m;
  for (const g of SIGHTS) if (crossed(g.at)) { s.sights++; s.sight = g.name; say(s, 'sight', { name: g.name }); }
  if (crossed(MIDNIGHT)) { s.party = s.time; s.partyEnd = null; s.parties++; say(s, 'midnight'); }
  if (crossed(PARTY_END) && s.party !== null) s.partyEnd = s.time;

  while (s.rowAt < s.distance + VIEW / RATE) spawn(s);
  const reach = s.riderT > 0 ? 9 : [0.5, 0.8, 1.1, 2.2][s.magnet];
  for (const o of s.objects) {
    const prev = o.z; o.z = -(o.at - s.distance) * o.rate; if (prev === -999) continue;
    if (o.used || o.smash !== undefined) continue;
    if (o.from !== undefined) o.x = o.from - 1 + (o.lane - o.from) * smooth(-62, -36, o.z);
    if (o.kind === 'coin') { if (prev < 0 && o.z >= 0 && Math.abs(o.x - s.laneX) < reach) { o.used = true; s.coins++; s.meter = Math.min(1, s.meter + 0.02); say(s, 'coin', { lane: o.lane }); } continue; }
    if (o.look === 'ibis' && o.scare === undefined && o.z > -30) { o.scare = s.time; say(s, 'squawk', { lane: o.lane }); }
    if (o.ghost) continue;
    const touching = o.rate < 1 ? Math.abs(o.z) < o.len / 2 + 1.9 : prev < FRONT && o.z >= FRONT;
    if (touching && Math.abs(o.x - s.laneX) < 0.5) { crash(s, o); if (s.status !== 'running') break; continue; }
    if (prev < 0 && o.z >= 0) passed(s, o);
  }
  if (s.objects.length && (s.objects[0].z > 26 || s.row % 2 === 0)) s.objects = s.objects.filter((o) => o.z < 26 && !(o.used && o.kind === 'coin'));
  s.rows = s.rows.filter((r) => r.at > s.distance - 8);
}
// Seconds to midnight as the driver feels it, or null when there is nothing to count.
export function countdown(s) {
  const left = MIDNIGHT - (s.distance % CYCLE), sec = left / Math.max(20, speedAt(s.time));
  return left > 0 && sec <= 10 ? Math.max(1, Math.ceil(sec)) : null;
}

/* ---------- a driver that never sleeps: used by the tests and the film, not by players ---------- */
export function pilot(s, { brave = 0 } = {}) {
  const next = s.rows.find((r) => r.at > s.distance + 1); if (!next || s.status !== 'running') return 0;
  // Stay beside traffic until it is gone.
  if (s.objects.some((o) => o.rate < 1 && o.z > -2 && o.z < o.len / 2 + 2.6 && o.lane === s.lane + Math.sign(next.safe - s.lane))) return 0;
  const eta = (next.at - s.distance) / s.speed; if (brave && next.blocks.includes(s.lane) && Math.abs(next.safe - s.lane) === 1 && eta > brave) return 0;
  return Math.sign(next.safe - s.lane);
}
