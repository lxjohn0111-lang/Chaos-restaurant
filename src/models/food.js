// Detailed procedural food + handheld item models.
// buildVisual(type, item) -> { root, update(item) }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lathe, blobDisc, ruffleDisc, wavyStrip, tubeAlong, squiggle, rbox, cyl, sphere, torus, cone, cachedGeo, mesh, capsule } from '../gfx/geom.js';
import { mat, M, makePattyMaterial, makeCheeseMaterial } from '../gfx/materials.js';
import * as TX from '../gfx/textures.js';
import { seeded, lerp, clamp, noise2 } from '../core/util.js';

const C = (hex) => new THREE.Color(hex);

function colorize(geo, fn) {
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    fn(p.getX(i), p.getY(i), p.getZ(i), c);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// ---------------- Shared food materials (lazy) ----------------
let FM = null;
function fm() {
  if (FM) return FM;
  const crumbMap = TX.crumbTex().clone(); crumbMap.repeat.set(4, 4); crumbMap.needsUpdate = true;
  const breadMap = TX.breadSliceTex().clone(); breadMap.repeat.set(5, 5); breadMap.needsUpdate = true;
  const cheeseAlpha = (() => {
    const c = TX.makeCanvas(256, 256), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256);
    x.fillStyle = '#000';
    const r = seeded(5);
    for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(30 + r() * 196, 30 + r() * 196, 9 + r() * 12, 8 + r() * 10, r() * 3, 0, 7); x.fill(); }
    const t = new THREE.CanvasTexture(c); return t;
  })();
  FM = {
    bun: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, sheen: 0.7, sheenColor: C('#ffd9a0'), sheenRoughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    crumb: new THREE.MeshStandardMaterial({ color: '#f3dfae', map: crumbMap, roughness: 0.9 }),
    seed: mat('#f6e7c1', { rough: 0.4 }),
    breadCrumb: new THREE.MeshStandardMaterial({ color: '#ffffff', map: breadMap, roughness: 0.92 }),
    crust: new THREE.MeshPhysicalMaterial({ color: '#b8722f', roughness: 0.6, sheen: 0.5, sheenColor: C('#ffcf8a') }),
    cheeseAlpha,
    lettuce: new THREE.MeshPhysicalMaterial({ map: TX.lettuceTex(), side: THREE.DoubleSide, roughness: 0.45, sheen: 0.4, sheenColor: C('#eaffc0'), clearcoat: 0.3 }),
    lettuceCore: mat('#d9f2a0', { rough: 0.5 }),
    tomato: new THREE.MeshPhysicalMaterial({ color: '#d8231c', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }),
    tomatoSlice: new THREE.MeshPhysicalMaterial({ map: TX.tomatoSliceTex(), roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
    calyx: mat('#3f8f2a', { rough: 0.6, side: THREE.DoubleSide }),
    stem: mat('#5b7a2a', { rough: 0.7 }),
    onionSkin: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, sheen: 0.6, sheenColor: C('#ffe0c0') }),
    onionRing: new THREE.MeshPhysicalMaterial({ color: '#f1e3f2', roughness: 0.3, clearcoat: 0.6, transmission: 0, sheen: 0.4, sheenColor: C('#c9a0d8') }),
    onionRingOuter: new THREE.MeshPhysicalMaterial({ color: '#b56bb8', roughness: 0.3, clearcoat: 0.6 }),
    root: mat('#e8d8b0', { rough: 0.9 }),
    ham: new THREE.MeshPhysicalMaterial({ map: TX.hamTex(), roughness: 0.4, clearcoat: 0.5, side: THREE.DoubleSide }),
    eggShell: new THREE.MeshPhysicalMaterial({ map: TX.eggshellTex(), roughness: 0.55, sheen: 0.3 }),
    eggInside: mat('#fff8ea', { rough: 0.5, side: THREE.DoubleSide }),
    carton: new THREE.MeshStandardMaterial({ map: TX.cartonTex(), roughness: 0.7, side: THREE.DoubleSide }),
    cartonIn: mat('#f0e8d8', { rough: 0.8, side: THREE.DoubleSide }),
    cupPaper: null,
    cupInner: mat('#f2eee6', { rough: 0.7, side: THREE.DoubleSide }),
    lid: new THREE.MeshPhysicalMaterial({ color: '#f4f6f8', roughness: 0.25, transparent: true, opacity: 0.92, clearcoat: 0.6 }),
    straw: null,
    ice: new THREE.MeshPhysicalMaterial({ color: '#eaf8ff', roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1, depthWrite: false }),
    drop: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0, transparent: true, opacity: 0.45, clearcoat: 1, depthWrite: false }),
    mug: new THREE.MeshPhysicalMaterial({ color: '#d93b30', roughness: 0.18, clearcoat: 1 }),
    mugIn: mat('#fff7ee', { physical: true, rough: 0.2, clearcoat: 0.8 }),
    coffee: new THREE.MeshPhysicalMaterial({ map: TX.coffeeTopTex(), roughness: 0.15, clearcoat: 1 }),
    whip: new THREE.MeshPhysicalMaterial({ color: '#fffaf2', roughness: 0.6, sheen: 0.8, sheenColor: C('#ffffff') }),
    cherry: new THREE.MeshPhysicalMaterial({ color: '#c3001e', roughness: 0.1, clearcoat: 1 }),
    glassCup: new THREE.MeshPhysicalMaterial({ color: '#eaf6ff', roughness: 0.03, transparent: true, opacity: 0.28, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }),
    ketchup: new THREE.MeshPhysicalMaterial({ color: '#c8100f', roughness: 0.15, clearcoat: 1 }),
    mustard: new THREE.MeshPhysicalMaterial({ color: '#f2c300', roughness: 0.2, clearcoat: 1 }),
    fries: new THREE.MeshPhysicalMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.55, sheen: 0.4, sheenColor: C('#fff2b0') }),
    cardboard: mat('#c79a62', { rough: 0.85 }),
    tape: mat('#e5c58a', { physical: true, rough: 0.3, clearcoat: 0.6 })
  };
  const sc = TX.makeCanvas(64, 256), sx = sc.getContext('2d');
  for (let i = 0; i < 16; i++) { sx.fillStyle = i % 2 ? '#ff3b3b' : '#ffffff'; sx.save(); sx.translate(0, i * 16); sx.transform(1, 0.25, 0, 1, 0, 0); sx.fillRect(-10, 0, 90, 16); sx.restore(); }
  FM.straw = new THREE.MeshPhysicalMaterial({ map: TX.toTex(sc), roughness: 0.3, clearcoat: 0.6 });
  return FM;
}
export function setCupBrand(name) { const f = fm(); f.cupPaper = new THREE.MeshPhysicalMaterial({ map: TX.paperCupTex(name, '#ff4d3d'), roughness: 0.6, clearcoat: 0.2 }); }

