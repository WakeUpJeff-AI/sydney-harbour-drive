import test from 'node:test'; import assert from 'node:assert/strict';
import { seeded, createRun, spawn, step, move, boost, ready, settle, cleanSave, purchase, pickPaint, pilot, countdown, price, GOALS, MIDNIGHT, PARTY_END, CYCLE, RATE } from './model.js';
import { createGovernor, firstTier } from './quality.js';
import { rankOf, shareText, summary } from './card.js';

// Drive with the built-in pilot, which only reacts four times a second.
const drive = (seed, { seconds = 60, shields = null, brave = 0, until = () => false, up = {} } = {}) => { const s = createRun(up, seeded(seed)); if (shields !== null) s.shields = shields; for (let i = 0; i < seconds * 60 && s.status === 'running' && !until(s); i++) { if (i % 15 === 0) { const d = pilot(s, { brave }); if (d) move(s, d); } step(s, 1 / 60); } return s; };
const block = (o = {}) => ({ id: 1, at: 2.2, lane: 1, x: 0, z: -2.2, rate: 1, kind: 'block', look: 'cones', len: 1, ...o });
const empty = (o = {}) => { const s = createRun({}, seeded(1)); s.rowAt = 1e9; Object.assign(s, o); return s; };

test('每一排都留一条能走的道，金币在那条道上', () => {
  const s = createRun({}, seeded(7));
  for (let i = 0; i < 8000; i++) { s.objects = []; const at = s.rowAt, safe = spawn(s), here = s.objects; assert.ok(!here.some((o) => o.kind === 'block' && o.lane === safe), `第 ${i} 排`); const coins = here.filter((o) => o.kind === 'coin'); assert.ok(coins.length >= 3 && coins.every((o) => o.lane === safe)); assert.ok(s.rowAt > at + 25); if (at > 60000) s.rowAt = at % 9000 + 400; }
});
test('一直有活路：不带护盾，每秒只反应四次，也能一直开', () => { for (let seed = 1; seed <= 60; seed++) { const s = drive(seed, { seconds: 200, shields: 0 }); assert.equal(s.status, 'running', `种子 ${seed} 在 ${s.distance | 0} 米死于 ${s.cause}`); } });
test('前 500 米每排最多一个障碍', () => { for (let seed = 1; seed <= 80; seed++) { const s = createRun({}, seeded(seed)); while (s.rowAt < 500) spawn(s); for (const r of s.rows) if (r.at < 500) assert.ok(r.blocks.length <= 1); } });
test('车流不会从固定障碍里穿过去', () => { for (let seed = 1; seed <= 40; seed++) { const s = createRun({}, seeded(seed)); while (s.rowAt < 9000) spawn(s); const b = s.objects.filter((o) => o.kind === 'block'); for (const car of b.filter((o) => o.rate < 1)) for (const o of b) if (o.rate === 1 && o.at < car.at && (o.lane === car.lane || o.lane === car.from)) { const meet = (o.at - RATE * car.at) / (1 - RATE), ahead = o.at - meet; assert.ok(ahead > 120 || ahead < 0, `种子 ${seed} 在前方 ${ahead | 0} 米穿模`); } } });
test('同样的种子结果一样', () => { const go = () => { const s = drive(3, { brave: 0.35, seconds: 70 }); return [s.distance, s.coins, s.status, s.near, s.bestCombo]; }; assert.deepEqual(go(), go()); });
test('不会开出路外', () => { const s = empty(); for (let i = 0; i < 9; i++) move(s, -1); assert.equal(s.lane, 0); for (let i = 0; i < 9; i++) move(s, 1); assert.equal(s.lane, 2); });
test('开局自带一层护盾，撞第二次才结束', () => { const s = empty(); assert.equal(s.shields, 1); s.objects = [block()]; step(s, 0.02); assert.equal(s.status, 'running'); assert.equal(s.shields, 0); assert.ok(s.invincible > 0); s.invincible = 0; s.objects = [block({ id: 2, at: s.distance + 2.2 })]; step(s, 0.02); assert.equal(s.status, 'over'); assert.equal(s.cause, 'cones'); assert.equal(createRun({ shield: 3 }).shields, 4); });
test('新手多一层护盾，看过烟花或跑满八趟就没有了', () => { const v = cleanSave({}); assert.equal(createRun(v).shields, 2); assert.equal(createRun({ ...v, best: 1600 }).shields, 1); assert.equal(createRun({ ...v, runs: 8 }).shields, 1); });
test('晚躲算擦边，早躲不算；擦边攒连击和冲刺', () => {
  const pass = (early) => { const s = empty(); s.objects = [block({ at: 30, z: -30 })]; if (early) move(s, 1); while (s.distance < 24) step(s, 1 / 60); if (!early) move(s, 1); while (s.distance < 34) step(s, 1 / 60); return s; };
  const late = pass(false), early = pass(true); assert.equal(late.near, 1); assert.equal(late.combo, 1); assert.ok(late.meter > 0.3); assert.equal(early.near, 0); assert.equal(early.status, 'running'); assert.equal(early.shields, 1);
});
test('擦边一只白鹮，它会来搭车并捡三条道的金币', () => { const s = empty(); s.objects = [block({ at: 30, z: -30, look: 'ibis' })]; while (s.distance < 24) step(s, 1 / 60); move(s, 1); while (s.distance < 34) step(s, 1 / 60); assert.equal(s.riders, 1); assert.equal(s.scared, 1); const before = s.coins; s.objects = [{ id: 5, at: s.distance + 5, lane: 0, x: -1, z: -5, rate: 1, kind: 'coin' }]; while (s.objects.length) step(s, 1 / 60); assert.equal(s.coins, before + 1); for (let i = 0; i < 700; i++) step(s, 1 / 60); assert.equal(s.riderT, 0); });
test('冲刺要攒满才能用，期间撞飞障碍不掉护盾，结束后有缓冲', () => { const s = empty(); assert.equal(boost(s), false); s.meter = 1; assert.ok(ready(s)); assert.ok(boost(s)); assert.equal(s.meter, 0); s.objects = [block({ look: 'bus', len: 9.6, rate: RATE })]; step(s, 0.02); assert.equal(s.smashed, 1); assert.equal(s.shields, 1); while (s.boostT > 0) step(s, 1 / 60); assert.ok(s.invincible > 1); });
test('跨年：倒计时走到 1，零点放烟花，过了桥收尾，第二圈还有', () => {
  const s = createRun({}, seeded(2)); s.shields = 99; let seen = new Set(), last = 99; while (s.parties < 1) { const d = pilot(s); if (d) move(s, d); step(s, 1 / 60); const c = countdown(s); if (c) { assert.ok(c <= last); last = c; seen.add(c); } } assert.ok(seen.has(10) && seen.has(1)); assert.ok(s.time > 35 && s.time < 60, `零点在第 ${s.time | 0} 秒`); const t = s.time;
  while (s.partyEnd === null) { s.shields = 99; const d = pilot(s); if (d) move(s, d); step(s, 1 / 60); } assert.ok(s.partyEnd - t > 12); assert.ok(s.distance % CYCLE > PARTY_END - 2); while (s.parties < 2) { s.shields = 99; const d = pilot(s); if (d) move(s, d); step(s, 1 / 60); } assert.ok(s.distance >= CYCLE + MIDNIGHT);
});
test('老存档照样能用，坏存档会校正', () => { const old = cleanSave({ bank: 120, best: 900, shield: 2, magnet: 1 }); assert.equal(old.bank, 120); assert.equal(old.best, 900); assert.equal(old.shield, 2); assert.equal(old.magnet, 1); assert.equal(old.paint, 0); assert.equal(old.tier, null); const bad = cleanSave({ bank: 'x', shield: 99, paint: 4, paints: 0, goal: 999 }); assert.equal(bad.bank, 0); assert.equal(bad.shield, 3); assert.equal(bad.paint, 0); assert.equal(bad.goal, GOALS.length); assert.deepEqual(cleanSave(JSON.parse(JSON.stringify(old))), old); });
test('金币只结算一次，任务给奖励，能买东西', () => { const v = cleanSave({}), r = createRun(); r.status = 'over'; r.coins = 200; r.distance = 500.7; assert.ok(settle(v, r)); assert.ok(!settle(v, r)); assert.equal(v.best, 500); assert.equal(v.bank, 200 + GOALS[0].prize); assert.equal(v.goal, 1); assert.ok(purchase(v, 'magnet')); assert.equal(v.bank, 230 - price(0)); assert.ok(pickPaint(v, 1)); const b = v.bank; assert.ok(pickPaint(v, 0)); assert.ok(pickPaint(v, 1)); assert.equal(v.bank, b); assert.ok(!pickPaint(v, 5)); });
test('画质：卡了就降，锁 30 帧的手机不会被误降', () => {
  const run = (start, msAt, n = 2000) => { const log = []; const g = createGovernor(start, (t) => log.push(t), { top: start }); for (let i = 0; i < n; i++) g.feed(msAt(g.tier)); return [g.tier, log, g.locked]; };
  assert.deepEqual(run(2, () => 16.7), [2, [], false]); assert.equal(run(2, (t) => [12, 17, 40, 60][t])[0], 1); assert.equal(run(3, () => 90)[0], 0); const cap = run(2, () => 33.4); assert.equal(cap[0], 2); assert.equal(cap[2], true); assert.equal(firstTier({ phone: true, saved: 0 }), 1); assert.equal(firstTier({ phone: true }), 2); assert.equal(firstTier({ phone: false }), 3);
});
test('成绩文案不超过小红书的字数', () => { for (const m of [0, 500, 1600, 99999]) { const r = createRun(); r.distance = m; r.cause = 'ibis'; const t = shareText(summary(r)); assert.ok(t.title.length <= 20); assert.ok(t.body.length < 300); assert.ok(rankOf(m).title); } });
