// Big-mountain courses, drawn by hand piece by piece instead of at random.
// run:  [metres, slope, extras]      turn: [metres, new heading, slope]
// drop: [cliff height, landing slope, landing metres, extras]   gap: [metres across, metres down, landing slope, landing metres, extras]
// extras: kick (lip angle, up is positive), lip (metres), deep (canyon depth), deck (timber take-off), road, table (timber or dirt landing), name
import { clamp, lerp, smooth, vnoise } from './track.js';

export const RAMPAGE = [
  ['run', 46, 0.12], ['drop', 4.5, 0.55, 22, { name: 'Ridge drop' }], ['run', 16, 0.16], ['turn', 30, 0.5, 0.2], ['run', 10, 0.12],
  ['drop', 7.5, 0.62, 38, { name: 'Sandstone ledge' }], ['run', 20, 0.02], ['turn', 34, -0.35, 0.14], ['run', 8, 0.2], ['run', 20, 0.92, { chute: 1 }], ['run', 26, 0.04], ['turn', 32, 0.3, 0.12], ['run', 26, 0.42],
  ['gap', 19, 7, 0.55, 36, { kick: 0.2, deep: 46, deck: 1, name: 'Canyon gap' }], ['run', 30, 0.02], ['turn', 36, -0.45, 0.1], ['run', 14, 0.12, { rocks: 1 }], ['turn', 30, 0.1, 0.15], ['run', 12, 0.12],
  ['drop', 11, 0.68, 54, { deck: 1, name: 'The big one' }], ['run', 28, 0], ['turn', 36, 0.5, 0.1], ['run', 12, 0.25], ['drop', 5, 0.55, 20, { name: 'Double drop' }], ['run', 7, 0.18], ['drop', 6, 0.6, 28, {}], ['run', 24, 0.02],
  ['turn', 34, -0.2, 0.12], ['run', 18, 0.85, { chute: 1 }], ['run', 14, 0.18],
  ['gap', 20, 17, 0.66, 44, { kick: 0.08, deep: 62, name: 'Cathedral gap' }], ['run', 36, 0], ['turn', 36, -0.5, 0.1], ['run', 12, 0.12, { rocks: 1 }], ['turn', 32, 0.05, 0.14], ['run', 26, 0.4],
  ['gap', 15, 4, 0.5, 30, { kick: 0.34, deep: 7, name: 'Hip' }], ['run', 26, 0.04], ['turn', 34, 0.4, 0.12], ['run', 14, 0.14], ['drop', 9, 0.64, 44, { name: 'Red wall' }], ['run', 24, 0.04], ['turn', 32, 0, 0.12], ['run', 27, 0.4],
  ['gap', 22, 6, 0.55, 38, { kick: 0.32, deep: 24, deck: 1, name: 'Last canyon' }], ['run', 30, 0.05], ['run', 62, 0.03],
];
export const HARDLINE = [
  ['run', 46, 0.14], ['turn', 26, 0.5, 0.2], ['run', 22, 0.2, { garden: 1 }], ['turn', 26, -0.5, 0.2], ['run', 10, 0.24, { rocks: 1 }], ['drop', 3.5, 0.5, 18, { name: 'Off the wall' }], ['run', 12, 0.12], ['turn', 24, 0.4, 0.18], ['run', 8, 0.2], ['turn', 24, -0.35, 0.18], ['run', 18, 0.22, { roots: 1 }], ['turn', 26, 0.2, 0.16], ['run', 12, 0.14],
  ['drop', 7, 0.6, 40, { deck: 1, table: 1, name: 'Rock drop' }], ['run', 14, 0.02], ['turn', 34, -0.5, 0.06], ['run', 27, 0.4],
  ['gap', 17, 4.5, 0.5, 34, { kick: 0.26, deep: 10, deck: 1, name: 'The Cannon' }], ['run', 24, 0.03], ['run', 26, 0.34],
  ['gap', 12, -2.2, 0.42, 28, { kick: 0.62, lip: 9, deep: 4, name: 'Step-up' }], ['run', 18, 0.05], ['turn', 32, 0.3, 0.1], ['run', 12, 0.12], ['drop', 9, 0.64, 44, { name: 'Step-down' }], ['run', 24, 0.02],
  ['turn', 28, -0.35, 0.14], ['run', 26, 0.2, { roots: 1 }], ['turn', 24, 0.45, 0.18], ['run', 24, 0.18, { garden: 1 }], ['turn', 24, -0.4, 0.18], ['run', 14, 0.2, { log: 1 }], ['turn', 24, 0.35, 0.18], ['run', 18, 0.24, { roots: 1 }], ['turn', 28, 0, 0.14], ['run', 16, 0.2],
  ['gap', 14, 17, 0.72, 46, { kick: 0.02, deep: 17, deck: 1, road: 1, name: 'Road gap' }], ['run', 30, 0], ['turn', 36, 0.4, 0.08], ['run', 10, 0.16, { rocks: 1 }], ['turn', 32, 0, 0.14], ['run', 30, 0.42],
  ['gap', 22, 2.5, 0.5, 34, { kick: 0.46, lip: 7, deep: 5, name: 'Ninety-footer' }], ['run', 28, 0.3], ['gap', 21, 3.5, 0.5, 34, { kick: 0.42, lip: 7, deep: 5, name: 'Second double' }], ['run', 26, 0.16], ['gap', 18, 3, 0.5, 30, { kick: 0.4, lip: 7, deep: 4, name: 'Finish jump' }], ['run', 82, 0.03],
];

