// Enduro bike, rider and first-person cockpit. Purely visual: it reads the simulation and never changes it.
//
//   const rig = new RiderAndBike({ jersey, helmet });   scene.add(rig.root)
//   rig.place(x, y, z, yaw, pitch, roll)                 where the bike stands
//   rig.update(dt, { speed, steer, lean, pitch, isAirborne, compression, cameraMode })
//
// Every moving part is a Bone (a pivot). All geometry is generated here, merged by material and skinned
// rigidly to those pivots, so a whole bike and rider is one draw call per material.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ------------------------------------------------------------------ swapping in Blender models later
// Set to true and put the files in public/models. Each file replaces one procedural set ('bike', 'rider', 'pov');
// a missing file, or a pivot the file leaves out, keeps the procedural version. In Blender, name each object after the pivot it belongs to
// (see BONES), put its origin on that pivot, apply rotation and scale, and export +Y up. Object positions are
// ignored, because the pivots supply them. Materials named frame, jersey or helmet take the rider's own colours.
export const USE_GLB_ASSETS = false;
export const GLB_ASSETS = { bike: 'models/custom/bike.glb', rider: 'models/custom/rider.glb', pov: 'models/custom/pov.glb' };
export const DRACO_DECODER = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';
export const BONES = {
  bike: ['frame', 'swing', 'rocker', 'shock', 'steer', 'lower', 'wheelF', 'wheelR', 'crank', 'pedalL', 'pedalR'],
  rider: ['pelvis', 'torso', 'head', 'uarmL', 'uarmR', 'farmL', 'farmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'shoeL', 'shoeR'],
  pov: ['frame', 'steer', 'lower', 'wheelF', 'handL', 'handR', 'leverL', 'leverR', 'farmL', 'farmR', 'uarmL', 'uarmR', 'fingL', 'fingR'],
};
const glb = {};
export async function loadGLBAssets(files = GLB_ASSETS) {
  const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js')]);
  const draco = new DRACOLoader().setDecoderPath(DRACO_DECODER), loader = new GLTFLoader().setDRACOLoader(draco);
  await Promise.all(Object.entries(files).map(async ([kind, url]) => {
    try { glb[kind] = (await loader.loadAsync(url)).scene; } catch (e) { console.warn(`${url} not used, keeping the built-in ${kind}`, e.message); }
  }));
  draco.dispose();
}

// ------------------------------------------------------------------ the sculpted rider
// public/models/rider.glb, built by blender/rider: one smooth skin over the rider pivots, modelled in the coasting pose.
// If it cannot be loaded the code-built rider below is used instead.
let sculpt = null, cockpit = null;
// The baked weights let the thighs drag the waistband and jersey hem, which tears the waist when a trick
// throws the legs back. Where a vertex already belongs mostly to the hips or back, its thigh share goes to the pelvis.
function firmWaist(m) {
  const i = m.geometry.attributes.skinIndex, w = m.geometry.attributes.skinWeight, names = m.skeleton.bones.map((b) => b.name);
  const torso = names.indexOf('torso'), pelvis = names.indexOf('pelvis'), thigh = [names.indexOf('thighL'), names.indexOf('thighR')];
  for (let v = 0; v < i.count; v++) {
    let core = 0;
    for (let k = 0; k < 4; k++) if ([torso, pelvis].includes(i.getComponent(v, k))) core += w.getComponent(v, k);
    const t = THREE.MathUtils.smoothstep(core, 0.05, 0.35);
    if (!t) continue;
    let moved = 0;
    for (let k = 0; k < 4; k++) if (thigh.includes(i.getComponent(v, k))) { const x = w.getComponent(v, k); moved += x * t; w.setComponent(v, k, x * (1 - t)); }
    if (!moved) continue;
    let slot = [0, 1, 2, 3].find((k) => i.getComponent(v, k) === pelvis);
    if (slot == null) { slot = [0, 1, 2, 3].reduce((a, k) => (w.getComponent(v, k) < w.getComponent(v, a) ? k : a), 0); moved += w.getComponent(v, slot); w.setComponent(v, slot, 0); i.setComponent(v, slot, pelvis); }
    w.setComponent(v, slot, w.getComponent(v, slot) + moved);
  }
}
async function loadSkinned(url) {
  try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), parts = [];
    (await new GLTFLoader().loadAsync(url)).scene.traverse((m) => { if (m.isSkinnedMesh) parts.push(m); });
    for (const m of parts) for (const t of [m.material.map, m.material.normalMap, m.material.roughnessMap]) if (t) t.anisotropy = 8;
    if (url === 'models/rider.glb') for (const m of parts) firmWaist(m);
    return parts.length ? { parts, joints: parts[0].skeleton.bones.map((b) => b.name), inverses: parts[0].skeleton.boneInverses } : null;
  } catch (e) { console.warn(`${url} not used, keeping the built-in version`, e.message); return null; }
}
export async function loadRiderModel() { [sculpt, cockpit] = await Promise.all([loadSkinned('models/rider.glb'), loadSkinned('models/cockpit.glb')]); }
// The arms and cockpit you see in first person (blender/cockpit). Low alpha in the colour map marks what takes the jersey or frame colour.
function cockpitMaterial(src, tint) {
  const m = src.clone(), gear = m.name === 'gear'; m.envMap = room; m.envMapIntensity = gear ? 0.95 : 0.6; m.normalScale.set(1.1, 1.1); m.transparent = false; m.side = THREE.DoubleSide;
  const u = { uTint: { value: new THREE.Color(tint) }, uGain: { value: gear ? 1 : 1.4 } }; m.userData.tint = u.uTint.value;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; uniform float uGain;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(1.), uTint * uGain, clamp((1. - diffuseColor.a) / .75, 0., 1.)); diffuseColor.a = 1.;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.;');
  };
  m.customProgramCacheKey = () => 'cockpit'; return m;
}
// One texture set serves every rider: the blue channel of the roughness map marks what takes the rider's own colour.
function kitMaterial(src, jersey, helmet) {
  const m = src.clone(); m.envMap = room; m.envMapIntensity = 0.55; m.normalScale.set(1.15, 1.15);
  const u = { uJersey: { value: new THREE.Color(jersey) }, uHelmet: { value: new THREE.Color(helmet) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHead;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead = skinIndex.x == 2. && skinWeight.x > .98 ? 1. : 0.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHead; uniform vec3 uJersey, uHelmet;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(1.), (vHead > .5 ? uHelmet : uJersey) * 1.35, texture2D(roughnessMap, vMapUv).b);');
  };
  m.customProgramCacheKey = () => 'rider-kit'; return m;
}

// ------------------------------------------------------------------ measurements (metres, forward is -Z)
const V = (x, y, z) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), SWING = V(0, 0.9, -0.3), MIDDLE = V(0, 0.98, 0.05);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const TILT = 27 * Math.PI / 180;               // 63 degree head angle
const HEAD = V(0, 0.93, -0.34), AXLE = V(0, -0.653, -0.049), TRAVEL = 0.17, WHEEL = 0.37;
const PIVOT = V(0, 0.43, 0.16), REAR = V(0, -0.06, 0.44), BB = V(0, 0.35, 0.17), ROCKER = V(0, 0.67, 0.205), SHOCK = V(0, 0.475, 0.055), EYE = V(0, -0.012, -0.075);
const FRONT_Z = -0.68, BASE = 1.28, CRANK = 0.165;
const GRIP = V(0.335, 0.176, -0.03), WRIST = V(0, 0.022, 0.1);
const UARM = 0.3, FARM = 0.27, THIGH = 0.43, SHIN = 0.43;

