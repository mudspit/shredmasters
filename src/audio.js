// Ride sounds are synthesised. The intro music is a real recording: "Pulaski Hi and Lois" by El Patapsco, CC BY 2.5 (keep the credit in index.html).
import { clamp } from './track.js';
import { CAST, BREATH } from './voiceClips.js';
let ctx, master, tune, tuneGain, playing = false, wind, tyre, chain, noise, clickAt = 0;
export let muted = false;

function loop(type, freq, q) {
  const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(0, Math.random());
  return { f, g };
}
export function startAudio() {
  if (ctx) { ctx.resume(); music(playing); return; }
  ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7;
  const c = ctx.createDynamicsCompressor(); master.connect(c).connect(ctx.destination);
  voiceBus = ctx.createGain(); voiceBus.gain.value = voiceLevel; voiceBus.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  wind = loop('bandpass', 500, 0.6); tyre = loop('lowpass', 220, 0.8); chain = loop('bandpass', 2600, 3);
  tune = new Audio('music/pulaski-hi-and-lois.mp3'); tune.loop = true; tuneGain = ctx.createGain(); tuneGain.gain.value = 0;
  ctx.createMediaElementSource(tune).connect(tuneGain).connect(master); music(playing); loadVoices();
}
export const awake = () => ctx?.state === 'running';
export function music(on) { // intro music: fades in on the menu, fades out for the ride
  playing = on; if (!ctx) return;
  const go = on && !document.hidden; tuneGain.gain.setTargetAtTime(go ? 0.55 : 0, ctx.currentTime, go ? 0.25 : 0.35);
  if (go) tune.play().catch(() => {}); else setTimeout(() => { if (!playing || document.hidden) tune.pause(); }, document.hidden ? 0 : 1800);
}
document.addEventListener('visibilitychange', () => music(playing));
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.05); }
export function hush() { if (!ctx) return; breathe(0); for (const l of [wind, tyre, chain]) l.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); }

function burst(freq, dur, vol, type = 'lowpass', q = 1) {
  if (!ctx) return;
  const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(), t = ctx.currentTime; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur);
}
export function tone(freq, dur, vol = 0.2, type = 'triangle', to = freq, delay = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay; o.type = type;
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}
export function ride(r, garden) {
  if (!ctx) return;
  const t = ctx.currentTime, v = r.v, on = !r.air && r.crash <= 0;
  wind.g.gain.setTargetAtTime(clamp((v / 22) ** 2, 0, 1) * 0.4 + (r.air ? 0.06 : 0), t, 0.1); wind.f.frequency.setTargetAtTime(350 + v * 45, t, 0.1);
  tyre.g.gain.setTargetAtTime(on ? clamp(v / 14, 0, 1) * (r.off ? 0.75 : garden ? 0.9 : 0.4) : 0, t, 0.03); tyre.f.frequency.setTargetAtTime((r.off ? 500 : 170) + v * 16, t, 0.05);
  chain.g.gain.setTargetAtTime(on && r.input.brake > 0.2 && v > 2 ? 0.1 : 0, t, 0.04);
  // freewheel ticks when coasting
  if (v > 1 && (r.input.pedal === 0 || r.air) && t > clickAt) { clickAt = t + clamp(0.5 / v, 0.03, 0.2); burst(5200, 0.018, 0.13, 'highpass'); }
}
export const sfx = {
  hop: () => { burst(900, 0.12, 0.25); tone(150, 0.12, 0.15, 'sine', 260); },
  land: (h) => { const k = clamp(h / 9, 0.1, 1); burst(260, 0.22, 0.8 * k); tone(95, 0.2, 0.6 * k, 'sine', 45); burst(3200, 0.08, 0.15 * k, 'bandpass', 4); },
  slam: () => { burst(400, 0.3, 0.9); tone(80, 0.3, 0.7, 'sine', 35); },
  log: () => { tone(190, 0.14, 0.7, 'triangle', 90); burst(700, 0.16, 0.7); },
  rock: () => { burst(1500, 0.12, 0.8, 'bandpass', 2); tone(130, 0.15, 0.5, 'sine', 60); },
  bump: () => { burst(600, 0.1, 0.45); tone(210, 0.08, 0.25, 'triangle', 120); },
  crash: () => { burst(500, 0.7, 1); tone(110, 0.5, 0.7, 'sine', 30); setTimeout(() => burst(2400, 0.3, 0.4, 'bandpass', 5), 160); setTimeout(() => burst(300, 0.4, 0.6), 330); },
  reset: () => tone(300, 0.2, 0.15, 'sine', 200),
  beep: (go) => tone(go ? 880 : 440, go ? 0.55 : 0.18, 0.3, 'triangle'),
  coin: (n) => { const f = 988 * 2 ** (Math.min(n, 9) / 12); tone(f, 0.07, 0.11, 'square'); tone(f * 1.335, 0.28, 0.11, 'triangle', f * 1.335, 0.06); },
  buy: () => { burst(2600, 0.07, 0.4, 'bandpass', 6); tone(392, 0.12, 0.2); tone(587, 0.12, 0.2, 'triangle', 587, 0.09); tone(784, 0.3, 0.2, 'triangle', 784, 0.18); },
  no: () => tone(196, 0.16, 0.2, 'triangle', 150),
  trick: () => { [784, 1047, 1319].forEach((f, i) => tone(f, 0.22, 0.13, 'triangle', f, i * 0.06)); burst(1600, 0.35, 0.18, 'bandpass', 2); },
  spin: () => burst(700, 0.45, 0.3, 'bandpass', 1.2),
  medal: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.4, 0.16, 'triangle', f, i * 0.1)),
  split: () => { tone(660, 0.12, 0.2); tone(990, 0.2, 0.2, 'triangle', 990, 0.1); },
  cheer: () => { for (let i = 0; i < 9; i++) setTimeout(() => burst(900 + Math.random() * 900, 0.6, 0.22, 'bandpass', 2.5), i * 130); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 0.18, 'triangle', f, i * 0.12)); },
};

