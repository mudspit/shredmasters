// Loads the Blender models and textures and builds the forest for a course.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, lerp, clamp, smooth, vnoise } from './track.js';
import { makeRoots, dirtJump, lakeAndVolcano } from './singletrack.js';
import { deckY } from './freeride.js';
import { makePalms } from './palms.js';
import { buildGully } from './gully.js';

export const lib = {}, tex = {};
const UNFLIPPED = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
const wind = { value: 0 };

async function loadTextures() {
  const L = new THREE.TextureLoader();
  const names = ['dirt.jpg', 'dirt_n.jpg', 'litter.jpg', 'litter_n.jpg', 'bark.jpg', 'bark_n.jpg', 'fibre.jpg', 'fibre_n.jpg', 'rock.jpg', 'rock_n.jpg', 'wood.jpg', 'wood_n.jpg', 'frond.png', 'spray.png', 'wall.png', 'grass.jpg', 'grass_n.jpg', 'sand.jpg', 'sand_n.jpg', 'needle.png', 'tuft.png', 'bloom.png'];
  const people = L.loadAsync('crowd/people.webp').then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; tex.people = t; });
  await Promise.all(names.map(async (n) => {
    const t = await L.loadAsync('tex/' + n), k = n.split('.')[0];
    if (!k.endsWith('_n')) t.colorSpace = THREE.SRGBColorSpace;
    if (n.endsWith('jpg')) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.flipY = n.endsWith('png') ? false : true; t.anisotropy = 8; tex[k] = t; if (k === 'wall') { t.wrapS = THREE.RepeatWrapping; t.flipY = true; }
  }));
  await people;
}

// Foliage: soft upward normals, light bleeding through leaves, gentle sway, alpha that survives distance.
function foliage(map, sway) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.4 });
  m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .5;
        transformed.xz += vec2(sin(uT * 1.6 + ph + position.y), cos(uT * 1.3 + ph + position.x)) * ${sway} * position.y;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', UNFLIPPED).replace('#include <map_fragment>', `#include <map_fragment>
      vec2 dX = dFdx(vMapUv) * 1024., dY = dFdy(vMapUv) * 1024.;
      diffuseColor.a *= 1. + max(0., .5 * log2(max(dot(dX, dX), dot(dY, dY)))) * .22;`)
      .replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS > 0
        float thru = pow(max(0., dot(normalize(vViewPosition), -directionalLights[0].direction)), 3.);
        outgoingLight += diffuseColor.rgb * directionalLights[0].color * thru * .16;
      #endif
      #include <opaque_fragment>`);
  };
  return m;
}
const surf = (k, o = {}) => new THREE.MeshStandardMaterial({ map: tex[k], normalMap: tex[k + '_n'], roughness: 0.92, ...o });

function material(src) {
  const n = src.name;
  if (n === 'leaf') return foliage(tex.spray, '.006');
  if (n === 'frond') return foliage(tex.frond, '.018');
  if (n === 'needle') return foliage(tex.needle, '.003');
  if (n === 'tuft' || n === 'bloom') return foliage(tex[n], '.06');
  if (n === 'bark') return surf('bark', { normalScale: new THREE.Vector2(1.5, 1.5) });
  if (n === 'fibre') return surf('fibre', { normalScale: new THREE.Vector2(1.6, 1.6) });
  if (n === 'stone') return surf('rock');
  if (n === 'skullrock') return new THREE.MeshStandardMaterial({ color: 0xcdb48e, roughness: 0.95, flatShading: true });
  if (n === 'chunkstone') return surf('rock', { vertexColors: true, flatShading: true, normalScale: new THREE.Vector2(0.7, 0.7) });
  const wood = { timber: [1.45, 1.4, 1.6], timberdark: [0.78, 0.74, 0.86], tealwood: [0.42, 2.1, 4.4] }[n]; if (wood) return surf('wood', { color: new THREE.Color(...wood) });
  const m = new THREE.MeshStandardMaterial({ color: src.color.clone(), roughness: 0.75, name: n });
  const P = { metal: [0.3, 0.9], gold: [0.22, 0.75], paint: [0.28, 0.15], fork: [0.3, 0.05], black: [0.45, 0.15], rubber: [0.93, 0], glove: [0.85, 0], glovepad: [0.7, 0], cable: [0.55, 0], jersey: [0.88, 0], pants: [0.9, 0], vest: [0.8, 0], accent: [0.38, 0.05], lens: [0.08, 0.85], frame: [0.5, 0], plate: [0.45, 0], sole: [0.9, 0], skin: [0.65, 0], cactus: [0.8, 0], coin: [0.24, 0.85], coinface: [0.34, 0.8], tin: [0.5, 0.6], rustmetal: [0.75, 0.35], bolt: [0.6, 0.5], toadcap: [0.35, 0], toadstem: [0.8, 0], glow: [0.5, 0] }[n];
  if (P) [m.roughness, m.metalness] = P;
  if (n === 'glow') { m.emissive.set(0xffa030); m.emissiveIntensity = 1.6; }
  if (n.startsWith('coin')) { m.emissive.set(0xff9a10); m.emissiveIntensity = n === 'coin' ? 0.55 : 0.28; }
  return m;
}

export async function loadLibrary(onProgress) {
  const loader = new GLTFLoader(), mats = new Map();
  await loadTextures(); onProgress?.(0.4);
  let done = 0;
  await Promise.all(['nature', 'biomes', 'western', 'forest', 'skull'].map(async (n) => {
    const g = await loader.loadAsync(`models/${n}.glb`);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const key = n + o.material.name;
      if (!mats.has(key)) { const m = material(o.material); m.name = o.material.name; mats.set(key, m); }
      o.material = mats.get(key); o.castShadow = o.receiveShadow = true;
    });
    for (const c of [...g.scene.children]) lib[c.name] = c;
    onProgress?.(0.4 + ++done * 0.1);
  }));
  makePalms(surf('bark', { color: 0xf2ddb8 }), Object.assign(foliage(tex.frond, '.012'), { color: new THREE.Color(1.9, 1.65, 0.6) })).forEach((m, i) => { lib['palm' + i] = m; });
  makeRoots(surf('bark', { color: 0xc9b49a, normalScale: new THREE.Vector2(1.5, 1.5) })).forEach((m, i) => { lib['root' + i] = m; });
}
const prims = (o) => { const a = []; o.traverse((m) => m.isMesh && a.push(m)); return a; };