// ------------------------------------------------------------------ materials
const AMBER = 0xfcb41c, CHARCOAL = 0x1b1d21, SLATE = 0x4a545e, GLOVE = 0x23252a, ARMOR = 0x2b2e34, mats = {};
const SPEC = { // colour, metalness, roughness, reflection strength
  frame: [CHARCOAL, 0.78, 0.3, 0.9], steel: [0x9aa1a8, 0.78, 0.3, 0.8], gold: [AMBER, 0.9, 0.2, 0.85], rubber: [0x1c1d20, 0, 0.92, 0.45],
  jersey: [0xffffff, 0, 0.85, 0.5], fabric: [0xffffff, 0, 0.85, 0.5], helmet: [0xffffff, 0.15, 0.38, 0.7], lens: [0xffa51a, 0.25, 0.05, 1.3],
};
let room, blobTex, lensMat;
export function initRiderAssets(renderer) { // one small baked studio, shared by every bike: free reflections
  const pm = new THREE.PMREMGenerator(renderer), r = new RoomEnvironment(); room = pm.fromScene(r, 0.04).texture; r.dispose?.(); pm.dispose();
  for (const [name, [color, metalness, roughness, envMapIntensity]] of Object.entries(SPEC)) mats[name] = dirty(new THREE.MeshStandardMaterial({ name, color, metalness, roughness, envMap: room, envMapIntensity, vertexColors: true }));
  lensMat = new THREE.MeshStandardMaterial({ name: 'lens', color: 0xff8a14, metalness: 0.6, roughness: 0.06, envMap: room, envMapIntensity: 1.6, emissive: 0x5a1c00 });
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), im = g.createImageData(64, 64);
  for (let i = 0; i < 4096; i++) { const x = ((i % 64) - 31.5) / 32, z = Math.max(0, Math.abs(((i >> 6) - 31.5) / 32) - 0.58) / 0.42, k = clamp(1 - Math.hypot(x, z), 0, 1); im.data[i * 4 + 3] = 235 * k * k * (3 - 2 * k); } // a soft capsule, dark under both tyres
  g.putImageData(im, 0, 0);
  blobTex = new THREE.CanvasTexture(c);
}
const DIRT = { frame: 0.42, steel: 0.34, gold: 0.2, rubber: 0.85 }; // how much trail sticks to each material
function addDirt(s, k) { // noise in each part's own space, so it turns with the wheels
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPart; varying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = position;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvHigh = transformed.y;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vPart; varying float vHigh; float grime;
    float gh(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float gn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    { float a = gn(vPart*14.), b = gn(vPart*52.), low = mix(.10, 1., smoothstep(1., .35, vHigh)) * ${k.toFixed(2)};
      grime = max(smoothstep(.56, .92, a*.45 + b*.55 + low*.36) * ${(0.55 + k * 0.4).toFixed(2)}, smoothstep(.80, .84, gn(vPart*85.)) * low) * .9; float film = low * (.34 + .3*b);
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(.23,.165,.105), film), mix(vec3(.085,.055,.034), vec3(.235,.165,.105), b), grime); grime = max(grime, film*.7); }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, grime);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - grime;');
}
const dirty = (m) => { const k = DIRT[m.name]; if (k) { m.onBeforeCompile = (s) => addDirt(s, k); m.customProgramCacheKey = () => 'dirt' + k; } return m; };
const keepSharp = (m) => { const k = DIRT[m.name]; m.customProgramCacheKey = () => 'sharp' + (k || ''); m.onBeforeCompile = (s) => { if (k) addDirt(s, k); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.;'); }; return m; }; // tells the lens pass not to speed-blur the cockpit

// ------------------------------------------------------------------ geometry kit
const CREASE = Math.cos(40 * Math.PI / 180), tint = new THREE.Color();
class Kit {
  constructor(bones, skip) { this.bones = bones; this.skip = skip; this.sets = {}; }
  // P: points, F: triangles. Winding is fixed up from the signed volume; normals are smooth across soft angles only.
  put(bone, mat, P, F, color = 0xffffff) {
    if (this.skip.has(bone)) return; // a custom model supplies this part
    let vol = 0; for (const [a, b, c] of F) vol += P[a].dot(V().crossVectors(P[b], P[c])); if (vol < 0) F = F.map(([a, b, c]) => [a, c, b]);
    const N = F.map(([a, b, c]) => P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a]))), U = N.map((n) => n.clone().normalize()), near = P.map(() => []);
    F.forEach((f, i) => { for (const v of f) near[v].push(i); });
    const s = this.sets[mat] ||= { p: [], n: [], c: [], b: [] }, id = this.bones.indexOf(bone); if (id < 0) throw new Error('no pivot ' + bone);
    tint.set(color);
    F.forEach((f, i) => { if (U[i].lengthSq() < 0.5) return; for (const v of f) {
      const n = V(); for (const j of near[v]) if (U[j].dot(U[i]) > CREASE) n.add(N[j]); n.normalize();
      s.p.push(P[v].x, P[v].y, P[v].z); s.n.push(n.x, n.y, n.z); s.c.push(tint.r, tint.g, tint.b); s.b.push(id, 0, 0, 0);
    } });
  }
  // Skin a run of cross-sections [x, y, z, half width, half height]. p: 2 is round, 4 is a chamfered box.
  loft(bone, mat, st, { n = this.round || 8, p = 2, up = Y, color, caps = true } = {}) {
    const C = st.map((s) => V(s[0], s[1], s[2])), P = [], F = []; let last = null;
    st.forEach((s, i) => {
      const t = C[Math.min(i + 1, C.length - 1)].clone().sub(C[Math.max(i - 1, 0)]).normalize(), side = V().crossVectors(t, up);
      if (side.lengthSq() < 1e-6) side.copy(last || X); side.normalize(); if (last && side.dot(last) < 0) side.negate(); last = side; const top = V().crossVectors(side, t); // no twist where the path doubles back
      for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = 2 / p; P.push(C[i].clone().addScaledVector(side, Math.sign(c) * Math.abs(c) ** e * s[3]).addScaledVector(top, Math.sign(q) * Math.abs(q) ** e * (s[4] ?? s[3]))); }
      if (i) for (let k = 0; k < n; k++) { const a = (i - 1) * n + k, b = (i - 1) * n + (k + 1) % n; F.push([a, b, b + n], [a, b + n, a + n]); }
    });
    if (caps) for (const o of [0, (st.length - 1) * n]) for (let k = 1; k < n - 1; k++) F.push(o ? [o, o + k, o + k + 1] : [o, o + k + 1, o + k]);
    this.put(bone, mat, P, F, color);
  }
  box(bone, mat, c, h, { rot = 0, color, taper = 1 } = {}) { // rot turns it about X, taper narrows the top
    const P = [], F = []; for (const y of [-1, 1]) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const k = y > 0 ? taper : 1; P.push(V(x * h[0] * k, y * h[1], z * h[2] * k).applyAxisAngle(X, rot).add(V(...c))); }
    F.push([0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6]); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; F.push([k, k + 4, j], [j, k + 4, j + 4]); }
    this.put(bone, mat, P, F, color);
  }
  // Spin a profile of [x, radius] around the axle. bump(i, j) changes the radius per step for knobs and wavy rotors.
  lathe(bone, mat, prof, seg, { at = V(0, 0, 0), bump, closed = false, color } = {}) {
    const P = [], F = [], m = prof.length;
    for (let i = 0; i < seg; i++) for (let j = 0; j < m; j++) { const a = i / seg * Math.PI * 2, r = prof[j][1] + (bump ? bump(i, j) : 0); P.push(V(at.x + prof[j][0], at.y + Math.cos(a) * r, at.z + Math.sin(a) * r)); }
    for (let i = 0; i < seg; i++) for (let j = 0; j < (closed ? m : m - 1); j++) { const k = (j + 1) % m, q = (i + 1) % seg; F.push([i * m + j, i * m + k, q * m + k], [i * m + j, q * m + k, q * m + j]); }
    this.put(bone, mat, P, F, color);
  }
  finish() {
    return Object.entries(this.sets).map(([mat, s]) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3));
      g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(s.b, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(s.b.map((_, i) => (i % 4 ? 0 : 1)), 4)); return { mat, g };
    });
  }
}
const SIDES = [[-1, 'L'], [1, 'R']];