// ---------------- Geometry builders (cached) ----------------
const BUN_R = 0.108;
function bunTopGeo() {
  return cachedGeo('bunTop', () => {
    const R = BUN_R, H = 0.068, yb = 0.012;
    const pts = [[0, 0], [R - 0.01, 0], [R - 0.002, 0.004], [R, yb]];
    for (let i = 1; i <= 14; i++) { const th = Math.PI / 2 - (i / 14) * Math.PI / 2; pts.push([R * Math.sin(th) * (1 + 0.02 * Math.sin(i)), yb + H * Math.cos(th)]); }
    const g = lathe(pts, 40);
    colorize(g, (x, y, z, c) => {
      const t = clamp((y - 0.005) / 0.075);
      const n = noise2(x * 40, z * 40) * 0.04;
      c.set('#f2c47c').lerp(C('#b9621f'), Math.pow(t, 0.7) * 0.95 + n);
      if (y < 0.004) c.set('#efd09a');
    });
    // seeds
    const rnd = seeded(3);
    const seeds = [];
    const base = new THREE.SphereGeometry(1, 6, 4);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < 46; i++) {
      const th = Math.acos(1 - rnd() * 0.72) * 1.05; // bias toward top
      const ph = rnd() * Math.PI * 2;
      const sx = Math.sin(th), cx = Math.cos(th);
      p.set(R * sx * Math.cos(ph), yb + H * cx, R * sx * Math.sin(ph));
      n.set(sx * Math.cos(ph) / R, cx / H, sx * Math.sin(ph) / R).normalize();
      p.addScaledVector(n, 0.0015);
      q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
      const tw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
      q.multiply(tw);
      s.set(0.0062, 0.0022, 0.0036);
      m4.compose(p, q, s);
      seeds.push(base.clone().applyMatrix4(m4));
    }
    const sg = mergeGeometries(seeds);
    return { body: g, seeds: sg };
  });
}
function bunBottomGeo() {
  return cachedGeo('bunBot', () => {
    const R = BUN_R;
    const g = lathe([[0, 0], [R - 0.012, 0], [R - 0.003, 0.006], [R + 0.002, 0.018], [R - 0.002, 0.029], [R - 0.01, 0.034], [0, 0.034]], 40);
    colorize(g, (x, y, z, c) => { c.set(y < 0.004 ? '#c9853e' : '#e9b267').lerp(C('#f4d29a'), clamp((y - 0.02) / 0.015)); });
    return g;
  });
}

function makeBun() {
  const f = fm();
  const root = new THREE.Group();
  const bottom = new THREE.Group(), top = new THREE.Group();
  mesh(bunBottomGeo(), f.bun, 0, 0, 0, { parent: bottom });
  mesh(cachedGeo('bunCut', () => new THREE.CircleGeometry(BUN_R - 0.011, 32).rotateX(-Math.PI / 2)), f.crumb, 0, 0.0345, 0, { parent: bottom, cast: false });
  const tg = bunTopGeo();
  mesh(tg.body, f.bun, 0, 0, 0, { parent: top });
  mesh(tg.seeds, f.seed, 0, 0, 0, { parent: top, cast: false });
  mesh(cachedGeo('bunCutTop', () => new THREE.CircleGeometry(BUN_R - 0.01, 32).rotateX(Math.PI / 2)), f.crumb, 0, -0.0005, 0, { parent: top, cast: false });
  root.add(bottom, top);
  top.position.y = 0.036;
  return { root, bottom, top, bottomH: 0.035, topH: 0.08 };
}

function breadSliceGeo() {
  return cachedGeo('breadSlice', () => {
    const s = new THREE.Shape();
    const w = 0.085, hb = -0.085;
    s.moveTo(-w + 0.01, hb);
    s.lineTo(w - 0.01, hb);
    s.quadraticCurveTo(w, hb, w, hb + 0.01);
    s.lineTo(w - 0.004, 0.035);
    s.bezierCurveTo(w + 0.025, 0.05, w + 0.01, 0.1, w - 0.04, 0.098);
    s.bezierCurveTo(0.02, 0.112, -0.02, 0.112, -w + 0.04, 0.098);
    s.bezierCurveTo(-w - 0.01, 0.1, -w - 0.025, 0.05, -w + 0.004, 0.035);
    s.lineTo(-w, hb + 0.01);
    s.quadraticCurveTo(-w, hb, -w + 0.01, hb);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.005, bevelSegments: 3, curveSegments: 16 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -0.004, -0.01);
    g.computeVertexNormals();
    return g;
  });
}
function makeBread() {
  const f = fm();
  const root = new THREE.Group();
  const bottom = new THREE.Group(), top = new THREE.Group();
  const g = breadSliceGeo();
  mesh(g, [f.breadCrumb, f.crust], 0, 0.004, 0, { parent: bottom });
  mesh(g, [f.breadCrumb, f.crust], 0, 0.004, 0, { parent: top, ry: 0.05 });
  root.add(bottom, top);
  top.position.y = 0.026;
  return { root, bottom, top, bottomH: 0.024, topH: 0.026 };
}

function makeHotdogBun() {
  const f = fm();
  const root = new THREE.Group();
  const bottom = new THREE.Group(), top = new THREE.Group();
  const half = cachedGeo('hdbun', () => {
    const g = new THREE.CapsuleGeometry(0.036, 0.2, 8, 16);
    g.rotateZ(Math.PI / 2);
    g.scale(1, 1.05, 0.85);
    colorize(g, (x, y, z, c) => c.set('#f1c070').lerp(C('#c1702a'), clamp((y + 0.01) / 0.05) * 0.9));
    return g;
  });
  mesh(half, f.bun, 0, 0.032, -0.03, { parent: bottom, rx: -0.25 });
  mesh(half, f.bun, 0, 0.032, 0.03, { parent: bottom, rx: 0.25 });
  mesh(cachedGeo('hdbase', () => colorize(new THREE.CapsuleGeometry(0.03, 0.2, 6, 12).rotateZ(Math.PI / 2).scale(1, 0.5, 1.2), (x, y, z, c) => c.set('#c98a3e'))), f.bun, 0, 0.014, 0, { parent: bottom });
  mesh(cachedGeo('hdin', () => new THREE.PlaneGeometry(0.24, 0.05).rotateX(-Math.PI / 2)), f.crumb, 0, 0.03, 0, { parent: bottom, cast: false });
  root.add(bottom, top);
  return { root, bottom, top, bottomH: 0.022, topH: 0, hotdog: true };
}

function pattyGeo(seed) {
  return cachedGeo('patty' + seed, () => blobDisc({ radius: 0.098, thickness: 0.028, seg: 56, rings: 7, roundness: 0.7, wobble: 0.05, wobbleFreq: 2.2, bump: 0.0035, seed }));
}

