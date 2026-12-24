// Rider simulation. The player and every rival run through the same stepRider().
import { clamp, lerp } from './track.js';

const G = 9.81;

export function makeRider(track, d, lat, opts = {}, bike = {}) {
  const r = {
    name: 'You', power: 1, grip: 1, tough: 1, ai: false, ...opts,
    x: 0, d, y: 0, yaw: track.yaw(d), v: 0, vy: 0, air: false, airTime: 0, steer: 0, balance: 100, stamina: 100,
    crash: 0, safe: 0, shake: 0, pitch: 0, lean: 0, wheel: 0, crank: 0, slope: 0, finished: 0, lane: lat, hopCd: 0, events: [],
    input: { steer: 0, pedal: 0, brake: 0, hop: false, sprint: false }, off: false, maxV: 0, crashes: 0, bestAir: 0,
    susp: 0, brakes: 1, drag: 1, spring: 0, ...bike,
  };
  r.x = track.cx(d) + lat * Math.cos(r.yaw);
  r.y = track.ground(r.x, d);
  return r;
}

function hurt(r, amount, kind) {
  if (r.safe > 0 || r.crash > 0) return;
  r.balance -= amount * r.tough;
  r.shake = Math.min(1.5, r.shake + amount / 40);
  r.events.push([kind, amount]);
  if (r.balance <= 0) crash(r);
}
export function crash(r) {
  if (r.crash > 0 || r.safe > 0) return;
  r.crash = 1.7; r.crashes++;
  r.crashV = r.v; r.shake = 1.5;
  r.events.push(['crash', 100]);
}
export function respawn(track, r) {
  r.d = clamp(track.safe(r.d), 1, track.L - 2);
  const lat = clamp(track.lat(r.x, r.d), ...(track.single ? [-0.4, 0.4] : [-1.2, 1.2]));
  r.yaw = track.yaw(r.d);
  r.x = track.cx(r.d) + lat * Math.cos(r.yaw);
  r.y = track.ground(r.x, r.d);
  r.vy = 0; r.v = 4; r.air = false; r.crash = 0; r.safe = 2; r.balance = 100; r.steer = 0; if (r.trick) { r.trick.flip = r.trick.whip = r.trick.spin = r.trick.hands = r.trick.super = 0; r.trick.up = false; }
}

