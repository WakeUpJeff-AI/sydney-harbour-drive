// What is written on the glass while you drive. Everything is worked out from the run and its clock,
// with no CSS animation, so a paused or frame-by-frame run shows exactly the right thing.
import { countdown, ready, speedAt } from './model.js';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (x) => 1 - (1 - clamp(x)) ** 3;

export function createHud(root) {
  const el = {}, last = {}; for (const n of root.querySelectorAll('[id]')) el[n.id] = n;
  const text = (id, v) => { if (last[id] !== v) { last[id] = v; el[id].textContent = v; } };
  const style = (id, prop, v) => { const k = id + prop; if (last[k] !== v) { last[k] = v; el[id].style[prop] = v; } };
  const on = (id, v) => { if (last[id + 'on'] !== v) { last[id + 'on'] = v; el[id].classList.toggle('on', v); } };
  const pop = (id, a, len, size = 0.5) => { // scale in, hold, fade
    const o = a < 0 || a > len ? 0 : Math.min(1, a / 0.08, (len - a) / 0.35), s = 1 + size * Math.exp(-a * 16); style(id, 'opacity', o.toFixed(2)); if (o > 0) style(id, 'transform', `scale(${s.toFixed(3)})`);
  };
  const recent = (run, types) => { for (let i = run.events.length - 1; i >= 0; i--) if (types.includes(run.events[i].type)) return run.events[i]; return null; };
  function draw(run, hint = '') {
    text('distance', String(Math.floor(run.distance))); text('coins', String(run.coins));
    if (last.sh !== run.shields) { last.sh = run.shields; el.shields.innerHTML = ''; for (let i = 0; i < run.shields; i++) el.shields.appendChild(document.createElement('i')); }
    const count = countdown(run); let quiet = false;
    if (count) { const left = (1530 - (run.distance % 2640)) / Math.max(20, speedAt(run.time)), f = left - Math.floor(left); text('count-n', String(count)); style('count', 'opacity', '1'); style('count', 'transform', `scale(${(1 + 0.28 * Math.exp(-(1 - f) * 9)).toFixed(3)})`); quiet = true; } else style('count', 'opacity', '0');
    // At midnight the sky says the year first; the greeting waits until those sparks have fallen.
    const s = recent(run, ['sight']), pa = run.party === null ? 9 : run.time - run.party, mid = pa < 6.2, sa = mid ? pa - 3.4 : s ? run.time - s.t : 9; if (sa >= 0 && sa < 3) { text('place-k', mid ? 'HAPPY NEW YEAR' : '路过'); text('place-n', mid ? '新年快乐' : s.name); } pop('place', quiet ? 9 : sa, mid ? 2.2 : 2.6, 0.15);
    const e = recent(run, ['near', 'smash', 'boost', 'hit', 'rider']), a = e ? run.time - e.t : 9;
    if (e) { const word = e.type === 'near' ? (e.tight ? '极限擦边' : '擦边') : e.type === 'smash' ? '撞飞' : e.type === 'boost' ? '冲刺！' : e.type === 'rider' ? '白鹮搭车，帮你捡金币' : '护盾没了一层'; text('combo-t', word); text('combo-n', (e.type === 'near' || e.type === 'smash') && e.combo > 1 ? '×' + e.combo : ''); style('combo-t', 'color', e.type === 'hit' ? '#ff9a8a' : e.type === 'boost' ? '#d9b3ff' : '#fff8ec'); }
    const hold = run.combo > 1 && e && (e.type === 'near' || e.type === 'smash'); pop('combo', a, hold ? Math.max(1.2, a + run.comboT * 0.5) : 1.3, 0.55); style('combo-b', 'transform', `scaleX(${hold ? clamp(run.comboT / 6).toFixed(3) : 0})`);
    const full = ready(run), b = run.boostT > 0 ? run.boostT / 3.2 : run.meter; style('boost-b', 'transform', `scaleX(${clamp(b).toFixed(3)})`); on('boost', full); text('boost-t', full ? '冲！' : run.boostT > 0 ? '无敌中' : '冲刺'); style('boost', 'transform', full ? `scale(${(1.04 + 0.04 * Math.sin(run.time * 9)).toFixed(3)})` : 'none');
    if (hint) text('hint', hint); style('hint', 'opacity', hint ? '1' : '0');
  }
  return { draw, reset() { for (const k in last) delete last[k]; } };
}

// First-run coaching, spoken only when it applies.
export function coach(run, seen) {
  if (seen) return ready(run) && run.boosts === 0 && run.time < 90 ? '冲刺满了：点「冲！」，撞什么飞什么' : '';
  if (run.time < 3.4) return '点左边、右边换道\n跟着金币走，一定有路';
  if (ready(run) && run.boosts === 0) return '冲刺满了：点「冲！」，撞什么飞什么';
  if (run.time > 8 && run.time < 13 && run.near === 0) return '晚一点再躲叫「擦边」\n能攒冲刺、加金币';
  return '';
}
