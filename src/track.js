// Track definition and height field.
// Track space: d = distance down the mountain (world z = -d), x = world x, lat = metres right of the trail centre.

import { RAMPAGE, HARDLINE, BALOC, lineLength, layLine, deckY, dress, ridge } from './freeride.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
export function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

export const COURSES = {
  enduro: {
    id: 'enduro', name: 'Larch Hollow', kind: 'Enduro', region: 'Misty Forest', length: 1150, seed: 11,
    curves: [[13, 0.043, 0.4], [3.2, 0.105, 2.1]],
    grade: [0.075, [0.1, 0.017, 2.2], [0.035, 0.05, 1]],
    gap: [15, 25], mix: { log: 0.3, rocks: 0.24, garden: 0.12, ramp: 0.17, rollers: 0.17 }, laneTrees: 1.0,
    theme: {
      sunDir: [-0.42, 0.8, 0.42], sun: 0xffedc4, sunI: 4.8, skyTop: 0x2f93d8, skyLow: 0xc4ecee, fog: 0x9cc4b4, fogD: 0.0088, cloud: 0.3, props: ['cabin', 'lookout', 'stack', 'wall'], gate: 1, fence: 0.6, chunky: 1, toads: 0.35,
      hemiSky: 0xa6dfe0, hemiGround: 0x5a5432, hemiI: 1.5, dirt: 0xc4a084, litter: 0xa8b070, wet: 0.35, leaf: [1.12, 1.4, 0.8], wallTint: [0.9, 1.2, 0.95], ferns: 1.5, treeferns: 0.27, mountains: [0xa9b6b4, 0x8d9d95, 0x76877a],
    },
  },
  downhill: {
    id: 'downhill', name: 'Ember Ridge', kind: 'Downhill', region: 'Misty Forest', length: 1400, seed: 23,
    curves: [[14, 0.036, 1.2], [2.4, 0.09, 0.5]],
    grade: [0.19, [0.05, 0.02, 0], [0.03, 0.05, 1]],
    gap: [21, 34], mix: { log: 0.14, rocks: 0.32, garden: 0.1, ramp: 0.27, rollers: 0.17 }, laneTrees: 0.75,
    theme: {
      sunDir: [0.45, 0.78, -0.3], sun: 0xfff0d8, sunI: 4.2, skyTop: 0x1f86d6, skyLow: 0xbfeaf2, fog: 0xa9c8b8, fogD: 0.0068, cloud: 0.2, props: ['cabin', 'lookout', 'stack', 'wall'], gate: 1, fence: 0.6, chunky: 1, toads: 0.2,
      hemiSky: 0xa4dde6, hemiGround: 0x7a6242, hemiI: 1.5, dirt: 0xf0cda8, litter: 0xc4c088, wet: 0, leaf: [1.2, 1.42, 0.75], wallTint: [0.95, 1.2, 0.9], ferns: 0.8, treeferns: 0.14, mountains: [0xb9c2c6, 0x9aa7a8, 0x7f8d86],
    },
  },
  granite: {
    id: 'granite', name: 'Granite Pass', kind: 'Enduro', region: 'High Peaks', shape: 'alpine', length: 1250, seed: 37,
    curves: [[14, 0.04, 0.9], [3.4, 0.098, 1.4]],
    grade: [0.09, [0.095, 0.0165, 0.6], [0.035, 0.048, 2]],
    gap: [15, 25], mix: { rocks: 0.34, garden: 0.2, ramp: 0.18, rollers: 0.2, log: 0.08 }, laneTrees: 0.3,
    theme: {
      sunDir: [-0.5, 0.72, 0.3], sun: 0xfff4e2, sunI: 4.6, skyTop: 0x1f5cb4, skyLow: 0x9cc6ec, fog: 0x93b3d4, fogD: 0.0032, cloud: 0.1, props: ['wall', 'shack'], gate: 1, fence: 0.5,
      hemiSky: 0xc6dcf2, hemiGround: 0x5a5a40, hemiI: 1.25, dirt: 0xd8ccba, litter: 0xe2f0c0, turf: 'grass', cliff: 0xb9b2a8, wet: 0,
      trees: [['pine', 0.74, 0.24, 2], ['crag', 0.26, 0.8, 2]], stone: [1.15, 1.12, 1.08],
      ferns: 0, shrubs: 0.25, woody: 0.12, stones: 3, tufts: 5, blooms: 1.6, tuftTint: [0.5, 0.62, 0.42],
      peaks: { h: 330, base: 0x5f7350, rock: 0xa9a099, snow: 1 },
    },
  },
  skyline: {
    id: 'skyline', name: 'Skyline Drop', kind: 'Downhill', region: 'High Peaks', shape: 'alpine', length: 1500, seed: 52,
    curves: [[15, 0.034, 0.3], [2.6, 0.085, 2.4]],
    grade: [0.2, [0.055, 0.019, 0.5], [0.03, 0.05, 0]],
    gap: [20, 32], mix: { rocks: 0.3, garden: 0.13, ramp: 0.33, rollers: 0.18, log: 0.06 }, laneTrees: 0.24,
    theme: {
      sunDir: [0.55, 0.6, -0.15], sun: 0xffeccc, sunI: 4.8, skyTop: 0x2c69b4, skyLow: 0xbcd6ea, fog: 0x9db6cc, fogD: 0.0034, cloud: 0.3, props: ['wall', 'tower'], gate: 1, fence: 0.5,
      hemiSky: 0xd0e0f0, hemiGround: 0x5e5a48, hemiI: 1.25, dirt: 0xcfc6bc, litter: 0xe0dcb0, turf: 'grass', cliff: 0xaaa6a2, wet: 0.1,
      trees: [['pine', 0.45, 0.24, 2], ['crag', 0.55, 0.8, 2]], stone: [1.05, 1.06, 1.08],
      ferns: 0, shrubs: 0.15, woody: 0.05, stones: 4.5, tufts: 3.6, blooms: 0.8, tuftTint: [0.6, 0.62, 0.42],
      peaks: { h: 400, base: 0x69705a, rock: 0x98948f, snow: 1.5 },
    },
  },
  gulch: {
    id: 'gulch', name: 'Dry Gulch', kind: 'Enduro', region: 'Red Canyon', shape: 'canyon', length: 1200, seed: 71,
    curves: [[15, 0.042, 2.0], [3, 0.11, 0.2]],
    grade: [0.08, [0.095, 0.018, 1.8], [0.035, 0.05, 0.4]],
    gap: [15, 24], mix: { rocks: 0.33, garden: 0.15, ramp: 0.22, rollers: 0.3 }, laneTrees: 0.24,
    theme: {
      sunDir: [-0.35, 0.72, -0.4], sun: 0xffe8c4, sunI: 5, skyTop: 0x0f86dc, skyLow: 0x9fe2f7, fog: 0xc9d2c6, fogD: 0.0036, cloud: 0.12, props: ['shack', 'tower', 'wall'], gate: 1, fence: 1,
      hemiSky: 0x7fd9e6, hemiGround: 0xa8683f, hemiI: 1.45, dirt: 0xf2bb9a, litter: 0xf0b896, turf: 'sand', cliff: 0xe08a5c, band: 1, wet: 0,
      trees: [['cactus', 0.72, 0.28, 2], ['crag', 0.28, 0.8, 2]], stone: [2.3, 1.45, 0.98],
      ferns: 0, shrubs: 0.45, woody: 0.2, stones: 2.6, tufts: 1.4, blooms: 0, leaf: [1.5, 1.1, 0.75], tuftTint: [0.95, 0.72, 0.5],
      peaks: { h: 190, base: 0xb4754e, rock: 0xb96a45, snow: 0, mesa: 1 },
    },
  },
  mesa: {
    id: 'mesa', name: 'Red Mesa', kind: 'Downhill', region: 'Red Canyon', shape: 'canyon', length: 1450, seed: 88,
    curves: [[14, 0.037, 0.8], [2.6, 0.088, 1.7]],
    grade: [0.19, [0.055, 0.02, 0.3], [0.03, 0.05, 1.5]],
    gap: [20, 31], mix: { rocks: 0.27, garden: 0.1, ramp: 0.36, rollers: 0.27 }, laneTrees: 0.2,
    theme: {
      sunDir: [0.6, 0.42, 0.25], sun: 0xffd29a, sunI: 5, skyTop: 0x1c7fd0, skyLow: 0xb8e2ea, fog: 0xd8c3a8, fogD: 0.0038, cloud: 0.25, props: ['tower', 'wall', 'shack'], gate: 1, fence: 1,
      hemiSky: 0x86d3de, hemiGround: 0xa86038, hemiI: 1.4, dirt: 0xf0ae8a, litter: 0xe8a680, turf: 'sand', cliff: 0xd47448, band: 1, wet: 0,
      trees: [['cactus', 0.5, 0.28, 2], ['crag', 0.5, 0.8, 2]], stone: [2.3, 1.3, 0.85],
      ferns: 0, shrubs: 0.35, woody: 0.2, stones: 2.8, tufts: 1, blooms: 0, leaf: [1.5, 1.05, 0.7], tuftTint: [0.95, 0.7, 0.48],
      peaks: { h: 230, base: 0xa8643f, rock: 0xb25c38, snow: 0, mesa: 1 },
    },
  },
  copper: {
    id: 'copper', name: 'Copper Woods', kind: 'Enduro', region: 'Autumn Forest', length: 1300, seed: 64,
    curves: [[13, 0.045, 1.6], [3.3, 0.1, 0.4]],
    grade: [0.08, [0.1, 0.017, 1.2], [0.035, 0.05, 2]],
    gap: [15, 24], mix: { log: 0.28, rocks: 0.24, garden: 0.13, ramp: 0.18, rollers: 0.17 }, laneTrees: 0.85,
    theme: {
      sunDir: [0.5, 0.5, 0.35], sun: 0xffdca8, sunI: 4.4, skyTop: 0x2a8ad4, skyLow: 0xcfecea, fog: 0xd2b98c, fogD: 0.0064, cloud: 0.25, props: ['cabin', 'lookout', 'stack', 'wall'], gate: 1, fence: 0.6, chunky: 1, toads: 0.4,
      hemiSky: 0xacdcdc, hemiGround: 0x84562c, hemiI: 1.45, dirt: 0xb0957c, litter: 0xe2a468, wet: 0.3, ferns: 0.7, treeferns: 0, leaf: [2.9, 1.3, 0.42], wallTint: [1.45, 0.98, 0.55], mountains: [0xc3b8aa, 0xb39c80, 0x9c8060],
    },
  },
  // Single track. half: trail half width; bends: straights and turns in metres and the heading they swing to (radians);
  // esses: runs of linked turns; tail: straight metres before the finish.
  sipit: {
    id: 'sipit', name: 'Sipit Trail', kind: 'Enduro', region: 'Single Track', length: 1150, seed: 141, half: 0.95, tail: 40,
    bends: { hold: [5, 20], turn: [21, 30], amp: 0.62 }, esses: { every: 150, n: 6, turn: 22, amp: 0.6 },
    grade: [0.095, [0.075, 0.019, 2.2], [0.03, 0.06, 1]],
    gap: [9, 17], mix: { roots: 0.36, rocks: 0.34, log: 0.14, ramp: 0.06, rollers: 0.1 }, laneTrees: 1.35, boulders: 0.05,
    theme: {
      sunDir: [-0.35, 0.85, 0.3], sun: 0xf4ffd0, sunI: 4.4, skyTop: 0x4aa3b8, skyLow: 0xd2eedd, fog: 0x86b190, fogD: 0.0125, cloud: 0.45, gate: 1, fence: 0, chunky: 1, toads: 0.55,
      hemiSky: 0xa9e0c4, hemiGround: 0x4c5a2a, hemiI: 1.55, dirt: 0x94775c, litter: 0x86b83e, turf: 'grass', wet: 0.55, leaf: [0.92, 1.4, 0.6], wallTint: [0.72, 1.15, 0.72], ferns: 1.9, treeferns: 0.3, roots: 0.55, moss: 1, mountains: [0x9fb8a8, 0x83a08c, 0x6b8a72],
    },
  },
  skulls: {
    id: 'skulls', name: '3skulls', kind: 'Downhill', region: 'Single Track', shape: 'cliff', length: 1300, seed: 163, half: 1.1, tail: 60,
    bends: { hold: [62, 96], turn: [34, 46], amp: 0.46 },
    grade: [0.33, [0.09, 0.021, 0.4], [0.035, 0.05, 1]], end: { d: 70, slope: 0.1 },
    gap: [9, 15], mix: { ramp: 0.82, rocks: 0.08, rollers: 0.1 }, laneTrees: 0.42, jump: [1.0, 1.55], coinV: 15,
    theme: {
      sunDir: [0.5, 0.62, -0.3], sun: 0xffe6b8, sunI: 5, skyTop: 0x1b78cc, skyLow: 0xc2e4ee, fog: 0xbcd3da, fogD: 0.00085, cloud: 0.2, gate: 1, fence: 0, far: 5200, lake: 1, soil: 1,
      hemiSky: 0xb4dcee, hemiGround: 0x9a7048, hemiI: 1.35, dirt: 0xeeb68a, litter: 0xffb070, turf: 'grass', cliff: 0xc7a184, wet: 0,
      trees: [['pine', 0.75, 0.24, 2], ['crag', 0.25, 0.8, 2]], stone: [1.7, 1.3, 0.98],
      ferns: 0, shrubs: 0.35, woody: 0.15, stones: 3, tufts: 3, blooms: 0.2, leaf: [1.5, 1.25, 0.7], tuftTint: [0.95, 0.84, 0.48],
      peaks: { h: 250, base: 0x7d8a68, rock: 0xa09a94, snow: 1.1 },
    },
  },
  dausdos: {
    id: 'dausdos', name: 'Dausdos dh track', kind: 'Downhill', region: 'Single Track', length: 1300, seed: 187, half: 1.0, tail: 175,
    bends: { hold: [18, 44], turn: [28, 40], amp: 0.5 },
    grade: [0.315, [0.09, 0.022, 0.2], [0.035, 0.055, 1]], bigDrop: { lip: 66, slope: 0.62, land: 46, run: 42 },
    gap: [10, 18], mix: { drop: 0.26, rocks: 0.32, garden: 0.14, roots: 0.12, log: 0.06, ramp: 0.1 }, laneTrees: 0.9, boulders: 0.3, huge: 5.2, jump: [0.8, 1.1], coinV: 13,
    theme: {
      sunDir: [0.4, 0.82, 0.25], sun: 0xfdf6cf, sunI: 4.5, skyTop: 0x3f94b4, skyLow: 0xcdeae0, fog: 0x8fb3a0, fogD: 0.0088, cloud: 0.4, gate: 1, fence: 0, chunky: 1, toads: 0.35,
      hemiSky: 0xaadccc, hemiGround: 0x565a34, hemiI: 1.5, dirt: 0xa88e76, litter: 0x7fae40, turf: 'grass', cliff: 0x8d9284, wet: 0.4, leaf: [0.95, 1.38, 0.62], wallTint: [0.74, 1.12, 0.76], ferns: 0.9, shrubs: 0.6, treeferns: 0.15, roots: 0.22, moss: 1, mountains: [0xa3b6ae, 0x869f92, 0x6c8576],
    },
  },
  baloc: {
    id: 'baloc', name: 'Baloc Trail', kind: 'Enduro', region: 'Single Track', shape: 'alpine', length: lineLength(BALOC), seed: 251, half: 0.95, line: BALOC, palms: [[20, 150], [330, 420], [600, 690], [1340, 1600]], laneTrees: 1.2, boulders: 0.05, jump: [1, 1], coinV: 15,
    theme: {
      sunDir: [-0.4, 0.75, 0.3], sun: 0xf6ffd4, sunI: 4.6, skyTop: 0x2f97c4, skyLow: 0xcdeee4, fog: 0x93bfa4, fogD: 0.0045, cloud: 0.35, gate: 1, fence: 0, chunky: 1, toads: 0.45,
      hemiSky: 0xaee2cc, hemiGround: 0x3f5a22, hemiI: 1.55, dirt: 0x9a775a, litter: 0x6fb52e, turf: 'grass', cliff: 0x76825f, wet: 0.4, leaf: [0.85, 1.45, 0.55], wallTint: [0.68, 1.18, 0.68], ferns: 2, treeferns: 0.3, roots: 0.3, moss: 1, view: 1, shrubs: 0.5, tufts: 3, blooms: 0.6, tuftTint: [0.45, 0.66, 0.3],
      mountains: [0x86ab8c, 0x5f8a66, 0x3f6b48], peaks: { h: 340, base: 0x3f6e34, rock: 0x5f7a52, snow: 0 },
    },
  },
  // Freeride: hand-drawn lines (src/freeride.js).
  rampage: {
    id: 'rampage', name: 'Rampage', kind: 'Big mountain', region: 'Freeride', shape: 'ridge', solo: true, length: lineLength(RAMPAGE), seed: 211, half: 1.15, line: RAMPAGE, laneTrees: 0.32, boulders: 0.07, jump: [1, 1], coinV: 15,
    theme: {
      sunDir: [-0.5, 0.55, -0.32], sun: 0xffdfb4, sunI: 5.2, skyTop: 0x1273cf, skyLow: 0xb4e0f0, fog: 0xd9c3ac, fogD: 0.0017, cloud: 0.15, gate: 1, fence: 0, far: 1600,
      hemiSky: 0x8fd0e2, hemiGround: 0xc98258, hemiI: 1.95, dirt: 0xf2b48e, litter: 0xe79f78, turf: 'sand', cliff: 0xdb7a4c, band: 2, wet: 0,
      trees: [['cactus', 0.35, 0.28, 2], ['crag', 0.65, 0.8, 2]], stone: [2.7, 1.35, 0.8],
      ferns: 0, shrubs: 0.3, woody: 0.12, stones: 2.4, tufts: 0.8, blooms: 0, leaf: [1.5, 1.05, 0.7], tuftTint: [0.95, 0.7, 0.48],
      peaks: { h: 260, base: 0xa8643f, rock: 0xb9603a, snow: 0, mesa: 1 },
    },
  },
  hardline: {
    id: 'hardline', name: 'Hard Line', kind: 'Downhill', region: 'Freeride', length: lineLength(HARDLINE), seed: 229, half: 1.05, line: HARDLINE, laneTrees: 0.75, boulders: 0.16, huge: 4.2, jump: [1, 1], coinV: 15,
    theme: {
      sunDir: [0.42, 0.7, 0.3], sun: 0xfff2d2, sunI: 4.4, skyTop: 0x4a8fc0, skyLow: 0xd4e6ea, fog: 0xa9bfbe, fogD: 0.0042, cloud: 0.62, gate: 1, fence: 0,
      hemiSky: 0xbcd8de, hemiGround: 0x565a3c, hemiI: 1.4, dirt: 0x9c8a7a, litter: 0x8fae48, turf: 'grass', cliff: 0x7d848c, wet: 0.45, moss: 1, roots: 0.12,
      trees: [['pine', 0.9, 0.24, 2], ['crag', 0.1, 0.8, 2]], stone: [0.86, 0.92, 1.02],
      ferns: 1.7, shrubs: 0.4, woody: 0.5, stones: 3, tufts: 4, blooms: 0.5, leaf: [1.05, 1.3, 0.6], tuftTint: [0.6, 0.7, 0.36],
      peaks: { h: 240, base: 0x66803f, rock: 0x7c8288, snow: 0 },
    },
  },
  dusk: {
    id: 'dusk', name: 'Last Light', kind: 'Downhill', region: 'Autumn Forest', length: 1600, seed: 97,
    curves: [[15, 0.035, 2.2], [2.5, 0.092, 1]],
    grade: [0.195, [0.055, 0.0195, 0.2], [0.032, 0.05, 1]],
    gap: [19, 30], mix: { log: 0.15, rocks: 0.3, garden: 0.12, ramp: 0.27, rollers: 0.16 }, laneTrees: 0.7,
    theme: {
      sunDir: [0.3, 0.2, -0.75], sun: 0xffa45c, sunI: 4.6, skyTop: 0x4c5f8e, skyLow: 0xffb878, fog: 0xd08f6a, fogD: 0.0068, cloud: 0.55, props: ['cabin', 'lookout', 'stack', 'wall'], gate: 1, fence: 0.6, chunky: 1, toads: 0.25,
      hemiSky: 0x9fb4dc, hemiGround: 0x6a4434, hemiI: 1.45, dirt: 0xc4a68c, litter: 0xcf9468, wet: 0, ferns: 0.6, treeferns: 0, leaf: [2.5, 1.05, 0.4], wallTint: [1.15, 0.78, 0.55], mountains: [0xc99a86, 0x9c7674, 0x6f5a60],
    },
  },
};
export const HALF = 3.2; // half width of a normal trail