function groundMaterial(th, w) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tD: { value: tex.dirt }, tDn: { value: tex.dirt_n }, tL: { value: tex[th.turf || 'litter'] }, tLn: { value: tex[(th.turf || 'litter') + '_n'] }, tR: { value: tex.rock }, uCliff: { value: new THREE.Color(th.cliff || 0) }, uC: { value: th.cliff ? 1 : 0 }, uBand: { value: th.band || 0 }, uDirt: { value: new THREE.Color(th.dirt) }, uLit: { value: new THREE.Color(th.litter) }, uWet: { value: th.wet }, uW: { value: 1 / w }, uMoss: { value: th.moss || 0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTrail; varying vec3 vTrail; varying vec3 vW; varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrail = aTrail; vW = position; vUp = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tD, tDn, tL, tLn, tR; uniform vec3 uDirt, uLit, uCliff; uniform float uWet, uC, uBand, uW, uMoss; varying float vUp; varying vec3 vTrail; varying vec3 vW; float gRough; vec2 gN;`)
      .replace('#include <map_fragment>', `
        vec2 p = vW.xz; vec2 pr = mat2(.8,.6,-.6,.8) * p;
        vec3 big = texture2D(tD, p * .031).rgb, mid = texture2D(tL, pr * .057 + .4).rgb;
        float patchy = dot(big, vec3(.33)) * 2.4, lump = dot(mid, vec3(.33)) * 4.;
        vec3 d1 = texture2D(tD, p * .36).rgb, d2 = texture2D(tD, pr * .23 + .37).rgb;
        vec3 dirt = mix(d1, d2, smoothstep(.45, .8, patchy)) * uDirt * mix(.72, 1.16, clamp(patchy, 0., 1.));
        vec3 l1 = texture2D(tL, p * .44).rgb, l2 = texture2D(tL, pr * .31 + .2).rgb;
        float pick = smoothstep(.45, .75, lump);
        vec3 lit = mix(l1, l2, pick) * uLit * mix(.8, 1.35, clamp(lump * .8, 0., 1.));
        float a = abs(vTrail.x) * uW, lh = dot(l1, vec3(.33));
        float edge = 1. - smoothstep(1.7, 3.5, a + (patchy - .75) * 1.9 + (lump - .6) * 1.2);  // loose litter creeps onto the trail
        edge = smoothstep(.28, .72, edge + (.28 - lh) * .75);
        float rut = exp(-pow((a - .55 - (patchy - .7) * .5) * 2.6, 2.));
        dirt *= 1. - rut * .16; dirt = mix(dirt, dirt * vec3(.8, .74, .7), vTrail.z * .6);
        float wet = uWet * smoothstep(.35, .9, rut + (1. - patchy) * .8); dirt *= 1. - wet * .5;
        float steep = uC * smoothstep(.86, .7, vUp + (lump - .6) * .12) * (1. - edge);
        if (uC > .5) { // bare rock wherever the hill is too steep for soil
          vec2 q = vec2(p.x + p.y, vW.y); vec3 r1 = texture2D(tR, q * .16).rgb, r2 = texture2D(tR, q.yx * vec2(.05, .031)).rgb;
          vec3 rock = r1 * (.55 + r2.g * 1.9) * uCliff * 1.5;
          float st = vW.y * .9 + (patchy - .7) * 1.6; rock *= mix(1., .74 + .36 * smoothstep(-.3, .6, sin(st) + .6 * sin(st * 2.7 + 1.)), max(uBand, .45));
          if (uBand > 1.5) { // layered desert sandstone: cream, orange and rust beds, with streaks running down them
            float along = p.x * .8 + p.y * .6, hw = vW.y + sin(p.x * .021 + p.y * .013) * 2.4 + sin(p.y * .047 - p.x * .031 + 2.) * .9 + sin(along * .33) * .12;
            float bed = floor(hw * .28), k = fract(sin(bed * 91.7) * 437.5), k2 = fract(hw * .28);
            vec3 beds = mix(vec3(.56, .175, .065), vec3(.72, .30, .115), k); beds = mix(beds, vec3(.80, .47, .25), step(.78, fract(k * 7.3)) * .75);
            float fw = fwidth(hw), fine = .9 + .1 * sin(hw * 7.) * smoothstep(.45, .12, fw) + .07 * sin(hw * 17. + 2.) * smoothstep(.18, .05, fw), crack = 1. - .32 * smoothstep(.1, .0, min(k2, 1. - k2));
            float streak = texture2D(tR, vec2(along * .045, vW.y * .006)).g * 1.5 + texture2D(tR, vec2(along * .21, vW.y * .05)).g * .8;
            rock = beds * fine * crack * mix(.72, 1.28, clamp(streak, 0., 1.)) * (.82 + r1.g * .9);
          }
          lit = mix(lit, rock, steep);
        }
        if (uMoss > .5) { float mo = smoothstep(.5, .95, lump + patchy * .35 + smoothstep(1.2, 3.4, a) * .3 - .25); lit = mix(lit, vec3(.13, .27, .035) * (.55 + lh * 2.6), mo * .72 * (1. - steep * .8)); dirt = mix(dirt, vec3(.16, .22, .05), smoothstep(.72, .95, lump) * smoothstep(.9, 2.4, a) * .7); }
        diffuseColor.rgb *= mix(lit, dirt, edge);
        gRough = mix(1., mix(.96, .42, wet), edge);
        vec2 nd = mix(texture2D(tDn, p * .36).xy, texture2D(tDn, pr * .23 + .37).xy, smoothstep(.45, .8, patchy)) * 2. - 1.;
        vec2 nl = mix(texture2D(tLn, p * .44).xy, texture2D(tLn, pr * .31 + .2).xy, pick) * 2. - 1.;
        gN = mix(nl * 1.1, nd * .8, edge);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gN.x, 0., gN.y, 0.)).xyz);');
  };
  return m;
}