// ------------------------------------------------------------------ bike parts (shared by the full bike and the cockpit)
function wheel(k, bone, { rear = false, full = true } = {}) {
  const T = [[-0.014, 0.284], [-0.035, 0.316], [-0.041, 0.344], [-0.017, 0.361], [0.017, 0.361], [0.041, 0.344], [0.035, 0.316], [0.014, 0.284]];
  k.lathe(bone, 'rubber', T, 108, { closed: true, bump: (i, j) => { const q = i % 4; return j === 3 || j === 4 ? (q < 2 ? 0.008 : -0.003) : j === 2 || j === 5 ? (q > 1 ? 0.009 : -0.003) : 0; } }); // staggered centre and shoulder knobs
  k.lathe(bone, 'frame', [[-0.017, 0.291], [-0.013, 0.258], [0.013, 0.258], [0.017, 0.291]], 48);
  if (!full) return;
  k.lathe(bone, 'steel', [[-0.044, 0.05], [-0.044, 0.1], [-0.049, 0.1], [-0.049, 0.05]], 36, { closed: true, bump: (i, j) => (j === 1 || j === 2 ? (i % 2) * -0.01 : (i % 2) * 0.012) });
  k.lathe(bone, 'frame', [[-0.052, 0.012], [-0.045, 0.034], [-0.02, 0.018], [0.02, 0.018], [0.04, 0.032], [0.05, 0.012]], 20);
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, b = a + (i % 4 < 2 ? 0.28 : -0.28), x = i % 2 ? 0.03 : -0.03; k.loft(bone, 'steel', [[x, Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0.0026], [0, Math.cos(b) * 0.262, Math.sin(b) * 0.262, 0.0026]], { n: 3, up: X, caps: false }); }
  if (rear) k.lathe(bone, 'steel', [[0.03, 0.055], [0.044, 0.05], [0.046, 0.034], [0.058, 0.026], [0.058, 0.01]], 8);
}
function fork(k) {
  for (const y of [-0.078, 0.072]) k.loft('steer', 'frame', [[-0.098, y, -0.045, 0.024, 0.017], [-0.045, y, -0.03, 0.034, 0.019], [0.045, y, -0.03, 0.034, 0.019], [0.098, y, -0.045, 0.024, 0.017]], { p: 4 });
  for (const [s] of SIDES) {
    k.loft('steer', 'gold', [[s * 0.073, 0.08, -0.049, 0.0195], [s * 0.073, -0.35, -0.049, 0.0195]], { n: 20, up: X });
    k.loft('lower', 'frame', [[s * 0.073, 0.36, 0, 0.0265], [s * 0.073, 0.33, 0, 0.0285], [s * 0.073, 0.12, 0, 0.026], [s * 0.069, 0.03, 0, 0.022, 0.03], [s * 0.067, -0.028, 0.004, 0.016, 0.026]], { up: X });
    k.loft('lower', 'rubber', [[s * 0.073, 0.373, 0, 0.0245], [s * 0.073, 0.357, 0, 0.0255]], { up: X });
    k.box('lower', 'gold', [s * 0.1, 0.22, 0], [0.0025, 0.07, 0.008]);
  }
  k.loft('lower', 'frame', [[-0.073, 0.33, -0.02, 0.014, 0.022], [-0.05, 0.392, -0.05, 0.015, 0.024], [0.05, 0.392, -0.05, 0.015, 0.024], [0.073, 0.33, -0.02, 0.014, 0.022]], { p: 4, n: 6, up: V(0, 0, 1) });
  k.loft('lower', 'steel', [[-0.085, 0, 0, 0.011], [0.09, 0, 0, 0.011]], { n: 6 }); k.box('lower', 'frame', [-0.066, 0.09, 0.05], [0.014, 0.032, 0.02]);
}
function bars(k, fine) {
  const n = fine ? 16 : 10, line = [[-0.4, 0.18, -0.02], [-0.25, 0.174, -0.042], [-0.13, 0.16, -0.055], [-0.055, 0.126, -0.056], [0.055, 0.126, -0.056], [0.13, 0.16, -0.055], [0.25, 0.174, -0.042], [0.4, 0.18, -0.02]];
  k.loft('steer', 'frame', line.map((p, i) => [...p, i > 2 && i < 5 ? 0.0175 : i > 1 && i < 6 ? 0.0155 : 0.0118]), { n });
  k.loft('steer', 'frame', [[0, 0.086, -0.012, 0.032, 0.03], [0, 0.118, -0.03, 0.03, 0.03], [0, 0.132, -0.062, 0.034, 0.024], [0, 0.126, -0.085, 0.028, 0.02]], { p: 4, up: Y }); // stem
  k.loft('steer', 'gold', [[0, 0.092, 0, 0.021], [0, 0.112, 0, 0.021], [0, 0.118, 0, 0.012]], { n: 8, up: X }); // top cap
  for (const [s] of SIDES) {
    const at = (x) => [s * x, 0.174 + (x - 0.25) * 0.04, -0.042 + (x - 0.25) * 0.147];
    if (fine) for (let i = 0; i < 4; i++) k.loft('steer', 'rubber', [[...at(0.27 + i * 0.031), 0.0195], [...at(0.291 + i * 0.031), 0.0195]], { n: 6 });
    k.loft('steer', 'rubber', [[...at(0.265), 0.0165], [...at(0.4), 0.0165]], { n: 6 });
    for (const x of [0.258, 0.398]) k.loft('steer', 'gold', [[...at(x), 0.0225], [...at(x + 0.011), 0.0225]], { n }); // lock rings
    k.loft('steer', 'frame', [[s * 0.2, 0.168, -0.058, 0.014, 0.012], [s * 0.232, 0.166, -0.074, 0.017, 0.013], [s * 0.262, 0.166, -0.086, 0.012, 0.01]], { p: 4, n: 6 }); // brake body
    if (!fine) lever(k, 'steer', s, V(0, 0, 0));
    if (fine) k.loft('steer', 'rubber', [[s * 0.2, 0.166, -0.062, 0.0034], [s * 0.172, 0.17, -0.098, 0.0034], [s * 0.128, 0.15, -0.122, 0.0034], [s * 0.085, 0.1, -0.13, 0.0034], [s * 0.058, 0.03, -0.12, 0.0034], [s * 0.048, -0.08, -0.09, 0.0034]], { n: 3 }); // hoses
  }
}
const LEVER = V(0.258, 0.166, -0.088);
function lever(k, bone, s, o) { k.loft(bone, 'gold', [[s * LEVER.x - o.x, LEVER.y - o.y, LEVER.z - o.z, 0.0075, 0.007], [s * 0.3 - o.x, 0.164 - o.y, -0.098 - o.z, 0.0055, 0.008], [s * 0.345 - o.x, 0.165 - o.y, -0.088 - o.z, 0.005, 0.008], [s * 0.362 - o.x, 0.166 - o.y, -0.097 - o.z, 0.0045, 0.007]], { n: 6 }); }
function frontTriangle(k) {
  k.loft('frame', 'frame', [[0, 0.868, -0.372, 0.031], [0, 0.89, -0.36, 0.027], [0, 0.965, -0.322, 0.027], [0, 0.99, -0.309, 0.031]], { up: X });
  k.loft('frame', 'frame', [[0, 0.935, -0.325, 0.022, 0.034], [0, 0.875, -0.2, 0.025, 0.032], [0, 0.76, 0.03, 0.021, 0.024], [0, 0.69, 0.2, 0.018, 0.02]], { p: 3 });
}