export class Track {
  constructor(cfg) {
    this.cfg = cfg;
    this.L = cfg.length; this.half = cfg.half || HALF; this.single = this.half < 2; this.w = this.half / HALF; this.drops = []; this.airs = [];
    if (cfg.line) layLine(this); else if (cfg.bends) this.layPath();
    this.rollers = [];
    this.ramps = [];
    this.items = [];
    this.gardens = [];
    this.populate();
    if (cfg.bends) this.layProfile();
    if (cfg.shape === 'cliff') this.lake = this.cy(this.L) - 5;
    this.placeCoins();
    this.buckets = new Map();
    for (const it of this.items) {
      for (let b = Math.floor((it.d - 6) / 10); b <= Math.floor((it.d + 6) / 10); b++) {
        if (!this.buckets.has(b)) this.buckets.set(b, []);
        this.buckets.get(b).push(it);
      }
    }
  }
  // Single-track courses are drawn once into tables, 4 samples a metre.
  layPath() {
    const { bends: b, esses: s, tail } = this.cfg, R = rng(this.cfg.seed + 1), K = [[-80, 0], [38, 0]], end = this.L - tail; let d = 38, sg = R() < 0.5 ? -1 : 1, next = s ? 110 : 1e9;
    const turn = (len, h) => { d += len; K.push([d, h]); sg = -sg; };
    while (d < end - 45) {
      if (d > next && d < end - s.n * s.turn - 40) { for (let i = 0; i < s.n; i++) turn(s.turn, sg * s.amp * lerp(0.8, 1.1, R())); next = d + s.every; } // an s section
      else turn(lerp(...b.turn, R()), sg * b.amp * lerp(0.6, 1.1, R()));
      d = Math.min(d + lerp(...b.hold, R()), end - 38); K.push([d, K.at(-1)[1]]);
    }
    K.push([end, 0], [this.L + 400, 0]);
    this.xs = this.table((q, i) => { while (K[i.k + 1][0] < q) i.k++; const [a, h0] = K[i.k], [z, h1] = K[i.k + 1]; return Math.tan(lerp(h0, h1, smooth(a, z, q))); });
  }
  layProfile() { // height: the course grade, small drops, then the run to the line
    const { grade: [g, a, b], end, bigDrop: B } = this.cfg, L = this.L, lip = B && L - B.lip; if (B) this.lip = lip;
    this.ys = this.table((q) => {
      let s = g + a[0] * Math.sin(a[1] * q + a[2]) + b[0] * Math.sin(b[1] * q + b[2]);
      if (end) s = lerp(s, end.slope, smooth(L - end.d, L - end.d * 0.3, q));
      if (B) { s = lerp(s, 0.1, smooth(lip - B.run - 25, lip - B.run, q)); s = lerp(s, B.slope, smooth(lip, lip + 1, q)); s = lerp(s, 0.05, smooth(lip + B.land, L - 2, q)); }
      return -lerp(s, 0.03, smooth(L + 4, L + 30, q));
    });
  }
  table(f) { const n = Math.ceil((this.L + 400) * 4), t = new Float64Array(n), i = { k: 0 }; let v = 0, zero = 0; for (let j = 0; j < n; j++) { const q = j / 4 - 70; if (j === 280) zero = v; t[j] = v; v += f(q + 0.125, i) / 4; } for (let j = 0; j < n; j++) t[j] -= zero; return t; }
  read(t, d) { const q = clamp((d + 70) * 4, 0, t.length - 1.001), i = q | 0; return t[i] + (t[i + 1] - t[i]) * (q - i); }
  // where riders line up: three rows, or one behind the other on single track. The first place is the player's.
  slots() { return this.single ? [2.2, 4.9, 7.6, 10.3, 13, 15.7].map((d) => [d, 0]) : [[2.2, 0], [2.2, -1.9], [2.2, 1.9], [6, -1.9], [6, 1.9], [6, 0]]; }
  // the jump or drop at d, from its lip to the end of its landing
  air(d) { return this.airs.find((o) => d > o.lip && d < o.end); }
  // true where the ground is a hole or a cliff face, not something to ride on
  hole(d) { return this.airs.some((o) => d > o.lip && d < o.land); }
  // where a rider goes after a fall: past a hole, or back far enough for a run at the next one
  safe(d) { for (const o of this.airs) { if (d > o.lip - 1 && d < o.land + 2) return o.land + 3; if (d > o.lip - 30 && d <= o.lip - 1 && o.kind === 'gap') return Math.max(1, o.lip - 30); } return d; }
  // the speed a jump needs, for riders who cannot see it coming
  need(d) { const o = this.airs.find((q) => q.kind === 'gap' && d > q.lip - 36 && d < q.lip + 1); return o ? o.v : 0; }
  soft(d) { if (this.cfg.line) return this.air(d) ? 11.5 : 3; return this.lip && d > this.lip + 1.5 && d < this.L + 6 ? 7 : this.cfg.jump ? 2 : 0; } // dug-in landings forgive more
  cx(d) {
    if (this.xs) return this.read(this.xs, d);
    let x = 0;
    const e = smooth(10, 90, d);
    for (const [a, k, p] of this.cfg.curves) x += a * (Math.sin(k * d + p) - Math.sin(p));
    return x * e;
  }
  yaw(d) { return Math.atan(this.cx(d + 0.5) - this.cx(d - 0.5)); }
  curvature(d) { return (this.yaw(d + 2) - this.yaw(d - 2)) / 4; }
  cy(d) {
    if (this.ys) { let h = this.read(this.ys, d); for (const s of this.drops) if (d > s.d) h -= s.h * smooth(s.d, s.d + s.w, d); return h; }
    const [g, a, b] = this.cfg.grade;
    const I = (q) => (-q[0] / q[1]) * (Math.cos(q[1] * d + q[2]) - Math.cos(q[2]));
    return -(g * d + I(a) + I(b));
  }
  place(o, d, lat) { // anchor an object square to the trail
    const th = this.yaw(d);
    Object.assign(o, { d, lat, th, s: Math.sin(th), c: Math.cos(th) });
    o.x = this.cx(d) + lat * o.c;
    o.dd = d - lat * o.s;
    return o;
  }
  // position relative to an anchored object: [along, across]
  local(o, x, d) {
    const px = x - o.x, pd = d - o.dd;
    return [pd * o.c + px * o.s, px * o.c - pd * o.s];
  }
  lat(x, d) { return (x - this.cx(d)) * Math.cos(this.yaw(d)); }