export function stepRider(track, r, dt) {
  const i = r.input;
  r.safe = Math.max(0, r.safe - dt);
  r.hopCd = Math.max(0, r.hopCd - dt);
  r.shake *= Math.exp(-dt * 5);
  if (r.crash > 0) {
    r.crash -= dt;
    r.v *= Math.exp(-dt * (track.hole(r.d) ? 30 : 3.5)); // nobody slides up a canyon wall
    r.d += Math.cos(r.yaw) * r.v * dt; r.x += Math.sin(r.yaw) * r.v * dt;
    r.y = track.ground(r.x, r.d, r.y); r.vy = 0; r.air = false;
    if (r.crash <= 0) respawn(track, r);
    return;
  }
  r.balance = Math.min(100, r.balance + dt * 7);

  const lat = track.lat(r.x, r.d), aLat = Math.abs(lat);
  r.off = aLat > track.half + (track.single ? 0.4 : 0.7);
  if (aLat > track.limit(lat)) { r.events.push(['reset', 0]); respawn(track, r); return; }

  // --- steering
  r.steer += clamp(i.steer - r.steer, -dt * 5, dt * 5);
  const k = track.curvature(r.d);
  const berm = Math.sign(lat) === -Math.sign(k) && aLat > 1.2 * track.w ? 4 : 0;
  const grip = (r.off ? 6.5 : 10.5 + berm) * r.grip * (i.brake > 0.5 ? 0.85 : 1);
  const rate = Math.min(1.9, grip / Math.max(r.v, 2)) * clamp(r.v / 2.5, 0, 1);
  const auth = r.air ? 0.25 : 1;
  const turn = r.steer * rate * auth;
  r.yaw += turn * dt;
  if (!r.ai) r.yaw += (track.yaw(r.d + r.v * 0.3) - r.yaw) * 1.1 * (1 - Math.abs(r.steer)) * auth * clamp(r.v / 4, 0, 1) * dt;
  r.yaw = clamp(r.yaw, -1.35, 1.35);
  r.lean += (clamp((turn * r.v) / 14, -0.55, 0.55) - r.lean) * Math.min(1, dt * 8);

  const warp = track.inWarp(r.d);
  if (warp) {
    r.yaw += (track.yaw(r.d + 1 + r.v * 0.12) - r.yaw) * Math.min(1, dt * 7); // the banked walls carry you round; steering still picks the line
    const c = track.cx(r.d), k = Math.cos(track.yaw(r.d)), l = (r.x - c) * k; // l: metres square off the line
    if (Math.abs(l) > 0.8) r.x = c + (Math.sign(l) * Math.min(1.2, 0.8 + (Math.abs(l) - 0.8) * (1 - Math.min(1, dt * 8)))) / k;
    if (!r.warped) { r.warped = true; r.events.push(['warp', 0]); }
  } else r.warped = false;

  const fx = Math.sin(r.yaw), fd = Math.cos(r.yaw);

  // --- speed
  if (!r.air) {
    const back = track.ground(r.x - fx * 0.5, r.d - fd * 0.5, r.y);
    r.slope = clamp((track.ground(r.x, r.d, r.y) - back) / 0.5, -1.2, 1.2);
    const sprint = i.sprint && r.stamina > 1 && i.pedal > 0;
    r.stamina = clamp(r.stamina + (sprint ? -26 : 9) * dt, 0, 100);
    const push = Math.min(3.4, (sprint ? 25 : 14.5) / Math.max(r.v, 1)) * i.pedal * r.power;
    let a = (-G * r.slope) / Math.sqrt(1 + r.slope * r.slope) + push - 0.0085 * r.drag * r.v * r.v - 0.28;
    if (r.off) a -= 1.2 + r.v * 0.2;
    if (track.inGarden(r.d) && !r.off) {
      a -= 0.12 * (1 - r.susp * 0.1) * r.v; r.shake = Math.max(r.shake, clamp(r.v / 26, 0, 0.45));
      if (r.v > 9.5) r.balance -= (r.v - 9.5) * 5.5 * dt * r.tough;
      if (r.balance <= 0) crash(r);
    }
    if (warp && r.v < 22) a += 11 * (1 - i.brake); // hyperspeed gully: up to about 80 km/h
    a -= i.brake * 7.5 * r.brakes;
    r.v = Math.max(0, r.v + a * dt);
    if (r.v < 0.6 && i.pedal > 0) r.v = Math.max(r.v, 0.6);
  } else r.v = Math.max(0, r.v - 0.0085 * r.drag * r.v * r.v * dt);
  r.maxV = Math.max(r.maxV, r.v);

  // --- hop
  if (i.hop && !r.air && r.hopCd <= 0) { r.vy = Math.max(r.vy, 0) + 4.3 + r.spring; r.air = true; r.airTime = 0; r.hopCd = 0.35; r.y += 0.04; r.events.push(['hop', 0]); }

  // --- move
  const px = r.x, pd = r.d;
  r.x += fx * r.v * dt; r.d += fd * r.v * dt;
  const g = track.ground(r.x, r.d, r.y);
  const vy = r.vy - G * dt;
  const y = r.y + (r.vy + vy) * 0.5 * dt;
  if (y > g + 0.015) {
    if (!r.air) { r.air = true; r.airTime = 0; }
    r.airTime += dt; r.y = y; r.vy = vy;
  } else {
    const gs = (g - track.ground(r.x - fx * 0.5, r.d - fd * 0.5, g + 0.1)) / 0.5;
    const hit = r.v * gs - vy;
    if (r.air) {
      if (r.airTime > 0.12) r.events.push(['land', hit]);
      r.bestAir = Math.max(r.bestAir, r.airTime);
      const safe = 8.5 + r.susp * 0.4 + track.soft(r.d);
      if (hit > safe) { hurt(r, (hit - safe) * 16, 'slam'); r.v *= 0.85; }
      r.shake = Math.max(r.shake, clamp(hit / 14, 0, 0.8));
    }
    r.air = false; r.y = g; r.vy = r.v * gs;
    if (track.hole(r.d) && r.d > track.air(r.d).lip + 1.2 && g < track.air(r.d).top - 1.5) { r.safe = 0; crash(r); } // came up short
  }
  const targetPitch = r.air ? clamp(Math.atan2(r.vy, Math.max(r.v, 3)) * 0.55, -0.5, 0.4) : Math.atan(r.slope);
  r.pitch += (targetPitch - r.pitch) * Math.min(1, dt * (r.air ? 4 : 12));
  r.wheel += (r.v * dt) / 0.37;
  if (i.pedal > 0 && !r.air) r.crank += Math.min(r.v * 0.75, 10) * dt * (0.6 + 0.4 * i.pedal);

  // --- obstacles
  for (const o of track.near(r.d)) {
    const [al, ac] = track.local(o, r.x, r.d);
    const [al0] = track.local(o, px, pd);
    const base = track.terrain(r.x, r.d);
    if (o.type === 'log') {
      if (al0 < 0 && al >= 0 && Math.abs(ac) < track.half + 0.6 && r.y < base + o.top) {
        if (r.v > 2.6) { hurt(r, 22 + r.v * 2.6, 'log'); r.v *= 0.5; }
        r.y = base + o.top; r.vy = 1.2; r.air = true; r.airTime = 0;
      }
    } else if (o.type === 'rock' || o.type === 'tree') {
      const rad = (o.type === 'tree' ? o.r * o.scale : o.r * 0.85) + 0.24;
      const dist = Math.hypot(al, ac);
      const tall = o.type === 'tree' ? 9 : o.r * 0.62;
      if (dist < rad && r.y < base + tall && al0 < 0.1) {
        const glance = Math.abs(ac) / rad;
        const side = Math.sign(ac) || 1;
        if (o.type === 'tree' && r.v > 4 && glance < 0.75) crash(r);
        else hurt(r, (14 + r.v * 4) * (1.15 - glance * 0.7), 'rock');
        r.v *= lerp(0.35, 0.8, glance);
        const push = (rad - Math.abs(ac)) * side + side * 0.05;
        r.x += push * o.c; r.d -= push * o.s;
      }
    } else if (o.type === 'ramp') {
      // riding into the side or the tall back edge of a kicker
      const e = track.rampH(o, al, ac);
      if (e > 0.5 && r.y < base + e - 0.5 && Math.abs(ac) < o.hw) {
        const side = Math.sign(ac) || 1;
        const push = (o.hw - Math.abs(ac) + 0.05) * side;
        r.x += push * o.c; r.d -= push * o.s;
        hurt(r, 18, 'rock'); r.v *= 0.7;
      }
    }
  }
}