function buildGround(track, group, th) {
  const cols = [];
  if (track.single) for (let a = 0; a <= 5; a += a < 2 ? 0.32 : 0.55) cols.push(a); else for (let a = 0; a <= 5; a += 0.625) cols.push(a);
  const grow = track.cfg.shape === 'canyon' ? 1.1 : 1.17; for (let a = 6, st = 1.1; a < (track.cfg.shape === 'alpine' || track.cfg.shape === 'cliff' || track.cfg.shape === 'ridge' ? 330 : 112); a += st, st *= grow) cols.push(a);
  const lats = [...cols.slice(1).reverse().map((v) => -v), ...cols], W = lats.length;
  const mat = groundMaterial(th, track.w), step = track.single ? 0.9 : 1.1, per = 64;
  const rows = []; for (let d = -45; d < track.L + 150; d += step) rows.push(d); // extra rows where the trail drops away, so edges stay sharp
  for (const o of track.airs) { rows.push(o.lip - 0.02, o.lip + 0.3, o.lip + 0.62, o.lip + 1.05, o.lip + 1.55, o.land - 2.3, o.land - 1.7, o.land - 1.1, o.land - 0.5, o.land, o.land + 0.4); }
  rows.sort((a, b) => a - b); while ((rows.length - 1) % per) rows.push(rows.at(-1) + step);
  for (let r0 = 0; r0 < rows.length - 1; r0 += per) {
    const pos = [], tr = [], idx = [], nor = [];
    for (let j = 0; j <= per; j++) {
      const d = rows[r0 + j], cx = track.cx(d), cs = Math.cos(track.yaw(d)), gd = track.inGarden(d) ? 1 : 0, face = track.airs.some((o) => d > o.lip + 0.2 && d < o.land - 0.1) ? 9 : 0; // bare rock, not trail, on cliff faces
      for (const l of lats) {
        const x = cx + l / cs, y = track.terrain(x, d);
        pos.push(x, y, -d); tr.push(l + Math.sign(l || 1) * face, d, gd);
        const e = 0.4, nx = track.terrain(x - e, d) - track.terrain(x + e, d), nz = track.terrain(x, d + e) - track.terrain(x, d - e), q = 1 / Math.hypot(nx, 2 * e, nz);
        nor.push(nx * q, 2 * e * q, nz * q); // exact normals, so chunks meet without a seam
      }
    }
    for (let j = 0; j < per; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
    const g = new THREE.BufferGeometry(); g.userData.own = true;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aTrail', new THREE.Float32BufferAttribute(tr, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; group.add(m);
  }
}

// collects placements then emits instanced meshes in chunks so off-screen and distant ones are culled
class Scatter {
  constructor(group, leaf) { this.leaf = leaf && Object.assign(foliage(tex.spray, '.006'), { color: new THREE.Color(...leaf) }); this.group = group; this.map = new Map(); this.chunks = []; }
  add(name, d, matrix, tint, far = 400) {
    const len = far < 100 ? 30 : 60, k = name + '|' + Math.floor(d / len);
    if (!this.map.has(k)) this.map.set(k, { list: [], far, d0: Math.floor(d / len) * len, len });
    this.map.get(k).list.push([matrix, tint]);
  }
  build(shadowless) {
    for (const [k, { list, far, d0, len }] of this.map) {
      const name = k.split('|')[0];
      for (const p of prims(lib[name])) {
        const im = new THREE.InstancedMesh(p.geometry, this.leaf && p.material.name === 'leaf' ? this.leaf : p.material, list.length);
        list.forEach(([m, t], i) => { im.setMatrixAt(i, m); if (t) im.setColorAt(i, t); });
        im.castShadow = !shadowless.includes(name); im.receiveShadow = true; im.computeBoundingSphere();
        this.group.add(im); this.chunks.push({ im, far, d0, len });
      }
    }
  }
  cull(d) { for (const c of this.chunks) c.im.visible = d > c.d0 - c.far && d < c.d0 + c.len + 45; }
}

function sky(group, th) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { cov: { value: th.cloud ?? 1 }, top: { value: new THREE.Color(th.skyTop) }, low: { value: new THREE.Color(th.skyLow) }, sunC: { value: new THREE.Color(th.sun) }, sunD: { value: new THREE.Vector3(...th.sunDir).normalize() }, gnd: { value: new THREE.Color(th.hemiGround) } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 v; uniform vec3 top, low, sunC, sunD, gnd; uniform float cov;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+vec2(3.1,1.7); a*=.5; } return s; }
      void main(){ vec3 d = normalize(v); float e = max(d.y, 0.); vec2 p = d.xz / (e + .18);
        vec3 c = mix(low, top, smoothstep(0., .7, e)); float f = fb(p * .9 + 4.), g = fb(p * .9 + 4. + sunD.xz * .2);
        vec3 cloud = vec3(1.) * mix(1.25, .74, smoothstep(.35, .75, g));
        c = mix(c, cloud, smoothstep(mix(.56, .36, cov), mix(.74, .62, cov), f) * smoothstep(0., .2, e) * .92);
        float s = max(dot(d, sunD), 0.); c += sunC * (pow(s, 6.) * .3 + pow(s, 90.) * 1.6);
        c = mix(c, gnd * .35, smoothstep(0., -.12, d.y));
        gl_FragColor = vec4(c * 1.55, 1.); }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), m); dome.renderOrder = -10; dome.frustumCulled = false;
  const root = new THREE.Group(); root.add(dome);
  if (th.peaks) root.add(peaks(th));
  th.mountains?.forEach((hex, i) => { // hazy ridges seen through gaps in the trees
    const R = 780 - i * 130, pos = [], col = [], idx = [], N = 260, c = new THREE.Color(hex), lo = c.clone().lerp(new THREE.Color(th.fog), 0.7);
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * Math.PI * 2, u = Math.cos(a) * (3 + i) + i * 9 + 20, w = Math.sin(a) * (3 + i) + 20;
      const top = (150 - i * 40) * (Math.pow(vnoise(u, w), 1.4) * 0.75 + vnoise(u * 4, w * 4) * 0.2 + vnoise(u * 24, w * 24) * 0.05) - 5 - i * 12;
      for (const [y, cc] of [[top, c], [-190, lo]]) { pos.push(Math.cos(a) * R, y, Math.sin(a) * R); col.push(cc.r, cc.g, cc.b); }
      if (k < N) { const b = k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const g = new THREE.BufferGeometry(); g.userData.own = true; g.setIndex(idx);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const mm = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
    mm.renderOrder = -9 + i; mm.frustumCulled = false; root.add(mm);
  });
  group.add(root); return { root, dome };
}