  terrain(x, d) {
    const yaw = this.yaw(d);
    const lat = (x - this.cx(d)) * Math.cos(yaw), a = Math.abs(lat), sg = Math.sign(lat) || 1;
    let h = this.cy(d);
    for (const r of this.rollers) {
      if (d > r.d && d < r.d + r.n * r.wl) h += r.amp * 0.5 * (1 - Math.cos(((d - r.d) / r.wl) * Math.PI * 2)) * (1 - smooth(4, 8, a));
    }
    // banked berm on the outside of bends
    const k = this.curvature(d);
    if (this.hill) h = lerp(h, this.read(this.hill, d), smooth(18, 75, a)); // cliffs across the trail melt into the hillside
    if (this.single) return this.narrow(x, d, lat, a, sg, k, h);
    if (k * sg < 0) h += clamp(Math.abs(k) * 22, 0, 0.9) * smooth(1.4, 4, a) * (1 - smooth(5, 11, a) * 0.7);
    const t = Math.max(0, a - 3.8);
    const soft = (t * t) / (t + 3);
    const tilt = 0.5 + 0.28 * Math.sin(d * 0.009 + this.cfg.seed);
    if (this.cfg.shape === 'canyon') { // stepped rock walls on both sides
      const w = 13 + 7 * vnoise(d * 0.028, sg * 9 + 20), top = 0.75 + 0.5 * vnoise(d * 0.011, sg * 4 + 50);
      h += soft * 0.22 + (10 * smooth(w, w + 5, a) + 12 * smooth(w + 11, w + 17, a) + 12 * smooth(w + 30, w + 38, a)) * top;
    } else if (this.cfg.shape === 'alpine') { // open meadow above, long drop below
      if (lat < 0) h += tilt * Math.min(soft, 30 + soft * 0.35) * 0.62; else h -= 46 * Math.tanh((tilt * soft * 0.85) / 46);
      h += (vnoise(x * 0.035 + 4, d * 0.035) - 0.5) * Math.min(t * 0.3, 9);
    } else if (lat < 0) h += tilt * soft * 0.9;
    else h -= 26 * Math.tanh((tilt * soft * 0.8) / 26);
    h += (vnoise(x * 0.11, d * 0.11) - 0.5) * Math.min(t * 0.28, 2.6) + (vnoise(x * 0.4 + 9, d * 0.4) - 0.5) * Math.min(t * 0.12, 0.4);
    return h;
  }
  narrow(x, d, lat, a, sg, k, h) { // the same idea, cut to the width of one bike
    const e = this.half, t = Math.max(0, a - e - 0.7), bump = (vnoise(x * 0.11, d * 0.11) - 0.5) * Math.min(t * 0.3, 2.6) + (vnoise(x * 0.4 + 9, d * 0.4) - 0.5) * Math.min(t * 0.2, 0.45);
    if (k * sg < 0) h += clamp(Math.abs(k) * 11, 0, 0.75) * smooth(e * 0.45, e + 0.6, a) * (1 - smooth(e + 1, e + 4, a) * 0.7);
    if (this.cfg.shape === 'ridge') return ridge(this, x, d, a, sg, h);
    if (this.cfg.shape !== 'cliff') {
      const tilt = 0.55 + 0.25 * Math.sin(d * 0.009 + this.cfg.seed), soft = (t * t) / (t + 3); return h + bump + (lat < 0 ? tilt * soft * 0.9 : -26 * Math.tanh((tilt * soft * 0.8) / 26));
    }
    const deep = this.lake - 6, up = h - deep, L = this.L, shore = smooth(L - 70, L + 25, d); // a ledge: rock wall on the left, thin air on the right
    if (lat > 0) { const q = Math.max(0, a - e - 1.1 - vnoise(d * 0.07, 60) * 1.5 - shore * 5); h -= up * (0.4 * (1 - Math.exp(-q / 11)) + 0.6 * smooth(14, 240, q)) - (vnoise(x * 0.09, d * 0.09) - 0.5) * Math.min(q * 0.8, 11) * (1 - shore); }
    else { const w = e + 2.4 + 4.5 * vnoise(d * 0.04, 29), top = 0.7 + 0.6 * vnoise(d * 0.012, 54); h += ((14 * smooth(w, w + 4, a) + 17 * smooth(w + 7, w + 13, a) + 20 * smooth(w + 24, w + 34, a)) * top + Math.max(0, a - w - 34) * 0.35) * (1 - shore) + Math.max(0, a - 12) * 0.12 * shore; }
    return lerp(h + bump, deep, smooth(L + 45, L + 85, d));
  }
  // the three skull rocks of 3skulls: [distance, lat, size]
  get skulls() { return this.cfg.id === 'skulls' ? [0.2, 0.48, 0.76].map((f, i) => [this.L * f, -(this.half + 5.6 + i * 0.6), 6 + i * 0.8]) : []; }
  // how far off the line a rider may stray before being put back; the cliff edge is much closer
  limit(lat) { return this.cfg.shape === 'ridge' ? this.half + 3.4 : this.cfg.shape === 'cliff' && lat > 0 ? this.half + 3 : this.single ? 11 : 15; }
  rampH(r, along, across) {
    if (along < 0 || along > r.len || Math.abs(across) > r.hw) return 0;
    return r.h * Math.pow(along / r.len, 1.55);
  }
  // Rideable ground. y is the rider's height so ramps only count when ridden from the front.
  ground(x, d, y = 1e9) {
    let h = this.terrain(x, d);
    for (const o of this.airs) if (o.board && d > o.board.d0 && d < o.board.d1 && Math.abs(this.lat(x, d)) < o.board.hw) { const b = deckY(this, o, d); if (b > h && y > b - 0.6) h = b; }
    for (const r of this.ramps) {
      if (Math.abs(d - r.d) > 12) continue;
      const [al, ac] = this.local(r, x, d);
      const e = this.rampH(r, al, ac);
      if (e > 0 && y > h + e - 0.5) h += e;
    }
    return h;
  }
  inWarp(d, pad = 0) { return !!this.warps?.some((w) => d > w.d0 - pad && d < w.d1 + pad); }
  near(d) { return this.buckets.get(Math.floor(d / 10)) || []; }

