// Leaderboard storage. `q(sql, params)` returns rows: Neon in production, an in-memory Postgres in tests.
import { createHash } from 'node:crypto';
import { checkRider, checkRun, version } from '../src/boardRules.js';
import { ORDER } from '../src/career.js';

const SCHEMA = [
  `create table if not exists riders (id serial primary key, key_hash text not null unique, name text not null, name_key text not null unique,
    country text not null, town text not null default '', ip_hash text not null, created timestamptz not null default now(), last_post timestamptz)`,
  `create table if not exists times (track text not null, version text not null, rider int not null references riders(id) on delete cascade,
    t int not null, s1 int not null, s2 int not null, top int not null, crashes int not null, set_at timestamptz not null default now(), primary key (track, version, rider))`,
  'create index if not exists times_board on times (track, version, t)',
];
const ready = new WeakMap();
const setup = (q) => { if (!ready.has(q)) ready.set(q, (async () => { for (const s of SCHEMA) await q(s); })().catch((e) => { ready.delete(q); throw e; })); return ready.get(q); };
const hash = (v) => createHash('sha256').update(v).digest('hex');
const reply = (status, body) => ({ status, body });
const row = (r) => ({ rank: Number(r.rank), name: r.name, country: r.country, town: r.town, t: r.t / 100, splits: [r.s1 / 100, r.s2 / 100] });
const RANKED = `select rank() over (order by x.t) as rank, x.t, x.s1, x.s2, x.set_at, x.rider, r.name, r.country, r.town
  from times x join riders r on r.id = x.rider where x.track = $1 and x.version = $2`;

export async function top(q, track) {
  if (!ORDER.includes(track)) return reply(400, { error: 'Unknown trail.' });
  await setup(q);
  const rows = await q(`${RANKED} order by x.t, x.set_at limit 100`, [track, version(track)]);
  return reply(200, { track, rows: rows.map(row) });
}

export async function post(q, body, ip, now = Date.now()) {
  const { key, v, ...run } = body && typeof body === 'object' ? body : {};
  if (typeof key !== 'string' || !/^[0-9a-f]{32}$/.test(key)) return reply(400, { error: 'Missing rider key.' });
  const who = checkRider(run), ride = checkRun(run);
  if (who.error || ride.error) return reply(400, { error: who.error || ride.error });
  if (v !== version(ride.track)) return reply(409, { error: 'The game was updated. Reload the page to post times.' });
  await setup(q);
  const keyHash = hash(key), ipHash = hash('shred:' + ip), nameKey = who.name.toLowerCase().replace(/[ _.-]/g, ''), at = new Date(now).toISOString();
  await q(`update riders set ip_hash = '' where ip_hash <> '' and created < $1::timestamptz - interval '1 day'`, [at]);
  let [me] = await q('select id, last_post from riders where key_hash = $1', [keyHash]);
  const [taken] = await q('select key_hash from riders where name_key = $1', [nameKey]);
  if (taken && taken.key_hash !== keyHash) return reply(409, { error: 'That name is taken.', taken: true });
  if (me?.last_post && now - new Date(me.last_post).getTime() < 20000) return reply(429, { error: 'Too many posts. Try again in a moment.' });
  if (!me) {
    const [{ n }] = await q(`select count(*) as n from riders where ip_hash = $1 and created > $2::timestamptz - interval '1 hour'`, [ipHash, at]);
    if (Number(n) >= 10) return reply(429, { error: 'Too many new riders from this connection. Try later.' });
    [me] = await q('insert into riders (key_hash, name, name_key, country, town, ip_hash, created, last_post) values ($1,$2,$3,$4,$5,$6,$7,$7) returning id', [keyHash, who.name, nameKey, who.country, who.town, ipHash, at]);
  } else await q('update riders set name = $2, name_key = $3, country = $4, town = $5, last_post = $6 where id = $1', [me.id, who.name, nameKey, who.country, who.town, at]);
  await q(`insert into times (track, version, rider, t, s1, s2, top, crashes, set_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    on conflict (track, version, rider) do update set t = excluded.t, s1 = excluded.s1, s2 = excluded.s2, top = excluded.top, crashes = excluded.crashes, set_at = excluded.set_at
    where excluded.t < times.t`, [ride.track, v, me.id, ride.t, ride.s1, ride.s2, ride.top, ride.crashes, at]);
  const [mine] = await q(`select * from (${RANKED}) b where rider = $3`, [ride.track, v, me.id]);
  const board = await top(q, ride.track);
  return reply(200, { you: row(mine), rows: board.body.rows });
}
