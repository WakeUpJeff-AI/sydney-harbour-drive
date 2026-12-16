// Watches how long frames really take and steps the picture quality down until the game runs smoothly.
// No drawing in here, so it can be tested.
export const SLOW = 25; // ms: below about 40 frames a second we give something up
const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
export function createGovernor(tier, onChange, { window = 45, settle = 50, top = 3 } = {}) {
  let buf = [], skip = settle, bad = 0, before = null, locked = false;
  const go = (t) => { tier = t; buf = []; bad = 0; skip = settle; onChange(t); };
  return {
    get tier() { return tier; }, get locked() { return locked; },
    rest() { buf = []; skip = settle; }, // after a pause or a menu: let things settle before judging
    feed(ms) {
      if (!(ms > 0) || ms > 400 || locked) return; if (skip > 0) { skip--; return; }
      buf.push(ms); if (buf.length < window) return; const m = median(buf); buf = [];
      // A phone saving power caps the screen at 30 a second. Lowering quality changes nothing then, so put it back.
      if (before !== null) { const same = m > 30 && m < 36 && Math.abs(m - before) < 2; before = null; if (same && tier < top) { locked = true; go(tier + 1); return; } }
      bad = m > SLOW ? bad + 1 : 0;
      if (bad >= 2 && tier > 0) { before = m; go(Math.max(0, tier - (m > 60 ? 2 : 1))); }
    },
  };
}
export function firstTier({ phone, memory = 8, saved = null }) { // one above where it ended last time, so one bad day is not forever
  const best = phone ? (memory <= 4 ? 1 : 2) : 3; return saved === null ? best : Math.min(best, saved + 1);
}
