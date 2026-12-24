// The two big-mountain tracks: every jump can be made, coming up short is survivable, and nobody gets stuck in a canyon.
import { Track, COURSES } from '../src/track.js';
import { makeRider, stepRider } from '../src/sim.js';
let bad = 0; const check = (ok, m) => { console.log(ok ? 'ok  ' : 'FAIL', m); if (!ok) bad++; };
for (const id of ['rampage', 'hardline', 'baloc']) {
  const t = new Track(COURSES[id]);
  check(t.airs.every((o, i) => !i || o.start >= t.airs[i - 1].end - 0.01), `${id}: ${t.airs.length} jumps and drops, none overlap`);
  check(t.airs.every((o) => { for (let d = o.lip - 8; d < o.end; d += 2) if (Math.abs(t.curvature(d)) > 0.004) return false; return true; }), `${id}: every flight is straight`);
  for (const o of t.airs) {
    const go = (v, limit = 14) => { const r = makeRider(t, o.lip - 0.5, 0); r.v = v; r.vy = v * o.kick; r.input.pedal = 1; let time = 0; while (r.d < o.end + 3 && time < limit) { stepRider(t, r, 1 / 120); r.events.length = 0; time += 1 / 120; } return { ...r, time }; };
    const vs = o.kind === 'gap' ? [o.v, o.v + 3.5] : [6, 13, 17]; check(vs.every((v) => go(v).crashes === 0), `${id}: ${o.name || 'second drop'} rides clean at ${vs.map((v) => Math.round(v * 3.6)).join(' and ')} km/h`);
    if (o.kind === 'gap') { const s = go(5); check(s.crashes > 0 && s.d >= o.end, `${id}: ${o.name} too slow is a crash, then back on the trail`); }
  }
}
check(COURSES.rampage.solo === true && !COURSES.hardline.solo, 'Rampage is solo only');
{ const t = new Track(COURSES.baloc), climbs = t.runs.filter((r) => r.climb);
  check(climbs.length === 3 && climbs.every((r) => t.cy(r.d1) > t.cy(r.d0) + 4), `baloc: three climbs (${climbs.map((r) => (t.cy(r.d1) - t.cy(r.d0)).toFixed(1) + ' m').join(', ')})`);
  check(t.airs.length === 1 && t.L - t.airs[0].lip < 60, 'baloc: the one big jump is at the finish'); }

{ // the hyperspeed gully on Baloc Trail pushes a coasting rider along
  const { makeRider, stepRider } = await import('../src/sim.js');
  const { Track, COURSES } = await import('../src/track.js');
  const t = new Track(COURSES.baloc), w = t.warps[0], r = makeRider(t, w.d0, 0); r.v = 8; let wide = 0;
  let top = 0, hits = 0; for (let i = 0; i < 120 * 25 && r.d < w.d1; i++) { stepRider(t, r, 1 / 120); top = Math.max(top, r.v); hits += r.events.filter(([e]) => e === 'warp').length; r.events.length = 0; wide = Math.max(wide, Math.abs(t.lat(r.x, r.d))); }
  let flips = 0, last = 0; for (let d = w.d0; d < w.d1; d += 2) { const s = Math.sign(t.yaw(d)); if (Math.abs(t.yaw(d)) > 0.5 && s !== last) { flips++; last = s; } }
  const ok = top > 19 && hits === 1 && !r.crashes && r.d >= w.d1 && wide < 1.3 && flips >= 9; console.log(ok ? 'ok   baloc: hyperspeed gully: ' + flips + ' switchbacks at up to ' + Math.round(top * 3.6) + ' km/h, ' + wide.toFixed(2) + ' m off line' : 'FAIL baloc: hyperspeed gully'); if (!ok) bad++;
}
process.exit(bad ? 1 : 0);
