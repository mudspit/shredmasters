import * as THREE from 'three';
import '@fontsource/bowlby-one/400.css';
import '@fontsource/saira-extra-condensed/800.css';
import '@fontsource/saira-condensed/500.css';
import '@fontsource/saira-condensed/700.css';
import './style.css';
import { Track, COURSES, rng, clamp, lerp } from './track.js';
import { Banter } from './banter.js';
import { trickStep, showOff } from './tricks.js';
import { makeRider, stepRider, collideRiders, think, respawn } from './sim.js';
import { loadLibrary, buildWorld } from './world.js';
import { RiderAndBike, RideSense, initRiderAssets, loadGLBAssets, loadRiderModel, USE_GLB_ASSETS } from './RiderAndBike.js';
import { Career, ORDER, TIERS, PARTS, PAINTS, PAR } from './career.js';
import { STOCK, version, checkRider } from './boardRules.js';
import { rider, sendRun, fetchTop, fillCountries, drawTable, countRide } from './board.js';
import { initAnalytics, track as hit } from './analytics.js';
import { Painter } from './post.js';
import { startAudio, awake, music, sfx, ride, hush, setMuted, muted, voice, lungsFor, voicesOn, setVoices, setVoiceLevel, tone } from './audio.js';

const $ = (s) => document.querySelector(s);
const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(80, 1, 0.05, 1000), painter = new Painter(renderer);
const RIVALS = [ // name, jersey and helmet, pace, grip
  ['Moss', { jersey: 0x2f6b45, helmet: 0x2c3036 }, 0.93, 0.98],
  ['Brigg', { jersey: 0x86ae22, helmet: 0x7d9c2a }, 0.98, 1.0],
  ['Tansy', { jersey: 0x4c3685, helmet: 0x4f5c66 }, 1.02, 1.04],
  ['Koll', { jersey: 0x1c6494, helmet: 0xc9ccce }, 1.05, 1.0],
  ['Vero', { jersey: 0xa32422, helmet: 0x96201f }, 1.09, 1.06],
];
const S = { mode: 'load', course: 'downhill', time: 0, clock: 0, count: 0, riders: [], views: [], splits: [], autopilot: false, scale: 1, taken: [], got: 0, streak: 0 };
let store = null; try { store = localStorage; } catch {}
const career = new Career(store); try { const k = store?.getItem('shred-solo'); S.solo = k === '1' || k === '2'; S.ranked = k === '2'; } catch {}
let track, world, player, you, R = rng(1); // you: the player's own bike
const cam = { y: 0, vy: 0, roll: 0, pitch: 0, bob: 0, fov: 80 };

// ------------------------------------------------------------------ input
const keys = new Set(), touch = { left: 0, right: 0, pedal: 0, brake: 0, hop: 0, sprint: 0 };
let hopQueued = 0;
const GAMEKEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
addEventListener('keydown', (e) => {
  if (e.target.matches?.('input:not([type=range]), select')) return; // typing a name must not mute or pause the game
  if (GAMEKEYS.includes(e.code) && (S.mode === 'race' || S.mode === 'count')) e.preventDefault();
  if (e.repeat) return;
  if (S.mode === 'splash' && !e.ctrlKey && !e.altKey && !e.metaKey && !['Tab', 'ShiftLeft', 'ShiftRight', 'KeyM', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(e.code) && !/^F\d/.test(e.code)) { e.preventDefault(); enter(); return; }
  keys.add(e.code);
  if (e.code === 'Space') hopQueued = 0.14;
  if (e.code === 'Escape' || e.code === 'KeyP') S.mode === 'shop' ? leaveShop() : togglePause();
  if (e.code === 'KeyR' && S.mode === 'race' && player.crash <= 0) respawn(track, player);
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyV') setTalk(!voicesOn);
  if (e.code === 'KeyG') setStyle(nextLook());
  if (e.code === 'KeyT') setCam(cam.chase ? 'first' : 'chase');
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (S.mode === 'race') togglePause(); });
for (const b of document.querySelectorAll('[data-touch]')) {
  const k = b.dataset.touch, set = (v) => (e) => { e.preventDefault(); touch[k] = v; if (v && k === 'hop') hopQueued = 0.14; b.classList.toggle('on', !!v); };
  b.addEventListener('pointerdown', set(1)); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, set(0));
}
let padHop = false;
function readInput(i) {
  const k = (...c) => c.some((x) => keys.has(x)) ? 1 : 0;
  i.steer = k('KeyD', 'ArrowRight') + touch.right - k('KeyA', 'ArrowLeft') - touch.left;
  i.pedal = Math.max(k('KeyW', 'ArrowUp'), touch.pedal); i.brake = Math.max(k('KeyS', 'ArrowDown'), touch.brake); i.sprint = !!(k('ShiftLeft', 'ShiftRight') || touch.sprint);
  i.flip = (k('KeyS', 'ArrowDown') || touch.flip || 0) - k('KeyF'); i.whip = Math.max(k('KeyE'), 0) - Math.max(k('KeyQ'), touch.whip || 0); i.pose = k('KeyX') || touch.hands ? 'hands' : k('KeyC') || touch.super ? 'super' : '';
  const p = navigator.getGamepads?.().find((g) => g?.connected);
  if (p) {
    if (Math.abs(p.axes[0]) > 0.12) i.steer = p.axes[0];
    i.pedal = Math.max(i.pedal, p.buttons[7]?.value || 0); i.brake = Math.max(i.brake, p.buttons[6]?.value || 0); i.sprint ||= !!p.buttons[2]?.pressed;
    const h = !!p.buttons[0]?.pressed; if (h && !padHop) hopQueued = 0.14; padHop = h;
    if (Math.abs(p.axes[3] || 0) > 0.35) i.flip = p.axes[3]; if (Math.abs(p.axes[2] || 0) > 0.35) i.whip = p.axes[2]; if (p.buttons[4]?.pressed) i.pose = 'hands'; if (p.buttons[5]?.pressed) i.pose = 'super'; // right stick and bumpers
  }
  i.steer = clamp(i.steer, -1, 1); if (i.sprint) i.pedal = 1; if (i.brake) i.pedal = 0;
}