function buildBike(k) {
  k.round = 16;
  frontTriangle(k); fork(k); bars(k, false); wheel(k, 'wheelF'); wheel(k, 'wheelR', { rear: true });
  k.loft('frame', 'frame', [[0, 0.905, -0.335, 0.027, 0.042], [0, 0.77, -0.235, 0.035, 0.047], [0, 0.55, -0.03, 0.036, 0.046], [0, 0.4, 0.09, 0.04, 0.048], [0, 0.345, 0.17, 0.044, 0.044]], { p: 3.4 }); // down tube
  k.loft('frame', 'frame', [[0, 0.35, 0.17, 0.034, 0.036], [0, 0.55, 0.185, 0.024, 0.026], [0, 0.735, 0.212, 0.021, 0.023]], { p: 3, up: V(0, 0, 1) }); // seat tube
  k.loft('frame', 'steel', [[0, 0.73, 0.212, 0.0145], [0, 0.875, 0.243, 0.0145]], { n: 6, up: X });
  k.loft('frame', 'rubber', [[0, 0.902, 0.115, 0.017, 0.011], [0, 0.905, 0.2, 0.026, 0.015], [0, 0.902, 0.29, 0.062, 0.02], [0, 0.915, 0.375, 0.07, 0.022], [0, 0.925, 0.4, 0.05, 0.012]], { p: 3 }); // saddle
  k.box('frame', 'gold', [0, 0.916, 0.398], [0.034, 0.008, 0.006]);
  for (const [s] of SIDES) { // decals: a long slash and two ticks on the down tube, one on the top tube
    k.loft('frame', 'gold', [[s * 0.0345, 0.755, -0.222, 0.004, 0.012], [s * 0.037, 0.585, -0.064, 0.004, 0.024]], { n: 4, p: 9 });
    k.loft('frame', 'gold', [[s * 0.037, 0.558, -0.04, 0.004, 0.024], [s * 0.037, 0.535, -0.019, 0.004, 0.024]], { n: 4, p: 9 }); k.loft('frame', 'gold', [[s * 0.0385, 0.51, 0.002, 0.004, 0.024], [s * 0.039, 0.495, 0.015, 0.004, 0.024]], { n: 4, p: 9 });
    k.loft('frame', 'gold', [[s * 0.0245, 0.87, -0.19, 0.003, 0.007], [s * 0.022, 0.785, -0.02, 0.003, 0.01]], { n: 4, p: 9 });
    // rear triangle: chainstay and seatstay meet at the axle and swing as one
    k.loft('swing', 'frame', [[s * 0.034, 0, 0, 0.018, 0.034], [s * 0.052, -0.012, 0.12, 0.012, 0.024], [s * 0.066, -0.04, 0.32, 0.011, 0.019], [s * 0.066, -0.06, 0.455, 0.012, 0.028]], { p: 3.4 });
    k.loft('swing', 'frame', [[s * 0.066, -0.05, 0.445, 0.011, 0.022], [s * 0.057, 0.1, 0.27, 0.01, 0.017], [s * 0.043, 0.24, 0.128, 0.011, 0.018]], { p: 3.4, n: 6 });
    k.loft('rocker', 'gold', [[s * 0.036, 0.004, 0.09, 0.006, 0.014], [s * 0.036, 0.008, 0, 0.007, 0.024], [s * 0.026, EYE.y, EYE.z, 0.006, 0.013]], { p: 3.4, n: 6 });
    // cranks and pedals
    const y = s < 0 ? CRANK : -CRANK; // left foot starts at the top
    k.loft('crank', 'frame', [[s * 0.06, 0, 0, 0.024, 0.014], [s * 0.084, y * 0.5, 0, 0.018, 0.011], [s * 0.088, y, 0, 0.018, 0.012]], { p: 3.4, up: X, n: 6 });
    const pd = 'pedal' + (s < 0 ? 'L' : 'R'); k.loft(pd, 'rubber', [[0, 0, -0.054, 0.044, 0.009], [0, 0, -0.03, 0.054, 0.012], [0, 0, 0.03, 0.054, 0.012], [0, 0, 0.054, 0.044, 0.009]], { p: 4, n: 8 });
  }
  k.loft('swing', 'frame', [[-0.05, 0.02, 0.05, 0.018, 0.026], [0.05, 0.02, 0.05, 0.018, 0.026]], { p: 3.4, n: 6 });
  k.lathe('swing', 'gold', [[-0.056, 0.008], [-0.056, 0.02], [0.056, 0.02], [0.056, 0.008]], 8);
  k.lathe('crank', 'steel', [[0.046, 0.045], [0.046, 0.075], [0.052, 0.075], [0.052, 0.045]], 14, { closed: true, bump: (i, j) => (j === 1 || j === 2 ? (i % 2) * 0.007 : 0) });
  k.lathe('crank', 'frame', [[-0.06, 0.004], [-0.06, 0.02], [0.054, 0.02], [0.056, 0.05], [0.058, 0.004]], 8);
  for (const [y0, y1] of [[-0.004, -0.01], [-0.155, -0.112]]) k.loft('swing', 'steel', [[0.05, y0, 0.01, 0.004, 0.006], [0.05, y1, 0.44, 0.004, 0.006]], { n: 4 }); // chain
  k.box('swing', 'frame', [0.062, -0.14, 0.43], [0.011, 0.045, 0.018], { rot: 0.25 }); // derailleur
  // coil shock, built one unit long up Y and scaled between its two mounts
  k.loft('shock', 'steel', [[0, 0, 0, 0.012], [0, 1, 0, 0.009]], { n: 6, up: X }); k.loft('shock', 'frame', [[0, 0.02, 0, 0.022], [0, 0.4, 0, 0.022]], { up: X });
  for (let i = 0; i < 4; i++) k.loft('shock', 'gold', [[0, 0.2 + i * 0.17, 0, 0.019], [0, 0.25 + i * 0.17, 0, 0.032], [0, 0.3 + i * 0.17, 0, 0.019]], { n: 7, up: X, caps: false });
}