// A ring of real relief around the horizon: jagged peaks, or stepped mesas for the desert.
function peaks(th) {
  const P = th.peaks, sun = new THREE.Vector3(...th.sunDir).normalize(), C = (h) => new THREE.Color(h), base = C(P.base), rock = C(P.rock), haze = C(th.fog), snow = new THREE.Color(0.92, 0.95, 1), sunC = C(th.sun);
  const ridge = (x, z) => { let s = 0, a = 0.55, w = 1; for (let i = 0; i < 5; i++) { const n = 1 - Math.abs(vnoise(x, z) * 2 - 1); s += a * n * n * w; w = clamp(n * n * 1.6, 0, 1); x = x * 2.13 + 7.3; z = z * 2.13 + 1.9; a *= 0.5; } return s; };
  const H = (x, z) => {
    const r = Math.hypot(x, z), foot = smooth(400, 640, r);
    if (P.mesa) { const n = vnoise(x * 0.007 + 31, z * 0.007 + 12) + (vnoise(x * 0.045, z * 0.045) - 0.5) * 0.16; return -80 + P.h * (0.18 * foot + 0.5 * smooth(0.5, 0.54, n) * foot + 0.32 * smooth(0.66, 0.69, n) * foot) + vnoise(x * 0.09, z * 0.09) * 9; }
    return -90 + foot * P.h * (0.12 + 1.05 * Math.pow(ridge(x * 0.0042 + 40, z * 0.0042 + 17), 1.35) * (0.45 + 0.9 * vnoise(x * 0.003 + 9, z * 0.003)));
  };
  const N = P.mesa ? 460 : 250, M = P.mesa ? 34 : 24, dr = 445 / M, pos = [], col = [], idx = [], n = new THREE.Vector3(), c = new THREE.Color();
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const r = j ? 410 + (j - 1) * dr : 400, a = ((i % N) / N) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = j ? H(x, z) : -420, e = 5;
    n.set(H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)).normalize(); pos.push(x, y, z);
    const up = (y + 90) / P.h, steep = 1 - smooth(0.45, 0.8, n.y), v = vnoise(x * 0.07, z * 0.07);
    c.copy(base).lerp(rock, clamp(smooth(0.12, 0.4, up + (v - 0.5) * 0.2) + steep * 0.8, 0, 1)); if (P.mesa) c.multiplyScalar(0.8 + 0.25 * Math.sin(y * 0.22 + v * 2)); else c.multiplyScalar(0.8 + v * 0.4);
    if (P.snow) c.lerp(snow, smooth(0.42, 0.8, up * P.snow) * smooth(0.35, 0.7, n.y + v * 0.15) * 0.9);
    if (!P.mesa) { col.push(c.r, c.g, c.b); if (j < M && i < N) { const b = j * (N + 1) + i, u = b + N + 1; idx.push(...((i + j) % 2 ? [b, u, b + 1, b + 1, u, u + 1] : [b, u, u + 1, b, u + 1, b + 1])); } continue; }
    const L = Math.max(0, n.dot(sun)); c.setRGB(c.r * (0.4 + sunC.r * L * 1.25), c.g * (0.44 + sunC.g * L * 1.25), c.b * (0.54 + sunC.b * L * 1.25));
    c.lerp(haze, clamp(0.06 + (r - 400) / 1500 + 0.28 * (1 - smooth(-60, 70, y)), 0, 0.8)); col.push(c.r, c.g, c.b);
    if (j < M && i < N) { const b = j * (N + 1) + i, u = b + N + 1; idx.push(b, u, b + 1, b + 1, u, u + 1); }
  }
  let g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (!P.mesa) { // chiselled peaks: one shade per facet
    g = g.toNonIndexed(); const p = g.attributes.position.array, k = g.attributes.color.array, A = new THREE.Vector3(), B = new THREE.Vector3();
    for (let i = 0; i < p.length; i += 9) {
      A.set(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]); B.set(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]); n.crossVectors(A, B).normalize(); if (n.y < 0) n.negate();
      const L = Math.max(0, n.dot(sun)), y = (p[i + 1] + p[i + 4] + p[i + 7]) / 3, r = Math.hypot(p[i], p[i + 2]), a = [0, 1, 2].map((q) => (k[i + q] + k[i + 3 + q] + k[i + 6 + q]) / 3);
      c.setRGB(a[0] * (0.3 + sunC.r * L * 1.35), a[1] * (0.42 + sunC.g * L * 1.35), a[2] * (0.56 + sunC.b * L * 1.35)).lerp(haze, clamp(0.05 + (r - 400) / 1700 + 0.28 * (1 - smooth(-60, 70, y)), 0, 0.8));
      for (let q = 0; q < 3; q++) k.set([c.r, c.g, c.b], i + q * 3);
    }
  }
  g.userData.own = true;
  const cut = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
  cut.renderOrder = -9; cut.frustumCulled = false; cut.onAfterRender = (r) => r.clearDepth(); return cut; // sorts itself, then steps behind everything else
}

function plank(w, h, l, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat); m.castShadow = m.receiveShadow = true; return m; }

function buildRamp(track, r, group, mats) {
  const N = 13;
  for (let i = 0; i < N; i++) {
    const al = ((i + 0.5) / N) * r.len, x = r.x + al * r.s, d = r.dd + al * r.c;
    const e = track.rampH(r, al, 0), y = track.terrain(x, d) + e;
    const e2 = track.rampH(r, Math.min(al + 0.2, r.len), 0), y2 = track.terrain(x + 0.2 * r.s, d + 0.2 * r.c) + e2;
    const p = plank(r.hw * 2 + ((i * 7) % 3) * 0.08, 0.07, (r.len / N) * 0.93, i === N - 1 ? mats.lip : mats.wood[i % 3]);
    p.position.set(x, y - 0.035, -d); p.rotation.set(Math.atan2(y2 - y, 0.2), -r.th, 0, 'YXZ'); group.add(p);
    if (e > 0.15 && i % 2 === 0) for (const s of [-1, 1]) {
      const post = plank(0.12, e + 0.5, 0.12, mats.dark);
      post.position.set(x + s * (r.hw - 0.12) * r.c, y - e / 2 - 0.3, -(d - s * (r.hw - 0.12) * r.s)); post.rotation.y = -r.th; group.add(post);
    }
  }
}

function banner(text, col, ink) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const g = c.getContext('2d'), R = rng(text.length);
  g.fillStyle = col; g.fillRect(0, 0, 1024, 160);
  for (let i = 0; i < 12; i++) { g.strokeStyle = `rgba(${R() < 0.5 ? '255,240,210' : '60,20,20'},.09)`; g.lineWidth = 8 + R() * 18; const y = R() * 160, x = R() * 1024; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 180, y + R() * 14 - 7); g.stroke(); }
  g.fillStyle = ink; g.font = '800 118px "Saira Extra Condensed"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function arch(track, d, text, col, group, mats) {
  if (track.cfg.theme.gate) { // timber gate with a hanging painted sign
    const a = track.place({}, d, 0), g = lib.gate.clone(), red = text === 'FINISH';
    const face = new THREE.MeshStandardMaterial({ map: banner(text, red ? '#a5301a' : '#0e4a52', '#ffcf3f'), roughness: 0.8 });
    const b = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.94), face); b.geometry.userData.own = true; const back = new THREE.Mesh(new THREE.BoxGeometry(6.3, 1.2, 0.14), mats.dark);
    back.position.y = 4.72; back.castShadow = true; b.position.set(0, 4.72, 0.08); g.add(back, b);
    if (track.single) g.scale.setScalar(0.64); // a gate for one bike
    g.position.set(a.x, track.terrain(a.x, d), -d); g.rotation.y = -a.th; group.add(g); return;
  }
  const a = track.place({}, d, 0), g = new THREE.Group();
  for (const s of [-1, 1]) { const x = a.x + s * 4.6 * a.c, dd = a.dd - s * 4.6 * a.s, p = plank(0.3, 7, 0.3, mats.dark); p.position.set(s * 4.6, track.terrain(x, dd) - track.terrain(a.x, d) + 2.2, 0); g.add(p); }
  const b = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.45, 0.16), [mats.dark, mats.dark, mats.dark, mats.dark, null, null].map((m) => m || new THREE.MeshStandardMaterial({ map: banner(text, col, '#fff3d6') })));
  b.position.y = 4.7; b.castShadow = true; g.add(b);
  g.position.set(a.x, track.terrain(a.x, d), -d); g.rotation.y = -a.th; group.add(g);
}

function stripeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d');
  g.fillStyle = '#f3f0ea'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#c5161c'; g.beginPath(); g.moveTo(16, 0); g.lineTo(80, 0); g.lineTo(64, 32); g.lineTo(0, 32); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// vertical ribbon through points: course tape and safety mesh
