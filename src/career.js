// Progress: gold, bike parts, paint, best times and medals. No graphics in here, so it can be tested in Node.

export const ORDER = ['enduro', 'downhill', 'granite', 'gulch', 'skyline', 'mesa', 'copper', 'dusk', 'sipit', 'skulls', 'dausdos', 'baloc', 'rampage', 'hardline'];
export const FREE = ['sipit', 'skulls', 'dausdos', 'baloc', 'rampage', 'hardline']; // open from the start, whatever else is won
export const OPEN = 4; // trails open from the start; each later one needs a medal on the trail before it
export const TIERS = ['gold', 'silver', 'bronze'];
export const BONUS = { gold: 150, silver: 80, bronze: 40 }, PODIUM = [30, 20, 10];
export const PRICE = [50, 100, 180, 280];

export const PARTS = {
  drive: { name: 'Drivetrain', does: 'Harder pedalling', stat: (n) => [`+${n * 5}%`, 'pedal power'] },
  tyres: { name: 'Tyres', does: 'Faster corners', stat: (n) => [`+${n * 4}%`, 'grip'] },
  fork: { name: 'Suspension', does: 'Softer hits and landings', stat: (n) => [`−${n * 10}%`, 'balance lost'] },
  brakes: { name: 'Brakes', does: 'Brake later', stat: (n) => [`+${n * 12}%`, 'stopping'] },
  frame: { name: 'Frame', does: 'Holds speed, hops higher', stat: (n) => [`−${n * 6}%`, 'drag'] },
};
export const PAINTS = { teal: ['Charcoal', 0, null], orange: ['Orange', 50, 0xc24a08], red: ['Red', 50, 0xa3151a], violet: ['Violet', 50, 0x4b2a86], white: ['White', 50, 0xd9dcdc], gold: ['Gold', 250, 0xc98a1a] };

export const bikeStats = (p) => ({ power: 1 + p.drive * 0.05, basePower: 1 + p.drive * 0.05, grip: 1 + p.tyres * 0.04, tough: 1 - p.fork * 0.1, susp: p.fork, brakes: 1 + p.brakes * 0.12, drag: 1 - p.frame * 0.06, spring: p.frame * 0.12 });

// Seconds for gold, silver, bronze, then the share of the run used up at splits 1 and 2.
export const PAR = {
  enduro: [114.2, 119.5, 129, 0.331, 0.67], downhill: [104.5, 111, 123, 0.354, 0.689], granite: [114.4, 118.8, 128, 0.373, 0.699], skyline: [103.2, 109.5, 121, 0.339, 0.69],
  gulch: [104.8, 111.5, 121, 0.365, 0.692], mesa: [98.4, 104, 114, 0.343, 0.657], copper: [118, 123.2, 132, 0.326, 0.676], dusk: [122.8, 127.5, 136, 0.33, 0.667],
  sipit: [125.5, 131, 144, 0.311, 0.659], skulls: [80, 86, 97, 0.355, 0.718], dausdos: [121.5, 127, 141, 0.326, 0.685],
  baloc: [128.5, 134, 147, 0.383, 0.744], rampage: [97.5, 101.5, 112, 0.347, 0.684], hardline: [107.5, 112, 123, 0.364, 0.728],
};

const fresh = () => ({ gold: 0, parts: { drive: 0, tyres: 0, fork: 0, brakes: 0, frame: 0 }, paint: 'teal', paints: ['teal'], best: {}, paid: {} });
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);

export class Career {
  constructor(store) {
    this.store = store; this.s = fresh();
    let raw = null; try { raw = JSON.parse(store?.getItem('shred-save')); } catch {}
    if (raw && typeof raw === 'object') {
      const s = this.s; s.gold = Math.floor(num(raw.gold, 0, 1e6));
      for (const k in s.parts) s.parts[k] = Math.floor(num(raw.parts?.[k], 0, PRICE.length));
      if (Array.isArray(raw.paints)) s.paints = ['teal', ...raw.paints.filter((p) => p !== 'teal' && PAINTS[p])];
      if (s.paints.includes(raw.paint)) s.paint = raw.paint;
      for (const id of ORDER) { const b = raw.best?.[id]; if (Number.isFinite(b?.t) && b.t > 0) s.best[id] = { t: b.t, splits: Array.isArray(b.splits) ? b.splits : [] }; if (Number.isInteger(raw.paid?.[id])) s.paid[id] = raw.paid[id]; }
    }
  }
  save() { try { this.store?.setItem('shred-save', JSON.stringify(this.s)); } catch {} }
  best(id) { return this.s.best[id]?.t || 0; }
  tier(id, t = this.best(id)) { if (!t) return null; const i = TIERS.findIndex((_, k) => t <= PAR[id][k]); return i < 0 ? null : TIERS[i]; }
  locked(id) { const i = ORDER.indexOf(id); return i < OPEN || FREE.includes(id) || this.tier(ORDER[i - 1]) ? null : ORDER[i - 1]; }
  // The time to beat: the next medal up, or your own best once you hold gold.
  target(id) {
    const have = this.tier(id), i = have ? TIERS.indexOf(have) : 3, b = this.s.best[id];
    if (i === 0) return { name: 'your best', tier: 'gold', t: b.t, splits: b.splits.length === 2 ? b.splits : PAR[id].slice(3).map((f) => f * b.t) };
    return { name: TIERS[i - 1], tier: TIERS[i - 1], t: PAR[id][i - 1], splits: PAR[id].slice(3).map((f) => f * PAR[id][i - 1]) };
  }
  collect(n = 1) { this.s.gold += n; this.save(); }
  finish(id, t, splits, place) {
    const before = this.best(id), had = this.tier(id), r = { record: !before || t < before, before, tier: this.tier(id, t), bonus: 0, podium: place ? PODIUM[place - 1] || 0 : 0, unlocked: null };
    const next = ORDER[ORDER.indexOf(id) + 1], wasLocked = next && this.locked(next);
    if (r.record) this.s.best[id] = { t, splits: splits.slice() };
    const paid = this.s.paid[id] ?? 3, now = this.tier(id) ? TIERS.indexOf(this.tier(id)) : 3; // each medal pays once
    for (let k = now; k < paid; k++) r.bonus += BONUS[TIERS[k]];
    this.s.paid[id] = Math.min(paid, now);
    if (wasLocked && !this.locked(next)) r.unlocked = next;
    r.newMedal = r.tier && (!had || TIERS.indexOf(r.tier) < TIERS.indexOf(had)); this.s.gold += r.bonus + r.podium; this.save(); return r;
  }
  price(part) { return PRICE[this.s.parts[part]] ?? null; }
  upgrade(part) { const p = this.price(part); if (p == null || this.s.gold < p) return false; this.s.gold -= p; this.s.parts[part]++; this.save(); return true; }
  usePaint(k) { if (!this.s.paints.includes(k)) { if (this.s.gold < PAINTS[k][1]) return false; this.s.gold -= PAINTS[k][1]; this.s.paints.push(k); } this.s.paint = k; this.save(); return true; }
  get stats() { return bikeStats(this.s.parts); }
}