// ------------------------------------------------------------------ rider: chunky armour over loose trail wear
function buildRider(k) {
  const pant = { color: SLATE }, arm = { color: ARMOR }, glove = { color: GLOVE };
  k.loft('pelvis', 'fabric', [[0, -0.1, 0.02, 0.13, 0.1], [0, -0.03, 0.02, 0.178, 0.138], [0, 0.07, 0, 0.17, 0.125], [0, 0.13, 0, 0.15, 0.11]], { p: 2.6, up: V(0, 0, 1), ...pant });
  k.loft('pelvis', 'fabric', [[0, 0.085, 0, 0.172, 0.127], [0, 0.125, 0, 0.165, 0.12]], { p: 2.6, up: V(0, 0, 1), ...arm }); // belt
  k.loft('torso', 'jersey', [[0, 0.02, 0, 0.158, 0.112], [0, 0.17, 0.008, 0.168, 0.118], [0, 0.32, 0.012, 0.212, 0.138], [0, 0.43, 0.006, 0.222, 0.128], [0, 0.505, 0, 0.16, 0.098], [0, 0.545, -0.005, 0.082, 0.074]], { n: 10, p: 2.5, up: V(0, 0, 1) });
  k.loft('torso', 'fabric', [[0, 0.21, -0.075, 0.13, 0.05], [0, 0.32, -0.1, 0.17, 0.062], [0, 0.43, -0.092, 0.165, 0.055], [0, 0.48, -0.07, 0.11, 0.04]], { p: 3.2, up: V(0, 0, 1), ...arm }); // chest plate
  k.box('torso', 'gold', [0, 0.39, -0.153], [0.05, 0.012, 0.008], { rot: -0.1 });
  [[0.13, 0.085], [0.235, 0.1], [0.34, 0.112], [0.435, 0.098]].forEach(([y, w], i) => k.loft('torso', 'fabric', [[0, y - 0.048, 0.112 + i * 0.008, w * 0.82, 0.026], [0, y, 0.128 + i * 0.006, w, 0.034], [0, y + 0.05, 0.112 + i * 0.006, w * 0.86, 0.024]], { p: 3.4, n: 6, up: V(0, 0, 1), ...arm })); // spine armour
  k.loft('torso', 'fabric', [[0, 0.5, 0, 0.115, 0.108], [0, 0.55, -0.01, 0.13, 0.128], [0, 0.585, -0.012, 0.105, 0.105]], { p: 2.6, up: V(0, 0, 1), ...arm }); // neck brace
  // full-face helmet, facing -Z, origin at its middle
  const H = (st, o) => k.loft('head', 'helmet', st, o);
  H([[0, -0.115, 0.03, 0.082, 0.085], [0, -0.06, 0.018, 0.118, 0.12], [0, 0.02, 0.012, 0.13, 0.142], [0, 0.085, 0.018, 0.122, 0.138], [0, 0.135, 0.028, 0.088, 0.105], [0, 0.156, 0.034, 0.04, 0.055]], { n: 12, p: 2.3, up: V(0, 0, 1) });
  H([[-0.118, -0.062, 0.01, 0.022, 0.05], [-0.108, -0.075, -0.09, 0.02, 0.043], [-0.055, -0.083, -0.172, 0.022, 0.04], [0, -0.084, -0.19, 0.024, 0.041], [0.055, -0.083, -0.172, 0.022, 0.04], [0.108, -0.075, -0.09, 0.02, 0.043], [0.118, -0.062, 0.01, 0.022, 0.05]], { p: 3 }); // chin bar
  k.loft('head', 'fabric', [[-0.05, -0.084, -0.196, 0.006, 0.02], [0.05, -0.084, -0.196, 0.006, 0.02]], { n: 4, p: 9, color: 0x0c0d0f }); // mouth vent
  k.loft('head', 'helmet', [[0, 0.085, -0.075, 0.108, 0.014], [0, 0.112, -0.17, 0.112, 0.011], [0, 0.108, -0.262, 0.088, 0.008], [0, 0.102, -0.285, 0.062, 0.006]], { p: 4, color: 0x5c5f66 }); // peak
  for (const s of [-1, 1]) { k.loft('head', 'gold', [[s * 0.082, 0.1, -0.1, 0.008, 0.013], [s * 0.086, 0.126, -0.175, 0.009, 0.01], [s * 0.066, 0.12, -0.255, 0.006, 0.006]], { n: 4, p: 9 }); H([[s * 0.127, 0.045, -0.02, 0.01, 0.022], [s * 0.13, 0.05, 0.07, 0.012, 0.03], [s * 0.08, 0.05, 0.145, 0.012, 0.02]], { n: 4, p: 9, color: 0x3a3d43 }); }
  k.loft('head', 'gold', [[0, 0.128, -0.075, 0.017, 0.01], [0, 0.161, 0.03, 0.017, 0.008], [0, 0.125, 0.135, 0.015, 0.012], [0, 0.03, 0.156, 0.011, 0.008]], { n: 4, p: 9 }); // stripe
  const gog = (g, h, t) => [[-0.112, 0.008, -0.075, t, h * 0.72], [-0.078, 0.006, -0.135, t, h], [0, 0.004, -0.158, t, h * 0.94], [0.078, 0.006, -0.135, t, h], [0.112, 0.008, -0.075, t, h * 0.72]].map(([x, y, z, w, q]) => [x * (1 + g), y, z * (1 + g), w, q]);
  k.loft('head', 'fabric', gog(0, 0.052, 0.016), { p: 3, n: 6, color: 0x15161a }); k.loft('head', 'lens', gog(0.055, 0.04, 0.013), { p: 2.6, n: 8 });
  for (const [s, q] of SIDES) {
    k.loft('uarm' + q, 'jersey', [[0, -0.05, 0, 0.05], [0, 0, 0, 0.075, 0.08], [0, 0.12, 0, 0.069, 0.073], [0, 0.24, 0, 0.056, 0.06], [0, 0.315, 0, 0.048]], { p: 2.4, up: X });
    k.loft('uarm' + q, 'fabric', [[s * 0.018, -0.07, 0, 0.052, 0.06], [s * 0.03, -0.02, 0, 0.08, 0.09], [s * 0.034, 0.055, 0, 0.078, 0.086], [s * 0.03, 0.115, 0, 0.056, 0.066]], { p: 3, up: X, ...arm }); // shoulder cup
    k.box('uarm' + q, 'gold', [s * 0.108, 0.02, 0], [0.006, 0.035, 0.012]);
    k.loft('farm' + q, 'jersey', [[0, -0.02, 0, 0.05], [0, 0.06, 0, 0.056], [0, 0.17, 0, 0.044], [0, 0.245, 0, 0.037]], { p: 2.4, up: X });
    k.loft('farm' + q, 'fabric', [[0, -0.055, 0.012, 0.045, 0.045], [0, 0, 0.018, 0.062, 0.058], [0, 0.085, 0.016, 0.054, 0.05], [0, 0.15, 0.012, 0.036, 0.034]], { p: 3.2, up: X, n: 6, ...arm }); // elbow guard
    // fist closed over the grip
    k.loft('hand' + q, 'fabric', [[0, 0.02, 0.105, 0.036, 0.03], [0, 0.032, 0.06, 0.045, 0.028], [0, 0.034, 0.006, 0.05, 0.026], [0, 0.012, -0.034, 0.048, 0.02], [0, -0.025, -0.028, 0.045, 0.014]], { p: 3.2, n: 8, ...glove });
    k.loft('hand' + q, 'fabric', [[-s * 0.046, 0.022, 0.05, 0.016], [-s * 0.062, -0.012, 0.018, 0.014], [-s * 0.05, -0.03, -0.012, 0.012]], { n: 5, ...glove }); k.box('hand' + q, 'gold', [0, 0.062, 0.02], [0.034, 0.005, 0.014], { rot: 0.05 });
    k.loft('thigh' + q, 'fabric', [[0, -0.06, 0, 0.082, 0.092], [0, 0.05, 0, 0.1, 0.112], [0, 0.22, 0, 0.086, 0.094], [0, 0.4, 0, 0.068, 0.074], [0, 0.46, 0, 0.05]], { p: 2.5, up: V(0, 0, 1), ...pant });
    k.loft('shin' + q, 'fabric', [[0, -0.03, 0, 0.062], [0, 0.08, 0.008, 0.074, 0.078], [0, 0.24, 0.008, 0.062, 0.066], [0, 0.37, 0, 0.05], [0, 0.405, 0, 0.056]], { p: 2.5, up: V(0, 0, 1), ...pant });
    k.loft('shin' + q, 'fabric', [[0, -0.085, -0.03, 0.05, 0.034], [0, -0.03, -0.058, 0.072, 0.04], [0, 0.05, -0.062, 0.068, 0.036], [0, 0.15, -0.06, 0.05, 0.022], [0, 0.29, -0.05, 0.04, 0.014]], { p: 3.2, up: V(0, 0, 1), ...arm }); // knee and shin guard
    k.box('shin' + q, 'gold', [0, 0.012, -0.099], [0.03, 0.011, 0.006]);
    k.loft('shoe' + q, 'rubber', [[0, 0.013, 0.12, 0.034, 0.013], [0, 0.013, 0.04, 0.04, 0.013], [0, 0.013, -0.08, 0.05, 0.013], [0, 0.02, -0.16, 0.034, 0.012]], { p: 4 });
    k.loft('shoe' + q, 'fabric', [[0, 0.075, 0.115, 0.032, 0.05], [0, 0.085, 0.055, 0.041, 0.062], [0, 0.056, -0.03, 0.046, 0.036], [0, 0.044, -0.1, 0.045, 0.024], [0, 0.034, -0.152, 0.03, 0.013]], { p: 2.8, ...arm }); k.box('shoe' + q, 'gold', [0, 0.095, -0.018], [0.036, 0.005, 0.012], { rot: 0.45 });
  }
}