  populate() {
    const R = rng(this.cfg.seed), { mix, gap, jump } = this.cfg, one = this.single, w = this.w, B = this.cfg.bigDrop, straight = (a, b) => { for (let q = a; q < b; q += 3) if (Math.abs(this.curvature(q)) > 0.008) return false; return true; };
    const add = (o, d, lat) => { this.place(o, d, lat); this.items.push(o); return o; };
    let d = 62, last = '';
    if (this.cfg.line) { dress(this, R, add); d = this.L; }
    while (d < this.L - (B ? B.lip + 32 : 45)) {
      let pick = R(), type = 'rocks';
      for (const k in mix) { if ((pick -= mix[k]) < 0) { type = k; break; } }
      if (d < 80) type = 'log';
      if (type === last && type !== 'rocks' && !(jump && type === 'ramp')) type = 'rocks';
      if (one && type === 'ramp' && !straight(d - 4, d + 30)) { if (jump && straight(d + 8, d + 42)) d += 8; else type = 'rocks'; }
      if (!one && type === 'ramp' && Math.abs(this.curvature(d + 12)) > 0.022) type = 'rocks';
      last = type;
      let used = 0;
      if (type === 'log') {
        add({ type: 'log', top: 0.34 }, d, 0);
      } else if (type === 'rocks' && one) { // one stone on the edge at a time, so there is always half a trail left
        const n = 1 + (R() * 2.6 | 0); let side = R() < 0.5 ? -1 : 1;
        for (let i = 0; i < n; i++, side = -side) add({ type: 'rock', r: lerp(0.32, 0.5, R()), v: (R() * 3) | 0, rot: R() * 6 }, d + i * 8, side * (this.half + lerp(-0.18, 0.1, R())));
        used = (n - 1) * 8;
      } else if (type === 'roots') {
        used = lerp(9, 17, R()); this.gardens.push({ d0: d, d1: d + used, roots: true });
      } else if (type === 'drop') {
        this.drops.push({ d, h: lerp(0.7, 1.5, R()), w: 1.3 }); used = 12;
      } else if (type === 'rocks') {
        // a staggered pair that always leaves a line
        const side = R() < 0.5 ? -1 : 1;
        add({ type: 'rock', r: lerp(0.5, 0.85, R()), v: (R() * 3) | 0, rot: R() * 6 }, d, side * lerp(0.7, 2.1, R()));
        if (R() < 0.7) { used = 9; add({ type: 'rock', r: lerp(0.45, 0.8, R()), v: (R() * 3) | 0, rot: R() * 6 }, d + 9, -side * lerp(0.6, 2, R())); }
      } else if (type === 'garden') {
        used = 16;
        this.gardens.push({ d0: d, d1: d + used });
      } else if (type === 'ramp') {
        const big = this.cfg.kind === 'Downhill';
        const r = add({ type: 'ramp', len: 6, h: jump ? lerp(...jump, R()) : big ? lerp(1.0, 1.4, R()) : 0.8, hw: one ? this.half : 1.45 }, d, one ? 0 : lerp(-1, 1, R()));
        this.ramps.push(r);
        used = big ? 34 : 24;
      } else {
        const n = 3 + ((R() * 3) | 0);
        this.rollers.push({ d, n, wl: 9.5, amp: this.cfg.kind === 'Downhill' ? 0.8 : 0.65 });
        used = n * 9.5 + 4;
      }
      d += used + lerp(gap[0], gap[1], R());
    }
    if (B) this.ramps.push(add({ type: 'ramp', len: 6, h: 0.5, hw: this.half + 0.1, deck: true }, this.L - B.lip - 6, 0));
    // forest: trunks are solid
    const T = this.cfg.theme, clear = (o, r) => !one || (Math.abs(this.lat(o.x, o.dd)) > this.half + r && !(this.inWarp(o.dd, 3) && Math.abs(this.lat(o.x, o.dd)) < 6.5) && ![17, this.L / 3, this.L * 2 / 3, this.L].some((g) => Math.abs(o.dd - g) < 2.5 && Math.abs(o.lat) < 7) && !this.airs.some((q) => o.dd > q.lip - 34 && o.dd < q.end + 4 && Math.abs(this.lat(o.x, o.dd)) < this.half + 1.7 + r) && !(B && o.dd > this.L - B.lip - 8 && Math.abs(this.lat(o.x, o.dd)) < this.half + 1.6 + r));
    for (let q = 30; q < this.L - 20 && this.cfg.boulders; q += lerp(0.5, 1.5, R()) / this.cfg.boulders) { // house-sized rocks the trail squeezes between
      const r = lerp(1.1, this.cfg.huge || 3.2, R() * R() + 0.1), o = this.place({ type: 'rock', big: true, r, v: (R() * 3) | 0, rot: R() * 6.3 }, q, (R() < 0.5 ? -1 : 1) * (this.half + 0.45 + r * 0.95 + R() * R() * 5));
      if (clear(o, r * 0.85 + 0.35)) this.items.push(o);
    }
    for (let q = -45; q < this.L + 130; q += 0.5 / this.cfg.laneTrees) {
      const near = R() < (one ? 0.5 : 0.36);
      const a = near ? lerp(one ? this.half + 0.9 : 5.0, 13, R()) : lerp(11, 60, Math.pow(R(), 0.75));
      const lat = R() < 0.5 ? -a : a;
      if (T.view && lat > 4 && R() < 0.93) continue; // open downhill side, so the mountains show
      if (vnoise(q * 0.03, lat > 0 ? 3 : 40) < 0.16 && near) continue; // small clearings
      if (T.trees) { // open country: scattered pines, cacti and rock spires
        let p = R(), k = T.trees[0]; for (const e of T.trees) { k = e; if ((p -= e[1]) < 0) break; }
        const [kind, , r, n] = k, spire = kind === 'crag', off = spire ? (lat < 0 ? -1 : 1) * Math.max(a, 9) : lat;
        this.items.push(this.place({ type: 'tree', kind, v: (R() * n) | 0, scale: spire ? lerp(1, 3.4, R() * R()) * (a > 20 ? 1.6 : 1) : lerp(0.75, 1.25, R()), rot: R() * 6.3, r }, q, off)); if (one) { const o = this.items.at(-1); if (!clear(o, r * o.scale * 1.4 + 1) || (o.lat > 0 && o.d < this.L - 25) || this.skulls.some(([d, l]) => o.d > d - 34 && o.d < d + 8 && o.lat > l * 2.2)) this.items.pop(); }
        continue;
      }
      const p = R(), kind = a < 24 && p < T.treeferns ? 'treefern' : p < 0.6 ? 'gum' : a < 30 ? 'pole' : 'gum';
      this.items.push(this.place({ type: 'tree', kind, v: (R() * (kind === 'gum' ? 3 : 2)) | 0, scale: lerp(0.8, 1.25, R()), rot: R() * 6.3, r: kind === 'gum' ? 0.3 : kind === 'pole' ? 0.09 : 0.2 }, q, lat)); if (one && !clear(this.items.at(-1), 0.8)) this.items.pop();
    }
    if (T.props) { // buildings and timber beside the trail; they get their own clear patch
      const Q = rng(this.cfg.seed + 99), size = { tower: [12.5, 1.7], shack: [12.5, 2.6], wall: [9.5, 1.4], cabin: [13, 2.9], lookout: [12, 1.7], stack: [8.5, 1.7] };
      for (let q = 30, last = ''; q < this.L - 15; q += lerp(34, 70, Q())) {
        let kind = T.props[(Q() * T.props.length) | 0]; if (kind === last) kind = T.props[(T.props.indexOf(kind) + 1) % T.props.length]; last = kind;
        const sd = Q() < 0.5 ? -1 : 1, [far, r] = size[kind], o = this.place({ type: 'tree', kind, v: 0, prop: true, scale: 1, r }, q, sd * far); o.rot = -sd * lerp(0.7, 1.15, Q()) - o.th;
        this.items = this.items.filter((e) => e.type !== 'tree' || e.prop || Math.hypot(e.x - o.x, e.dd - o.dd) > r + 2.5 + (e.kind === 'crag' ? e.scale : 0)); this.items.push(o);
      }
    }
    if (this.cfg.palms) { // coconut groves: thin out the forest there so the crowns show
      const Q = rng(this.cfg.seed + 41);
      for (const [a, b] of this.cfg.palms) {
        this.items = this.items.filter((e) => e.type !== 'tree' || e.dd < a || e.dd > b || Math.abs(e.lat) > 24 || Q() < 0.12);
        for (let q = a, side = 1; q < b && q < this.L + 60; q += lerp(3, 6, Q()), side = -side) {
          const o = this.place({ type: 'tree', kind: 'palm', v: (Q() * 3) | 0, scale: lerp(0.8, 1.2, Q()), rot: Q() * 6.3, r: 0.22 }, q, side * lerp(this.half + 2, 12, Q()));
          if (clear(o, 1.2)) this.items.push(o);
        }
      }
    }
    this.items.sort((a, b) => a.d - b.d);
  }
  // Gold coins: lines down the clean side of the trail, arcs over logs and off every kicker.
  placeCoins() {
    const R = rng(this.cfg.seed * 7 + 3); this.coins = [];
    const put = (d, lat, up) => { const o = this.place({ up }, d, lat); o.y = this.terrain(o.x, o.dd) + up; this.coins.push(o); };
    const solid = this.items.filter((o) => o.type !== 'tree' && !o.big);
    for (const o of solid) {
      if (o.type === 'log') for (const k of [-1.1, 0, 1.1]) put(o.d + k, 0, k ? 1.15 : 1.4);
      if (o.type === 'ramp') { // follow the flight of a rider leaving the lip at a good speed
        const v = this.cfg.coinV || (this.cfg.kind === 'Downhill' ? 12.5 : 10), lip = o.d + o.len, y0 = this.terrain(this.cx(lip) + o.lat, lip) + o.h;
        const s = (1.55 * o.h) / o.len + (this.cy(lip + 1) - this.cy(lip - 1)) / 2;
        for (let i = 1; i <= 5; i++) { const t = i * 0.13, d = lip + v * t, y = y0 + v * s * t - 4.905 * t * t; put(d, o.lat, 0); const c = this.coins.at(-1); c.y = Math.max(c.y + 0.6, y + 0.75); }
      }
    }
    for (const o of this.airs) { // strung along the flight of a rider at the right speed
      const v = o.v || 12, y0 = this.ground(this.cx(o.lip), o.lip), n = 6;
      let T = 0.2; while (T < 4 && y0 + v * o.kick * T - 4.905 * T * T > this.cy(o.lip + v * T) + 0.2) T += 0.02;
      for (let i = 1; i <= n; i++) { const t = (T * i) / (n + 0.6); put(o.lip + v * t, 0, 0); const c = this.coins.at(-1); c.y = Math.max(this.cy(o.lip + v * t) + 0.6, y0 + v * o.kick * t - 4.905 * t * t + 0.8); }
    }
    for (let d = 34; d < this.L - 25;) {
      const n = 4 + ((R() * 3) | 0), lat = lerp(-1.9, 1.9, R()) * (this.single ? 0.12 : 1), end = d + n * 2.2;
      const clear = !solid.some((o) => o.d > d - 9 && o.d < end + 4 && (o.type !== 'rock' || Math.abs(o.lat - lat) < o.r + (this.single ? 0.3 : 1))) && !solid.some((o) => o.type === 'ramp' && d > o.d && d < o.d + 26) && !this.airs.some((o) => end > o.lip - 1 && d < o.end);
      if (clear) { for (let i = 0; i < n; i++) put(d + i * 2.2, lat, 0.75); d = end + lerp(36, 66, R()); } else d += 4;
    }
    this.coins.sort((a, b) => a.d - b.d);
  }
  // indexes of coins the rider is touching
  coinsAt(r, taken, out = []) {
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i]; if (c.d < r.d - 3) continue; if (c.d > r.d + 3) break;
      if (!taken[i] && Math.abs(c.dd - r.d) < 1 && Math.abs(c.x - r.x) < 0.95 && Math.abs(c.y - r.y - 0.8) < 1.25) out.push(i);
    }
    return out;
  }
  inGarden(d) { return this.gardens.some((g) => d > g.d0 && d < g.d1); }
}