function makeCheese(item) {
  const f = fm();
  item.u = item.u || {};
  item.u.melt = item.u.melt || { value: 0 };
  const m = makeCheeseMaterial(item.u, TX.cheeseTex());
  m.alphaMap = f.cheeseAlpha; m.alphaTest = 0.5;
  const g = cachedGeo('cheese', () => new THREE.BoxGeometry(0.19, 0.006, 0.19, 18, 1, 18));
  const root = new THREE.Group();
  mesh(g, m, 0, 0.003, 0, { parent: root, ry: Math.PI / 4 });
  return { root, h: 0.008, update: (it) => { it.u.melt.value = it.melt || 0; } };
}

function makeLettuceLeaf() {
  const f = fm();
  const root = new THREE.Group();
  const a = cachedGeo('leafA', () => ruffleDisc({ radius: 0.128, amp: 0.014, freq: 9, seed: 2, cup: -0.012, rings: 9, seg: 48 }));
  const b = cachedGeo('leafB', () => ruffleDisc({ radius: 0.118, amp: 0.012, freq: 7, seed: 5, cup: -0.01, rings: 9, seg: 48, squashX: 0.9 }));
  mesh(a, f.lettuce, 0, 0.004, 0, { parent: root, ry: 0.4 });
  mesh(b, f.lettuce, 0.01, 0.011, -0.005, { parent: root, ry: 2.1 });
  return { root, h: 0.016 };
}

function makeLettuceHead() {
  const f = fm();
  const root = new THREE.Group();
  mesh(sphere(0.07, 20, 16), f.lettuceCore, 0, 0.07, 0, { parent: root, s: [1, 0.9, 1] });
  const leaf = cachedGeo('headLeaf', () => ruffleDisc({ radius: 0.1, amp: 0.01, freq: 7, seed: 9, cup: 0.07, rings: 8, seg: 36 }));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const lm = mesh(leaf, f.lettuce, Math.cos(a) * 0.035, 0.065, Math.sin(a) * 0.035, { parent: root });
    lm.rotation.set(0, -a, 0);
    lm.rotateZ(-1.15 - (i % 2) * 0.2);
    lm.scale.setScalar(0.9 + (i % 3) * 0.08);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const lm = mesh(leaf, f.lettuce, Math.cos(a) * 0.02, 0.1, Math.sin(a) * 0.02, { parent: root, s: 0.6 });
    lm.rotation.set(0, -a, 0); lm.rotateZ(-0.6);
  }
  return { root, h: 0.15 };
}

function tomatoGeo() {
  return cachedGeo('tomato', () => {
    const g = new THREE.SphereGeometry(0.066, 36, 26);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const az = Math.atan2(v.z, v.x);
      const pol = Math.acos(clamp(v.y / 0.066, -1, 1));
      const lobe = 1 + 0.055 * Math.cos(az * 5) * Math.sin(pol);
      v.x *= lobe; v.z *= lobe; v.y *= 0.8;
      if (v.y > 0) v.y -= Math.exp(-(pol * pol) / 0.08) * 0.012;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    g.translate(0, 0.053, 0);
    return g;
  });
}
function makeTomato() {
  const f = fm();
  const root = new THREE.Group();
  mesh(tomatoGeo(), f.tomato, 0, 0, 0, { parent: root });
  const leaf = cachedGeo('calyx', () => { const g = new THREE.ConeGeometry(0.009, 0.045, 4); g.rotateZ(-Math.PI / 2); g.translate(0.024, 0, 0); g.scale(1, 0.3, 1); return g; });
  for (let i = 0; i < 5; i++) mesh(leaf, f.calyx, 0, 0.1, 0, { parent: root, ry: (i / 5) * Math.PI * 2, rz: -0.25 });
  mesh(cyl(0.004, 0.005, 0.022, 6), f.stem, 0, 0.11, 0, { parent: root, rz: 0.2 });
  return { root, h: 0.11 };
}
function makeTomatoSlices() {
  const f = fm();
  const root = new THREE.Group();
  const g = cachedGeo('tslice', () => new THREE.CylinderGeometry(0.058, 0.058, 0.011, 32));
  mesh(g, [f.tomato, f.tomatoSlice, f.tomatoSlice], -0.032, 0.006, 0, { parent: root, ry: 0.3 });
  mesh(g, [f.tomato, f.tomatoSlice, f.tomatoSlice], 0.034, 0.009, 0.01, { parent: root, ry: 1.7, rz: 0.06 });
  return { root, h: 0.013 };
}

function makeOnion() {
  const f = fm();
  const root = new THREE.Group();
  const g = cachedGeo('onion', () => {
    const pts = [];
    for (let i = 0; i <= 20; i++) { const t = i / 20; const y = t * 0.13; const r = Math.sin(Math.pow(t, 0.8) * Math.PI) * 0.06 * (1 - 0.3 * t) + (t > 0.9 ? 0 : 0); pts.push([Math.max(0.002, r), y]); }
    const lg = lathe(pts, 28);
    colorize(lg, (x, y, z, c) => { const a = Math.atan2(z, x); c.set('#8a3d6b').lerp(C('#c98a5a'), 0.35 + 0.3 * Math.sin(a * 9) * 0.5 + noise2(x * 50, y * 50) * 0.15); });
    return lg;
  });
  mesh(g, f.onionSkin, 0, 0, 0, { parent: root });
  for (let i = 0; i < 7; i++) mesh(cyl(0.0012, 0.0008, 0.02, 3), f.root, Math.cos(i) * 0.006, -0.006, Math.sin(i) * 0.006, { parent: root, rx: Math.cos(i * 2) * 0.6, rz: Math.sin(i * 2) * 0.6, cast: false });
  mesh(cone(0.008, 0.03, 6), mat('#a0704a', { rough: 0.8 }), 0, 0.14, 0, { parent: root, rz: 0.2 });
  return { root, h: 0.14 };
}
function makeOnionRings() {
  const f = fm();
  const root = new THREE.Group();
  const radii = [[0.058, 0.007], [0.044, 0.006], [0.03, 0.005]];
  for (const [i, [r, t]] of radii.entries()) {
    mesh(torus(r, t, 8, 36), i === 0 ? f.onionRingOuter : f.onionRing, (i - 1) * 0.004, 0.006, 0, { parent: root, rx: Math.PI / 2, s: [1, 1, 0.55] });
  }
  mesh(torus(0.05, 0.005, 8, 32), f.onionRing, 0.05, 0.007, 0.03, { parent: root, rx: Math.PI / 2, s: [1, 1, 0.55] });
  return { root, h: 0.01 };
}

