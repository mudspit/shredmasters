// Coconut palms: a leaning ringed trunk, a crown of drooping fronds and a bunch of nuts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, lerp } from './track.js';

function trunk(curve, h) {
  const g = new THREE.TubeGeometry(curve, 36, 1, 10), p = g.attributes.position, uv = g.attributes.uv, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 11) / 36, r = lerp(0.3, 0.16, Math.sqrt(t)) + 0.14 * Math.max(0, 1 - t * 9) + (Math.floor(i / 11) % 2 ? 0.016 : 0); // root flare and leaf-scar rings
    curve.getPointAt(t, c); v.fromBufferAttribute(p, i).sub(c).multiplyScalar(r).add(c); p.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, uv.getY(i), t * h * 0.9);
  }
  g.computeVertexNormals(); return g;
}

// one frond: a folded strip that rises from the crown and droops at the tip
function frond(top, yaw, lift, len, shade) {
  const N = 12, pos = [], uv = [], col = [], nor = [], idx = [], dx = Math.cos(yaw), dz = Math.sin(yaw);
  for (let i = 0; i <= N; i++) {
    const t = i / N, out = len * t * Math.cos(lift * (1 - t * 0.5)), y = len * (Math.sin(lift) * t - (0.35 + 0.3 * Math.max(0, lift)) * t * t), w = len * 0.2;
    for (const [s, u] of [[-1, 0], [0, 0.5], [1, 1]]) {
      pos.push(top.x + dx * out - dz * s * w, top.y + y - Math.abs(s) * w * 0.55 * (0.4 + t), top.z + dz * out + dx * s * w);
      uv.push(u, 1 - t); col.push(shade, shade * 1.06, shade * 0.8); nor.push(dx * 0.25, 0.95, dz * 0.25);
    }
    if (i < N) for (const k of [0, 1]) { const a = i * 3 + k; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  for (const [n, a, s] of [['position', pos, 3], ['uv', uv, 2], ['color', col, 3], ['normal', nor, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  return g;
}

export function makePalms(bark, leaf) {
  const nut = new THREE.MeshStandardMaterial({ color: 0x8a7a22, roughness: 0.55 });
  bark.name = 'palmbark'; leaf.name = 'frond'; nut.name = 'coconut';
  return [0, 1, 2].map((v) => {
    const R = rng(900 + v), h = 4.8 + v * 1.2, lean = 0.6 + R() * 1.1;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(lean * 0.12, h * 0.33, 0), new THREE.Vector3(lean * 0.5, h * 0.68, 0), new THREE.Vector3(lean, h, 0)]);
    const top = curve.getPointAt(1), leaves = [], nuts = [];
    for (let i = 0; i < 15; i++) leaves.push(frond(top, i * 2.4 + R() * 0.5, i < 5 ? lerp(0.8, 1.2, R()) : i < 11 ? lerp(0.25, 0.6, R()) : lerp(-0.5, -0.1, R()), lerp(3.2, 4.3, R()), lerp(0.85, 1.35, R())));
    for (let i = 0; i < 6; i++) { const a = i * 1.05, g = new THREE.SphereGeometry(0.17, 12, 10); g.scale(1, 1.2, 1); g.translate(top.x + Math.cos(a) * 0.22, top.y - 0.25 - (i % 2) * 0.17, Math.sin(a) * 0.22); nuts.push(g); }
    const group = new THREE.Group();
    for (const [g, m] of [[trunk(curve, h), bark], [mergeGeometries(leaves), leaf], [mergeGeometries(nuts), nut]]) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }
    return group;
  });
}