// ------------------------------------------------------------------ first-person cockpit: same front end, detailed hands
function buildPov(k) {
  k.round = 14;
  frontTriangle(k); fork(k); bars(k, true); wheel(k, 'wheelF', { full: false });
  k.loft('frame', 'gold', [[0, 0.93, -0.235, 0.008, 0.004], [0, 0.888, -0.155, 0.011, 0.004]], { n: 4, p: 9 });
  const glove = { color: GLOVE }, plate = { color: 0x3a3e45 };
  for (const [s, q] of SIDES) {
    const h = 'hand' + q, piv = V(s * LEVER.x, LEVER.y, LEVER.z), f = 'farm' + q; lever(k, 'lever' + q, s, piv);
    k.loft(h, 'fabric', [[0, 0.018, 0.118, 0.031, 0.026], [0, 0.026, 0.085, 0.036, 0.026], [0, 0.034, 0.045, 0.043, 0.024], [0, 0.036, 0.012, 0.046, 0.021], [0, 0.03, -0.004, 0.044, 0.018]], { p: 2.8, n: 8, ...glove }); // back of the hand
    k.loft(h, 'fabric', [[0, 0.054, 0.082, 0.026, 0.006], [0, 0.061, 0.052, 0.034, 0.008], [0, 0.058, 0.022, 0.036, 0.007]], { p: 3.4, n: 8, ...plate }); // moulded guard
    k.loft(h, 'gold', [[0, 0.063, 0.074, 0.007, 0.004], [0, 0.0695, 0.052, 0.011, 0.004], [0, 0.066, 0.03, 0.007, 0.004]], { n: 4, p: 9 });
    for (let i = 0; i < 4; i++) { // inside to outside; the first finger rests on the brake
      const x = s * (-0.034 + i * 0.0225), r = i === 3 ? 0.0095 : 0.0112;
      k.loft(h, 'fabric', [[x, 0.049, 0.016, r * 0.8, 0.005], [x, 0.054, 0.002, r * 0.95, 0.008], [x, 0.044, -0.012, r * 0.8, 0.005]], { n: 5, ...plate }); // knuckle
      if (i) k.loft(h, 'fabric', [[x, 0.036, 0.002, r * 1.08, 0.013], [x, 0.031, -0.024, r * 1.05, 0.0125], [x * 0.99, 0.008, -0.037, r, 0.0115], [x * 0.97, -0.02, -0.026, r * 0.95, 0.0105], [x * 0.96, -0.026, -0.006, r * 0.8, 0.009]], { n: 6, ...glove });
    }
    // this finger moves with the lever, so its points are measured from the lever pivot
    const c = Math.cos(TILT), t = Math.sin(TILT), P = (x, y, z) => { const wy = y * c + z * t, wz = -y * t + z * c; return [s * GRIP.x + s * x - piv.x, GRIP.y + wy - piv.y, GRIP.z + wz - piv.z]; };
    k.loft('lever' + q, 'fabric', [[...P(-0.034, 0.036, 0.004), 0.012, 0.0125], [...P(-0.035, 0.041, -0.03), 0.0118, 0.012], [...P(-0.036, 0.034, -0.062), 0.0112, 0.0112], [...P(-0.036, 0.012, -0.082), 0.0102, 0.0105], [...P(-0.036, -0.004, -0.079), 0.008, 0.008]], { n: 6, ...glove });
    k.loft(h, 'fabric', [[-s * 0.034, 0.02, 0.07, 0.019, 0.017], [-s * 0.053, 0.008, 0.04, 0.0145], [-s * 0.052, -0.014, 0.014, 0.013], [-s * 0.04, -0.027, -0.006, 0.011]], { n: 6, ...glove }); // thumb
    k.loft(h, 'fabric', [[0, 0.017, 0.13, 0.036, 0.031], [0, 0.019, 0.106, 0.037, 0.032]], { p: 2.6, n: 8, ...plate }); k.box(h, 'gold', [0, 0.0505, 0.118], [0.014, 0.0035, 0.008]); // cuff strap
    // forearm: Y runs wrist to elbow
    k.loft(f, 'jersey', [[0, -0.005, 0, 0.034, 0.031], [0, 0.018, 0, 0.042, 0.038], [0, 0.034, 0, 0.038, 0.035], [0, 0.085, 0, 0.046, 0.042], [0, 0.105, 0, 0.043, 0.04], [0, 0.17, 0, 0.053, 0.049], [0, 0.195, 0, 0.049, 0.046], [0, 0.3, 0, 0.057, 0.053], [0, 0.42, 0, 0.056, 0.052]], { n: 8, p: 2.3, up: V(0, 0, 1) });
    k.loft(f, 'fabric', [[0, 0.05, 0.034, 0.02, 0.012], [0, 0.1, 0.036, 0.031, 0.019], [0, 0.22, 0.042, 0.036, 0.021], [0, 0.34, 0.046, 0.03, 0.014]], { p: 3.2, n: 6, up: V(0, 0, 1), color: ARMOR }); // forearm guard
    k.loft(f, 'gold', [[0, 0.1, 0.0555, 0.004, 0.003], [0, 0.15, 0.0595, 0.006, 0.003]], { n: 4, p: 9, up: V(0, 0, 1) });
  }
}

// ------------------------------------------------------------------ one skinned rig
const PARENT = { swing: 'frame', rocker: 'frame', shock: 'frame', steer: 'frame', crank: 'frame', lower: 'steer', wheelF: 'lower', wheelR: 'swing', pedalL: 'crank', pedalR: 'crank', handL: 'steer', handR: 'steer', leverL: 'steer', leverR: 'steer', fingL: 'steer', fingR: 'steer' };
const REST = { swing: PIVOT, rocker: ROCKER, shock: SHOCK, steer: HEAD, crank: BB, lower: AXLE, wheelR: REAR, pedalL: V(-0.135, CRANK, 0), pedalR: V(0.135, -CRANK, 0), handL: V(-GRIP.x, GRIP.y, GRIP.z), handR: GRIP, leverL: V(-LEVER.x, LEVER.y, LEVER.z), leverR: LEVER, fingL: V(-LEVER.x, LEVER.y, LEVER.z), fingR: LEVER };
const BUILD = { bike: buildBike, rider: buildRider, pov: buildPov }, baked = {}, BALL = new THREE.Sphere(V(0, 0.9, 0), 1.7);
class Rig {
  constructor(kinds, own, sharp) {
    this.group = new THREE.Group(); const names = [...new Set(kinds.flatMap((q) => BONES[q]))], b = this.b = {}; this.meshes = {};
    for (const n of names) { b[n] = new THREE.Bone(); b[n].name = n; if (REST[n]) b[n].position.copy(REST[n]); }
    for (const n of names) if (n === 'frame') this.group.add(b.frame); else (b[PARENT[n]] || b.frame).add(b[n]);
    b.steer.rotation.set(TILT, 0, 0, 'XYZ');
    for (const s of ['handL', 'handR']) if (b[s]) b[s].rotation.x = -TILT;
    const list = names.map((n) => b[n]), skeleton = this.skeleton = new THREE.Skeleton(list, list.map(() => new THREE.Matrix4()));
    for (const kind of kinds) {
      const skin = kind === 'rider' ? sculpt : kind === 'pov' ? cockpit : null, pov = kind === 'pov';
      if (skin) {
        const hold = this.meshes[kind] = new THREE.Group(), sk = this.skinned = new THREE.Skeleton(skin.joints.map((n) => b[n]), skin.inverses); this.group.add(hold);
        if (pov) this.gloved = new THREE.Skeleton(skin.joints.map((n) => b[n.replace('lever', 'fing')]), skin.inverses); // the brake finger can leave the lever
        for (const part of skin.parts) {
          const m = new THREE.SkinnedMesh(part.geometry, pov ? (own[part.material.name] ||= cockpitMaterial(part.material, (part.material.name === 'gear' ? own.frame : own.jersey).color)) : part.material.name === 'kit' ? (own.kit ||= kitMaterial(part.material, own.jersey.color, own.helmet.color)) : lensMat);
          m.bind(pov && part.material.name !== 'gear' ? this.gloved : sk, new THREE.Matrix4()); m.boundingSphere = BALL; m.receiveShadow = true; m.frustumCulled = !pov; hold.add(m);
        }
        if (!pov) continue;
      }
      const model = glb[kind], own3d = new Set(skin ? BONES.pov.filter((n) => n !== 'wheelF') : model ? BONES[kind].filter((n) => model.getObjectByName(n)) : []), id = [kind, names.length, ...own3d].join(); baked[id] ||= (() => { const k = new Kit(names, own3d); BUILD[kind](k); return k.finish(); })();
      const hold = this.meshes[kind] ||= new THREE.Group(); this.group.add(hold);
      if (!skin) for (const n of own3d) { const o = model.getObjectByName(n).clone(); o.position.set(0, 0, 0); for (const c of [...o.children]) if (c.name in b) o.remove(c);
        o.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.material = own[m.material.name] || m.material; m.material.envMap = room; } }); b[n].add(o); }
      for (const { mat, g } of baked[id]) {
        const base = own[mat] || mats[mat], m = new THREE.SkinnedMesh(g, sharp ? (own.sharp[mat] ||= keepSharp(base.clone())) : base);
        m.bind(skeleton, new THREE.Matrix4()); m.boundingSphere = BALL; m.receiveShadow = true; m.frustumCulled = !sharp; hold.add(m);
      }
    }
  }
  // Suspension, steering and wheels. front/rear are 0 to 1 of the travel. Tyres stay on the ground, the chassis drops.
  chassis(front, rear, angle, spin) {
    const b = this.b, f = front * TRAVEL, r = rear * TRAVEL, rf = f * Math.cos(TILT);
    b.frame.rotation.x = Math.asin((r - rf) / BASE); b.frame.position.y = -(rf + (r - rf) * (-FRONT_Z / BASE));
    b.steer.rotation.y = -angle; b.lower.position.y = AXLE.y + f; b.wheelF.rotation.x = -spin;
    if (!b.swing) return;
    const a = Math.asin(r / Math.hypot(REAR.y, REAR.z)); b.swing.rotation.x = -a; b.wheelR.rotation.x = -spin + a;
    b.rocker.rotation.x = -a * 1.15; const e = tmp.copy(EYE).applyAxisAngle(X, b.rocker.rotation.x).add(ROCKER).sub(SHOCK); b.shock.scale.y = e.length(); b.shock.quaternion.setFromUnitVectors(Y, e.normalize());
  }
  // point in a hand's space, measured in the frame's space
  fromHand(name, p) { const h = this.b[name], s = this.b.steer; h.updateMatrix(); s.updateMatrix(); return p.clone().applyMatrix4(h.matrix).applyMatrix4(s.matrix); }
  dispose() { this.skeleton.dispose(); this.skinned?.dispose(); this.gloved?.dispose(); }
}
const tq = new THREE.Quaternion(), tmp = V(), mx = new THREE.Matrix4(), zz = V(), xx = V();
function aim(bone, a, b, back) { // Y along a to b, Z as close to `back` as possible
  const y = tmp.copy(b).sub(a).normalize(); xx.crossVectors(y, back).normalize(); zz.crossVectors(xx, y); bone.position.copy(a); bone.quaternion.setFromRotationMatrix(mx.makeBasis(xx, y, zz));
}
// takes a hand off the bar towards a point in the frame's space
function letGo(rig, q, s, k, to, bend) {
  const h = rig.b['hand' + q], st = rig.b.steer; h.position.set(s * GRIP.x, GRIP.y, GRIP.z); if (k < 0.001) return;
  st.updateMatrix(); h.position.lerp(to.applyMatrix4(mx.copy(st.matrix).invert()), k * k * (3 - 2 * k)); h.rotation.x += bend * k; h.rotation.y -= s * 0.75 * k; h.rotation.z -= s * 0.35 * k; h.updateMatrix();
}
// the brake finger rides on the lever, and goes with the hand when it lets go
function finger(b, q, s) {
  const f = b['fing' + q], l = b['lever' + q], h = b['hand' + q]; l.updateMatrix(); h.updateMatrix();
  mx.makeRotationX(-TILT).setPosition(s * GRIP.x, GRIP.y, GRIP.z).invert().premultiply(h.matrix); const off = h.position.distanceTo(tmp.set(s * GRIP.x, GRIP.y, GRIP.z)) > 0.004;
  if (off) mx.multiply(l.matrix); else mx.copy(l.matrix); mx.decompose(f.position, f.quaternion, f.scale);
}
function joint(a, b, l1, l2, out) { // where a knee or elbow goes
  const v = b.clone().sub(a), d = clamp(v.length(), 0.05, (l1 + l2) * 0.999), n = v.normalize(), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  return a.clone().addScaledVector(n, k).addScaledVector(out.addScaledVector(n, -out.dot(n)).normalize(), h);
}