function makeHam() {
  const f = fm();
  const root = new THREE.Group();
  const g = cachedGeo('ham', () => ruffleDisc({ radius: 0.104, amp: 0.006, freq: 5, seed: 4, cup: -0.004, rings: 8, seg: 40 }));
  mesh(g, f.ham, 0, 0.004, 0, { parent: root });
  mesh(g, f.ham, 0.012, 0.009, 0.006, { parent: root, ry: 2 });
  return { root, h: 0.012 };
}

function makeBacon(item) {
  const root = new THREE.Group();
  const m = new THREE.MeshPhysicalMaterial({ map: TX.baconTex(), roughness: 0.45, clearcoat: 0.5, color: '#ffffff', side: THREE.DoubleSide });
  const strips = [];
  for (let i = 0; i < 2; i++) {
    const g = cachedGeo('bacon' + i, () => wavyStrip({ length: 0.22, width: 0.042, thickness: 0.005, amp: 0.006, freq: 2.5 + i * 0.5, seed: i + 1 }));
    strips.push(mesh(g, m, 0, 0.005 + i * 0.004, (i - 0.5) * 0.048, { parent: root, ry: (i - 0.5) * 0.15 }));
  }
  const raw = C('#ffffff'), cooked = C('#c0703a'), burnt = C('#2a1a10');
  return {
    root, h: 0.012,
    update: (it) => {
      const c = it.cook || 0;
      m.color.copy(raw).lerp(cooked, clamp(c)).lerp(burnt, clamp((c - 1.2) / 0.8));
      m.roughness = lerp(0.45, 0.7, clamp(c));
      for (const s of strips) s.scale.set(1 - clamp(c) * 0.12, 1 + clamp(c) * 2.2, 1 - clamp(c) * 0.1);
    }
  };
}

function makePatty(item) {
  item.u = item.u || { cookA: { value: 0 }, cookB: { value: 0 }, kind: { value: 0 } };
  const m = makePattyMaterial(item.u);
  const root = new THREE.Group();
  const seed = 1 + Math.floor(Math.random() * 3);
  const pm = mesh(pattyGeo(seed), m, 0, 0.014, 0, { parent: root });
  return {
    root, h: 0.03, inner: pm,
    update: (it) => {
      it.u.cookA.value = it.cookA || 0; it.u.cookB.value = it.cookB || 0;
      const avg = clamp(((it.cookA || 0) + (it.cookB || 0)) / 2);
      pm.scale.set(1 - avg * 0.1, 1 + avg * 0.15, 1 - avg * 0.1);
    }
  };
}

function makeSausage(item) {
  item.u = item.u || { cookA: { value: 0 }, cookB: { value: 0 }, kind: { value: 1 } };
  const m = makePattyMaterial(item.u);
  const root = new THREE.Group();
  const g = cachedGeo('sausage', () => {
    const pts = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector3((t - 0.5) * 0.24, Math.sin(t * Math.PI) * 0.012, 0)); }
    const tube = tubeAlong(pts, 0.024, 40, 14);
    const capA = new THREE.SphereGeometry(0.024, 14, 10); capA.translate(-0.12, 0, 0);
    const capB = new THREE.SphereGeometry(0.024, 14, 10); capB.translate(0.12, 0, 0);
    for (const gg of [tube, capA, capB]) { for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k); }
    const merged = mergeGeometries([tube.toNonIndexed(), capA.toNonIndexed(), capB.toNonIndexed()]);
    // rotate normals so the shader's "top/bottom" logic treats it as uniformly cooked
    return merged;
  });
  const sm = mesh(g, m, 0, 0.024, 0, { parent: root });
  return {
    root, h: 0.03,
    update: (it) => { it.u.cookA.value = it.cook || 0; it.u.cookB.value = it.cook || 0; sm.rotation.x = it.roll || 0; }
  };
}

function eggGeo() {
  return cachedGeo('egg', () => {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const y = t * 0.085;
      const r = 0.032 * Math.sin(Math.PI * t) * (1 - 0.28 * t) + 0.0001;
      pts.push([r, y]);
    }
    return lathe(pts, 28);
  });
}
function makeEgg() {
  const f = fm();
  const root = new THREE.Group();
  const em = mesh(eggGeo(), f.eggShell, 0, 0, 0, { parent: root, s: 1.15 });
  return { root, h: 0.1, shell: em };
}
export function makeEggShellHalf() {
  const f = fm();
  const g = cachedGeo('eggHalf', () => {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12 * 0.5; pts.push([0.032 * Math.sin(Math.PI * t) * (1 - 0.28 * t) + 0.0001, t * 0.085]); }
    return lathe(pts, 20);
  });
  const root = new THREE.Group();
  mesh(g, f.eggShell, 0, 0, 0, { parent: root, s: 1.15 });
  mesh(g, f.eggInside, 0, 0.001, 0, { parent: root, s: 1.1 });
  return root;
}

