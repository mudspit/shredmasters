// Freestyle: tricks can be landed, a late one is a crash, and rivals land theirs.
import { Track, COURSES, rng } from '../src/track.js';
import { makeRider, stepRider, think } from '../src/sim.js';
import { trickStep, showOff, nameTrick } from '../src/tricks.js';
let bad = 0; const check = (ok, m) => { console.log(ok ? 'ok  ' : 'FAIL', m); if (!ok) bad++; };
const ramp = new Track(COURSES.rampage), hard = new Track(COURSES.hardline), dt = 1 / 120;
const jump = (t, name, v, act) => { // take the named jump doing whatever act(seconds in the air) says
  const o = t.airs.find((q) => q.name === name), r = makeRider(t, o.lip - 1.5, 0), ev = []; r.v = v; r.vy = v * o.kick; r.input.pedal = 1; let air = 0;
  for (let k = 0; k < 1500 && r.d < o.end + 6; k++) { Object.assign(r.input, { flip: 0, whip: 0, pose: '' }, act(r.air ? air : 0, r)); stepRider(t, r, dt); trickStep(t, r, dt); air = r.air ? air + dt : 0; ev.push(...r.events); r.events.length = 0; if (r.crash > 0) break; }
  return { crash: r.crashes > 0, trick: ev.find((e) => e[0] === 'trick')?.[1], bail: ev.find((e) => e[0] === 'bail')?.[1], flip: r.trick.flip };
};
const span = (a, b, x) => (t) => (t > a && t < b ? x : {});
let j = jump(ramp, 'The big one', 15, span(0.1, 1.1, { flip: 1 })); check(!j.crash && /Backflip/.test(j.trick?.name) && Math.abs(j.flip) < 0.1, `backflip off The big one: ${j.trick?.how} ${j.trick?.name} ${j.trick?.points}`);
j = jump(ramp, 'The big one', 15, span(0.1, 1.1, { flip: -1 })); check(!j.crash && /Frontflip/.test(j.trick?.name), `frontflip: ${j.trick?.name} ${j.trick?.points}`);
j = jump(ramp, 'The big one', 16, span(0.1, 2.15, { flip: 1 })); check(!j.crash && /Double/.test(j.trick?.name), `double backflip: ${j.trick?.name} ${j.trick?.points}`);
j = jump(ramp, 'Canyon gap', 17, span(0.1, 1.2, { whip: 1 })); check(!j.crash && /hip/.test(j.trick?.name), `whip over the canyon: ${j.trick?.name} ${j.trick?.points}`);
j = jump(ramp, 'Canyon gap', 17, span(0.1, 1.2, { pose: 'hands' })); check(!j.crash && j.trick?.name === 'No-hander', 'no-hander');
j = jump(hard, 'Road gap', 14, span(0.1, 1.5, { pose: 'super' })); check(!j.crash && j.trick?.name === 'Superman', 'superman over the road');
j = jump(ramp, 'The big one', 15, span(0.1, 1.1, { flip: 1, whip: 1 })); check(!j.crash && /\+/.test(j.trick?.name), `combo: ${j.trick?.name} ${j.trick?.points}`);
j = jump(ramp, 'Canyon gap', 17, (t) => (t > 0.1 ? { whip: 1 } : {})); check(j.crash && j.bail === 'Landed sideways!', 'holding a whip too long is a crash');
j = jump(ramp, 'Ridge drop', 13, (t) => (t > 0.65 ? { flip: 1 } : {})); check(j.crash && j.bail === 'Under-rotated!', 'a flip started too late is a crash');
j = jump(ramp, 'The big one', 15, () => ({ flip: 1 })); check(!j.trick, 'a brake held from before take-off does not start a flip');
j = jump(ramp, 'Canyon gap', 17, () => ({})); check(!j.crash && !j.trick, 'no trick, no points');
check(nameTrick(2, { whip: 1.3, hands: 0, super: 0 }).name === 'Double backflip + big whip', 'combo names read well');
for (const t of [ramp, hard]) { let done = {}, crashes = 0, laps = 6; for (let s = 1; s <= laps; s++) { const R = rng(s), r = makeRider(t, 2.2, 0, { ai: true, basePower: 1, miss: 0.07, home: 0 }); let time = 0; while (r.d < t.L && time < 200) { think(t, r, [r], r, dt, R); r.power = r.basePower; showOff(t, r, R); stepRider(t, r, dt); trickStep(t, r, dt); for (const [e, a] of r.events) if (e === 'trick') done[a.name] = (done[a.name] || 0) + 1; r.events.length = 0; time += dt; } crashes += r.crashes; }
  check(Object.values(done).reduce((a, b) => a + b, 0) > laps * 3 && crashes <= laps * 0.7, `${t.cfg.id}: AI tricks in ${laps} runs ${JSON.stringify(done)}, ${crashes} crashes`); }
process.exit(bad ? 1 : 0);