// ------------------------------------------------------------------ the public class
export class RiderAndBike {
  constructor({ jersey = 0x2d3238, helmet = 0xd8dadb, rider = true } = {}) {
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.showRider = rider; this.loose = new THREE.Quaternion(); this.shift = V(); this.whip = 0; this.pitch = 0;
    const own = (n, c) => Object.assign(mats[n].clone(), { color: new THREE.Color(c) }); this.mat = { frame: dirty(mats.frame.clone()), jersey: own('jersey', jersey), helmet: own('helmet', helmet), sharp: {} };
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.blob.renderOrder = 1; this.root.add(this.blob);
    this.spin = 0; this.crank = Math.PI / 2; this.lastCrank = null; this.front = this.rear = 0.2; this.t = 0; this.w = { lean: 0, back: 0, fwd: 0, air: 0, tuck: 0.2, steer: 0, brake: 0, hands: 0, super: 0 };
  }
  get third() { if (!this._third) { this._third = new Rig(['bike', 'rider'], this.mat); this.tilt.add(this._third.group); } return this._third; }
  get pov() { if (!this._pov) { this._pov = new Rig(['pov'], this.mat, true); this._pov.group.position.set(0, 0.055, -0.03); this.tilt.add(this._pov.group); } return this._pov; }
  paint(color, metalness = SPEC.frame[1]) { // workshop frame colours; no colour means stock charcoal
    for (const m of [this.mat.frame, this.mat.sharp.frame]) if (m) { m.color.set(color ?? CHARCOAL); m.metalness = metalness; }
    this.mat.gear?.userData.tint.set(color ?? CHARCOAL);
  }
  // trick: { flip, whip } in radians. Flips turn about the rider's middle; a whip swings the back of the bike round the head tube and lays it flat.
  place(x, y, z, yaw, pitch, roll, trick) {
    const flip = trick?.flip || 0, whip = trick?.whip || 0, q = this.tilt; this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.pitch = pitch; this.whip = whip;
    q.rotation.set(pitch, 0, roll); q.position.set(0, 0, 0); this.loose.copy(q.quaternion);
    if (whip) { this.loose.setFromAxisAngle(X, pitch).multiply(tq.setFromAxisAngle(Y, whip)).multiply(tq.setFromAxisAngle(Z, roll + whip * 0.5)); q.position.copy(SWING).sub(tmp.copy(SWING).applyQuaternion(tq.setFromAxisAngle(Y, whip))); }
    this.shift.copy(q.position); q.quaternion.copy(this.loose);
    if (flip) { tq.setFromAxisAngle(X, flip); q.quaternion.premultiply(tq); q.position.sub(MIDDLE).applyQuaternion(tq).add(MIDDLE); }
  }
  still(v) { return v.sub(this.shift).applyQuaternion(tq.copy(this.loose).invert()); } // a point that stays with the rider, seen from the bike
  ground(gap, pitch, roll) { // blob shadow: height of the tyres above the trail, and the slope of the trail there
    const s = this.blob, k = clamp(gap / 2.5, 0, 1); s.position.y = 0.03 - gap; s.rotation.set(pitch, 0, roll); s.scale.set(0.8 + k * 0.5, 1, 2.2 + k * 0.4); s.material.opacity = (1 - k * 0.7);
  }
  update(dt, { speed = 0, steer = 0, lean = 0, pitch = 0, isAirborne = false, compression = 0.2, cameraMode = 'third', crank = null, brake = 0, shake = 0, hands = 0, stretch = 0 } = {}) {
    const w = this.w; w.hands = hands; w.super = stretch; const pov = cameraMode === 'pov'; this.t += dt;
    if (this._third) this._third.group.visible = !pov; if (this._pov) this._pov.group.visible = pov;
    const rig = pov ? this.pov : this.third, b = rig.b; if (!pov) rig.meshes.rider.visible = this.showRider;
    this.spin = (this.spin + (speed * dt) / WHEEL) % (Math.PI * 2);
    // the fork takes the hit first and the shock follows
    this.front += (clamp(compression + brake * 0.12 * !isAirborne, 0, 1) - this.front) * ease(60, dt); this.rear += (compression - this.rear) * ease(28, dt);
    w.steer += (steer - w.steer) * ease(14, dt); w.brake += (brake - w.brake) * ease(16, dt); w.lean += (lean - w.lean) * ease(7, dt); w.air += (+isAirborne - w.air) * ease(6, dt); w.tuck += (compression - w.tuck) * ease(16, dt);
    w.back += (clamp((-pitch - 0.08) / 0.5, 0, 1) - w.back) * ease(5, dt); w.fwd += (clamp((pitch - 0.08) / 0.4, 0, 1) - w.fwd) * ease(5, dt);
    const angle = w.steer * lerp(0.42, 0.13, clamp(speed / 12, 0, 1)); rig.chassis(this.front, this.rear, angle, this.spin);
    if (pov) this.cockpit(rig, speed, isAirborne, shake); else if (this.showRider) this.body(rig, dt, crank, speed); else b.crank.rotation.x = -Math.PI / 2;
    if (!pov) for (const p of ['pedalL', 'pedalR']) b[p].rotation.x = -b.crank.rotation.x;
  }
  cockpit(rig, speed, air, shake) {
    const b = rig.b, w = this.w, t = this.t, k = air ? 0 : clamp(speed / 17, 0, 1.2), buzz = (f, p) => Math.sin(t * f + p) * Math.sin(t * f * 0.37 + p * 2), amp = 0.0032 * k + shake * 0.007;
    rig.group.position.set(-w.lean * 0.62, 0.055 - w.super * 0.13, -0.03 - w.super * 0.2); // banks with the bike, but both hands stay in view
    b.steer.position.set(buzz(41, 3) * amp * 0.5, HEAD.y + buzz(47, 1) * amp, HEAD.z); b.steer.rotation.z = buzz(37, 5) * amp * 1.6;
    for (const [s, q] of SIDES) {
      const push = s * w.steer; // the outside wrist rolls over the bar, the inside one drops
      b['hand' + q].rotation.set(-TILT - push * 0.16 + w.brake * 0.05 + buzz(53, s) * amp * 2, -s * 0.05, push * 0.07);
      b['lever' + q].rotation.set(0, s * (w.brake * 0.17), 0);
      letGo(rig, q, s, w.hands, V(s * 0.6, 1.44, -0.44), 0.75); finger(b, q, s);
      const wrist = rig.fromHand('hand' + q, V(0, 0.018, 0.122)), elbow = V(s * (0.56 + push * 0.03) - w.lean * 0.12, 1.02 - w.tuck * 0.07 + push * 0.03 + s * w.lean * 0.16, 0.13 + push * 0.03).lerp(V(s * 0.46, 1.26, -0.12), w.hands);
      if (this.whip) elbow.lerp(this.still(elbow.clone()).sub(rig.group.position), 0.8);
      aim(b['farm' + q], wrist, elbow, V(s * 0.35, 1, 0.1));
      // the upper arm runs from the elbow back to a shoulder that stays with your head, however far the bike leans
      b.frame.updateMatrix(); const sh = V(s * 0.17 - w.lean * 0.12, 1.415, 0.39); this.still(sh).sub(rig.group.position).applyMatrix4(mx.copy(b.frame.matrix).invert());
      aim(b['uarm' + q], wrist.clone().addScaledVector(elbow.clone().sub(wrist).normalize(), 0.282), sh, V(s * 0.6, 0.8, 0));
    }
  }
  body(rig, dt, crank, speed) {
    const b = rig.b, w = this.w;
    if (crank == null) crank = this.lastCrank ?? 0;
    const turned = this.lastCrank == null ? 0 : crank - this.lastCrank; this.lastCrank = crank; this.idle = turned > 1e-4 ? 0 : (this.idle || 0) + dt;
    if (turned > 1e-4) this.crank += turned; else if (this.idle > 0.15) { const level = Math.round((this.crank - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2; this.crank += (level - this.crank) * ease(7, dt); } // coast with level pedals
    b.crank.rotation.x = -this.crank;
    const bob = this.idle ? 0 : Math.sin(this.crank * 2) * 0.012, soak = w.tuck - 0.2, lean = w.lean;
    const hip = V(lean * 0.12, 1.05 + bob - soak * 0.2 - w.back * 0.07 + w.air * 0.03 - Math.abs(lean) * 0.05, 0.4 + w.back * 0.21 - w.fwd * 0.1 + soak * 0.06);
    const neck = V(lean * 0.34, 1.43 - soak * 0.24 - w.back * 0.09 - Math.abs(lean) * 0.08, -0.04 + w.back * 0.13 - w.fwd * 0.08 - w.air * 0.02);
    if (w.super) { hip.lerp(V(0, 1.27, 0.52), w.super); neck.lerp(V(0, 1.46, -0.1), w.super); }
    if (this.whip) { const turn = (p) => p.lerp(this.still(p.clone()), 0.6); turn(hip); turn(neck); }
    aim(b.torso, hip, neck, V(lean * 0.4, 1, 0.6)); const spine = neck.clone().sub(hip).normalize();
    const up = V(0, -spine.z, spine.y).normalize(); const seat = V(0, 0.5, -0.16).normalize().lerp(spine.clone().addScaledVector(up, 0.6), w.super).normalize();
    aim(b.pelvis, hip.clone().addScaledVector(spine, -0.03), hip.clone().add(seat), V(0, 0.2, 1).lerp(V(0, 1, 0.3), w.super));
    b.head.position.copy(hip).addScaledVector(spine, 0.635).add(V(lean * 0.05, 0.075, -0.075)); b.head.rotation.set(-0.08 - this.pitch * 0.55, -w.steer * 0.22 - lean * 0.45 - this.whip * 0.8, lean * 0.45 - this.whip * 0.3, 'YXZ');
    const across = V(1, -lean * 0.25, 0).normalize();
    for (const [s, q] of SIDES) {
      b['hand' + q].rotation.set(-TILT - s * w.steer * 0.12, 0, 0);
      letGo(rig, q, s, w.hands, V(s * 0.72, 1.62, -0.05), 0.6);
      const wrist = rig.fromHand('hand' + q, WRIST), sh = hip.clone().addScaledVector(spine, 0.43).addScaledVector(across, s * 0.225), el = joint(sh, wrist, UARM, FARM, V(s * 1.15, 0.42 - soak * 0.3, 0.12));
      aim(b['uarm' + q], sh, el, V(0, 0, 1)); aim(b['farm' + q], el, wrist, V(s, 0.5, 0.5));
      const a = this.crank + (s > 0 ? Math.PI : 0), pedal = V(s * 0.135, BB.y + Math.cos(a) * CRANK, BB.z - Math.sin(a) * CRANK).lerp(V(s * 0.14, 1.16, 1.3), w.super), heel = pedal.clone().add(V(0, 0.115, 0.07)), root = hip.clone().add(V(s * 0.1, -0.04, 0));
      const knee = joint(root, heel, THIGH, SHIN, V(s * (0.34 + soak * 0.25) + lean * 0.7, 0.3, -1).lerp(V(s * 0.15, -1, 0), w.super)); // knees grip the frame, and point into the turn
      aim(b['thigh' + q], root, knee, V(0, 0.4, 1).lerp(V(0, 1, 0), w.super)); aim(b['shin' + q], knee, heel, V(0, 0, 1).lerp(V(0, 1, 0), w.super));
      // stretched out, the boot turns about its ankle and stays on the end of the shin
      const shoe = b['shoe' + q], ankle = V(0, 0.085, 0.045); shoe.rotation.set(w.super * 1.35, -s * 0.09, 0);
      shoe.position.copy(pedal).add(V(0, 0.012, -0.015)).add(ankle).lerp(heel.clone().sub(knee).setLength(0.36).add(knee), w.super).sub(ankle.applyEuler(shoe.rotation));
    }
  }
  triangles() { const n = (r) => r ? Object.fromEntries(Object.entries(r.meshes).map(([k, g]) => { let t = 0; g.traverse((m) => { if (m.isMesh) t += (m.geometry.index || m.geometry.attributes.position).count / 3; }); return [k, t]; })) : {}; return { ...n(this._third), ...n(this._pov) }; }
  dispose() { this._third?.dispose(); this._pov?.dispose(); this.blob.geometry.dispose(); this.blob.material.dispose(); for (const m of [this.mat.frame, this.mat.jersey, this.mat.helmet, this.mat.kit, this.mat.arms, this.mat.gear, ...Object.values(this.mat.sharp)]) m?.dispose(); }
}

// ------------------------------------------------------------------ reading the simulation
// Turns a simulated rider into the state update() wants. The suspension is a spring loaded by the bike's own
// vertical acceleration: it sags at rest, extends in the air and soaks up landings.
export class RideSense {
  constructor() { this.x = 0.035; this.v = 0; this.vy = null; }
  read(r, dt, cameraMode) {
    if (dt > 0) {
      const dv = this.vy == null || r.crash > 0 ? 0 : clamp(r.vy - this.vy, -3, 6.5), load = Math.max(0, dv / dt + 9.81), n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n; this.vy = r.vy;
      for (let i = 0; i < n; i++) { this.v += (load - 270 * this.x - 17 * this.v) * h; this.x += this.v * h; if (this.x < 0 || this.x > TRAVEL) { this.x = clamp(this.x, 0, TRAVEL); this.v = 0; } }
    }
    return { speed: r.v, steer: r.steer, lean: r.lean, pitch: r.pitch, isAirborne: r.air, compression: this.x / TRAVEL, cameraMode, crank: r.crank, brake: r.air && r.trick ? 0 : r.input.brake, shake: r.shake, hands: r.trick?.hands || 0, stretch: r.trick?.super || 0 };
  }
}