// ------------------------------------------------------------------ race setup
function loadCourse(id) {
  if (world) { scene.remove(world.group); world.dispose(); }
  S.course = id; track = new Track(COURSES[id]); world = buildWorld(track, renderer); world.showFans = crowd === 'on'; scene.add(world.group); scene.environment = world.env; scene.environmentIntensity = 0.55; painter.cut();
  camera.far = track.cfg.theme.far || 1000; scene.fog = new THREE.FogExp2(track.cfg.theme.fog, track.cfg.theme.fogD);
  document.body.dataset.tricks = track.cfg.line ? 'on' : ''; grid();
}
const bike = () => (S.ranked ? STOCK : career.stats); // ranked runs all use the same bike
function grid() {
  for (const v of S.views) { scene.remove(v.root); v.dispose(); }
  R = rng(Math.floor(Math.random() * 1e6)); S.time = 0; S.splits = []; S.alone = !!(S.solo || track.cfg.solo); S.lastRank = S.alone ? 1 : 6; hopQueued = 0; S.taken = []; S.got = 0; S.doneAt = 0; S.target = career.target(S.course); S.over = false; S.style = S.tricks = 0; S.best = null; banter.reset();
  player = makeRider(track, 2.2, 0, { home: 0, miss: 0 }, bike()); paintBike();
  const slots = track.slots().slice(1);
  S.riders = [player]; S.views = [];
  if (!S.alone) RIVALS.forEach(([name, col, basePower, grip], i) => {
    const r = makeRider(track, ...slots[i], { name, ai: true, basePower, grip, miss: 0.07, tough: 0.7, home: slots[i][1] * track.w });
    const v = new RiderAndBike(col); v.rider = r; v.sense = new RideSense(); r.css = '#' + col.jersey.toString(16).padStart(6, '0'); scene.add(v.root); S.riders.push(r); S.views.push(v);
  });
  cam.y = player.y; cam.vy = cam.roll = cam.pitch = 0; you.sense = new RideSense(); you.rider = player;
  $('#dots').innerHTML = S.riders.map((r, i) => `<i class="${i ? '' : 'me'}" style="${i ? 'background:' + r.css : ''}"></i>`).reverse().join('');
  $('#splits').innerHTML = ''; $('#goal').className = S.target.tier; $('#goaltxt').textContent = `${S.target.name === 'your best' ? 'Your best' : 'Beat'} ${fmt(S.target.t)}`; $('#time').className = ''; put('got', '0');
}
function setMode(m) {
  S.mode = m; document.body.dataset.mode = m; if (m === 'menu') trails(); for (const g of document.querySelectorAll('[data-gold]')) g.textContent = career.s.gold;
  if (m !== 'race') hush(); music(m === 'menu' || m === 'shop');
}
function say(t) { $('#loadtxt').textContent = $('#ride').textContent = t; }
function enter() { // from the poster to the trail list; this click or key also lets the music start
  if (S.mode !== 'splash') return;
  setMode('menu'); const s = $('#splash'); if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  s.classList.add('leave'); setTimeout(() => s.classList.remove('leave'), 500);
}
$('#splash').addEventListener('click', enter);
async function start(id) {
  startAudio(); setMode('build'); $('#loadtxt').textContent = 'Building ' + COURSES[id].name + '…';
  await new Promise((r) => setTimeout(r, 60));
  loadCourse(id); renderer.compile(scene, camera);
  begin();
}
function begin() { if (!S.autopilot) { countRide(S.course); hit('ride_start', { trail: S.course }); } S.count = 3.6; S.beep = 4; setMode('count'); note(''); $('#count').textContent = ''; }
function togglePause() {
  if (S.mode === 'race' || S.mode === 'count') { S.resume = S.mode; setMode('pause'); $('[data-act=resume]').focus(); }
  else if (S.mode === 'pause') setMode(S.resume);
}
const asked = new URLSearchParams(location.search).get('crowd'); let crowd = 'on'; try { crowd = localStorage.getItem('shred-crowd') || 'on'; } catch {} if (asked === 'on' || asked === 'off') crowd = asked;
function setCrowd(v) { crowd = v; if (world) world.showFans = v === 'on'; for (const b of document.querySelectorAll('[data-act=crowd]')) b.textContent = v === 'on' ? 'Crowd on' : 'Crowd off'; try { localStorage.setItem('shred-crowd', v); } catch {} }
function setTalk(on) { setVoices(on); for (const b of document.querySelectorAll('[data-act=voice]')) { b.textContent = on ? 'Voices on' : 'Voices off'; b.setAttribute('aria-pressed', on); } try { localStorage.setItem('shred-voices', on ? 'on' : 'off'); } catch {} }
function setVol(v) { v = Math.round(clamp(Number.isFinite(+v) ? +v : 100, 0, 150)); setVoiceLevel(v / 100); for (const i of document.querySelectorAll('[data-vol]')) { i.value = v; i.nextElementSibling.textContent = v + '%'; } try { localStorage.setItem('shred-voice-vol', v); } catch {} }
document.addEventListener('input', (e) => { if (e.target.matches('[data-vol]')) setVol(e.target.value); });
function setCam(v) { cam.chase = v === 'chase'; painter.cut(); for (const b of document.querySelectorAll('[data-act=cam]')) b.textContent = cam.chase ? 'View: outside' : 'View: first person'; try { localStorage.setItem('shred-cam', v); } catch {} }
const LOOKS = { bold: 'Bold', real: 'Realistic', painted: 'Painted' };
const nextLook = () => { const k = Object.keys(LOOKS); return k[(k.indexOf(painter.style) + 1) % k.length]; };
function setStyle(v) {
  if (!LOOKS[v]) v = 'bold';
  painter.style = v; painter.cut(); for (const b of document.querySelectorAll('[data-act=style]')) b.textContent = 'Look: ' + LOOKS[v];
  try { localStorage.setItem('shred-style', v); } catch {}
}
function toggleMute() { setMuted(!muted); for (const b of document.querySelectorAll('[data-act=mute]')) b.textContent = muted ? 'Sound off' : 'Sound on'; }
for (const ev of ['pointerup', 'keydown']) addEventListener(ev, () => { if (!awake()) startAudio(); }); // browsers allow sound only after the first click or key
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-course]'), a = e.target.closest('[data-act]')?.dataset.act;
  if (c) start(c.dataset.course);
  if (a === 'resume') togglePause();
  if (a === 'retry') { startAudio(); grid(); begin(); }
  if (a === 'next') start($('#next').dataset.id);
  if (a === 'shop') openShop();
  if (a === 'leave') leaveShop();
  const solo = e.target.closest('[data-solo]')?.dataset.solo; if (solo) { S.solo = solo !== '0'; S.ranked = solo === '2'; try { localStorage.setItem('shred-solo', solo); } catch {} grid(); trails(); $(`[data-solo="${solo}"]`).focus(); }
  const part = e.target.closest('[data-part]')?.dataset.part, coat = e.target.closest('[data-paint]')?.dataset.paint;
  if (part || coat) { startAudio(); const had = career.s.gold; (part ? career.upgrade(part) : career.usePaint(coat)) ? career.s.gold < had && sfx.buy() : sfx.no(); shop(); $(part ? `[data-part=${part}]` : `[data-paint=${coat}]`).focus(); }
  if (a === 'menu') { grid(); setMode('menu'); }
  if (a === 'mute') toggleMute();
  if (a === 'voice') setTalk(!voicesOn);
  if (a === 'cam') setCam(cam.chase ? 'first' : 'chase');
  if (a === 'crowd') setCrowd(crowd === 'on' ? 'off' : 'on');
  if (a === 'style') setStyle(nextLook());
  if (a === 'pause') togglePause();
  if (a === 'boards') openBoards();
  if (a === 'help') { setMode('help'); $('[data-act=help-back]').focus({ preventScroll: true }); $('#help').scrollTop = 0; }
  if (a === 'help-back') setMode('menu');
  if (a === 'board-back') setMode(S.boardFrom);
  if (a === 'rename') askName(rider());
});

