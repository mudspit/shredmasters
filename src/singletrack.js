// Scenery that only the single-track courses use: roots, dirt jumps, and the lake with its volcano.
import * as THREE from 'three';
import { rng, lerp, smooth, vnoise } from './track.js';

// Gnarled roots lying across the trail, half buried. About 2.4 m long, along X.
export function makeRoots(mat) {
  return [0, 1, 2, 3].map((v) => {
    const R = rng(300 + v), pos = [], nor = [], uv = [], idx = [], N = 6;
    const strand = (x0, z0, x1, z1, r0, r1, wob) => {
      const n = 11, p0 = R() * 9, base = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const t = i / n, r = lerp(r0, r1, t) * (0.85 + 0.3 * R()), end = Math.min(1, Math.min(t, 1 - t) * 6), x = lerp(x0, x1, t), z = lerp(z0, z1, t) + Math.sin(t * 7 + p0) * wob * end, y = r * (0.55 * end - 0.75 * (1 - end)) + Math.sin(t * 11 + p0) * 0.012;
        for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(x + c * r * 0.25 * (z1 - z0), y + s * r, z + c * r); nor.push(0, s, c); uv.push(k / N * 0.6, t * 3); }
      }
      for (let i = 0; i < n; i++) for (let k = 0; k < N; k++) { const a = base + i * (N + 1) + k, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    };
    strand(-1.25, R() * 0.3 - 0.15, 1.2, R() * 0.4 - 0.2, 0.085, 0.045, 0.12);
    strand(-0.5 + R() * 0.3, 0.02, 0.9 + R() * 0.4, 0.5 + R() * 0.35, 0.055, 0.02, 0.07);
    if (v % 2) strand(0.1, 0, -0.9, -0.55 - R() * 0.3, 0.05, 0.02, 0.06);
    const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return new THREE.Mesh(g, mat);
  });
}

// A shovelled dirt kicker with sloping sides, matching track.rampH().
export function dirtJump(track, r, group, mat) {
  const pos = [], uv = [], idx = [], N = 12, prof = [[-1, 1], [-0.62, 0.02], [0.62, 0.02], [1, 1]];
  const put = (al, ac, y) => { const x = r.x + al * r.s + ac * r.c, d = r.dd + al * r.c - ac * r.s; pos.push(x, y ?? track.terrain(x, d) - 0.06, -d); uv.push((x + ac * 0.1) * 0.36, (d + (y || 0) * 0.6) * 0.36); };
  for (let i = 0; i <= N; i++) {
    const al = (i / N) * r.len, e = track.rampH(r, Math.min(al, r.len - 1e-4), 0);
    for (const [s, foot] of prof) { const flat = foot < 0.5, ac = flat ? Math.sign(s) * r.hw : s * (r.hw + e * 0.55 + 0.15), x = r.x + al * r.s + ac * r.c, d = r.dd + al * r.c - ac * r.s; put(al, ac, track.terrain(x, d) + (flat ? e + 0.012 : -0.06)); }
    if (i) { const b = i * 4; for (let k = 0; k < 3; k++) idx.push(b - 4 + k, b - 3 + k, b + k, b - 3 + k, b + 1 + k, b + k); }
  }
  const b = N * 4, f = pos.length / 3; for (let k = 0; k < 4; k++) { pos.push(pos[(b + k) * 3], pos[(b + k) * 3 + 1], pos[(b + k) * 3 + 2]); uv.push(k * 0.3, 0.5); } // the back face
  for (const ac of [-r.hw - 0.3, r.hw + 0.3]) put(r.len + 0.45, ac); idx.push(f + 1, f + 2, f + 4, f + 2, f + 5, f + 4, f, f + 1, f + 4, f + 2, f + 3, f + 5);
  const g = new THREE.BufferGeometry(); g.userData.own = true; g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; group.add(m);
}

