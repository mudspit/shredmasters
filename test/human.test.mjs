// Rough stand-in for a person on a keyboard: all-or-nothing steering, 0.2 s late, misses some hops.
import { Track, COURSES, rng } from '../src/track.js';
import { makeRider, stepRider, think, collideRiders } from '../src/sim.js';
const dt = 1 / 120;
for (const cfg of Object.values(COURSES).filter((c) => !process.argv[2] || c.id === process.argv[2])) for (const [label, miss, brakes] of [['decent', 0.15, true], ['beginner', 0.4, true], ['never brakes', 0.3, false]]) {
  const out = [];
  for (let seed = 1; seed <= 3; seed++) {
    const t = new Track(cfg), R = rng(seed), base = [1, 0.93, 0.98, 1.02, 1.05, 1.09], grips = [1, 0.98, 1, 1.04, 1, 1.06];
    const rs = base.map((p, i) => makeRider(t, i ? 2 + (i > 2) * 4 : 2.2, [0, -1.9, 1.9, -1.9, 1.9, 0][i], { ai: i > 0, basePower: p, grip: grips[i], miss: i ? 0.07 : miss, tough: i ? 0.7 : 1, home: 0 }));
    const me = rs[0], q = []; let time = 0;
    while (!me.finished && time < 400) {
      for (const r of rs) {
        if (r.d > t.L + 40) continue;
        think(t, r, rs, me, dt, R);
        if (r === me) {
          r.power = 1; const i = r.input;
          q.push([Math.abs(i.steer) > 0.35 ? Math.sign(i.steer) : 0, brakes && i.brake > 0.25 ? 1 : 0]);
          const [s, b] = q.length > 24 ? q.shift() : [0, 0]; i.steer = s; i.brake = b; i.pedal = b ? 0 : 1;
        }
        r.bumpT = (r.bumpT || 0) - dt; stepRider(t, r, dt); r.events.length = 0;
        if (!r.finished && r.d >= t.L) r.finished = time;
      }
      collideRiders(rs); time += dt;
    }
    out.push(`P${1 + rs.filter((r) => r !== me && r.finished && r.finished < me.finished).length} ${time.toFixed(0)}s ${me.crashes}cr [${rs.slice(1).map((r) => (r.d - me.d).toFixed(0))}]m`);
  }
  console.log(cfg.id.padEnd(9), label.padEnd(13), out.join(' | '));
}