// ------------------------------------------------------------------ trails + workshop
const cap = (t) => t[0].toUpperCase() + t.slice(1);
function trails() {
  const by = new Map(); for (const id of ORDER) { const c = COURSES[id]; if (!by.has(c.region)) by.set(c.region, []); by.get(c.region).push(id); }
  $('#trails').innerHTML = [...by].map(([region, ids]) => `<section><h3>${region}</h3>${ids.map((id) => {
    const c = COURSES[id], lock = career.locked(id), have = career.tier(id), best = career.best(id), t = career.target(id), won = have ? TIERS.slice(TIERS.indexOf(have)).reverse() : [];
    return `<button class="trail" style="background-image:url(thumb/${id}.jpg)" ${lock ? 'disabled' : `data-course="${id}"`}>${won.length ? `<span class="won" aria-label="${cap(have)} medal">${won.map((m) => `<i class="medal ${m}"></i>`).join('')}</span>` : ''}<b>${c.name}</b><span>${c.kind}, ${(c.length / 1000).toFixed(2)} km${c.solo ? ', solo only' : ''}</span>${lock ? `<span class="beat">Win a medal on ${COURSES[lock].name}</span>` : `<span class="beat ${t.tier}"><i class="medal"></i>${t.name === 'your best' ? 'Your best' : 'Time to beat'} ${fmt(t.t)}</span>${best && have !== 'gold' ? `<span>Your best ${fmt(best)}</span>` : ''}`}</button>`;
  }).join('')}</section>`).join('');
  for (const b of document.querySelectorAll('[data-solo]')) b.setAttribute('aria-checked', String(b.dataset.solo === (S.ranked ? '2' : S.solo ? '1' : '0')));
  $('#rankinfo').hidden = !S.ranked;
}
let show; // the bike on display in the workshop
function paintBike() {
  const hex = PAINTS[career.s.paint][2], metal = career.s.paint === 'gold' ? 0.9 : hex == null ? undefined : 0.45;
  for (const o of [you, show]) o.paint(hex, metal);
}
function shop() {
  const s = career.s;
  $('#parts').innerHTML = Object.entries(PARTS).map(([k, p]) => { const n = s.parts[k], cost = career.price(k), [now, what] = p.stat(n);
    return `<li><b>${p.name}<span class="pips" role="img" aria-label="Level ${n} of 4">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span></b><p>${p.does}. <span>${n ? now : 'Stock'}${cost != null ? ` → ${p.stat(n + 1)[0]}` : ''}</span> ${what}</p><button data-part="${k}" class="${cost != null && s.gold >= cost ? 'go' : ''}" ${cost == null ? 'disabled' : ''} aria-label="${cost == null ? p.name + ' fully upgraded' : `Upgrade ${p.name} for ${cost} gold`}">${cost == null ? 'Maxed' : `<i class="coin"></i>${cost}`}</button></li>`; }).join('');
  $('#paints').innerHTML = Object.entries(PAINTS).map(([k, [name, cost, hex]]) => `<button data-paint="${k}" aria-pressed="${s.paint === k}"><i class="sw" style="background:#${new THREE.Color(hex ?? 0x33373d).getHexString()}"></i>${name}${s.paints.includes(k) ? '' : `<span><i class="coin"></i>${cost}</span>`}</button>`).join('');
  for (const g of document.querySelectorAll('[data-gold]')) g.textContent = s.gold;
  paintBike();
}
function openShop() {
  S.from = S.mode === 'done' ? 'done' : 'menu'; if (S.from === 'done') S.home = S.course;
  show.root.visible = true;
  setMode('shop'); shop(); painter.cut(); $('#parts button:not(:disabled)')?.focus();
}
function leaveShop() { show.root.visible = false; painter.cut(); Object.assign(player, S.from === 'menu' ? bike() : {}); setMode(S.from); }

