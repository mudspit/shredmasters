import { PGlite } from '@electric-sql/pglite';
import { top, post } from '../lib/board.js';
import { count } from '../lib/plays.js';
import { checkRider, version, COUNTRIES, STOCK } from '../src/boardRules.js';

let bad = 0;
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) bad++; };
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
const run = (key, name, t, extra = {}) => ({ key: key.repeat(32), name, country: 'PH', town: 'Santo Tomas', track: 'enduro', t, splits: [t * 0.33, t * 0.67], top: 15, crashes: 0, v: version('enduro'), ...extra });
let now = Date.now(); const send = (b, ip = '1.1.1.1') => post(q, b, ip, (now += 30000));

check((await top(q, 'enduro')).body.rows.length === 0, 'starts empty');
check((await send(run('a', 'Mud', 130))).body.you.rank === 1, 'first run ranks 1st');
check((await send(run('b', 'Spit', 120))).body.you.rank === 1, 'faster rider takes 1st');
check((await send(run('a', 'Mud', 140))).body.you.t === 130, 'a slower run keeps the best');
check((await send(run('a', 'Mud', 118))).body.you.rank === 1, 'a faster run replaces it');
check((await top(q, 'enduro')).body.rows.length === 2, 'one row per rider');
check((await send(run('c', 'm u d', 125))).status === 409, 'a taken name is refused');
check((await send(run('c', 'Cheat', 20))).status === 400, 'an impossible time is refused');
check((await send(run('c', 'Cheat', 125, { splits: [100, 40] }))).status === 400, 'bad splits are refused');
check((await send(run('c', 'Old', 125, { v: 'x' }))).status === 409, 'an old version of the trail is refused');
check((await send(run('c', 'Ok', 125, { town: '12 Main St' }))).status === 400, 'street numbers are refused');
const first = await post(q, run('d', 'Dee', 125), '9.9.9.9', now + 30000), again = await post(q, run('d', 'Dee', 119), '9.9.9.9', now + 31000);
check(first.status === 200 && again.status === 429, 'two posts a second apart are limited'); now += 60000;
let limited = 0; for (let i = 0; i < 12; i++) if ((await send(run('e', 'r' + i + 'x', 126, { key: String(100 + i).padStart(32, '0') }), '2.2.2.2')).status === 429) limited++;
check(limited === 2, 'one connection cannot mass-create riders');
const out = JSON.stringify((await top(q, 'enduro')).body);
check(!/key|ip_hash|aaaa/.test(out), 'the public board leaks no keys or addresses');
check(checkRider({ name: '<img src=x>', country: 'PH' }).error && checkRider({ name: 'Ana', country: 'ZZ' }).error, 'markup and made-up countries are refused');
check(COUNTRIES.includes('PH') && STOCK.power === 1 && STOCK.drag === 1, 'ranked bike is stock');
const pid = (n) => String(n).padStart(32, '0'), ride = (n, at, track = 'enduro', ip = '3.3.3.3') => count(q, { id: pid(n), track }, ip, at);
const t0 = Date.now() - 120000;
await ride(1, t0); await ride(1, t0 + 5000); await ride(1, t0 + 60000); await ride(2, t0, 'downhill');
let [s] = await q('select * from player_stats');
check(Number(s.all_time) === 2 && Number(s.today) === 2 && Number(s.last_10_minutes) === 2, 'two browsers count as two players');
check(Number(s.total_rides) === 3, 'a repeat within 20 seconds is not a new ride');
check((await ride(3, t0, 'nope')).status === 400 && (await count(q, { id: 'x', track: 'enduro' }, '1')).status === 400, 'bad counts are refused');
let blocked = 0; for (let i = 100; i < 302; i++) if ((await ride(i, t0, 'enduro', '4.4.4.4')).status === 429) blocked++;
check(blocked === 2, 'one connection cannot inflate the count without limit');
check((await q('select * from daily_players')).length === 1 && (await q('select * from trail_rides')).length === 2, 'daily and per-trail views work');
process.exit(bad ? 1 : 0);

// request guards
const { sameOrigin, ipToken } = await import('../lib/guard.js');
const asReq = (headers) => ({ headers });
if (!sameOrigin(asReq({ host: 'a.test' })) || !sameOrigin(asReq({ host: 'a.test', origin: 'https://a.test' })) || sameOrigin(asReq({ host: 'a.test', origin: 'https://b.test' })) || sameOrigin(asReq({ host: 'a.test', origin: 'null' }))) throw new Error('sameOrigin');
const ipReq = asReq({ 'x-real-ip': '1.2.3.4' });
if (ipToken(ipReq, 'k1') === ipToken(ipReq, 'k2') || ipToken(ipReq, 'k1') !== ipToken(ipReq, 'k1')) throw new Error('ipToken');
console.log('ok   request guards');
