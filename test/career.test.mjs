// Medals, rewards, unlocking, upgrades and saved games.
import { Career, ORDER, PAR, PRICE, PAINTS, bikeStats } from '../src/career.js';
import { Track, COURSES } from '../src/track.js';
let bad = 0; const check = (ok, m) => { console.log(ok ? 'ok  ' : 'FAIL', m); if (!ok) bad++; };
const mem = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = String(v); } });
let m = mem(), c = new Career(m); const id = ORDER[3], next = ORDER[4];
check(ORDER.every((x) => COURSES[x]) && Object.keys(COURSES).length === ORDER.length, 'every trail is on the list');
check(ORDER.every((x) => PAR[x][0] < PAR[x][1] && PAR[x][1] < PAR[x][2] && PAR[x][3] < PAR[x][4] && PAR[x][4] < 1), 'times to beat are in order');
check(ORDER.filter((x) => !c.locked(x)).length === 9 && c.locked(next) === id, 'four trails, three single tracks and two freeride lines open at the start');
check(c.target(id).tier === 'bronze', 'first time to beat is bronze');
let r = c.finish(id, PAR[id][2] + 5, [1, 2], 0); check(!r.tier && r.bonus === 0 && c.locked(next), 'too slow: no medal, still locked');
r = c.finish(id, PAR[id][2], [40, 80], 1); check(r.tier === 'bronze' && r.bonus === 40 && r.podium === 30 && r.unlocked === next && r.newMedal, 'bronze pays, wins, unlocks');
r = c.finish(id, PAR[id][2] - 0.1, [40, 80], 0); check(r.bonus === 0 && !r.newMedal && r.record, 'same medal pays once');
r = c.finish(id, PAR[id][0], [39, 79], 0); check(r.bonus === 230 && r.newMedal, 'gold pays silver and gold');
r = c.finish(id, PAR[id][0] - 1, [38, 78], 0); check(r.bonus === 0 && c.target(id).name === 'your best' && c.target(id).splits[0] === 38, 'after gold you chase yourself');
r = c.finish(id, PAR[id][2], [1, 2], 0); check(r.bonus === 0 && !r.record && c.best(id) === PAR[id][0] - 1, 'a slower run changes nothing');
check(c.s.gold === 40 + 30 + 230, 'purse adds up'); check(c.upgrade('tyres') && c.s.gold === 250 && c.s.parts.tyres === 1, 'upgrade takes gold');
check(!c.usePaint('gold') === false && c.s.gold === 0 && !c.upgrade('drive') && !c.usePaint('red'), 'cannot overspend');
const d = new Career(m); check(JSON.stringify(d.s) === JSON.stringify(c.s), 'save and load match');
c.collect(5000); for (let i = 0; i < 9; i++) c.upgrade('drive'); check(c.s.parts.drive === PRICE.length && c.price('drive') === null, 'upgrades stop at the top level');
for (const junk of ['{', '5', 'null', '{"gold":-9,"parts":{"drive":99},"paints":["x"],"paint":"x","best":{"mesa":{"t":"a"}}}']) { const j = new Career(mem({ 'shred-save': junk })); check(j.s.gold === 0 && j.s.parts.drive <= 4 && PAINTS[j.s.paint] && !j.best('mesa'), 'survives a broken save ' + junk.slice(0, 12)); }
const s = bikeStats({ drive: 0, tyres: 0, fork: 0, brakes: 0, frame: 0 }); check(s.power === 1 && s.grip === 1 && s.tough === 1 && s.drag === 1 && s.spring === 0, 'a stock bike rides as before');
for (const x of ORDER) { const t = new Track(COURSES[x]); check(t.coins.length > 60 && t.coins.length < 170 && t.coins.every((k) => k.y > t.terrain(k.x, k.dd) + 0.3 && k.d < t.L), `${x}: ${t.coins.length} coins, all above ground`); }
process.exit(bad ? 1 : 0);