// ------------------------------------------------------------------ messages
const fmt = (t) => { const c = Math.floor(t * 100 + 1e-6); return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
const gapTxt = (g) => `${g > 0 ? '+' : '−'}${Math.abs(g).toFixed(2)}`;
const ord = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
let noteT = 0;
function note(txt, cls = '') { const n = $('#note'); n.textContent = txt; n.className = cls + (txt.length > 24 ? ' long' : ''); void n.offsetWidth; if (txt) n.classList.add('show'); noteT = 1.5; }
const rank = (r) => 1 + S.riders.filter((o) => o !== r && (o.finished ? !r.finished || o.finished < r.finished : !r.finished && o.d > r.d)).length;

function shout(r, e, amt) { // what each rider's voice does
  const me = r === player;
  const mood = e === 'crash' ? 'hurt' : e === 'slam' || e === 'log' || e === 'rock' ? 'oof' : e === 'bump' ? (Math.random() < 0.6 ? 'oof' : '') : e === 'warp' ? 'joy' : e === 'hop' ? (Math.random() < (me ? 0.55 : 0.8) ? 'effort' : '')
    : e === 'land' ? (amt > 7.5 ? 'oof' : amt > 5 && Math.random() < 0.4 ? 'effort' : '') : '';
  if (!mood) return; // spaced out in race time, so nobody turns into a parrot
  const said = r.said ||= {}, gap = { effort: 4, oof: 5, hurt: 0 }[mood] * (me ? 1 : 1.6);
  if (S.time - (said[mood] ?? -99) >= gap && speak(r, mood)) said[mood] = S.time;
}
function speak(r, mood) { // from where that rider is, as the player hears it
  if (r === player) return voice('you', mood, { vol: 0.9 });
  const dx = r.x - player.x, dd = r.d - player.d;
  return voice(r.name, mood, { vol: 1.1, far: Math.hypot(dx, dd), side: (dx * Math.cos(player.yaw) - dd * Math.sin(player.yaw)) / 7 });
}
const banter = new Banter(speak);
function trick(r, t) { // a landed trick: points for the run, a little gold, and a shout
  if (r !== player) { if (Math.abs(r.d - player.d) < 30) speak(r, 'joy'); return; }
  const gold = Math.max(1, Math.round(t.points / 100)); S.style += t.points; S.tricks++; if (!S.best || t.points > S.best.points) S.best = t;
  career.collect(gold); S.got += gold; note(`${t.how ? t.how + ' ' : ''}${t.how ? t.name[0].toLowerCase() + t.name.slice(1) : t.name}  +${t.points}`, t.how === 'Sketchy' ? '' : 'good'); noteT = 2; sfx.trick(); speak(r, 'joy');
}
function events(r) {
  for (const [e, amt] of r.events) {
    if (S.mode === 'race') shout(r, e, amt);
    if (e === 'trick') { trick(r, amt); continue; } if (e === 'bail') { if (r === player) { note(amt, 'bad'); noteT = 1.8; } continue; }
    if (r !== player) { if (e === 'crash' && Math.abs(r.d - player.d) < 45) { note(`${r.name} is down!`); sfx.crash(); } continue; }
    if (e === 'land') { if (r.bestAirNow > 0.75) note(`${r.bestAirNow.toFixed(1)}s air`, 'good'); sfx.land(amt); } else sfx[e]?.(amt);
    if (e === 'warp') { note('Hyperspeed!', 'good'); tone(110, 1.6, 0.22, 'sawtooth', 1200); tone(220, 1.8, 0.12, 'sine', 1760, 0.1); }
    if (e === 'log') note('Hop the logs — Space', 'bad');
    if (e === 'slam') note('Hard landing', 'bad');
    if (e === 'crash') note(track.hole(r.d) ? 'Too slow for the gap!' : 'Wipeout!', 'bad');
  }
  r.events.length = 0;
}

// ------------------------------------------------------------------ fixed step
function tick(dt) {
  S.time += dt; hopQueued = Math.max(0, hopQueued - dt);
  if (S.autopilot || player.finished) think(track, player, S.riders, player, dt, R); else { readInput(player.input); player.input.hop = hopQueued > 0; }
  if (player.finished) { player.input.pedal = 0; player.input.brake = 0.5; }
  if (S.autopilot) player.power = player.basePower;
  const free = !!track.cfg.line;
  for (const r of S.riders) {
    if (r !== player) { think(track, r, S.riders, player, dt, R); if (r.finished) { r.input.pedal = 0; r.input.brake = 0.45 + r.basePower * 0.1; } }
    const wasAir = r.airTime;
    if (free && (r !== player || S.autopilot)) showOff(track, r, R);
    if (r.d < track.L + 60) stepRider(track, r, dt);
    if (free) trickStep(track, r, dt);
    if (r.air) r.bestAirNow = r.airTime; else if (!wasAir) r.bestAirNow = 0;
    if (!r.air && r.input.hop) hopQueued = r === player ? 0 : hopQueued;
    r.bumpT = (r.bumpT || 0) - dt;
    if (!r.finished && r.d >= track.L) { r.finished = Math.round((S.time - (r.d - track.L) / Math.max(r.v, 3)) * 100) / 100; if (r === player) finish(); }
  }
  collideRiders(S.riders);
  if (S.mode === 'race') banter.step(track, S.riders, player, S.time, dt);
  for (const r of S.riders) { events(r); if (!r.air) r.bestAirNow = 0; }
  if (player.crash <= 0) for (const i of track.coinsAt(player, S.taken)) {
    S.taken[i] = S.clock || 1e-6; S.got++; career.collect(); S.streak = S.time - (S.coinAt || -9) < 1.2 ? S.streak + 1 : 0; S.coinAt = S.time; sfx.coin(S.streak);
    const p = $('#corner .purse'); p.classList.add('bump'); setTimeout(() => p.classList.remove('bump'), 110);
  }
  for (const i of [0, 1]) if (!S.splits[i] && player.d > (track.L * (i + 1)) / 3) {
    S.splits[i] = S.time; sfx.split(); const g = S.time - S.target.splits[i];
    note(`Split ${i + 1}  ${fmt(S.time)}  ${gapTxt(g)}`, g > 0 ? 'bad' : 'good'); noteT = 2.4;
    $('#splits').insertAdjacentHTML('beforeend', `<li>Split ${i + 1}  <span class="${g > 0 ? 'down' : 'up'}">${gapTxt(g)}</span></li>`);
  }
  const o = track.air(player.d); if (o && o !== S.lastAir && o.name && player.air && noteT <= 0) note(o.name); S.lastAir = o;
  if (!S.over && !player.finished && S.time > S.target.t) { S.over = true; $('#time').className = 'over'; }
}
function finish() {
  if (!S.autopilot) hit('ride_finish', { trail: S.course, seconds: Math.round(player.finished) });
  sfx.cheer(); const pos = rank(player); if (player.finished <= S.target.t || (!S.alone && pos <= 3)) setTimeout(() => voice('you', 'joy'), 350); S.res = career.finish(S.course, player.finished, S.splits, S.alone ? 0 : pos); S.pos = pos; S.doneAt = 2.2;
  const g = player.finished - S.target.t; note(g <= 0 ? `Time beaten  ${gapTxt(g)}` : `${gapTxt(g)} off the time`, g <= 0 ? 'good' : 'bad'); noteT = 2.2;
}
function results() {
  setMode('done'); const res = S.res, t = player.finished, par = PAR[S.course], next = ORDER[ORDER.indexOf(S.course) + 1];
  if (res.newMedal) sfx.medal();
  $('#stamp').className = res.tier || ''; $('#res-trail').textContent = COURSES[S.course].name; $('#res-time').textContent = fmt(t);
  $('#res-title').textContent = [res.newMedal ? cap(res.tier) + ' medal' : '', S.alone ? '' : S.pos === 1 ? 'You won the race' : `${ord(S.pos)} place`, res.record && !res.newMedal ? 'New best' : ''].filter(Boolean).join(', ');
  $('#ladder').innerHTML = TIERS.map((k, i) => `<li class="${k} ${t <= par[i] ? '' : 'miss'}"><i class="medal"></i>${cap(k)} ${fmt(par[i])}<span class="${t <= par[i] ? 'up' : ''}">${gapTxt(t - par[i])}</span></li>`).join('') + (res.before ? `<li>Your best was ${fmt(res.before)}<span class="${t <= res.before ? 'up' : 'down'}">${gapTxt(t - res.before)}</span></li>` : '');
  $('#res-sub').textContent = `Top speed ${Math.round(player.maxV * 3.6)} km/h, longest air ${player.bestAir.toFixed(1)} s, ${player.crashes} crash${player.crashes === 1 ? '' : 'es'}${track.cfg.line ? `. Style: ${S.style.toLocaleString('en')} points, ${S.tricks} trick${S.tricks === 1 ? '' : 's'}${S.best ? `, best ${S.best.name.toLowerCase()}` : ''}` : ''}`;
  const gold = (n) => `<b><i class="coin"></i>${n}</b>`;
  $('#earned').innerHTML = `<li>Found on the trail (${S.got} of ${track.coins.length})${gold(S.got)}</li>${res.bonus ? `<li>Medal reward${gold(res.bonus)}</li>` : ''}${res.podium ? `<li>Podium, ${ord(S.pos)}${gold(res.podium)}</li>` : ''}<li>In your purse${gold(career.s.gold)}</li>${res.unlocked ? `<li class="up">${COURSES[res.unlocked].name} is now open</li>` : ''}`;
  const rows = S.alone ? [] : [...S.riders].sort((a, b) => rank(a) - rank(b)), est = (r) => r.finished || S.time + (track.L - r.d) / 9.5;
  $('#table').innerHTML = rows.map((r, i) => `<tr class="${r === player ? 'me' : ''}"><td>${i + 1}</td><td><i style="background:${r.css || '#fff'}"></i>${r.name}</td><td>${i ? '+' + (est(r) - est(rows[0])).toFixed(2) : fmt(est(r))}</td></tr>`).join('');
  const nb = $('#next'), ok = next && !career.locked(next); nb.hidden = !ok; if (ok) { nb.dataset.id = next; nb.textContent = 'Next: ' + COURSES[next].name; }
  $('#done [data-act=retry]').focus();
  online();
}

// ------------------------------------------------------------------ online times
let entry = null; // the finished ranked run waiting to be posted
function online() {
  const box = $('#online'); box.hidden = !S.ranked || S.autopilot; entry = null; if (box.hidden) return;
  entry = { track: S.course, v: version(S.course), t: player.finished, splits: S.splits.slice(0, 2), top: player.maxV, crashes: player.crashes };
  $('#mini').replaceChildren(); $('[data-act=rename]').hidden = true;
  const who = rider(); if (who) submit(who); else askName();
}
function askName(who) {
  const f = $('#rider'); f.hidden = false; f.elements.name.value = who?.name || ''; f.elements.town.value = who?.town || ''; fillCountries(f.elements.country, who?.country);
  $('[data-act=rename]').hidden = true; $('#post-msg').textContent = entry ? `Post ${fmt(entry.t)} to the leaderboard` : ''; f.elements.name.focus();
}
async function submit(who) {
  const run = entry, f = $('#rider'), msg = $('#post-msg'); if (!run) return;
  f.hidden = true; msg.textContent = 'Posting your time…';
  try {
    const data = await sendRun(who, run); if (run !== entry) return; // a newer run has finished since
    msg.textContent = `You are number ${data.you.rank} on ${COURSES[run.track].name}. Your best online: ${fmt(data.you.t)}.`;
    const near = data.rows.slice(0, 5); if (!near.some((r) => r.name === data.you.name)) near.push(data.you);
    drawTable($('#mini'), near, fmt, data.you.name); $('[data-act=rename]').hidden = false;
  } catch (err) { if (run !== entry) return; askName(who); msg.textContent = err.message; }
}
$('#rider').addEventListener('submit', (ev) => {
  ev.preventDefault(); const f = ev.target.elements, who = checkRider({ name: f.name.value, country: f.country.value, town: f.town.value });
  if (who.error) $('#post-msg').textContent = who.error; else submit(who);
});
async function showBoard(id) {
  const msg = $('#board-msg'), table = $('#board-table'); table.replaceChildren(); msg.textContent = 'Loading…';
  try {
    const { rows } = await fetchTop(id); if ($('#board-track').value !== id) return;
    msg.textContent = rows.length ? '' : 'No times yet. Be the first.'; drawTable(table, rows, fmt, rider()?.name);
  } catch (err) { msg.textContent = err.message; }
}
function openBoards() {
  S.boardFrom = S.mode === 'done' ? 'done' : 'menu'; const sel = $('#board-track');
  sel.replaceChildren(...ORDER.map((id) => new Option(COURSES[id].name, id))); if (S.boardFrom === 'done') sel.value = S.course;
  setMode('boards'); showBoard(sel.value); sel.focus();
}
$('#board-track').addEventListener('change', (ev) => showBoard(ev.target.value));

// ------------------------------------------------------------------ camera + drawing
const e = new THREE.Euler(0, 0, 0, 'YXZ');
function view(dt) {
  const r = player, t = S.clock;
  if (S.mode === 'shop') { // slow turn around the bike, kept clear of the parts list
    const d = 16, x = track.cx(d), y = track.ground(x, d), a = 0.9 + Math.sin(t * 0.22) * 0.55, W = innerWidth, H = innerHeight, wide = W > H, tilt = Math.atan((track.ground(x, d + 0.6) - track.ground(x, d - 0.6)) / 1.2); show.place(x, y, -d, -track.yaw(d), tilt, 0); show.ground(0, tilt, 0); show.update(dt, { compression: 0.12 });
    camera.position.set(x + Math.cos(a) * 4.1, y + 1.35, -d + Math.sin(a) * 4.1); camera.lookAt(x, y + 0.62, -d); camera.fov = 44; you.root.visible = false;
    camera.setViewOffset(W, H, wide ? W * -0.205 : 0, wide ? 0 : H * 0.265, W, H); // the real size: this call also sets the camera's aspect
    camera.updateProjectionMatrix(); return;
  }
  if (camera.view?.enabled) camera.clearViewOffset();
  if (S.mode === 'menu' || S.mode === 'load') {
    const d = 18 + ((t * 5) % (track.L - 60)), x = track.cx(d), y = track.terrain(x, d) + 2.5;
    camera.position.set(x + Math.sin(t * 0.2) * 1.2, y, -d); const f = d + 14; camera.lookAt(track.cx(f), track.terrain(track.cx(f), f) + 2.2, -f);
    camera.fov = 62; camera.updateProjectionMatrix(); you.root.visible = false; return;
  }
  you.root.visible = true;
  // suspension: camera height chases the bike on a spring so hits are felt, not teleported
  if (Math.abs(r.y - cam.y) > 3) { cam.y = r.y; cam.vy = r.vy; }
  const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let i = 0; i < n; i++) { cam.vy += ((r.y - cam.y) * 420 + (r.vy - cam.vy) * 34) * h; cam.y += cam.vy * h; }
  if (track.cfg.line && r.air) { cam.y = r.y + (cam.y - r.y) * Math.exp(-dt * 22); cam.vy = r.vy; } // head and bike fall together
  cam.roll += (-r.lean * 0.55 - cam.roll) * Math.min(1, dt * 9);
  cam.pitch += ((track.cfg.line ? Math.max(r.pitch, -0.3) : r.pitch) - cam.pitch) * Math.min(1, dt * 7);
  let dive = 0; if (track.cfg.line && r.air && r.crash <= 0) dive = clamp((r.y - track.ground(r.x, r.d + 4, r.y) - 2) * 0.035, 0, 0.27); // eyes on the landing when it is a long way down
  cam.dive = (cam.dive || 0) + (dive - (cam.dive || 0)) * Math.min(1, dt * 4); const nose = track.cfg.line ? Math.max(r.pitch, -0.3) : r.pitch;
  const k = clamp(r.v / 17, 0, 1.3), sh = r.shake, rough = r.air ? 0 : (r.off ? 0.02 : 0.0055) * k;
  const j = (f, p) => Math.sin(t * f + p) * Math.sin(t * f * 0.37 + p * 2);
  const ped = r.input.pedal && !r.air && r.v < 9 ? Math.sin(r.crank) * 0.022 : 0;
  let crashRoll = 0, crashDrop = 0;
  if (r.crash > 0) { const q = clamp((1.7 - r.crash) / 0.45, 0, 1), s = q * q * (3 - 2 * q); crashRoll = s * 1.25; crashDrop = s * 0.95; }

  const tr = track.cfg.line ? r.trick : null, flip = tr?.flip || 0;
  if (cam.chase) { // from outside, so flips and whips can be seen
    you.place(r.x, r.y, -r.d, -r.yaw, r.pitch, (r.crash > 0 ? crashRoll * 1.15 : -r.lean * 0.9), tr); shade(you); you.update(dt, you.sense.read(r, dt, 'third'));
    const ease = (n) => 1 - Math.exp(-dt * n), fresh = !cam.eye || Math.hypot(cam.eye.x - r.x, cam.eye.z + r.d) > 14 || Math.abs(cam.eye.y - r.y) > 16; cam.eye ||= new THREE.Vector3(); cam.aim ||= new THREE.Vector3(); cam.turn = fresh ? r.yaw : cam.turn + (track.yaw(r.d + 2) - cam.turn) * ease(5);
    const back = r.air ? 4 : 3.5, d = r.d - Math.cos(cam.turn) * back, x = r.x - Math.sin(cam.turn) * back, y = Math.max(r.y + (r.air ? 1.8 : 1.7), track.terrain(x, d) + 0.7);
    cam.eye.x = x; cam.eye.z = -d; cam.eye.y = fresh ? y : cam.eye.y + (y - cam.eye.y) * ease(r.air ? 9 : 12); const ay = r.y + 1.05; cam.aim.set(r.x + Math.sin(cam.turn) * 2, ay, -r.d - Math.cos(cam.turn) * 2);
    camera.position.copy(cam.eye); camera.position.y += j(39, 5) * sh * 0.05; camera.lookAt(cam.aim); cam.fov += (lerp(64, 76, clamp(r.v / 19, 0, 1)) + (track.inWarp(r.d) ? 14 : 0) - cam.fov) * Math.min(1, dt * 3); camera.fov = camera.aspect < 0.8 ? cam.fov + 8 : cam.fov; camera.updateProjectionMatrix(); return;
  }
  you.place(r.x, r.y, -r.d, -r.yaw, nose - cam.dive, -r.lean * 0.8 + ped + crashRoll, tr && { flip, whip: tr.whip * 0.42 }); shade(you); you.update(dt, you.sense.read(r, dt, 'pov'));
  const local = new THREE.Vector3(j(31, 2) * (rough + sh * 0.03) - r.lean * 0.18, 1.5 - crashDrop, 0.2).applyEuler(e.set(cam.pitch * 0.8 - cam.dive, 0, 0));
  if (flip) { local.y -= 0.98; local.z -= 0.05; local.applyEuler(e.set(flip, 0, 0)); local.y += 0.98; local.z += 0.05; } // your head goes round with the bike
  local.applyEuler(e.set(0, -r.yaw, 0));
  camera.position.set(r.x + local.x, cam.y + local.y + j(39, 5) * (rough * 1.6 + sh * 0.06), -r.d + local.z);
  const look = track.yaw(r.d + r.v * 0.7) - r.yaw; // eyes lead into the bend
  camera.rotation.set(flip + cam.pitch * 0.85 - 0.2 - cam.dive + j(43, 3) * (rough * 0.7 + sh * 0.035), -r.yaw - clamp(look, -0.5, 0.5) * 0.35, cam.roll + crashRoll * 0.8 + j(29, 7) * sh * 0.03, 'YXZ');
  cam.fov += (lerp(82, 100, clamp(r.v / 19, 0, 1)) + (track.inWarp(r.d) ? 14 : 0) - cam.fov) * Math.min(1, dt * 3);
  camera.fov = camera.aspect < 0.8 ? cam.fov + 8 : cam.fov; camera.updateProjectionMatrix();
}
function shade(v) { // lay the soft shadow on the trail under the tyres
  const r = v.rider, g = (dx, dd) => track.ground(r.x + dx, r.d + dd, r.y), h = g(0, 0), s = Math.sin(r.yaw) * 0.6, c = Math.cos(r.yaw) * 0.6;
  v.ground(Math.max(0, r.y - h), Math.atan((g(s, c) - g(-s, -c)) / 1.2), Math.atan((g(c * 0.5, -s * 0.5) - g(-c * 0.5, s * 0.5)) / 0.6));
}
function drawRival(v, dt) {
  const r = v.rider; v.root.visible = Math.abs(r.d - player.d) < 170 && !(r.safe > 0 && Math.floor(S.clock * 12) % 2); if (S.mode === 'menu') v.root.visible = true;
  v.place(r.x, r.y, -r.d, -r.yaw, r.pitch, r.crash > 0 ? Math.min(1, (1 - r.crash / 1.7) * 3) * 1.45 : -r.lean * 0.9, track.cfg.line ? r.trick : null); shade(v); v.update(dt, v.sense.read(r, dt, 'third'));
}

