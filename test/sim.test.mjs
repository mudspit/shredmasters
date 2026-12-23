// Races six AI riders down each course without graphics, and checks the basic hop.
import { Track, COURSES, rng } from '../src/track.js';
import { makeRider, stepRider, think, collideRiders } from '../src/sim.js';

let bad = 0;
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) bad++; };
for (const cfg of Object.values(COURSES)) {
  const t = new Track(cfg), R = rng(5), dt = 1 / 120;
  const n = {}; for (const i of t.items) n[i.type] = (n[i.type] || 0) + 1;
  console.log(cfg.id, n, 'gardens', t.gardens.length, 'rollers', t.rollers.length, 'drop', t.cy(t.L).toFixed(0));
  const riders = [0, 1, 2, 3, 4, 5].map((k) => makeRider(t, ...(t.single ? t.slots()[k] : [2 + (k % 2) * 4, ((k % 3) - 1) * 1.9]), { name: 'R' + k, ai: true, basePower: 0.86 + k * 0.05, miss: 0.08, tough: 0.7, home: 0 }));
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
{ // what the single-track trails promise
  const T = (id) => new Track(COURSES[id]), bends = (t) => { let n = 0, s = 0; for (let d = 40; d < t.L; d++) { const k = t.curvature(d), q = Math.abs(k) > 0.02 ? Math.sign(k) : s; if (q !== s) { n++; s = q; } } return n; }, drop = (t) => -t.cy(t.L) / t.L;
  const a = T('sipit'), b = T('skulls'), c = T('dausdos'), big = c.items.filter((o) => o.big && o.r > 2.2).length;
  check([a, b, c].every((t) => t.half < 1.2), 'one bike wide'); check(bends(a) > 28, `Sipit winds: ${bends(a)} bends`); check(a.gardens.filter((g) => g.roots).length > 8, `Sipit has ${a.gardens.filter((g) => g.roots).length} root sections`);
  check(b.ramps.length > 10, `3skulls has ${b.ramps.length} jumps`); check(drop(b) > 0.28 && drop(c) > 0.26, `steep: ${(drop(b) * 100).toFixed(0)}% and ${(drop(c) * 100).toFixed(0)}%, others ${(drop(T('skyline')) * 100).toFixed(0)}%`); check(big > 40, `Dausdos has ${big} huge rocks`);
  check([a, c].every((t) => t.items.every((o) => o.type !== 'tree' || Math.abs(t.lat(o.x, o.dd)) > t.half + 0.7)), 'no tree stands on the trail'); check(c.items.every((o) => !o.big || Math.abs(c.lat(o.x, o.dd)) > c.half + o.r * 0.85), 'no huge rock blocks it');
  for (const v of [8, 13, 17]) { const r = makeRider(c, c.lip - 9, 0); r.v = v; r.input.pedal = 1; let air = 0, y0 = c.cy(c.lip), low = 0; for (let k = 0; k < 900 && r.d < c.L + 10; k++) { stepRider(c, r, 1 / 120); if (r.air) { air = Math.max(air, r.airTime); low = y0 - r.y; } } check(!r.crashes && air > 1, `finish drop at ${Math.round(v * 3.6)} km/h: ${air.toFixed(1)} s of air, ${low.toFixed(0)} m down, lands upright`); }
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