function makeFriedEgg() {
  const root = new THREE.Group();
  const whiteM = new THREE.MeshPhysicalMaterial({ color: '#f4f0e6', roughness: 0.35, clearcoat: 0.8, transparent: true, opacity: 0.6 });
  const edgeM = new THREE.MeshStandardMaterial({ color: '#b57a3c', roughness: 0.8, transparent: true, opacity: 0 });
  const yolkM = new THREE.MeshPhysicalMaterial({ color: '#ffaa1c', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
  const seed = 1 + Math.floor(Math.random() * 3);
  const wg = cachedGeo('eggwhite' + seed, () => blobDisc({ radius: 0.1, thickness: 0.012, seg: 56, rings: 6, roundness: 0.9, wobble: 0.16, wobbleFreq: 1.6, bump: 0.002, seed: seed * 7 }));
  const eg = cachedGeo('eggedge' + seed, () => blobDisc({ radius: 0.108, thickness: 0.006, seg: 56, rings: 3, roundness: 0.9, wobble: 0.2, wobbleFreq: 1.8, seed: seed * 7 }));
  mesh(eg, edgeM, 0, 0.003, 0, { parent: root, cast: false });
  mesh(wg, whiteM, 0, 0.007, 0, { parent: root });
  const yolk = mesh(sphere(0.033, 24, 16), yolkM, 0.012, 0.012, -0.006, { parent: root, s: [1, 0.62, 1] });
  const hl = mesh(sphere(0.006, 8, 6), mat('#ffffff', { emissive: '#ffffff', ei: 0.6 }), 0.002, 0.03, -0.014, { parent: root, s: [1, 0.4, 0.7], cast: false });
  return {
    root, h: 0.022,
    update: (it) => {
      const c = it.cook || 0;
      whiteM.opacity = lerp(0.55, 1, clamp(c * 1.4));
      whiteM.transparent = whiteM.opacity < 0.99;
      whiteM.depthWrite = !whiteM.transparent;
      whiteM.color.set('#e8e4d8').lerp(C('#fffdf7'), clamp(c * 1.2)).lerp(C('#c89a60'), clamp((c - 1.3) / 0.8) * 0.7);
      edgeM.opacity = clamp((c - 0.7) * 1.5) * 0.95;
      edgeM.color.set('#c9894a').lerp(C('#3a2210'), clamp((c - 1.2) / 0.8));
      yolkM.color.set('#ffa514').lerp(C('#ffcf5a'), clamp(c - 0.6)).lerp(C('#6a4a20'), clamp((c - 1.5) / 0.8));
      yolkM.roughness = lerp(0.1, 0.55, clamp(c - 0.6));
      yolk.scale.set(1, lerp(0.62, 0.5, clamp(c)), 1);
      hl.visible = c < 1.3;
    }
  };
}

function makeFriesPortion(raw) {
  const f = fm();
  const root = new THREE.Group();
  const fries = cachedGeo('fries', () => {
    const rnd = seeded(11);
    const parts = [];
    for (let i = 0; i < 22; i++) {
      const len = 0.09 + rnd() * 0.06;
      const g = new THREE.BoxGeometry(0.013, len, 0.013, 1, 3, 1);
      colorize(g, (x, y, z, c) => c.set('#ffe28a').lerp(C('#d9922e'), Math.abs(y) / len * 1.4 * (0.6 + rnd() * 0.4)));
      const a = rnd() * Math.PI * 2, r = rnd() * 0.035;
      g.rotateZ((rnd() - 0.5) * 0.5); g.rotateX((rnd() - 0.5) * 0.5); g.rotateY(rnd() * 3);
      g.translate(Math.cos(a) * r, 0.07 + rnd() * 0.03, Math.sin(a) * r * 0.6);
      parts.push(g);
    }
    return mergeGeometries(parts);
  });
  const friesMat = f.fries.clone();
  const fm2 = mesh(fries, friesMat, 0, 0, 0, { parent: root });
  if (raw) {
    // little paper boat of raw fries
    const boat = cachedGeo('boat', () => { const g = new THREE.CylinderGeometry(0.075, 0.06, 0.045, 4, 1, true); g.rotateY(Math.PI / 4); g.scale(1.3, 1, 0.8); return g; });
    mesh(boat, f.cardboard, 0, 0.022, 0, { parent: root });
    mesh(cachedGeo('boatb', () => new THREE.PlaneGeometry(0.12, 0.068).rotateX(-Math.PI / 2)), f.cardboard, 0, 0.001, 0, { parent: root });
    fm2.scale.set(1.2, 0.55, 1.2); fm2.rotation.z = Math.PI / 2; fm2.position.set(0, 0.03, 0); fm2.rotation.y = 0.3;
    friesMat.color.set('#fff8dc');
    return { root, h: 0.06 };
  }
  // carton: front/back panels with curved top
  const panel = cachedGeo('cartonPanel', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.05, 0); s.lineTo(0.05, 0); s.lineTo(0.062, 0.12); s.quadraticCurveTo(0, 0.085, -0.062, 0.12); s.lineTo(-0.05, 0);
    const g = new THREE.ShapeGeometry(s, 12);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7 + 0.5, uv.getY(i) * 7);
    return g;
  });
  const fr = mesh(panel, f.carton, 0, 0, 0.032, { parent: root, rx: -0.12 });
  const bk = mesh(panel, f.carton, 0, 0, -0.032, { parent: root, rx: 0.12, s: [1, 1.12, 1] });
  const side = cachedGeo('cartonSide', () => { const g = new THREE.PlaneGeometry(0.064, 0.09); g.translate(0, 0.045, 0); return g; });
  mesh(side, f.carton, 0.056, 0, 0, { parent: root, ry: Math.PI / 2, rz: 0.1 });
  mesh(side, f.carton, -0.056, 0, 0, { parent: root, ry: Math.PI / 2, rz: -0.1 });
  mesh(cachedGeo('cartonBot', () => new THREE.PlaneGeometry(0.1, 0.064).rotateX(-Math.PI / 2)), f.cartonIn, 0, 0.002, 0, { parent: root });
  fr.castShadow = bk.castShadow = true;
  const raw2 = C('#fff4c8'), golden = C('#ffffff'), burnt = C('#5a3a1a');
  return {
    root, h: 0.15,
    update: (it) => {
      const c = it.cook ?? 1;
      friesMat.color.copy(raw2).lerp(golden, clamp(c)).lerp(burnt, clamp((c - 1.3) / 0.8));
    }
  };
}

export const FLAVORS = {
  cola: { name: 'Burp Cola', color: '#3a1a0c', foam: '#c79a6a', icon: '🥤' },
  orange: { name: 'Orange Bang', color: '#ff7a12', foam: '#ffd2a0', icon: '🍊' },
  lime: { name: 'Lime Slime', color: '#6ee03a', foam: '#d8ffb0', icon: '🍋' },
  cherry: { name: 'Cherry Bomb', color: '#c4062a', foam: '#ff9fb0', icon: '🍒' }
};
export const SHAKES = {
  vanilla: { name: 'Vanilla Shake', color: '#fff1cf' },
  chocolate: { name: 'Choco Shake', color: '#6b3a1e' },
  strawberry: { name: 'Berry Shake', color: '#ff8fb0' }
};

function cupProfiles() {
  return cachedGeo('cupGeo', () => {
    const outer = lathe([[0.044, 0], [0.046, 0.002], [0.06, 0.19], [0.0605, 0.192]], 36);
    const inner = lathe([[0.057, 0.19], [0.0435, 0.006], [0.0001, 0.006]], 36);
    const liquid = lathe([[0.0001, 0], [0.042, 0], [0.056, 0.18], [0.0001, 0.18]], 32);
    const rim = new THREE.TorusGeometry(0.0605, 0.0028, 8, 40); rim.rotateX(Math.PI / 2); rim.translate(0, 0.192, 0);
    const lid = lathe([[0.063, 0.186], [0.065, 0.19], [0.062, 0.196], [0.05, 0.199], [0.03, 0.2], [0.0001, 0.198]], 36);
    return { outer, inner, liquid, rim, lid };
  });
}