// Baloc Trail: single track through green hills. Sharp S-bends both ways, three climbs, and one big jump at the line.
const bends = (n, len, swing, slope, extras) => Array.from({ length: n }, (_, i) => ['turn', len, i % 2 ? -swing : swing, slope, extras]);
export const BALOC = [
  ['run', 46, 0.14], ...bends(6, 26, 0.8, 0.17), ['turn', 24, 0, 0.1],
  ['run', 62, -0.12, { climb: 1 }], ['turn', 30, 0.45, -0.1], ['turn', 30, 0, -0.08],
  ['run', 16, 0.16], ['run', 18, 0.2, { roots: 1 }], ...bends(6, 24, 0.82, 0.18), ['turn', 24, 0, 0.14], ['run', 20, 0.16, { rocks: 1 }],
  ['run', 56, -0.13, { climb: 1 }], ['turn', 30, -0.5, -0.11], ['turn', 30, 0, -0.08],
  ['run', 20, 0.18], ['run', 18, 0.22, { garden: 1 }], ...bends(5, 26, 0.78, 0.17), ['turn', 26, 0, 0.14], ['run', 14, 0.18, { log: 1 }],
  ['run', 22, 0.12, { warp: 1 }], ...bends(10, 24, 0.8, 0.14, { warp: 1 }), ['turn', 24, 0, 0.12, { warp: 1 }], ['run', 16, 0.1, { warp: 1 }], // the hyperspeed gully: ten switchbacks flat out, and the climb after takes the speed back off
  ['run', 54, -0.14, { climb: 1 }], ['turn', 30, 0.4, -0.1], ['turn', 30, 0, -0.06],
  ['run', 16, 0.2], ...bends(4, 26, 0.75, 0.2), ['turn', 28, 0, 0.18], ['run', 56, 0.34],
  ['gap', 20, 5, 0.5, 28, { kick: 0.34, lip: 7, deep: 9, deck: 1, name: 'Finish jump' }], ['run', 8, 0.04],
];

const HARD = { drop: { kick: -0.12, lip: 5 }, gap: { kick: 0.2, lip: 6 } };
export const lineLength = (line) => line.reduce((n, p) => n + size(p), 0);
const size = ([kind, a, b, c, e, f]) => (kind === 'run' || kind === 'turn' ? a : kind === 'drop' ? HARD.drop.lip + c : (f?.lip ?? HARD.gap.lip) + a + e);

// Fills in track.xs, track.ys (0.25 m tables), the smooth hillside behind them, and the list of things to fly off.
export function layLine(track) {
  const N = Math.ceil((track.L + 400) * 4), H = new Float64Array(N), K = [[-80, 0]], at = (d) => Math.round((d + 70) * 4);
  let d = 0, h = 0, s = 0.12, head = 0; track.airs = []; track.runs = [];
  const roll = (len, to, ease = 9) => { const s0 = s, n = Math.round(len * 4); for (let i = 1; i <= n; i++) { s = lerp(s0, to, smooth(0, Math.min(ease, len), i / 4)); h -= s / 4; H[at(d) + i] = h; } d += n / 4; };
  for (const p of track.cfg.line) {
    const [kind, a, b, c, e] = p;
    if (kind === 'run') { const o = c || {}, d0 = d; roll(a, b, o.chute ? 5 : 9); track.runs.push({ d0, d1: d, slope: b, ...o }); continue; }
    if (kind === 'turn') { const d0 = d; K.push([d, head]); roll(a, c); head = b; K.push([d, head]); if (e) track.runs.push({ d0, d1: d, slope: c, ...e }); continue; }
    const o = { ...HARD[kind], ...(kind === 'drop' ? c && e : p[5]) }, start = d;
    roll(o.lip, -o.kick, o.lip);
    const lip = d, top = h, i0 = at(d);
    if (kind === 'drop') { // straight off a cliff onto a slope that starts at its foot
      const slope = b, len = c; for (let i = 1; i <= len * 4; i++) { const u = i / 4; H[i0 + i] = top - a * smooth(0, 0.6, u) - slope * u; }
      d = lip + len; h = top - a - slope * len; s = slope; track.airs.push({ ...o, kind, start, lip, land: lip + 0.6, end: d, top, h: a, slope });
    } else {
      const [, w, fall, slope, len] = p, deep = o.deep, land = top - fall;
      for (let i = 1; i <= w * 4; i++) { const u = i / 4, wall = smooth(0, 1.5, u), far = smooth(w - 2.2, w, u), floor = Math.min(top, land) - deep + (vnoise((lip + u) * 0.5, 4) - 0.5) * Math.min(2.5, deep * 0.12) * (o.road ? 0 : 1); H[i0 + i] = lerp(lerp(top, floor, wall), land, far); }
      for (let i = 1; i <= len * 4; i++) H[i0 + w * 4 + i] = land - slope * (i / 4);
      d = lip + w + len; h = land - slope * len; s = slope; track.airs.push({ ...o, kind, start, lip, land: lip + w, end: d, top, h: fall, w, slope });
    }
  }
  K.push([d, head], [track.L + 400, 0]); if (K.at(-2)[0] < track.L + 1) K.at(-2)[1] = head;
  for (let i = at(d) + 1; i < N; i++) { s = lerp(s, 0.03, 0.05); h -= s / 4; H[i] = h; }
  for (let i = 0; i < at(0); i++) H[i] = -0.12 * (i / 4 - 70); H[at(0)] = 0;
  track.ys = H; const sum = new Float64Array(N + 1); for (let i = 0; i < N; i++) sum[i + 1] = sum[i] + H[i];
  track.hill = new Float64Array(N); for (let i = 0; i < N; i++) { const r = Math.min(160, i, N - 1 - i); track.hill[i] = (sum[i + r + 1] - sum[i - r]) / (2 * r + 1); }
  let k = 0; track.xs = track.table((q) => { while (K[k + 1][0] < q) k++; const [a, h0] = K[k], [z, h1] = K[k + 1]; return Math.tan(lerp(h0, h1, smooth(a, z, q))); });
  for (const o of track.airs) if (o.kind === 'gap') for (o.v = 8; o.v < 24; o.v += 0.25) { // slowest speed that clears it, plus a little
    const from = o.deck ? o.lip + 2.6 : o.lip, y0 = o.top + (from - o.lip) * o.kick; let u = 0.5; while (u < 90 && y0 + o.kick * u - 4.905 * (u / o.v) ** 2 > H[at(from + u)]) u += 0.25;
    if (from + u > o.land + 0.5) { o.v += 3; break; }
  }
  for (const o of track.airs) if (o.deck) o.board = { d0: o.lip - 7, d1: o.lip + (o.kind === 'drop' ? 3.2 : 2.6), hw: 1.35 }; // timber sticking out over the edge
}
export function deckY(track, o, d) { return d <= o.lip ? track.cy(d) + 0.05 : o.top + 0.05 + o.kick * (d - o.lip); }