// dust and dirt flicks
const DN = 160, dust = { p: new Float32Array(DN * 3).fill(-9999), v: new Float32Array(DN * 3), l: new Float32Array(DN), i: 0 };
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dust.p, 3)); dustGeo.setAttribute('life', new THREE.BufferAttribute(dust.l, 1));
const dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(0xb98a5a) }, s: { value: 400 } },
  vertexShader: 'attribute float life; varying float a; uniform float s; void main(){ a = life; vec4 m = modelViewMatrix*vec4(position,1.); gl_PointSize = clamp((.25+(1.-life)*1.1)*s/-m.z, 0., 90.); gl_Position = projectionMatrix*m; }',
  fragmentShader: 'varying float a; uniform vec3 c; void main(){ vec2 p = gl_PointCoord-.5; float r = length(p*vec2(1.,1.5)); if (r>.5||a<=0.) discard; gl_FragColor = vec4(c, a*.28*smoothstep(.5,.05,r)); }' });
const dustPts = new THREE.Points(dustGeo, dustMat); dustPts.frustumCulled = false; scene.add(dustPts);
function dustStep(dt) {
  for (const r of S.riders) if (!r.air && r.v > 5 && r !== player && Math.abs(r.d - player.d) < 60 && Math.random() < dt * (r.input.brake > 0.3 ? 40 : 16)) {
    const i = dust.i++ % DN; dust.p.set([r.x - Math.sin(r.yaw) * 0.6, r.y + 0.12, -r.d + Math.cos(r.yaw) * 0.6], i * 3); dust.v.set([(Math.random() - 0.5) * 1.2, 0.7 + Math.random(), -r.v * 0.3], i * 3); dust.l[i] = 1;
  }
  for (let i = 0; i < DN; i++) if (dust.l[i] > 0) { dust.l[i] -= dt * 1.1; for (let k = 0; k < 3; k++) dust.p[i * 3 + k] += dust.v[i * 3 + k] * dt; }
  dustGeo.attributes.position.needsUpdate = dustGeo.attributes.life.needsUpdate = true;
}

