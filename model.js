// Game rules. No drawing in here: the same rules drive the game, the tests and any replay.
export function seeded(seed = 1) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
export const price = (level) => 30 * (level + 1);
export function cleanSave(v) {
  v = v && typeof v === 'object' ? v : {};
  const n = (k, max) => Math.max(0, Math.min(max, Math.floor(Number(v[k]) || 0)));
  return { bank: n('bank', 1e9), best: n('best', 1e9), shield: n('shield', 3), magnet: n('magnet', 3) };
}
export function purchase(s, key) {
  if (!['shield', 'magnet'].includes(key) || s[key] >= 3 || s.bank < price(s[key])) return false;
  s.bank -= price(s[key]); s[key]++; return true;
}
// Y_TO_Z: metres of road per unit of y, shared with the 3D world so objects stay glued to the road.
export const Y_TO_Z = 78, CAR_Y = 0.82, SPAWN_Y = -1.15, KINDS = ['barrier', 'ibis', 'cones'];
export function createRun(up = {}, random = Math.random) {
  return { status: 'running', lane: 1, laneX: 0, tilt: 0, distance: 0, coins: 0, shields: up.shield || 0, magnet: up.magnet || 0,
    objects: [], events: [], nextRow: 0.3, random, time: 0, invincible: 0, id: 0 };
}
export function move(s, d) { if (s.status === 'running') s.lane = Math.max(0, Math.min(2, s.lane + Math.sign(d))); }
// Every row keeps one lane safe, and the safe lane carries a coin.
export function spawn(s) {
  const safe = Math.floor(s.random() * 3);
  for (let lane = 0; lane < 3; lane++) {
    if (lane === safe) s.objects.push({ id: s.id++, lane, y: SPAWN_Y, kind: 'coin' });
    else if (s.random() < 0.62) s.objects.push({ id: s.id++, lane, y: SPAWN_Y, kind: 'obstacle', look: KINDS[Math.floor(s.random() * 3)] });
  }
  return safe;
}
export const speedAt = (t) => 0.36 + Math.min(0.3, t * 0.003);
export function step(s, dt) {
  if (s.status !== 'running') return;
  dt = Math.min(0.05, Math.max(0, dt));
  s.time += dt;
  const speed = speedAt(s.time);
  s.distance += dt * speed * Y_TO_Z;
  s.invincible = Math.max(0, s.invincible - dt);
  const target = (s.lane - 1), before = s.laneX;
  s.laneX += (target - s.laneX) * (1 - Math.exp(-dt * 9));
  s.tilt += ((s.laneX - before) / Math.max(dt, 1e-4) - s.tilt) * (1 - Math.exp(-dt * 10));
  s.nextRow -= dt;
  if (s.nextRow <= 0) { spawn(s); s.nextRow = 0.95 + (0.66 - speed) * 0.8; }
  for (const o of s.objects) {
    const prev = o.y; o.y += dt * speed;
    if (o.used || o.y < 0.8 || prev > 0.9) continue;
    if (o.kind === 'coin' && (o.lane === s.lane || (s.magnet > 0 && Math.abs(o.lane - s.lane) === 1 && Math.abs(o.y - CAR_Y) < 0.02 + s.magnet * 0.016))) {
      o.used = true; s.coins++; s.events.push({ type: 'coin', t: s.time, lane: o.lane }); continue;
    }
    // Judge an obstacle once, at the moment it reaches the car, by where the car really is.
    if (o.kind === 'obstacle' && prev < CAR_Y && o.y >= CAR_Y && Math.abs(o.lane - 1 - s.laneX) < 0.5) {
      o.used = true;
      if (s.invincible > 0) continue;
      s.events.push({ type: 'hit', t: s.time, lane: o.lane });
      if (s.shields > 0) { s.shields--; s.invincible = 1.1; } else { s.status = 'over'; break; }
    }
  }
  s.objects = s.objects.filter((o) => o.y < 1.25 && !o.used);
  if (s.events.length > 24) s.events.splice(0, s.events.length - 24);
}
export function settle(save, run) {
  if (run.settled || run.status !== 'over') return false;
  save.bank += run.coins; save.best = Math.max(save.best, Math.floor(run.distance)); run.settled = true; return true;
}