// Rocks, roots and logs that belong to a run.
export function dress(track, R, add) {
  track.warps = track.runs.filter((r) => r.warp).reduce((all, r) => { const w = all.at(-1); if (w && r.d0 < w.d1 + 0.5) w.d1 = r.d1; else all.push({ d0: r.d0, d1: r.d1 }); return all; }, []).map((w) => ({ d0: w.d0 + 8, d1: w.d1 - 4 }));
  for (const r of track.runs) {
    if (r.roots) track.gardens.push({ d0: r.d0 + 1, d1: r.d1 - 1, roots: true });
    if (r.garden) track.gardens.push({ d0: r.d0 + 2, d1: r.d1 - 2 });
    if (r.log) add({ type: 'log', top: 0.34 }, (r.d0 + r.d1) / 2, 0);
    if (r.rocks) { const side = R() < 0.5 ? -1 : 1; for (const [i, d] of [[1, r.d0 + 2], [-1, r.d1 - 3]]) add({ type: 'rock', r: lerp(0.34, 0.48, R()), v: (R() * 3) | 0, rot: R() * 6 }, d, side * i * (track.half + lerp(-0.12, 0.1, R()))); }
  }
}

// Desert ridge: on each side the ground is either a banded wall going up or a stack of cliffs going down.
export function ridge(track, x, d, a, sg, h) {
  const e = track.half, n = vnoise(d * 0.013, sg * 7 + 33), flat = smooth(track.L - 75, track.L - 25, d) + smooth(12, -8, d), open = smooth(0.4, 0.56, n), top = 0.75 + 0.6 * vnoise(d * 0.017, sg * 5 + 61);
  const q = e + 0.9 + 2.6 * vnoise(d * 0.09, sg * 3 + 12) + flat * 9, w = e + 2.6 + 5 * vnoise(d * 0.05, sg * 3 + 29) + flat * 9;
  const down = -(8 * smooth(q, q + 2, a) + 12 * smooth(q + 5, q + 8, a) + 16 * smooth(q + 14, q + 19, a) + 22 * smooth(q + 34, q + 44, a)) * top - Math.max(0, a - q) * 0.22;
  const up = (6 * smooth(w, w + 2.2, a) + 8 * smooth(w + 5, w + 8, a) + 11 * smooth(w + 15, w + 20, a) + 14 * smooth(w + 36, w + 46, a)) * top;
  const rough = (vnoise(x * 0.11, d * 0.11) - 0.5) * Math.min(Math.max(0, a - e - 0.6) * 0.35, 3) + (vnoise(x * 0.45 + 9, d * 0.45) - 0.5) * Math.min(Math.max(0, a - e - 0.6) * 0.25, 0.7);
  return h + lerp(up, down, open) * (1 - 0.75 * clamp(flat, 0, 1)) + rough - 190 * smooth(150, 310, a); // the plateau ends before the mesh does
}
