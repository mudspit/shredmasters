// The game's side of the leaderboard: who this rider is, posting a run, and drawing the tables.
import { COUNTRIES, checkRider } from './boardRules.js';

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
function key() {
  let k = get('shred-rider-key');
  if (!/^[0-9a-f]{32}$/.test(k || '')) { k = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); put('shred-rider-key', k); }
  return (mine ||= k);
}
let mine;
export function rider() { try { const r = checkRider(JSON.parse(get('shred-rider'))); return r.error ? null : r; } catch { return null; } }
const save = (r) => put('shred-rider', JSON.stringify(r));

async function call(url, init) {
  let res; try { res = await fetch(url, init); } catch { throw new Error('No connection to the leaderboard.'); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || 'The leaderboard is not available.');
  return data;
}
export const fetchTop = (track) => call('/api/scores?track=' + encodeURIComponent(track));
export async function sendRun(who, run) {
  const data = await call('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key(), ...who, ...run }) });
  save(who); return data;
}

// Tells the server a ride started, under a random number that is not linked to any name. Failing is fine.
export function countRide(track) {
  let id = get('shred-player');
  if (!/^[0-9a-f]{32}$/.test(id || '')) { id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); put('shred-player', id); }
  fetch('/api/play', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, track }), keepalive: true }).catch(() => {});
}

const names = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; } })();
const countryName = (c) => names?.of(c) || c;
export function fillCountries(select, value) {
  const guess = value || navigator.language?.split('-')[1]?.toUpperCase();
  select.replaceChildren(new Option('Choose…', ''), ...COUNTRIES.map((c) => [countryName(c), c]).sort((a, b) => a[0].localeCompare(b[0])).map(([n, c]) => new Option(n, c)));
  select.value = COUNTRIES.includes(guess) ? guess : '';
}
// Names come from strangers, so they only ever go in as text, never as markup.
export function drawTable(table, rows, fmt, you) {
  table.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr'); if (you && r.name === you) tr.className = 'me';
    for (const v of [r.rank, r.name, [r.town, countryName(r.country)].filter(Boolean).join(', '), fmt(r.t)]) tr.insertCell().textContent = v;
    return tr;
  }));
}