// ------------------------------------------------------------------ rider voices: real recordings, all CC0 (docs/ASSET_LICENSES.md)
export let voiceLevel = 1; // 0 to 1.5, set by the volume slider; 1 is the mix as recorded
let voiceBus;
export function setVoiceLevel(v) { voiceLevel = clamp(v, 0, 1.5); voiceBus?.gain.setTargetAtTime(voiceLevel, ctx.currentTime, 0.03); }
let voices, lungs, effort = 0; const quiet = {}, last = {};
async function loadVoices() {
  try {
    voices = await ctx.decodeAudioData(await (await fetch('voice/riders.mp3')).arrayBuffer());
    const s = ctx.createBufferSource(); s.buffer = voices; s.loop = true; s.loopStart = BREATH[0]; s.loopEnd = BREATH[0] + BREATH[1];
    lungs = { s, g: ctx.createGain() }; lungs.g.gain.value = 0; s.connect(lungs.g).connect(voiceBus); s.start(0, BREATH[0]);
  } catch (e) { console.warn('No rider voices', e.message); }
}
const breathe = (v) => lungs?.g.gain.setTargetAtTime(v, ctx.currentTime, v ? 0.5 : 0.15);
export let voicesOn = true;
export function setVoices(on) { voicesOn = on; if (!on) { breathe(0); for (const q of Object.values(quiet)) if (ctx.currentTime < q.until) q.stop(); } }
const URGENT = { effort: 0, oof: 1, oi: 2, slow: 2, joy: 2, air: 3, hurt: 4 };
// who: 'you' or a rival's name. mood: effort, oof, hurt (aray ku), joy, air (nakupo, woohoo), oi or slow (ang bagal mo). far: metres away. side: -1 left to 1 right.
export function voice(who, mood, { vol = 1, far = 0, side = 0 } = {}) {
  const set = CAST[who]?.[mood]; if (!voicesOn || !voices || !set || far > 40) return false;
  const t = ctx.currentTime, q = quiet[who]; if (q && t < q.until && URGENT[mood] <= q.rank) return false; // one mouth each: only something worse cuts in
  q?.stop?.(); let i = (Math.random() * set.length) | 0; if (set.length > 1 && last[who + mood] === i) i = (i + 1) % set.length; last[who + mood] = i;
  const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), [at, len] = set[i], rate = 0.96 + Math.random() * 0.08;
  s.buffer = voices; s.playbackRate.value = rate; g.gain.value = vol / (1 + (far / 9) ** 2); p.pan.value = clamp(side, -0.85, 0.85);
  s.connect(g).connect(p).connect(voiceBus); s.start(t, at, len);
  quiet[who] = { until: t + len / rate + (mood === 'joy' ? 1.6 : mood === 'effort' ? 0.5 : 0.25), rank: URGENT[mood], stop: () => { g.gain.setTargetAtTime(0, ctx.currentTime, 0.02); s.stop(ctx.currentTime + 0.1); } };
  return true;
}
export function lungsFor(r, dt) { // breathing builds with sprinting and an empty tank, and settles when coasting
  if (!lungs || !voicesOn) return;
  const want = r.crash > 0 ? 0 : r.input.sprint && r.input.pedal ? 1 - r.stamina / 130 : r.stamina < 45 ? 0.7 : 0; // hard puffs only when really working
  effort += (want - effort) * Math.min(1, dt * (want > effort ? 1.1 : 0.5));
  const talking = quiet.you && ctx.currentTime < quiet.you.until; breathe(talking ? 0 : clamp(effort - 0.35, 0, 1) * 0.4); lungs.s.playbackRate.setTargetAtTime(0.98 + effort * 0.2, ctx.currentTime, 0.4);
}