function makeCup(item) {
  const f = fm();
  if (!f.cupPaper) setCupBrand('CHAOS');
  const root = new THREE.Group();
  const P = cupProfiles();
  mesh(P.outer, f.cupPaper, 0, 0, 0, { parent: root });
  mesh(P.inner, f.cupInner, 0, 0, 0, { parent: root, cast: false });
  mesh(P.rim, f.cupInner, 0, 0, 0, { parent: root, cast: false });
  const liqM = new THREE.MeshPhysicalMaterial({ color: '#3a1a0c', roughness: 0.1, clearcoat: 1 });
  const foamM = new THREE.MeshStandardMaterial({ color: '#c79a6a', roughness: 0.6 });
  const liq = mesh(P.liquid, liqM, 0, 0.006, 0, { parent: root, cast: false });
  const foam = mesh(cachedGeo('foamDisc', () => new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2)), foamM, 0, 0.01, 0, { parent: root, cast: false });
  const ice = new THREE.Group(); root.add(ice);
  for (let i = 0; i < 3; i++) mesh(rbox(0.026, 0.024, 0.026, 0.005, 2), f.ice, Math.cos(i * 2.1) * 0.02, 0, Math.sin(i * 2.1) * 0.02, { parent: ice, ry: i, rz: i * 0.4, cast: false });
  const lid = new THREE.Group(); root.add(lid);
  mesh(P.lid, f.lid, 0, 0, 0, { parent: lid, cast: false });
  const straw = mesh(cachedGeo('straw', () => tubeAlong([[0, 0.12, 0], [0, 0.22, 0], [0.004, 0.27, 0], [0.025, 0.295, 0]], 0.0055, 24, 8)), f.straw, 0.012, 0, 0.006, { parent: lid });
  straw.castShadow = true;
  const drops = new THREE.Group(); root.add(drops);
  const dg = cachedGeo('drops', () => {
    const rnd = seeded(17); const parts = [];
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, y = 0.03 + rnd() * 0.14; const r = 0.046 + (y / 0.19) * 0.014 + 0.001; const s = new THREE.SphereGeometry(0.0022 + rnd() * 0.002, 6, 4); s.scale(1, 1.4, 0.6); s.rotateY(-a); s.translate(Math.cos(a) * r, y, Math.sin(a) * r); parts.push(s); }
    return mergeGeometries(parts);
  });
  mesh(dg, f.drop, 0, 0, 0, { parent: drops, cast: false });
  return {
    root, h: 0.2,
    update: (it) => {
      const fill = clamp(it.fill || 0, 0, 1.08);
      const fl = FLAVORS[it.flavor] || FLAVORS.cola;
      liqM.color.set(fl.color); foamM.color.set(fl.foam);
      liq.visible = foam.visible = fill > 0.01;
      const h = Math.min(fill, 1) * 0.175;
      liq.scale.set(1, Math.max(0.001, Math.min(fill, 1)) * 0.97, 1);
      foam.position.y = 0.006 + h + 0.0015;
      const r = 0.043 + (h / 0.18) * 0.0135;
      foam.scale.setScalar(r);
      ice.visible = fill > 0.3; ice.position.y = 0.006 + h - 0.008;
      lid.visible = !!it.lid;
      drops.visible = fill > 0.5;
    }
  };
}

function makeMug(item) {
  const f = fm();
  const root = new THREE.Group();
  const body = cachedGeo('mug', () => lathe([[0.0001, 0], [0.044, 0], [0.048, 0.004], [0.05, 0.05], [0.051, 0.1], [0.049, 0.104], [0.045, 0.104], [0.044, 0.1], [0.043, 0.012], [0.0001, 0.012]], 36));
  mesh(body, f.mug, 0, 0, 0, { parent: root });
  mesh(cachedGeo('mugIn', () => lathe([[0.0436, 0.099], [0.0428, 0.0125], [0.0001, 0.0125]], 32)), f.mugIn, 0, 0, 0, { parent: root, cast: false });
  mesh(torus(0.028, 0.0075, 10, 20, Math.PI * 1.15), f.mug, 0.05, 0.054, 0, { parent: root, rz: -Math.PI * 0.57 });
  mesh(cachedGeo('mugBand', () => new THREE.CylinderGeometry(0.0512, 0.0508, 0.012, 36, 1, true)), mat('#fff3e0', { physical: true, rough: 0.2, clearcoat: 1 }), 0, 0.075, 0, { parent: root, cast: false });
  const top = mesh(cachedGeo('coffeeDisc', () => new THREE.CircleGeometry(0.0432, 32).rotateX(-Math.PI / 2)), f.coffee, 0, 0.02, 0, { parent: root, cast: false });
  return {
    root, h: 0.105,
    update: (it) => { const fill = clamp(it.fill || 0); top.visible = fill > 0.02; top.position.y = 0.014 + fill * 0.08; top.rotation.y = 0.5; }
  };
}

function makeShakeGlass(item) {
  const f = fm();
  const root = new THREE.Group();
  const glass = cachedGeo('shakeGlass', () => lathe([[0.0001, 0], [0.04, 0], [0.042, 0.008], [0.02, 0.02], [0.018, 0.05], [0.03, 0.06], [0.052, 0.21], [0.054, 0.215]], 36));
  mesh(glass, f.glassCup, 0, 0, 0, { parent: root, cast: false });
  const shakeM = new THREE.MeshPhysicalMaterial({ color: '#fff1cf', roughness: 0.4, sheen: 0.5 });
  const body = mesh(cachedGeo('shakeBody', () => lathe([[0.0001, 0.058], [0.029, 0.058], [0.05, 0.205], [0.0001, 0.205]], 32)), shakeM, 0, 0, 0, { parent: root, cast: false });
  const whip = new THREE.Group(); root.add(whip);
  for (let i = 0; i < 4; i++) mesh(torus(0.04 - i * 0.009, 0.014 - i * 0.002, 10, 28), f.whip, 0, 0.21 + i * 0.014, 0, { parent: whip, rx: Math.PI / 2 });
  mesh(cone(0.012, 0.03, 12), f.whip, 0, 0.27, 0, { parent: whip });
  mesh(sphere(0.013, 16, 12), f.cherry, 0.004, 0.29, 0, { parent: whip });
  mesh(cachedGeo('cherryStem', () => tubeAlong([[0, 0, 0], [0.004, 0.015, 0], [0.012, 0.028, 0]], 0.0015, 10, 4)), f.stem, 0.004, 0.3, 0, { parent: whip });
  mesh(cachedGeo('shakeStraw', () => tubeAlong([[0, 0.08, 0], [0, 0.3, 0], [0.02, 0.33, 0]], 0.006, 16, 8)), f.straw, -0.022, 0, 0.01, { parent: whip, rz: 0.15 });
  return {
    root, h: 0.3,
    update: (it) => {
      const fill = clamp(it.fill || 0);
      body.visible = fill > 0.02;
      body.scale.y = Math.max(0.01, fill);
      body.position.y = 0.058 * (1 - fill);
      if (it.flavor && SHAKES[it.flavor]) shakeM.color.set(SHAKES[it.flavor].color);
      whip.visible = !!it.done;
    }
  };
}