function ribbon(pts, height, wave) {
  const pos = [], uv = [], idx = []; let L = 0;
  pts.forEach((p, i) => {
    if (i) L += p.distanceTo(pts[i - 1]);
    pos.push(p.x, p.y, p.z, p.x + Math.sin(i * 1.7) * wave, p.y + height, p.z + Math.cos(i * 2.3) * wave); uv.push(L / 0.42, 0, L / 0.42, 1);
    if (i) { const b = i * 2; idx.push(b - 2, b, b - 1, b, b + 1, b - 1); }
  });
  const g = new THREE.BufferGeometry(); g.userData.own = true; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function buildWorld(track, renderer) {
  const th = track.cfg.theme, group = new THREE.Group(), R = rng(track.cfg.seed + 5);
  const std = (c, roughness = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness });
  const mats = { wood: [surf('wood', { color: 0xd8c8b4 }), surf('wood', { color: 0xb9a794 }), surf('wood', { color: 0xf0e2cc })], lip: std(0xd6430f), dark: surf('wood', { color: 0xa58a6c }) };
  const dirtMat = surf('dirt', { color: new THREE.Color(th.dirt).multiplyScalar(1.05), side: THREE.DoubleSide });
  buildGround(track, group, th);
  const { root: skyRoot, dome } = sky(group, th);

  // ambient light and reflections come from the same sky
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(dome.geometry, dome.material));
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(envScene, 0.02, 1, 1000); pm.dispose();

  const sc = new Scatter(group, th.leaf), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const mk = (x, y, d, sx, sy, sz, rx, ry, rz) => new THREE.Matrix4().compose(V.set(x, y, -d), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));
  const shade = (lo, hi, warm = 0.08) => { const k = lerp(lo, hi, R()), w = (R() - 0.5) * warm; return new THREE.Color(k * (1 + w), k, k * (1 - w)); };
  const stone = (a, b) => { const c = shade(a, b), s = th.stone; if (s) c.setRGB(c.r * s[0], c.g * s[1], c.b * s[2]); return c; };
  const at = (d, lat) => { const p = track.place({}, d, lat); return [p.x, p.dd, track.terrain(p.x, p.dd), p]; };

  // on a cliff nothing grows out of the rock faces, and nothing but the biggest rocks stands on the trail itself
  const craggy = track.cfg.shape === 'cliff' || !!track.cfg.line, off = track.half - 3.2, bare = (x, dd, l) => (track.inWarp(dd, 2) && Math.abs(track.lat(x, dd)) < 5.4 + l) || track.single && (Math.abs(track.lat(x, dd)) < track.half + l || (craggy && Math.abs(track.terrain(x + 0.6, dd) - track.terrain(x - 0.6, dd)) > 1.3));
  const mossy = (c) => { if (th.moss) { const k = R() * 0.7; c.setRGB(c.r * lerp(1, 0.62, k), c.g * lerp(1, 1.3, k), c.b * lerp(1, 0.42, k)); } return c; };
  const pads = [], wallMat = {}, RK = th.trees || th.chunky ? 'chunk' : 'rock', rails = new Scatter(group);
  for (const o of track.items) {
    const y = track.terrain(o.x, o.dd);
    if (o.type === 'tree') {
      const lean = o.kind === 'treefern' ? 0.1 : 0.05;
      if (o.prop) { sc.add(o.kind + o.v, o.d, mk(o.x, y, o.dd, 1, 1, 1, 0, o.rot, 0), null, 380); continue; }
      if (craggy && bare(o.x, o.dd, 0)) { o.gone = true; continue; }
      if (o.kind === 'crag') { sc.add((track.cfg.shape === 'canyon' || track.cfg.shape === 'ridge' ? 'butte' : 'crag') + o.v, o.d, mk(o.x, y - o.scale * 0.3, o.dd, o.scale, o.scale * lerp(0.8, 1.5, R()), o.scale, 0, o.rot, 0), stone(0.9, 1.2), 420); continue; }
      sc.add(o.kind + o.v, o.d, mk(o.x, y, o.dd, o.scale, o.scale * lerp(0.9, 1.15, R()), o.scale, (R() - 0.5) * lean * 2, o.rot, (R() - 0.5) * lean * 2), mossy(shade(0.7, 1.2, 0.22)), th.trees ? 340 : Math.abs(o.lat) < 22 ? 230 : 170);
      if (!track.single && o.kind === 'gum' && Math.abs(o.lat) < 6.6 && Math.abs(track.curvature(o.d)) > 0.012) pads.push([o, y]);
    } else if (o.type === 'rock' && o.big) sc.add(RK + o.v, o.d, mk(o.x, y + o.r * 0.25, o.dd, o.r, o.r * lerp(0.9, 1.35, R()), o.r, 0, o.rot, 0), mossy(stone(0.8, 1.15)), 260);
    else if (o.type === 'rock') sc.add(RK + o.v, o.d, mk(o.x, y + o.r * 0.12, o.dd, o.r, o.r, o.r, 0, o.rot, 0), stone(0.95, 1.3), 160);
    else if (o.type === 'log') {
      const yl = track.terrain(o.x - 3 * o.c, o.dd + 3 * o.s), yr = track.terrain(o.x + 3 * o.c, o.dd - 3 * o.s);
      sc.add('log', o.d, mk(o.x, y, o.dd, 1, 1, 1, 0, -o.th, Math.atan2(yr - yl, 6)), new THREE.Color(1.25, 1.2, 1.15));
    } else if (o.type === 'ramp') { if (th.soil && !o.deck) dirtJump(track, o, group, dirtMat); else buildRamp(track, o, group, mats); }
  }
  track.items = track.items.filter((o) => !o.gone); for (const [k, b] of track.buckets) track.buckets.set(k, b.filter((o) => !o.gone));
  const root = (d, l, s, ry) => { const [x, dd, y, p] = at(d, l), e = 0.9 * s, [, , ya] = at(d, l - e), [, , yb] = at(d, l + e), z = (track.terrain(p.x, dd + 0.4) - track.terrain(p.x, dd - 0.4)) / 0.8; sc.add('root' + ((R() * 4) | 0), d, mk(x, y, dd, s, s * lerp(0.8, 1.25, R()), s, Math.atan(z), -p.th + ry, Math.atan2(yb - ya, 2 * e)), mossy(shade(0.75, 1.2, 0.2)), 90); };
  for (const g of track.gardens) if (g.roots) for (let d = g.d0; d < g.d1; d += lerp(0.35, 0.85, R())) root(d, (R() - 0.5) * 1.1, lerp(0.85, 1.35, R()), (R() - 0.5) * 1.1);
  if (th.roots) for (let d = 22; d < track.L - 8; d += lerp(0.5, 1.5, R()) / th.roots) if (!track.inWarp(d, 2) && !track.ramps.some((r) => d > r.d - 1 && d < r.d + r.len + 1)) root(d, (R() - 0.5) * 3.4, lerp(0.7, 1.3, R()), (R() - 0.5) * 2);
  for (const g of track.gardens) if (!g.roots) for (let i = 0; i < 130; i++) { // embedded stones
    const d = lerp(g.d0, g.d1, R()), [x, dd, y] = at(d, (R() - 0.5) * 7 * (track.single ? 0.45 : 1)), s = lerp(0.08, track.single ? 0.2 : 0.3, R() * R());
    sc.add(RK + ((R() * 3) | 0), d, mk(x, y - s * 0.3, dd, s * 1.3, s * 0.8, s, 0, R() * 6, 0), stone(0.8, 1.2), 90);
  }
  for (const o of track.airs) { // timber take-offs on scaffolding, and the road under the road gap
    if (o.board) { const { d0, d1, hw } = o.board, tilt = Math.atan(o.kick), n = Math.round((d1 - d0) / 0.3), p = (d, l) => track.place({}, d, l), yaw = -track.yaw(o.lip);
      for (let i = 0; i <= n; i++) { const d = lerp(d0, d1, i / n), q = p(d, 0), b = plank(hw * 2 + ((i * 7) % 3) * 0.09, 0.07, 0.26, i === n ? mats.lip : mats.wood[i % 3]); b.position.set(q.x, deckY(track, o, d) - 0.035, -q.dd); b.rotation.set(Math.atan((deckY(track, o, d + 0.1) - deckY(track, o, d - 0.1)) / 0.2), yaw, 0, 'YXZ'); group.add(b); }
      for (const l of [-hw + 0.1, hw - 0.1]) { const q = p((o.lip - 1 + d1) / 2, l), b = plank(0.12, 0.2, (d1 - o.lip + 1) / Math.cos(tilt), mats.dark); b.position.set(q.x, deckY(track, o, (o.lip - 1 + d1) / 2) - 0.17, -q.dd); b.rotation.set(tilt, yaw, 0, 'YXZ'); group.add(b);
        for (const d of [o.lip + 1.1, d1 - 0.25]) { const f = p(d, l), y = deckY(track, o, d) - 0.1, foot = Math.max(track.terrain(f.x, f.dd) - 0.5, y - 26), post = plank(0.14, y - foot, 0.14, mats.dark); post.position.set(f.x, (y + foot) / 2, -f.dd); group.add(post); } }
      for (let y = 1.4; y < Math.min(24, o.kind === 'gap' ? o.deep : o.h); y += 1.9) { const f = p(d1 - 0.25, 0), b = plank(hw * 2 + 0.3, 0.11, 0.11, mats.dark); b.position.set(f.x, deckY(track, o, d1) - y, -f.dd); b.rotation.y = yaw; group.add(b); } }
    if (o.road) { const mid = (o.lip + o.land) / 2, pts = [], idx = [], uv = [], hw = 2.6; let k = 0; for (let l = -90; l <= 90; l += 2) { for (const e of [-hw, hw]) { const x = track.cx(mid) + l, y = track.terrain(x, mid) + 0.09; pts.push(x, y, -(mid + e)); uv.push(l / 6, (e + hw) / 6); } if (k++) { const b = k * 2 - 2; idx.push(b - 2, b, b - 1, b, b + 1, b - 1); } }
      const g = new THREE.BufferGeometry(); g.userData.own = true; g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, surf('dirt', { color: 0x8a8d92, side: THREE.DoubleSide })); m.receiveShadow = true; group.add(m); }
  }
  for (const w of track.warps || []) { // the gully: dirt walls, then trees and palms along the lips, tipped in over the trail
    const off2 = (d, l) => track.cx(d) + l / Math.cos(track.yaw(d)); // square off the line, however hard it is turning
    buildGully(track, w, group, surf('dirt', { color: new THREE.Color(th.dirt).multiplyScalar(1.05), vertexColors: true, side: THREE.DoubleSide }), surf('grass', { color: new THREE.Color(th.litter), side: THREE.DoubleSide }));
    for (let d = w.d0 + 3; d < w.d1 - 3; d += lerp(0.45, 0.85, R())) for (const sd of [-1, 1]) { const s = lerp(0.6, 1.25, R()); sc.add('fern', d, mk(off2(d, sd * lerp(3.0, 3.6, R())), track.cy(d) + lerp(2.7, 3.0, R()), d, s, s, s, 0, R() * 6.3, sd * lerp(0.2, 0.9, R())), shade(0.7, 1.3, 0.2), 90); } // ragged growth along both lips
    for (let d = w.d0 + 4, n = 0; d < w.d1 - 3; d += lerp(1.6, 2.6, R()), n++) for (const sd of [-1, 1]) {
      const palm = n % 3 === 0, x = off2(d, sd * lerp(3.5, 4.3, R())), y = track.cy(d) + 2.7, s = palm ? lerp(0.7, 0.95, R()) : lerp(0.75, 1.1, R());
      sc.add(palm ? 'palm' + (n % 2) : n % 3 === 1 ? 'treefern' + (R() * 2 | 0) : 'gum' + (R() * 3 | 0), d, mk(x, y, d, s, s, s, (R() - 0.5) * 0.15, sd < 0 ? (R() - 0.5) * 0.5 : Math.PI + (R() - 0.5) * 0.5, sd * lerp(0.18, 0.4, R())), shade(0.75, 1.15, 0.2), 230);
      const fx = off2(d, sd * 3.1); sc.add('fern', d, mk(fx, track.cy(d) + 2.75, d, 1.3, 1.3, 1.3, 0, R() * 6.3, sd * 0.7), shade(0.8, 1.2, 0.2), 90);
      const [ra, rh] = [[2.55, 0.55], [2.84, 1.15], [3.02, 1.75]][(R() * 3) | 0]; sc.add(RK + ((R() * 3) | 0), d, mk(off2(d, sd * ra), track.cy(d) + rh, d, 0.22, 0.2, 0.22, R(), R() * 6.3, R()), stone(0.7, 1.1), 90);
    }
  }
  const L = track.L, side = () => (R() < 0.5 ? -1 : 1);
  const spread = (n, name, a0, a1, pow, s0, s1, tint, far, sink = 0) => { for (let i = 0; i < n; i++) { const d = -25 + R() * (L + 90), a = lerp(a0, a1, Math.pow(R(), pow)), [x, dd, y] = at(d, side() * Math.max(0, a + off)), s = lerp(s0, s1, R()); if (s1 > 0.6 && track.skulls.some((k) => d > k[0] - 30 && d < k[0] + 6 && a > 2.5)) continue; if (name === 'shrub' && track.items.some((o) => o.kind === 'palm' && Math.abs(o.dd - dd) < 7 && Math.abs(o.x - x) < 6)) continue; if (s1 > 0.1 && bare(x, dd, s1 > 1.8 ? s * 0.9 + 0.2 : 0.25)) continue; sc.add(typeof name === 'string' ? name : name(), d, mk(x, y - sink * s, dd, s, s, s, (R() - 0.5) * 0.2, R() * 6.3, (R() - 0.5) * 0.2), tint(), far); } };
  const clump = (d, l) => vnoise(d * 0.06, l * 0.12 + 7);
  for (let i = 0; i < L * 2.6 * th.ferns; i++) { // ferns grow in drifts
    const d = -25 + R() * (L + 90), l = side() * lerp(4.1 + off, 18, Math.pow(R(), 1.4)); if (clump(d, l) < 0.47) continue;
    const [x, dd, y] = at(d, l), s = lerp(0.8, 1.7, R()); if (bare(x, dd, 0.35)) continue; sc.add('fern', d, mk(x, y, dd, s, s, s, 0, R() * 6.3, 0), shade(0.65, 1.25, 0.2), 85);
  }
  spread(L * 1.5 * (th.shrubs ?? 1), 'shrub', 5.2, 26, 1.1, 0.7, 2.2, () => shade(0.5, 1.05, 0.25), 110);
  spread(L * 0.75 * (th.woody ?? 1), 'sticks', 2.9, 14, 1.6, 0.6, 1.4, () => shade(0.7, 1.3), 75);
  spread(L * 0.07 * (th.woody ?? 1), 'fallen', 7.6, 22, 1, 0.7, 1.2, () => shade(0.7, 1.1), 130);
  spread(L * 0.2, () => RK + ((R() * 3) | 0), 4.6, 16, 1.3, 0.12, 0.75, () => stone(0.75, 1.15), 110, 0.15);
  if (th.stones) spread(L * 0.12 * th.stones, () => RK + ((R() * 3) | 0), 6, 45, 1.2, 0.4, 2.2, () => stone(0.8, 1.2), 200, 0.3);
  const T = th.tuftTint, blade = () => { const c = shade(0.75, 1.3, 0.2); return c.setRGB(c.r * T[0], c.g * T[1], c.b * T[2]); };
  if (th.tufts) spread(L * th.tufts, 'tuft', 3.4, 17, 1.5, 0.45, 1.15, blade, 62);
  if (th.toads) spread(L * th.toads, 'toad', 3.9, 12, 1.4, 0.7, 1.6, () => shade(0.9, 1.15), 70);
  if (th.blooms) spread(L * th.blooms, 'bloom', 4, 14, 1.3, 0.5, 0.95, () => shade(0.9, 1.2), 62);
  spread(L * 1.1, () => 'rock' + ((R() * 3) | 0), 1.9, 5.5, 1, 0.025, 0.09, () => stone(0.9, 1.4), 40);
  sc.build(['fern', 'sticks', 'shrub', 'tuft', 'bloom']);

  // painted-depth forest behind the real trees, so there is never bare hillside
  if (!th.trees) for (const [lat, h, k] of [[42, 22, 0.95], [66, 32, 1.05]]) for (const sd of [-1, 1]) for (let d0 = -60; d0 < L + 150; d0 += 100) {
    const pts = []; for (let d = d0; d <= d0 + 100; d += 5) { const x = track.cx(d) + sd * (lat + Math.sin(d * 0.07 + lat) * 4); pts.push(new THREE.Vector3(x, track.terrain(x, d) - 1.2, -d)); }
    const g = ribbon(pts, h, 0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.42 / (h * 2) + lat);
    wallMat[k] ||= new THREE.MeshBasicMaterial({ map: tex.wall, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(k, k, k).multiply(new THREE.Color(th.hemiSky)).multiply(new THREE.Color(...(th.wallTint || [1, 1, 1]))) });
    group.add(new THREE.Mesh(g, wallMat[k]));
  }

  // striped tape between stakes, black safety mesh on the outside of tight bends
  const tapeMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), side: THREE.DoubleSide, roughness: 0.45 });
  const meshMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, side: THREE.DoubleSide, roughness: 0.75 });
  const run = (sd, d0, d1, hard) => {
    const pts = []; for (let d = d0; d <= d1; d += 1.2) { const q = ((d - d0) % 4.8) / 4.8, [x, dd, y] = at(d, sd * (hard ? 4.75 : 4.4)); pts.push(new THREE.Vector3(x, y + (hard ? 0.02 : 0.92 - Math.sin(q * Math.PI) * 0.13), -dd)); }
    if (pts.length < 3) return;
    if (th.fence && !hard && R() < th.fence) { // hewn rail fence instead of tape
      const name = 'fence' + (R() < 0.6 ? 0 : 1);
      for (let d = d0 + 1.25; d < d1; d += 2.5) { const [x, dd, y, p] = at(d, sd * 4.7), a = at(d - 1.2, sd * 4.7), b = at(d + 1.2, sd * 4.7); rails.add(name, d, mk(x, y, dd, 1, 1, 1, 0, Math.PI / 2 - p.th, Math.atan2(b[2] - a[2], 2.4)), shade(0.85, 1.15), 150); }
      return;
    }
    const m = new THREE.Mesh(ribbon(pts, hard ? 1.0 : 0.075, hard ? 0.05 : 0.004), hard ? meshMat : tapeMat); m.castShadow = hard; m.receiveShadow = true; group.add(m);
    for (let d = d0; d <= d1; d += 4.8) { const [x, dd, y] = at(d, sd * (hard ? 4.8 : 4.42)), p = plank(0.045, 1.35, 0.045, mats.dark); p.position.set(x, y + 0.42, -dd); p.rotation.y = R(); group.add(p); }
  };
  if (!track.single) for (const sd of [-1, 1]) {
    let from = null, hard = false;
    for (let d = 26; d < L - 12; d += 1.2) {
      const k = -track.curvature(d) * sd, want = k > 0.0165 || vnoise(d * 0.02, sd * 5 + 30) > 0.66;
      if (want && from === null) { from = d; hard = k > 0.0165 && vnoise(d * 0.05, 80) > 0.45; } else if (from !== null && (!want || d - from > 46)) { run(sd, from, d, hard); from = null; }
    }
  }
  rails.build([]);
  const padMat = std(0xe0a010, 0.55), padGeo = new THREE.CylinderGeometry(0.4, 0.42, 1.25, 14);
  for (const [o, y] of pads) { const m = new THREE.Mesh(padGeo, padMat); m.position.set(o.x, y + 0.75, -o.dd); m.scale.setScalar(o.scale); m.castShadow = m.receiveShadow = true; group.add(m); }

  // merge the loose planks and posts so they cost a handful of draw calls
  const loose = new Map();
  for (const m of [...group.children]) if (m.isMesh && m.geometry.type === 'BoxGeometry') {
    const k = m.material.uuid + Math.floor(-m.position.z / 160);
    if (!loose.has(k)) loose.set(k, { mat: m.material, g: [] });
    m.updateMatrix(); loose.get(k).g.push(m.geometry.applyMatrix4(m.matrix)); group.remove(m);
  }
  for (const { mat, g } of loose.values()) { const m = new THREE.Mesh(mergeGeometries(g), mat); m.geometry.userData.own = true; m.castShadow = m.receiveShadow = true; group.add(m); g.forEach((x) => x.dispose()); }

  for (const [d, lat, size] of track.skulls) { // they look up the trail from the foot of the cliff
    const [x, dd] = at(d, lat), p = at(d - 24, 0), m = lib.skull0.clone();
    m.position.set(x, track.terrain(track.cx(dd), dd) - size * 0.12, -dd); m.rotation.y = Math.atan2(x - p[0], p[1] - dd); m.scale.setScalar(size); m.traverse((q) => { q.castShadow = q.receiveShadow = true; }); group.add(m);
  }
  const dry = (d) => { for (let k = 0; k < 90; k++) for (const q of [d - k, d + k]) if (!track.inWarp(q, 6) && !track.airs.some((o) => q > o.lip - 9 && q < o.end + 2)) return q; return d; }; // no gate in the middle of a jump
  const lake = th.lake && lakeAndVolcano(track, group, th);
  arch(track, track.single ? 18.5 : 9, 'SHRED MASTERS', '#1d1f22', group, mats);
  arch(track, L, 'FINISH', '#a5201c', group, mats);
  for (const f of [1 / 3, 2 / 3]) arch(track, dry(L * f), 'SPLIT ' + (f < 0.5 ? 1 : 2), '#1d1f22', group, mats);

  // marshals and spectators, many in hi-vis
  // Rendered people on flat cards that turn to the camera: 8 people across, 3 poses down (blender/crowd).
  const fans = [], spots = []; for (let i = 0; i < 9; i++) { spots.push([4 + i * 2.6, i % 2 ? 1 : -1]); spots.push([L - 14 + i * 2.8, i % 2 ? 1 : -1]); }
  for (const r of track.ramps) spots.push([r.d + 7, 1], [r.d + 9, 1], [r.d + 8, -1]);
  for (const o of track.airs) spots.push([o.lip - 5, 1], [o.lip - 7, -1], [o.end - 3, 1], [o.end, -1], [o.end + 2, 1]);
  const cards = [], tints = [0xffffff, 0xf1ece2, 0xe3eaf2].map((color) => new THREE.MeshLambertMaterial({ map: tex.people, color, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide }));
  for (let who = 0; who < 8; who++) for (const flip of [0, 1]) for (let pose = 0; pose < 3; pose++) {
    const g = new THREE.PlaneGeometry(1.25, 2.5).translate(0, 1.22, 0), uv = g.attributes.uv, n = g.attributes.normal; g.userData.own = true;
    for (let i = 0; i < 4; i++) { const u = flip ? 1 - uv.getX(i) : uv.getX(i); uv.setXY(i, (who + 0.004 + u * 0.992) / 8, 1 - (pose + 0.997 - uv.getY(i) * 0.994) / 3); n.setXYZ(i, (u - 0.5) * (flip ? -0.7 : 0.7), 0.62, 0.7); }
    cards.push(g);
  }
  let prev = -1;
  for (const [d, s] of spots) {
    if (track.inWarp(d, 6)) continue;
    const [x, dd, y] = at(d + R(), (track.cfg.shape === 'cliff' && d < L - 30 ? -1 : s) * (lerp(5.1, 6.6, R()) + off * 0.9)); let who = (R() * 8) | 0; if (who === prev) who = (who + 3) % 8; prev = who;
    if (track.cfg.line && Math.abs(y - track.cy(dd)) > 2.2) continue; // nobody stands on a cliff face
    const f = new THREE.Mesh(cards[who * 6], tints[(R() * 3) | 0]); f.castShadow = true; f.receiveShadow = false; f.position.set(x, y, -dd); f.scale.setScalar(lerp(0.94, 1.05, R()));
    f.userData = { y, p: R() * 6, d, cards: cards.slice(who * 6 + (R() < 0.5 ? 0 : 3)), beat: lerp(2.1, 3.4, R()) }; group.add(f); fans.push(f);
  }
  // gold: spinning coins near the rider; taken ones hop up and shrink away
  const gold = prims(lib.coin).map((p) => { const im = new THREE.InstancedMesh(p.geometry, p.material, track.coins.length); im.frustumCulled = false; im.castShadow = false; group.add(im); return im; });
  const zero = new THREE.Matrix4().makeScale(0, 0, 0); track.coins.forEach((_, i) => gold.forEach((g) => g.setMatrixAt(i, zero)));
  let shown = [];
  const coins = (d, t, taken) => {
    for (const i of shown) for (const g of gold) g.setMatrixAt(i, zero);
    shown = [];
    track.coins.forEach((c, i) => {
      if (c.d < d - 6 || c.d > d + 110) return; const k = taken[i] ? (t - taken[i]) / 0.32 : 0; if (k >= 1 || k < 0) return;
      const m = mk(c.x, c.y + k * 0.9 + Math.sin(t * 2.6 + c.d) * 0.05, c.dd, 1 - k, 1 - k, 1 - k, 0, t * 3.2 + c.d * 0.35 + k * 9, 0); for (const g of gold) g.setMatrixAt(i, m); shown.push(i);
    });
    for (const g of gold) g.instanceMatrix.needsUpdate = true;
  };
  const sun = new THREE.DirectionalLight(th.sun, th.sunI); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 190 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2.5;
  const hemi = new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemiI);
  group.add(sun, sun.target, hemi);
  const dir = new THREE.Vector3(...th.sunDir).normalize();
  return {
    group, fans, sun, coins, env: env.texture,
    follow(p, time) {
      wind.value = time; lake?.tick(time, p); skyRoot.position.copy(p); sc.cull(-p.z); rails.cull(-p.z);
      const q = 2; sun.target.position.set(Math.round(p.x / q) * q, Math.round(p.y / q) * q, Math.round((p.z - 20) / q) * q);
      sun.position.copy(sun.target.position).addScaledVector(dir, 95);
      for (const f of fans) {
        const u = f.userData, near = this.showFans !== false && Math.abs(-p.z - u.d) < 90; f.visible = near; if (!near) continue;
        const t = time * u.beat + u.p, wild = Math.abs(-p.z - u.d) < 26, k = Math.floor(t); // they clap as you come, and go wild as you pass
        f.geometry = u.cards[wild ? 1 + (k & 1) : k % 5 === 4 ? 1 : 0]; f.position.y = u.y + Math.abs(Math.sin(t * Math.PI)) * (wild ? 0.10 : 0.015); f.rotation.y = Math.atan2(p.x - f.position.x, p.z - f.position.z);
      }
    },
    dispose() { group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && (o.geometry.userData.own || o.geometry.type !== 'BufferGeometry')) o.geometry.dispose(); }); sun.shadow.map?.dispose(); env.dispose(); },
  };
}
