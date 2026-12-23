// Ride sounds are synthesised. The intro music is a real recording: "Pulaski Hi and Lois" by El Patapsco, CC BY 2.5 (keep the credit in index.html).
import { clamp } from './track.js';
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
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  wind = loop('bandpass', 500, 0.6); tyre = loop('lowpass', 220, 0.8); chain = loop('bandpass', 2600, 3);
  tune = new Audio('music/pulaski-hi-and-lois.mp3'); tune.loop = true; tuneGain = ctx.createGain(); tuneGain.gain.value = 0;
  ctx.createMediaElementSource(tune).connect(tuneGain).connect(master); music(playing);
}
export const awake = () => ctx?.state === 'running';
export function music(on) { // intro music: fades in on the menu, fades out for the ride
  playing = on; if (!ctx) return;
  const go = on && !document.hidden; tuneGain.gain.setTargetAtTime(go ? 0.55 : 0, ctx.currentTime, go ? 0.25 : 0.35);
  if (go) tune.play().catch(() => {}); else setTimeout(() => { if (!playing || document.hidden) tune.pause(); }, document.hidden ? 0 : 1800);
}
document.addEventListener('visibilitychange', () => music(playing));
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.05); }
export function hush() { if (!ctx) return; for (const l of [wind, tyre, chain]) l.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); }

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
  medal: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.4, 0.16, 'triangle', f, i * 0.1)),
  split: () => { tone(660, 0.12, 0.2); tone(990, 0.2, 0.2, 'triangle', 990, 0.1); },
  cheer: () => { for (let i = 0; i < 9; i++) setTimeout(() => burst(900 + Math.random() * 900, 0.6, 0.22, 'bandpass', 2.5), i * 130); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 0.18, 'triangle', f, i * 0.12)); },
};
