// Rules of the online leaderboard, shared by the game and the server so both judge a run the same way.
import { COURSES } from './track.js';
import { ORDER, PAR, bikeStats } from './career.js';

export const STOCK = bikeStats({ drive: 0, tyres: 0, fork: 0, brakes: 0, frame: 0 }); // every ranked run uses the same bike
export const COUNTRIES = 'AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW'.split(' ');

// A board belongs to one layout of a trail: change the trail and it starts a new board. Bump RULES when the physics changes.
const RULES = 1;
export function version(track) {
  let h = 2166136261;
  for (const c of RULES + JSON.stringify(COURSES[track])) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}

const BLOCKED = /fuck|shit|cunt|nigg|fagg|bitch|whore|rape|nazi|hitler|puta|gago|tangina|putangina|kantot|pekpek|titi(?!an)/i;
const fail = (error) => ({ error });
const text = (v) => (typeof v === 'string' ? v.normalize('NFKC').replace(/\s+/g, ' ').trim() : '');

export function checkRider({ name, country, town } = {}) {
  name = text(name); town = text(town);
  if (!/^[\p{L}\p{M}\p{N} _.-]{2,16}$/u.test(name)) return fail('Name needs 2 to 16 letters or numbers.');
  if (town && !/^[\p{L}\p{M} .'-]{2,30}$/u.test(town)) return fail('Town takes letters only, no street numbers.');
  if (!COUNTRIES.includes(country)) return fail('Pick your country.');
  if (BLOCKED.test(name.replace(/[ _.-]/g, '')) || BLOCKED.test(town)) return fail('Choose different wording.');
  return { name, country, town };
}

// Times arrive in seconds. This only stops the impossible; it does not prove a run was ridden.
export function checkRun({ track, t, splits, top, crashes } = {}) {
  if (!ORDER.includes(track)) return fail('Unknown trail.');
  const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi, length = COURSES[track].length;
  if (!num(t, PAR[track][0] * 0.75, 3600)) return fail('That time is not possible on this trail.');
  if (!Array.isArray(splits) || splits.length !== 2 || !num(splits[0], t * 0.15, t * 0.55) || !num(splits[1], t * 0.45, t * 0.85) || splits[1] <= splits[0]) return fail('Split times do not add up.');
  if (!num(top, (length / t) * 0.9, 45) || !num(crashes, 0, 500) || !Number.isInteger(crashes)) return fail('Run details do not add up.');
  return { track, t: Math.round(t * 100), s1: Math.round(splits[0] * 100), s2: Math.round(splits[1] * 100), top: Math.round(top * 36), crashes };
}