function makeSauceBottle(kind) {
  const f = fm();
  const root = new THREE.Group();
  const m = kind === 'ketchup' ? f.ketchup : f.mustard;
  const g = cachedGeo('bottle', () => lathe([[0.0001, 0], [0.03, 0], [0.034, 0.008], [0.036, 0.06], [0.035, 0.13], [0.03, 0.15], [0.018, 0.16], [0.0001, 0.162]], 28));
  mesh(g, m, 0, 0, 0, { parent: root });
  mesh(cyl(0.02, 0.022, 0.025, 20), mat(kind === 'ketchup' ? '#ffffff' : '#d32f2f', { physical: true, rough: 0.3, clearcoat: 0.5 }), 0, 0.17, 0, { parent: root });
  mesh(cone(0.009, 0.045, 12), mat(kind === 'ketchup' ? '#ffffff' : '#d32f2f', { rough: 0.3 }), 0, 0.205, 0, { parent: root });
  mesh(cachedGeo('label' + kind, () => new THREE.CylinderGeometry(0.0365, 0.0365, 0.05, 28, 1, true)), new THREE.MeshStandardMaterial({ map: TX.labelTex(kind.toUpperCase(), '#fff8e8', kind === 'ketchup' ? '#c8100f' : '#c78c00', 512, 128, 64), roughness: 0.5 }), 0, 0.085, 0, { parent: root, cast: false });
  return { root, h: 0.22 };
}

function makeSauceLayer(kind, seed = 1) {
  const f = fm();
  const root = new THREE.Group();
  mesh(cachedGeo('squig' + seed, () => squiggle(0.075, 5, 0.0055, seed)), kind === 'ketchup' ? f.ketchup : f.mustard, 0, 0.004, 0, { parent: root, ry: seed * 0.7, cast: false });
  return { root, h: 0.006 };
}

function makeExtinguisher() {
  const root = new THREE.Group();
  const red = mat('#d61f1f', { physical: true, rough: 0.25, clearcoat: 1 });
  const body = cachedGeo('ext', () => lathe([[0.0001, 0], [0.055, 0], [0.06, 0.01], [0.06, 0.32], [0.05, 0.36], [0.025, 0.375], [0.0001, 0.378]], 28));
  mesh(body, red, 0, 0, 0, { parent: root });
  mesh(cyl(0.016, 0.018, 0.03, 12), M.blackMetal, 0, 0.39, 0, { parent: root });
  mesh(rbox(0.1, 0.012, 0.025, 0.004), M.blackMetal, 0.03, 0.415, 0, { parent: root, rz: 0.2 });
  mesh(rbox(0.09, 0.01, 0.022, 0.004), M.blackMetal, 0.03, 0.4, 0, { parent: root, rz: -0.05 });
  mesh(torus(0.008, 0.0018, 6, 12), M.chrome, -0.012, 0.405, 0.016, { parent: root });
  mesh(cachedGeo('hose', () => tubeAlong([[0, 0.39, 0.012], [0.03, 0.36, 0.06], [0.04, 0.2, 0.075], [0.03, 0.08, 0.07]], 0.008, 20, 8)), M.rubber, 0, 0, 0, { parent: root });
  mesh(cone(0.016, 0.05, 12), M.rubber, 0.03, 0.06, 0.07, { parent: root, rx: Math.PI });
  const gauge = mesh(cyl(0.016, 0.016, 0.008, 18), M.chrome, -0.03, 0.36, 0.035, { parent: root, rx: Math.PI / 2 - 0.4 });
  mesh(cachedGeo('gaugeFace', () => new THREE.CircleGeometry(0.013, 16)), mat('#f5f5f0', { emissive: '#222', ei: 0.1 }), 0, 0.0045, 0, { parent: gauge, rx: -Math.PI / 2, cast: false });
  mesh(cachedGeo('extLabel', () => new THREE.CylinderGeometry(0.0605, 0.0605, 0.09, 28, 1, true, -0.8, 1.6)), new THREE.MeshStandardMaterial({ map: TX.labelTex('FIRE!', '#fffef6', '#d61f1f', 256, 128, 64), roughness: 0.5 }), 0, 0.2, 0, { parent: root, ry: Math.PI / 2, cast: false });
  return { root, h: 0.42 };
}

function makeMop() {
  const root = new THREE.Group();
  const wood = mat('#c08a4a', { rough: 0.6, map: TX.woodTex('#b98446', 'm') });
  mesh(cyl(0.012, 0.012, 1.3, 10), wood, 0, 0.75, 0, { parent: root });
  mesh(cyl(0.02, 0.02, 0.06, 12), M.steel, 0, 0.11, 0, { parent: root });
  mesh(rbox(0.1, 0.03, 0.04, 0.008), mat('#2f6fd6', { rough: 0.4 }), 0, 0.085, 0, { parent: root });
  const strands = cachedGeo('mopStrands', () => {
    const rnd = seeded(23); const parts = [];
    for (let i = 0; i < 46; i++) {
      const a = rnd() * 6.28, r = rnd() * 0.035;
      const sx = Math.cos(a) * r * 1.4, sz = Math.sin(a) * r;
      const ex = sx * 2.6 + (rnd() - 0.5) * 0.03, ez = sz * 2.6 + (rnd() - 0.5) * 0.03;
      const t = tubeAlong([[sx, 0.08, sz], [sx * 1.6, 0.04, sz * 1.6], [ex, 0.005, ez]], 0.0055, 6, 4);
      for (const k of Object.keys(t.attributes)) if (!['position', 'normal', 'uv'].includes(k)) t.deleteAttribute(k);
      parts.push(t);
    }
    return mergeGeometries(parts);
  });
  mesh(strands, mat('#e8e6df', { rough: 0.95 }), 0, 0, 0, { parent: root });
  return { root, h: 1.4 };
}

function makePlate() {
  const root = new THREE.Group();
  const g = cachedGeo('plate', () => lathe([[0.0001, 0.003], [0.105, 0.003], [0.11, 0], [0.12, 0], [0.125, 0.006], [0.135, 0.009], [0.17, 0.017], [0.19, 0.025], [0.194, 0.028], [0.191, 0.031], [0.172, 0.022], [0.135, 0.014], [0.12, 0.012], [0.0001, 0.012]], 48));
  mesh(g, M.ceramic, 0, 0, 0, { parent: root });
  mesh(torus(0.175, 0.0018, 6, 64), mat('#2f62c8', { physical: true, rough: 0.2, clearcoat: 1 }), 0, 0.0215, 0, { parent: root, rx: Math.PI / 2, cast: false });
  mesh(torus(0.168, 0.0009, 6, 64), mat('#2f62c8', { physical: true, rough: 0.2, clearcoat: 1 }), 0, 0.0205, 0, { parent: root, rx: Math.PI / 2, cast: false });
  return { root, h: 0.012 };
}