const ui = {};
const put = (k, v) => { if (ui[k] !== v) { ui[k] = v; $('#' + k).textContent = v; } };
function hud(dt) {
  const pos = rank(player);
  put('pos', S.alone ? '' : ord(pos)); put('got', String(S.got)); put('time', fmt(player.finished || S.time)); put('kmh', String(Math.round(player.v * 3.6)));
  $('#bal').style.transform = `scaleX(${clamp(player.balance / 100, 0, 1)})`; $('#bal').classList.toggle('low', player.balance < 40);
  $('#sta').style.transform = `scaleX(${player.stamina / 100})`;
  const dots = $('#dots').children, n = S.riders.length; S.riders.forEach((r, i) => { dots[n - 1 - i].style.left = clamp((r.d / track.L) * 100, 0, 100) + '%'; });
  if (S.mode === 'race' && !S.alone && pos < S.lastRank && S.time > 3 && !player.finished && noteT <= 0) { note(`Up to ${ord(pos)}`, 'good'); if (pos <= 3) voice('you', 'joy', { vol: 0.85 }); }
  if (noteT <= 0) S.lastRank = pos;
  if (noteT > 0 && (noteT -= dt) <= 0) $('#note').classList.remove('show');
}

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(1);
  const s = S.scale * Math.min(1, 1600 / Math.max(w, 1), 1080 / h);
  renderer.setSize(Math.round(w * s), Math.round(h * s), false); painter.size(w * s, h * s); camera.aspect = w / h; camera.updateProjectionMatrix(); dustMat.uniforms.s.value = h * s * 0.7;
}
addEventListener('resize', resize);