export function lakeAndVolcano(track, group, th) {
  const L = track.L, y0 = track.lake, cx = track.cx(L) + 75, cz = -(L + 380), own = (g) => { g.userData.own = true; return g; };
  const time = { value: 0 }, water = new THREE.MeshStandardMaterial({ color: 0x18788e, roughness: 0.16, metalness: 0.1 });
  water.onBeforeCompile = (s) => { // ripples in the normal only: nothing to animate on the mesh
    s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform float uT;').replace('#include <normal_fragment_maps>', `vec2 q = vP.xz; float far = smoothstep(700., 60., length(vViewPosition));
      vec2 w = vec2(sin(q.x * .55 + uT * 1.1 + sin(q.y * .23) * 2.) + sin(q.x * 1.3 - q.y * .7 + uT * 1.7) * .6, cos(q.y * .6 + uT + sin(q.x * .19) * 2.) + cos(q.y * 1.4 + q.x * .5 - uT * 1.5) * .6);
      normal = normalize(normal + (viewMatrix * vec4(w.x, 0., w.y, 0.)).xyz * (.012 + .05 * far));`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .11, .16), smoothstep(-.6, .8, sin(vP.x * .006 + 1.) + cos(vP.z * .008)) * .7);');
  };
  const lake = new THREE.Mesh(own(new THREE.CircleGeometry(3600, 72).rotateX(-Math.PI / 2)), water); lake.position.set(cx, y0, cz); lake.receiveShadow = false; group.add(lake);

  // a small volcano on its own island
  const H = 105, N = 56, M = 26, pos = [], col = [], idx = [], c = new THREE.Color(), sun = new THREE.Vector3(...th.sunDir).normalize(), rim = 24;
  const hy = (r, a) => { const w = vnoise(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + r * 0.02 + 4), rib = Math.abs(Math.sin(a * 9 + r * 0.03 + w * 5)); let h = H * Math.pow(Math.max(0, 1 - (r - rim) / 165), 2.1) * (0.92 + 0.16 * w) - rib * 5 * smooth(rim, 70, r) * smooth(190, 110, r); if (r < rim) h = H * (0.92 + 0.16 * w) - 30 * smooth(rim, 6, r); return h - 7; };
  for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) { const r = j < 4 ? (j / 3) * rim * 0.98 : lerp(rim, 205, Math.pow((j - 3) / (M - 3), 1.15)), a = (i / N) * Math.PI * 2; pos.push(Math.cos(a) * r, hy(r, a), Math.sin(a) * r);
    if (j) { const b = (j - 1) * N, k = (i + 1) % N; idx.push(b + i, b + k, b + N + i, b + k, b + N + k, b + N + i); } }
  let g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const flat = g.toNonIndexed(); g.dispose(); g = own(flat); g.computeVertexNormals();
  const p = g.attributes.position.array, green = new THREE.Color(0x4f6b35), ash = new THREE.Color(0x3b3436), rust = new THREE.Color(0x7d4532), lava = new THREE.Color(3.2, 0.75, 0.08);
  for (let i = 0; i < p.length; i += 9) { const x = (p[i] + p[i + 3] + p[i + 6]) / 3, y = (p[i + 1] + p[i + 4] + p[i + 7]) / 3, z = (p[i + 2] + p[i + 5] + p[i + 8]) / 3, r = Math.hypot(x, z), a = Math.atan2(z, x), v = vnoise(x * 0.08 + 5, z * 0.08);
    c.copy(green).lerp(ash, smooth(12, 42, y + v * 24)).lerp(rust, smooth(H * 0.62, H * 0.95, y + v * 12) * 0.8).multiplyScalar(0.8 + v * 0.45);
    if (r < rim * 0.75) c.copy(lava).multiplyScalar(0.5); for (const [f, len] of [[1.75, 0.3], [1.1, 0.5], [2.7, 0.6]]) if (r >= rim * 0.7 && Math.abs(Math.atan2(Math.sin(a - f - Math.sin(r * 0.06) * 0.13), Math.cos(a - f - Math.sin(r * 0.06) * 0.13))) < 0.075 && y > H * len) c.copy(lava).multiplyScalar(0.35 + v * 0.5);
    for (let q = 0; q < 3; q++) col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const vol = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); vol.position.set(cx, y0, cz); group.add(vol);

  // smoke: a dozen soft puffs that rise and fade
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const q = cv.getContext('2d'), gr = q.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(0.5, 'rgba(255,255,255,.38)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(cv), puffs = Array.from({ length: 13 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, rotation: i * 1.9 })); group.add(s); return s; });
  return { tick(t) { time.value = t; puffs.forEach((s, i) => { const k = (t * 0.028 + i / puffs.length) % 1, w = 26 + k * 105; s.position.set(cx + k * k * 95 + Math.sin(i * 2.4) * 7 * k, y0 + H - 12 + k * 150, cz + Math.cos(i * 1.7) * 9 * k); s.scale.set(w, w, 1); const d = 0.5 + k * 0.42; s.material.color.setRGB(d + (1 - k) ** 5 * 0.4, d + (1 - k) ** 5 * 0.08, d); s.material.opacity = 0.85 * smooth(0, 0.07, k) * (1 - smooth(0.45, 1, k)); }); } };
}