function makePackage() {
  const f = fm();
  const root = new THREE.Group();
  mesh(rbox(0.36, 0.26, 0.3, 0.015), f.cardboard, 0, 0.13, 0, { parent: root });
  mesh(box(0.37, 0.012, 0.06), f.tape, 0, 0.262, 0, { parent: root });
  mesh(box(0.06, 0.27, 0.305), f.tape, 0, 0.13, 0, { parent: root });
  const lab = mesh(new THREE.PlaneGeometry(0.16, 0.08), new THREE.MeshStandardMaterial({ map: TX.labelTex('? FRAGILE ?', '#fff', '#c8312b', 256, 128, 34) }), 0.09, 0.15, 0.151, { parent: root, cast: false });
  lab.rotation.z = 0.05;
  return { root, h: 0.27 };
}
function box(w, h, d) { return cachedGeo(`fbox${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d)); }

function makeGnome() {
  const root = new THREE.Group();
  const skin = mat('#ffc9a8', { physical: true, rough: 0.35, clearcoat: 0.6 });
  const hat = mat('#d62828', { physical: true, rough: 0.3, clearcoat: 0.8 });
  mesh(cyl(0.07, 0.085, 0.14, 18), mat('#2f62c8', { physical: true, rough: 0.35, clearcoat: 0.6 }), 0, 0.09, 0, { parent: root });
  mesh(rbox(0.06, 0.03, 0.08, 0.012), mat('#4a2a14', { rough: 0.5 }), -0.035, 0.015, 0.01, { parent: root });
  mesh(rbox(0.06, 0.03, 0.08, 0.012), mat('#4a2a14', { rough: 0.5 }), 0.035, 0.015, 0.01, { parent: root });
  mesh(sphere(0.06, 18, 14), skin, 0, 0.2, 0, { parent: root });
  mesh(cone(0.06, 0.13, 16), mat('#ffffff', { rough: 0.8 }), 0, 0.15, 0.03, { parent: root, rx: Math.PI + 0.35 });
  mesh(sphere(0.02, 12, 10), mat('#ff9a8a', { physical: true, rough: 0.3, clearcoat: 1 }), 0, 0.2, 0.06, { parent: root });
  mesh(cone(0.065, 0.17, 18), hat, 0, 0.31, -0.01, { parent: root, rx: -0.2 });
  for (const s of [-1, 1]) { mesh(sphere(0.008, 8, 6), mat('#111'), s * 0.022, 0.225, 0.052, { parent: root }); }
  return { root, h: 0.4 };
}

function makeCake() {
  const root = new THREE.Group();
  const sponge = mat('#ffd9e6', { physical: true, rough: 0.5, sheen: 0.6 });
  const icing = mat('#ffffff', { physical: true, rough: 0.3, clearcoat: 0.6 });
  mesh(cyl(0.16, 0.16, 0.1, 32), sponge, 0, 0.05, 0, { parent: root });
  mesh(cyl(0.11, 0.11, 0.08, 32), sponge, 0, 0.14, 0, { parent: root });
  for (const [r, y] of [[0.16, 0.1], [0.11, 0.18]]) {
    mesh(torus(r, 0.012, 8, 32), icing, 0, y, 0, { parent: root, rx: Math.PI / 2 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; mesh(capsule(0.008, 0.02 + (i % 3) * 0.01, 4, 6), icing, Math.cos(a) * r, y - 0.02, Math.sin(a) * r, { parent: root }); }
  }
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.28;
    mesh(cyl(0.005, 0.005, 0.06, 6), mat(['#ff4d3d', '#4cc9f0', '#ffc93c', '#5fd068'][i % 4]), Math.cos(a) * 0.07, 0.21, Math.sin(a) * 0.07, { parent: root });
    mesh(sphere(0.008, 6, 6), mat('#ffcc33', { emissive: '#ff9900', ei: 3 }), Math.cos(a) * 0.07, 0.25, Math.sin(a) * 0.07, { parent: root, s: [1, 1.6, 1], cast: false });
  }
  return { root, h: 0.26 };
}

function makeBriefcase() {
  const root = new THREE.Group();
  const leather = mat('#4a2a18', { physical: true, rough: 0.45, clearcoat: 0.4 });
  mesh(rbox(0.4, 0.28, 0.1, 0.02), leather, 0, 0.14, 0, { parent: root });
  mesh(torus(0.04, 0.008, 8, 16, Math.PI), M.blackMetal, 0, 0.28, 0, { parent: root });
  for (const s of [-1, 1]) mesh(rbox(0.04, 0.025, 0.012, 0.004), M.chrome, s * 0.12, 0.24, 0.052, { parent: root });
  return { root, h: 0.32 };
}

function makeCoinPile() {
  const root = new THREE.Group();
  const gold = mat('#ffcc33', { metal: 1, rough: 0.25 });
  for (let i = 0; i < 9; i++) mesh(cyl(0.022, 0.022, 0.005, 16), gold, (Math.random() - 0.5) * 0.06, 0.003 + i * 0.004, (Math.random() - 0.5) * 0.06, { parent: root, rx: (Math.random() - 0.5) * 0.3 });
  return { root, h: 0.04 };
}

const BUILDERS = {
  plate: makePlate,
  bun: makeBun, bread: makeBread, hotdog_bun: makeHotdogBun,
  patty: makePatty, bacon: makeBacon, sausage: makeSausage,
  cheese: makeCheese,
  lettuce: makeLettuceHead, lettuce_chopped: makeLettuceLeaf,
  tomato: makeTomato, tomato_sliced: makeTomatoSlices,
  onion: makeOnion, onion_rings: makeOnionRings,
  ham: makeHam,
  egg: makeEgg, fried_egg: makeFriedEgg,
  fries_raw: () => makeFriesPortion(true), fries: () => makeFriesPortion(false),
  cup: makeCup, mug: makeMug, shake: makeShakeGlass,
  ketchup: () => makeSauceBottle('ketchup'), mustard: () => makeSauceBottle('mustard'),
  ketchup_layer: (it) => makeSauceLayer('ketchup', it.seed || 1), mustard_layer: (it) => makeSauceLayer('mustard', it.seed || 2),
  extinguisher: makeExtinguisher, mop: makeMop,
  package: makePackage, gnome: makeGnome, cake: makeCake, briefcase: makeBriefcase, coins: makeCoinPile
};

export function buildVisual(type, item) {
  const fn = BUILDERS[type];
  if (!fn) { console.warn('no visual for', type); const r = new THREE.Group(); r.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), mat('#f0f'))); return { root: r, h: 0.1 }; }
  const v = fn(item);
  v.root.traverse((o) => { if (o.isMesh) { o.castShadow = o.castShadow !== false; } });
  return v;
}

// Mini display models (for bins etc) share builders
export { makeBun, makeBread, makeTomato, makeLettuceHead, makeOnion, makeEgg, makePlate, makeHotdogBun };