let acc = 0, last = 0, slow = 0, frames = 0, ft = 0;
function advance(dt) {
  S.clock += dt;
  if (S.mode === 'count') {
    S.count -= dt; const c = Math.ceil(S.count); if (c < S.beep && c <= 3) { S.beep = c; $('#count').textContent = c > 0 ? c : 'Ride!'; $('#count').classList.remove('pop'); void $('#count').offsetWidth; $('#count').classList.add('pop'); sfx.beep(c <= 0); if (c <= 0) S.goT = 0.8; }
    if (S.count <= 0) { setMode('race'); if (track.cfg.line) { note(matchMedia('(pointer: coarse)').matches ? 'Hold a trick in the air' : 'In the air: S or F flip, Q E whip, X C style'); noteT = 5; } }
  }
  if (S.goT > 0 && (S.goT -= dt) <= 0) $('#count').textContent = '';
  if (S.mode === 'race' || S.mode === 'done') {
    acc = Math.min(acc + dt, 0.1); while (acc >= 1 / 120) { tick(1 / 120); acc -= 1 / 120; }
    if (S.mode === 'race') { ride(player, track.inGarden(player.d)); lungsFor(player, dt); }
    if (S.doneAt > 0 && (S.doneAt -= dt) <= 0) results();
  }
}
function draw(dt) {
  view(dt); world.follow(camera.position, S.clock); dustStep(dt);
  for (const v of S.views) if (S.mode === 'shop') v.root.visible = false; else drawRival(v, dt);
  world.coins(S.mode === 'menu' ? -camera.position.z : player.d, S.clock, S.taken); if (S.mode === 'shop') for (const f of world.fans) f.visible = false;
  if (S.mode !== 'menu' && S.mode !== 'shop') hud(dt);
  const u = painter.final.uniforms; u.speed.value = S.mode === 'shop' ? 0 : clamp((player.v - 8) / 10, 0, 1); u.hurt.value = S.mode === 'menu' || S.mode === 'shop' ? 0 : clamp(player.crash > 0 ? 0.8 : player.shake * 0.5 + (player.balance < 35 ? 0.25 : 0), 0, 1); u.time.value = S.clock;
  renderer.info.reset(); { const l = painter.lens.uniforms; l.hurt.value = u.hurt.value; l.time.value = S.clock; } painter.render(scene, camera, dt);
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.25, (now - last) / 1000 || 0.016); last = now;
  if (S.mode === 'load' || S.mode === 'splash' || S.mode === 'build' || S.manual) return;
  const dt = Math.min(raw, 0.05);
  if (S.mode !== 'pause') advance(dt);
  draw(S.mode === 'pause' ? 0 : dt);
  // drop internal resolution if the machine cannot keep up
  if (S.mode === 'race' && !document.hidden) { frames++; ft += raw; if (frames >= 90) { S.fps = frames / ft; 
    if (S.trial) { // keep a lower resolution only if it actually helped (the display itself may be capped)
      if (S.fps < S.trial * 1.08) { S.scale += 0.12; S.noScale = true; resize(); } S.trial = 0;
    } else if (!S.noScale && S.fps < 48 && S.scale > 0.55 && ++slow > 1) { S.trial = S.fps; S.scale -= 0.12; slow = 0; resize(); }
    frames = ft = 0; } }
}

