// Shouts: only on big air, heckling only when riders are side by side, and not all the time.
import { Banter, BIG_AIR } from '../src/banter.js';
import { Track, COURSES, rng } from '../src/track.js';
import { makeRider, stepRider, think, collideRiders } from '../src/sim.js';
import { CAST } from '../src/voiceClips.js';
let bad = 0; const check = (ok, m) => { console.log(ok ? 'ok  ' : 'FAIL', m); if (!ok) bad++; };
for (const [who, set] of Object.entries(CAST)) check(set.hurt.length === 2 && set.air.length === 2 && set.oi.length && set.slow.length, `${who} has every Tagalog line`);
const flat = { ground: () => 0 }, mk = (o) => ({ x: 0, y: 0, d: 50, v: 10, crash: 0, air: false, ...o });
const run = (riders, secs, rnd = () => 0.1) => { const said = [], b = new Banter((r, m) => said.push([riders.indexOf(r), m]), rnd); for (let t = 5; t < 5 + secs; t += 1 / 60) b.step(flat, riders, riders[0], t, 1 / 60); return said; };
check(run([mk({ air: true, y: BIG_AIR - 0.1 })], 1).length === 0, 'a small hop is silent');
check(JSON.stringify(run([mk({ air: true, y: BIG_AIR + 0.1 })], 1)) === '[[0,"air"]]', 'a high jump is shouted once');
check(run([mk(), mk({ x: 4 })], 5).length === 0, 'no heckling from across the trail');
check(JSON.stringify(run([mk({ v: 9 }), mk({ x: 1 })], 3)) === '[[1,"slow"],[0,"oi"]]', 'the quicker one mocks, the slower one answers');
check(run([mk(), mk({ x: 1, crash: 1 })], 3).length === 0, 'nobody heckles a rider who is down');
for (const id of Object.keys(COURSES)) {
  const t = new Track(COURSES[id]), R = rng(4), dt = 1 / 120, n = { air: 0, oi: 0, slow: 0 }, mine = { ...n }; let time = 0;
  const rs = [1, 0.93, 0.98, 1.02, 1.05, 1.09].map((p, i) => makeRider(t, ...t.slots()[i], { ai: i > 0, basePower: p, miss: 0.07, tough: 0.7, home: 0 })), me = rs[0];
  const b = new Banter((r, m) => { if (Math.abs(r.d - me.d) > 40) return false; n[m]++; if (r === me) mine[m]++; return true; }, R);
  while (!me.finished && time < 400) {
    for (const r of rs) { if (r.d > t.L + 40) continue; think(t, r, rs, me, dt, R); r.bumpT = (r.bumpT || 0) - dt; stepRider(t, r, dt); r.events.length = 0; if (!r.finished && r.d >= t.L) r.finished = time; }
    collideRiders(rs); time += dt; b.step(t, rs, me, time, dt);
  }
  const all = n.air + n.oi + n.slow; check(all < time / 2, `${id}: ${time.toFixed(0)} s, all riders ${JSON.stringify(n)}, you ${JSON.stringify(mine)}`);
}
process.exit(bad ? 1 : 0);
