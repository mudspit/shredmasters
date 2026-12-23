// Solo runs with a clumsy keyboard rider, to set medal times. node test/pace.mjs [course]
import { Track, COURSES, rng } from '../src/track.js';
import { makeRider, stepRider, think } from '../src/sim.js';
import { bikeStats } from '../src/career.js';
const dt = 1 / 120, lv = (n) => bikeStats({ drive: n, tyres: n, fork: n, brakes: n, frame: n });
export function solo(id, n, seed, miss, lag = 24) {
  const t = new Track(COURSES[id]), R = rng(seed), me = makeRider(t, 2.2, 0, { miss, home: 0 }, lv(n)), q = [], taken = [], sp = []; let time = 0;
  while (me.d < t.L && time < 300) {
    think(t, me, [me], me, dt, R); me.power = me.basePower; const i = me.input;
    q.push([Math.abs(i.steer) > 0.35 ? Math.sign(i.steer) : 0, i.brake > 0.25 ? 1 : 0]); const [s, b] = q.length > lag ? q.shift() : [0, 0]; i.steer = s; i.brake = b; i.pedal = b ? 0 : 1;
    i.sprint = me.stamina > 40 || (me.sp && me.stamina > 5); me.sp = i.sprint;
    stepRider(t, me, dt); me.events.length = 0; for (const c of t.coinsAt(me, taken)) taken[c] = 1; time += dt;
    for (const k of [0, 1]) if (!sp[k] && me.d > (t.L * (k + 1)) / 3) sp[k] = time;
  }
  return { time, crashes: me.crashes, coins: taken.filter(Boolean).length, all: t.coins.length, sp };
}
if (process.argv[1].endsWith('pace.mjs')) for (const id of process.argv[2] ? [process.argv[2]] : Object.keys(COURSES)) {
  const out = []; let sp = [0, 0];
  for (const n of [0, 2, 4]) { const rs = [1, 2, 3, 4, 5, 6].map((s) => solo(id, n, s, 0.12)).sort((a, b) => a.time - b.time); if (n === 2) sp = [0, 1].map((k) => (rs.reduce((a, r) => a + r.sp[k] / r.time, 0) / 6).toFixed(3));
    out.push(`L${n} best ${rs[0].time.toFixed(1)} mid ${rs[2].time.toFixed(1)} worst ${rs[5].time.toFixed(1)} cr ${rs.map((r) => r.crashes)} coins ${(rs.reduce((a, r) => a + r.coins, 0) / 6).toFixed(0)}/${rs[0].all}`); }
  console.log(id.padEnd(9), out.join(' | '), 'splits', sp.join(' '));
}