(async () => {
  setMode('load');
  initAnalytics();
  initRiderAssets(renderer);
  await Promise.all([USE_GLB_ASSETS && loadGLBAssets(), loadRiderModel(), loadLibrary((p) => say(`Loading ${Math.round(p * 100)}%`)), ...['800 118px "Saira Extra Condensed"', '500 18px "Saira Condensed"', '700 18px "Saira Condensed"', '400 40px "Bowlby One"'].map((f) => document.fonts.load(f))]);
  you = new RiderAndBike(); show = new RiderAndBike({ rider: false }); show.root.visible = false; scene.add(you.root, show.root); you.update(0, { cameraMode: 'pov' }); // builds the cockpit now, not mid-race
  let look = 'bold'; try { look = localStorage.getItem('shred-style') || 'bold'; } catch {} setStyle(look); setCrowd(crowd); let talk = 'on'; try { talk = localStorage.getItem('shred-voices') || 'on'; } catch {} setTalk(talk !== 'off'); let loud = 100; try { loud = localStorage.getItem('shred-voice-vol') ?? 100; } catch {} setVol(loud); let eye = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'chase' : 'first'; try { eye = localStorage.getItem('shred-cam') || eye; } catch {} setCam(eye);
  loadCourse('downhill'); resize(); setMode('splash'); say(matchMedia('(pointer: coarse)').matches ? 'Tap to ride' : 'Click to ride'); $('#ride').disabled = false; $('#ride').focus({ focusVisible: false }); requestAnimationFrame(frame);
  hit('game_loaded', { seconds: Math.round(performance.now() / 1000) });
  // test hook, development builds only
  if (import.meta.env.DEV) window.game = { S, get you() { return you; }, THREE, RiderAndBike, loadGLBAssets, get player() { return player; }, get track() { return track; }, renderer, painter, camera, scene, career, grid, openShop, start, advance, draw, keys,
    run(sec, until) { S.manual = true; for (let i = 0; i < sec * 60; i++) { advance(1 / 60); view(1 / 60); if (until?.()) break; } draw(1 / 60); } };
})().catch((err) => { console.error(err); say('Could not start: ' + err.message); });
