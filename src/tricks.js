// Freestyle in the air: flips, whips, no-handers and supermans. Only the Freeride tracks use it.
// input.flip: 1 back, -1 front. input.whip: -1 left, 1 right. input.pose: 'hands' or 'super'. All are held.
import { clamp, lerp } from './track.js';
import { crash } from './sim.js';

const TAU = Math.PI * 2, RATE = 5.9; // about 1.2 s for a full turn
export const fresh = () => ({ flip: 0, spin: 0, whip: 0, hands: 0, super: 0, max: { whip: 0, hands: 0, super: 0 }, ready: false, up: false, plan: null });
const upright = (a) => Math.round(a / TAU) * TAU;

// Seconds until the rider touches down, if nothing changes.
export function airLeft(track, r) { let t = 0, y = r.y, vy = r.vy, d = r.d; while (t < 4 && y > track.cy(d) - 0.01) { t += 0.04; vy -= 9.81 * 0.04; y += vy * 0.04; d += r.v * 0.04; } return t; }

export function trickStep(track, r, dt) {
  const k = r.trick ||= fresh(), i = r.input;
  if (r.crash > 0 || r.safe > 1.9) { k.spin = 0; k.flip = upright(k.flip) + (k.flip - upright(k.flip)) * Math.exp(-dt * 9); for (const q of ['whip', 'hands', 'super']) k[q] *= Math.exp(-dt * 9); k.up = false; k.plan = null; return; }
  if (r.air) {
    if (!k.up) { k.up = true; k.flip = k.spin = 0; k.ready = !(i.flip || i.whip || i.pose); k.max = { whip: 0, hands: 0, super: 0 }; } // a key already held at take-off (the brake) must be let go first
    if (!i.flip && !i.whip && !i.pose) k.ready = true;
    const on = k.ready, near = upright(k.flip + k.spin * 0.3);
    if (on && i.flip) k.spin += clamp(i.flip * RATE - k.spin, -dt * 26, dt * 26);
    else k.spin += clamp(clamp((near - k.flip) * 6, -RATE, RATE) - k.spin, -dt * 34, dt * 34); // let go and the bike comes round to level
    k.flip += k.spin * dt;
    const to = (q, v, up, down) => { k[q] += (v - k[q]) * Math.min(1, dt * (Math.abs(v) > Math.abs(k[q]) ? up : down)); };
    to('whip', on ? (i.whip || 0) * 1.35 : 0, 4.2, 7); to('hands', on && i.pose === 'hands' ? 1 : 0, 7, 10); to('super', on && i.pose === 'super' ? 1 : 0, 5, 8);
    for (const q in k.max) k.max[q] = Math.max(k.max[q], Math.abs(k[q]));
    return;
  }
  if (k.up) land(r, k);
  k.up = false; k.plan = null; k.spin = 0; k.flip *= Math.exp(-dt * 12); for (const q of ['whip', 'hands', 'super']) k[q] *= Math.exp(-dt * 12);
}

export function nameTrick(turns, max) {
  const n = Math.abs(turns), parts = [], count = ['', '', 'Double ', 'Triple ', 'Quad '][Math.min(n, 4)];
  if (n) parts.push([n > 1 ? `${count}${turns > 0 ? 'backflip' : 'frontflip'}` : turns > 0 ? 'Backflip' : 'Frontflip', [0, 400, 1100, 2200, 4000][Math.min(n, 4)] * (turns < 0 ? 1.25 : 1)]);
  if (max.whip > 0.6) parts.push([max.whip > 1.15 ? 'Big whip' : 'Whip', max.whip > 1.15 ? 300 : 150]);
  if (max.hands > 0.85) parts.push(['No-hander', 200]); if (max.super > 0.85) parts.push(['Superman', 250]);
  return parts.length ? { name: parts.map((p, i) => (i ? p[0].toLowerCase() : p[0])).join(' + '), points: Math.round(parts.reduce((a, p) => a + p[1], 0) * (1 + (parts.length - 1) * 0.5)) } : null;
}

function land(r, k) {
  const level = upright(k.flip), off = Math.abs(k.flip - level), side = Math.abs(k.whip), loose = Math.max(k.hands, k.super), done = nameTrick(Math.round(level / TAU), k.max);
  k.flip -= level; // same angle, without the full turns
  if (off > 1 || side > 0.75 || loose > 0.6) { r.safe = 0; crash(r); r.events.push(['bail', off > 1 ? 'Under-rotated!' : side > 0.75 ? 'Landed sideways!' : k.hands > 0.6 ? 'Hands off the bars!' : 'Feet off the pedals!']); return; }
  const rough = Math.max(off / 1, side / 0.75, loose / 0.6); // 0 is perfect, 1 is a crash
  if (rough > 0.55) { r.balance -= 30 * r.tough; r.shake = Math.min(1.5, r.shake + 0.6); if (r.balance <= 0) { crash(r); return; } }
  if (done) { const clean = rough < 0.25; r.events.push(['trick', { name: done.name, points: Math.round(done.points * (clean ? 1.25 : rough > 0.55 ? 0.5 : 1)), how: clean ? 'Clean' : rough > 0.55 ? 'Sketchy' : '' }]); }
}

// Rivals (and the test rider) show off when a jump is long enough, and always leave time to straighten up.
export function showOff(track, r, R) {
  const i = r.input, k = r.trick ||= fresh(); i.flip = i.whip = 0; i.pose = '';
  if (!r.air || r.crash > 0) { k.plan = null; return; }
  if (k.plan && !k.plan.kind && k.plan.t < 0.5 && airLeft(track, r) > 1.2) k.plan = null; // skimming the lip a moment before the real jump
  if (!k.plan) { const T = airLeft(track, r), p = R(), dir = R() < 0.5 ? -1 : 1; k.plan = { T, t: 0, dir, kind: T > 1.7 && p < 0.35 ? 'flip' : T > 1.2 && p < 0.8 ? 'whip' : T > 1.4 ? (p < 0.9 ? 'hands' : 'super') : '' }; }
  const p = k.plan; p.t += 1 / 120; const left = p.T - p.t; if (p.t < 0.12) return;
  if (p.kind === 'flip') { if (Math.abs(k.flip) < TAU * 0.72 && (left > 0.5 || Math.abs(k.flip) > 3)) i.flip = 1; } else if (p.kind === 'whip') i.whip = left > 0.62 ? p.dir * lerp(0.75, 1, clamp(p.T - 1.2, 0, 1)) : 0; else if (p.kind && left > 0.6) i.pose = p.kind;
}
