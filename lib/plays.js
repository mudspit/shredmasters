// Anonymous player counts. One row per browser, per trail, per day (Philippine time). Read them from the views below.
import { createHash } from 'node:crypto';
import { ORDER } from '../src/career.js';

const day = "(now() at time zone 'Asia/Manila')::date";
const SCHEMA = [
  `create table if not exists plays (day date not null, player text not null, track text not null, rides int not null default 1,
    seen timestamptz not null, ip_hash text not null, primary key (day, player, track))`,
  'create index if not exists plays_ip on plays (day, ip_hash)',
  `create or replace view player_stats as select
    count(distinct player) filter (where seen > now() - interval '10 minutes') as last_10_minutes,
    count(distinct player) filter (where day = ${day}) as today,
    count(distinct player) filter (where day > ${day} - 7) as last_7_days,
    count(distinct player) filter (where day > ${day} - 30) as last_30_days,
    count(distinct player) as all_time, coalesce(sum(rides), 0) as total_rides from plays`,
  'create or replace view daily_players as select day, count(distinct player) as players, sum(rides) as rides from plays group by day order by day desc',
  'create or replace view trail_rides as select track, count(distinct player) as players, sum(rides) as rides from plays group by track order by rides desc',
];
const ready = new WeakMap();
const setup = (q) => { if (!ready.has(q)) ready.set(q, (async () => { for (const s of SCHEMA) await q(s); })().catch((e) => { ready.delete(q); throw e; })); return ready.get(q); };
const purged = new WeakMap(); // once a day per server instance is plenty
const hash = (v) => createHash('sha256').update(v).digest('hex');

export async function count(q, body, ip, now = Date.now()) {
  const { id, track } = body && typeof body === 'object' ? body : {};
  if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id) || !ORDER.includes(track)) return { status: 400, body: { error: 'Bad request.' } };
  await setup(q);
  const today = new Date(now + 8 * 3600e3).toISOString().slice(0, 10), player = hash(id), ipHash = hash(`shred:${today}:${ip}`), at = new Date(now).toISOString();
  if (purged.get(q) !== today) {
    await q(`update plays set ip_hash = '' where ip_hash <> '' and day < $1`, [today]);
    purged.set(q, today);
  }
  const [{ n }] = await q('select count(distinct player) as n from plays where day = $1 and ip_hash = $2 and player <> $3', [today, ipHash, player]);
  if (Number(n) >= 200) return { status: 429, body: { error: 'Too many players from this connection.' } }; // stops a script inflating the count
  await q(`insert into plays (day, player, track, seen, ip_hash) values ($1,$2,$3,$4,$5)
    on conflict (day, player, track) do update set rides = plays.rides + 1, seen = excluded.seen
    where excluded.seen - plays.seen > interval '20 seconds'`, [today, player, track, at, ipHash]);
  return { status: 200, body: { ok: true } };
}