export function collideRiders(riders) {
  for (let a = 0; a < riders.length; a++) for (let b = a + 1; b < riders.length; b++) {
    const p = riders[a], q = riders[b];
    if (p.crash > 0 || q.crash > 0 || p.safe > 0 || q.safe > 0 || Math.abs(p.y - q.y) > 1.2) continue;
    const dd = q.d - p.d, dx = q.x - p.x;
    if (Math.abs(dd) > 1.7 || Math.abs(dx) > 0.95) continue;
    const side = Math.sign(dx) || 1, push = (0.95 - Math.abs(dx)) * 0.5;
    p.x -= side * push; q.x += side * push;
    const rel = Math.abs(p.v - q.v);
    if (Math.abs(dd) > 1.1) { const back = dd > 0 ? p : q, front = dd > 0 ? q : p; if (back.v > front.v) back.v = lerp(back.v, front.v, 0.5); }
    for (const r of [p, q]) if (!r.bumpT || r.bumpT <= 0) { hurt(r, 6 + rel * 2, 'bump'); r.bumpT = 0.6; }
  }
}

export function think(track, r, riders, player, dt, R) {
  const i = r.input;
  i.hop = false; i.sprint = false; i.brake = 0; i.pedal = 1;
  r.laneT = (r.laneT || 0) - dt;
  if (r.laneT <= 0) { r.laneT = 2 + R() * 3; r.home = (R() - 0.5) * 3 * (track.single ? 0.15 : 1); }
  let lane = r.home;
  // corner line: drift to the inside
  lane += clamp(track.curvature(r.d + r.v) * 28, -1, 1) * track.w;
  const seen = new Set();
  for (let q = r.d; q < r.d + 32; q += 10) for (const o of track.near(q)) {
    if (seen.has(o) || o.type === 'tree' || o.big) continue;
    seen.add(o);
    const [al, ac] = track.local(o, r.x, r.d);
    const ahead = -al;
    if (ahead < -0.3 || ahead > 28) continue;
    if (o.type === 'log' && ahead < r.v * 0.36 && ahead > 0) { if (r.goofFor !== o) { r.goofFor = o; r.goof = R() < r.miss; } if (!r.goof) i.hop = true; }
    if (o.type === 'log' && r.v > 12 && ahead < 14) i.brake = 0.3;
    if (o.type === 'rock' && Math.abs(lane - o.lat) < o.r + 0.75) {
      const gap = o.r + 0.85, side = o.lat > 0 ? -1 : 1;
      lane = o.lat + side * gap;
    }
    if (o.type === 'ramp' && ahead < 22) lane = Math.abs(ac) < 2 ? o.lat : lane > o.lat ? o.lat + 2.4 : o.lat - 2.4;
  }
  for (const o of riders) {
    if (o === r) continue;
    const dd = o.d - r.d;
    if (track.single) { // no room beside another bike: sit behind it, and pull over for the player
      if (dd > 0 && dd < 4.5 && o.v < r.v + 0.5 && !o.crash && r !== player && o !== player) { i.brake = Math.max(i.brake, 0.5); i.pedal = 0; }
      if (o === player && dd < 0 && dd > -9 && o.v > r.v - 1.5) { r.yield = 1.2; r.side ||= R() < 0.5 ? -1 : 1; }
      if (dd > 0 && dd < 6 && o.yield > 0) lane = -o.side * 0.42;
      continue;
    }
    if (dd > 0 && dd < 5 && o.v < r.v + 1) { const ol = track.lat(o.x, o.d); if (Math.abs(ol - lane) < 0.9) lane = ol + (ol > 0 ? -1.1 : 1.1); }
  }
  if (track.single) { r.yield = Math.max(0, (r.yield || 0) - dt); if (r.yield > 0) lane = r.side * (track.half - 0.1); else r.side = 0; lane = clamp(lane, -track.half + 0.1, track.half - 0.1); }
  lane = clamp(lane, -2.6, 2.6);
  r.lane += clamp(lane - r.lane, -dt * 4, dt * 4);
  const look = 3.5 + r.v * 0.45, td = r.d + look;
  const tx = track.cx(td) + r.lane * Math.cos(track.yaw(td));
  i.steer = clamp((Math.atan2(tx - r.x, look) - r.yaw) * 4, -1, 1);
  // corner speed
  const kk = Math.max(Math.abs(track.curvature(r.d + r.v * 0.8)), Math.abs(track.curvature(r.d + r.v * 1.4)), 0.004);
  // Pack-keeping: rivals ahead of the player ease off, rivals behind push on, so mistakes are recoverable.
  const gap = r.d - player.d, pace = r === player ? 1 : clamp(0.9 - gap * 0.008, 0.66, 1.05);
  const vmax = Math.min(Math.sqrt((9.2 * r.grip) / kk) * pace, track.inGarden(r.d + r.v * 0.7) ? 9.3 : 30, r === player ? 30 : 16.5 * pace * r.basePower);
  if (track.single && r.yield > 0 && r.v > 5) i.brake = Math.max(i.brake, 0.35);
  const need = track.need(r.d); // never brake or sit in a queue on the way to a gap: the only safe speed is a fast one
  if (need) { r.power = r.basePower; if (r.v < need) { i.brake = 0; i.pedal = 1; i.sprint = r.stamina > 5; return; } if (r.v > need + 3.5) { i.pedal = 0; i.brake = clamp((r.v - need - 3.5) * 0.5, 0, 1); } return; }
  if (r.v > vmax) { i.brake = Math.max(i.brake, clamp((r.v - vmax) * 0.5, 0, 1)); i.pedal = 0; }
  r.power = r.basePower * pace;
}
