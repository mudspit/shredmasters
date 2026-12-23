// Races six AI riders down each course without graphics, and checks the basic hop.
import { Track, COURSES, rng } from '../src/track.js';
import { makeRider, stepRider, think, collideRiders } from '../src/sim.js';

let bad = 0;
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) bad++; };
for (const cfg of Object.values(COURSES)) {
  const t = new Track(cfg), R = rng(5), dt = 1 / 120;
  const n = {}; for (const i of t.items) n[i.type] = (n[i.type] || 0) + 1;
  console.log(cfg.id, n, 'gardens', t.gardens.length, 'rollers', t.rollers.length, 'drop', t.cy(t.L).toFixed(0));
  const riders = [0, 1, 2, 3, 4, 5].map((k) => makeRider(t, 2 + (k % 2) * 4, ((k % 3) - 1) * 1.9, { name: 'R' + k, ai: true, basePower: 0.86 + k * 0.05, miss: 0.08, tough: 0.7, home: 0 }));
  let time = 0, bumps = {};
  while (time < 400 && riders.some((r) => !r.finished)) {
    for (const r of riders) {
      if (r.finished) continue;
      r.bumpT = (r.bumpT || 0) - dt;
      think(t, r, riders, riders[0], dt, R); stepRider(t, r, dt);
      for (const [e] of r.events) bumps[e] = (bumps[e] || 0) + 1; r.events.length = 0;
      if (r.d >= t.L) r.finished = time;
      if (!Number.isFinite(r.x + r.y + r.v)) { check(false, 'NaN'); process.exit(1); }
    }
    collideRiders(riders.filter((r) => !r.finished)); time += dt;
  }
  for (const r of riders) console.log(' ', r.name, r.finished.toFixed(1) + 's', 'max', (r.maxV * 3.6).toFixed(0) + 'km/h', 'crashes', r.crashes, 'air', r.bestAir.toFixed(2));
  console.log('  events', bumps);
  check(riders.every((r) => r.finished), cfg.id + ': all finish');
  check(riders.reduce((a, r) => a + r.crashes, 0) < 14, cfg.id + ': rivals mostly stay upright');
}
{ // a hop clears a log, riding straight in does not
  const t = new Track(COURSES.enduro), log = t.items.find((o) => o.type === 'log');
  for (const hop of [true, false]) {
    const r = makeRider(t, log.d - 8, 0); r.v = 8; let hits = 0;
    for (let k = 0; k < 240; k++) { r.input.hop = hop && log.d - r.d < 2.8; stepRider(t, r, 1 / 120); hits += r.events.filter((e) => e[0] === 'log').length; r.events.length = 0; }
    check(hop ? hits === 0 : hits === 1, `log ${hop ? 'cleared by hop' : 'hit without hop'}`);
  }
}
process.exit(bad ? 1 : 0);
