// The hyperspeed gully: a run of switchbacks sunk between curved dirt walls, open to the sky, with the forest leaning in.
import * as THREE from 'three';
import { lerp, smooth, vnoise } from './track.js';

// cross-section of one wall, [metres off the line, metres above the trail]: a rounded foot curving up to a grassy lip
const FACE = [[1.45, -0.05], [1.95, 0.08], [2.4, 0.42], [2.72, 0.95], [2.92, 1.6], [3.0, 2.35], [2.98, 2.9]];
const LIP = [[2.98, 2.9], [3.35, 3.15], [4.3, 2.9], [5.8, 0]];

export function buildGully(track, { d0, d1 }, group, dirt, turf) {
  const N = Math.ceil((d1 - d0) / 0.6);
  for (const side of [-1, 1]) for (const [profile, mat] of [[FACE, dirt], [LIP, turf]]) {
    const M = profile.length, pos = [], uv = [], col = [], idx = [];
    for (let j = 0; j <= N; j++) {
      const d = d0 + ((d1 - d0) * j) / N, rise = smooth(0, 9, Math.min(d - d0, d1 - d));
      profile.forEach(([a, h], i) => {
        const lumpy = i && i < M - 1 ? (vnoise(d * 0.55, i * 1.7 + side * 9) - 0.5) * 0.34 : 0, lat = side * (a + lumpy) / Math.cos(track.yaw(d)), x = track.cx(d) + lat;
        const lip = h > 2.8 ? (vnoise(d * 0.38, side * 5) - 0.5) * 0.9 + (vnoise(d * 1.3, side * 3) - 0.5) * 0.35 : 0, foot = profile === LIP && i === M - 1, ground = track.terrain(x, d), y = foot ? ground - 0.4 : lerp(ground - 0.06, track.cy(d) + h + lumpy * 0.5 + lip, rise);
        pos.push(x, y, -d); uv.push(d / 2.6, (profile === FACE ? i * 0.62 : i * 0.9) / 2.6);
        const k = profile === FACE ? lerp(0.62, 1.12, i / (M - 1)) * (0.85 + 0.3 * vnoise(d * 0.3, i * 2.3)) : 1; col.push(k, k, k);
      });
      if (j < N) for (let i = 0; i < M - 1; i++) { const a = j * M + i, b = a + M; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    const g = new THREE.BufferGeometry(); g.userData.own = true; g.setIndex(idx);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; group.add(m);
  }
}
