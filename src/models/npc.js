// Jelly people: googly eyes, noodle limbs, cartoon gloves, squishy shader bodies, ragdolls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Noodle, lathe, sphere, torus, cone, cyl, rbox, capsule, cachedGeo, mesh, tubeAlong, bakeLocal } from '../gfx/geom.js';
import { PhysMat, mat, M, makeJellyMaterial } from '../gfx/materials.js';
import { G } from '../core/state.js';
import { clamp, lerp, rand, pick, chance, damp, TAU } from '../core/util.js';
import * as TX from '../gfx/textures.js';

const UP = new THREE.Vector3(0, 1, 0);
const ZOMBIE = new THREE.Color('#7fb069');
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tq = new THREE.Quaternion(), tm = new THREE.Matrix4();

export const JELLY_COLORS = ['#ff6b8b', '#ffa94d', '#ffd43b', '#8ce99a', '#3bc9db', '#748ffc', '#b197fc', '#f783ac', '#63e6be', '#ff8787', '#a9e34b', '#4dabf7', '#e599f7', '#ffc078', '#20c997', '#fa5252', '#5c7cfa', '#ff922b'];
const SHAPES = ['bean', 'pear', 'pill', 'ball', 'tall', 'gourd', 'chonk', 'bean', 'pear'];
const HATS = ['none', 'none', 'cap', 'top', 'beanie', 'cowboy', 'party', 'propeller', 'chef', 'fez', 'beret', 'bucket', 'viking', 'crown', 'flower'];
const HAIRS = ['none', 'none', 'afro', 'mohawk', 'spikes', 'bun', 'pigtails', 'curl', 'combover', 'bowl'];
const FACE_ACC = ['none', 'none', 'none', 'glasses', 'sunglasses', 'mustache', 'walrus', 'monocle', 'freckles', 'beard', 'clownnose', 'heartglasses'];
const BODY_ACC = ['none', 'pants', 'pants', 'belt', 'tie', 'bowtie', 'scarf', 'necklace', 'overalls', 'tutu', 'apron', 'backpack', 'skirt'];
const PROPS = ['none', 'none', 'none', 'none', 'balloon', 'phone', 'newspaper', 'coffee', 'purse', 'flower'];
const MOUTHS = ['smile', 'smile', 'teeth', 'tongue', 'buck', 'flat', 'smile'];
const NOSES = ['none', 'none', 'none', 'ball', 'long', 'pig', 'button'];
const CLOTH = ['#2f3e9e', '#c92a2a', '#2b8a3e', '#5f3dc4', '#e67700', '#1c7ed6', '#212529', '#f08c00', '#a61e4d', '#0b7285', '#fab005', '#495057'];
const SHOES = ['#ff3b3b', '#1d1d1f', '#3b82f6', '#ffd23f', '#22c55e', '#ffffff', '#a855f7', '#f97316'];

export function randomLook() {
  const eyes = pick([2, 2, 2, 2, 2, 1, 3, 2]);
  return {
    shape: pick(SHAPES),
    H: rand(0.82, 1.12), R: rand(0.27, 0.36),
    color: pick(JELLY_COLORS),
    belly: chance(0.45),
    spots: chance(0.18),
    eyes, eyeSize: rand(0.065, 0.1), eyeMismatch: chance(0.3) ? rand(0.65, 0.85) : 1, eyeSpread: rand(0.26, 0.4),
    mouth: pick(MOUTHS), nose: pick(NOSES),
    hat: pick(HATS), hair: pick(HAIRS), hairColor: pick(['#3b2314', '#f2c14e', '#e8590c', '#212529', '#f8f9fa', '#c2255c', '#7048e8', '#2f9e44']),
    face: pick(FACE_ACC), body: pick(BODY_ACC), prop: pick(PROPS),
    cloth: pick(CLOTH), cloth2: pick(CLOTH), shoes: pick(SHOES), gloves: chance(0.8) ? '#ffffff' : pick(['#ffd43b', '#ff8787', '#212529']),
    voice: rand(0.8, 1.5), legLen: rand(0.18, 0.26), armLen: rand(0.42, 0.55),
    blush: chance(0.6)
  };
}

function profileFn(shape) {
  switch (shape) {
    case 'pear': return (t) => Math.pow(Math.sin(Math.PI * t), 0.5) * (1.18 - 0.5 * t);
    case 'pill': return (t) => 0.86 * Math.pow(Math.sin(Math.PI * t), 0.28);
    case 'ball': return (t) => Math.pow(Math.sin(Math.PI * t), 0.5) * 1.12;
    case 'tall': return (t) => 0.82 * Math.pow(Math.sin(Math.PI * t), 0.4);
    case 'gourd': return (t) => Math.pow(Math.sin(Math.PI * t), 0.5) * (0.95 + 0.22 * Math.cos(TAU * t * 1.05 + 0.3));
    case 'chonk': return (t) => 1.25 * Math.pow(Math.sin(Math.PI * t), 0.38);
    case 'cone': return (t) => Math.pow(Math.sin(Math.PI * t), 0.45) * (1.2 - 0.75 * t);
    case 'box': return (t) => 0.95 * Math.pow(Math.sin(Math.PI * t), 0.12);
    case 'ghost': return (t) => (t < 0.25 ? 0.95 + 0.08 * Math.sin(t * 60) : Math.pow(Math.sin(Math.PI * (0.5 + (t - 0.25) / 1.5)), 0.6) * 0.98);
    default: return (t) => Math.pow(Math.sin(Math.PI * t), 0.55) * (1 + 0.06 * Math.sin(TAU * t));
  }
}

function bodyGeo(look) {
  const key = `body_${look.shape}_${look.H.toFixed(2)}_${look.R.toFixed(2)}_${look.belly}_${look.spots}`;
  return cachedGeo(key, () => {
    const f = profileFn(look.shape);
    const H = look.H * (look.shape === 'tall' ? 1.25 : look.shape === 'chonk' ? 0.88 : look.shape === 'ball' ? 0.85 : 1);
    const pts = [];
    const N = 30;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      let r = look.R * f(t);
      if (i === 0 || i === N) r = 0.0005;
      pts.push(new THREE.Vector2(Math.max(0.0005, r), t * H));
    }
    const g = new THREE.LatheGeometry(pts, 36);
    g.rotateY(-Math.PI / 2); // seam at back
    g.computeVertexNormals();
    // vertex colors (belly / spots)
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let v = 1;
      if (look.belly) {
        const front = z / Math.max(0.001, Math.hypot(x, z));
        const by = (y / H - 0.38) / 0.25;
        const b = clamp(front * 1.4 - 0.55) * clamp(1 - by * by);
        v = 1 + b * 0.35;
      }
      let r = v, gg = v, bb = v;
      if (look.spots) {
        const n = Math.sin(x * 31) * Math.sin(y * 27) * Math.sin(z * 29);
        if (n > 0.45) { r *= 0.72; gg *= 0.72; bb *= 0.72; }
      }
      col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = bb;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.userData.H = H;
    g.userData.f = f;
    return g;
  });
}

// --------- shared part materials ----------
let PM = null;
function pm() {
  if (PM) return PM;
  PM = {
    eyeWhite: new PhysMat({ color: '#ffffff', roughness: 0.2, clearcoat: 1, emissive: '#ffffff', emissiveIntensity: 0.05 }),
    pupil: new THREE.MeshBasicMaterial({ color: '#0b0b0d' }),
    dome: new PhysMat({ color: '#ffffff', roughness: 0.0, transparent: true, opacity: 0.18, clearcoat: 1, depthWrite: false, envMapIntensity: 2 }),
    eyeRim: mat('#d9dde2', { metal: 0.4, rough: 0.3 }),
    mouth: mat('#3a0d12', { rough: 0.6 }),
    tongue: mat('#ff6f91', { physical: true, rough: 0.3, clearcoat: 0.6 }),
    teeth: mat('#ffffff', { physical: true, rough: 0.2, clearcoat: 1 }),
    brow: mat('#2b1d16', { rough: 0.7 }),
    blush: new THREE.MeshBasicMaterial({ color: '#ff5a7a', transparent: true, opacity: 0.35, depthWrite: false }),
    glove: new PhysMat({ color: '#ffffff', roughness: 0.4, clearcoat: 0.4, sheen: 0.5 }),
    shoeVC: new PhysMat({ vertexColors: true, roughness: 0.35, clearcoat: 0.6 }),
    lens: new PhysMat({ color: '#cfe8ff', roughness: 0, transparent: true, opacity: 0.25, clearcoat: 1, depthWrite: false }),
    sunLens: new PhysMat({ color: '#111', roughness: 0.05, clearcoat: 1, metalness: 0.3 }),
    gold: mat('#ffcc33', { metal: 1, rough: 0.25 }),
    silver: mat('#e0e4ea', { metal: 1, rough: 0.2 }),
    black: mat('#161618', { rough: 0.5 }),
    white: mat('#fafafa', { rough: 0.5 })
  };
  return PM;
}

// glove geometry (merged, cached)
function gloveGeo() {
  return cachedGeo('glove', () => {
    const parts = [];
    const palm = new THREE.SphereGeometry(0.042, 14, 10); palm.scale(1, 0.85, 0.62); parts.push(palm);
    for (let i = 0; i < 3; i++) {
      const f = new THREE.CapsuleGeometry(0.0135, 0.034, 4, 8);
      f.translate(0, -0.03, 0); f.rotateZ((i - 1) * 0.28); f.translate((i - 1) * 0.022, -0.02, 0);
      parts.push(f);
    }
    const th = new THREE.CapsuleGeometry(0.013, 0.026, 4, 8); th.translate(0, -0.02, 0); th.rotateZ(1.0); th.translate(0.035, 0.005, 0.01); parts.push(th);
    const cuff = new THREE.TorusGeometry(0.034, 0.011, 8, 16); cuff.rotateX(Math.PI / 2); cuff.translate(0, 0.04, 0); parts.push(cuff);
    for (const p of parts) { for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(k)) p.deleteAttribute(k); }
    return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  });
}
function shoeGeo() {
  return cachedGeo('shoe', () => {
    const parts = [];
    const add = (g, color) => {
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      g = g.index ? g.toNonIndexed() : g;
      const c = new THREE.Color(color);
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < col.length; i += 3) { col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(g);
    };
    const body = new THREE.SphereGeometry(0.06, 16, 12); body.scale(0.85, 0.62, 1.35); body.translate(0, 0.035, 0.03); add(body, '#ffffff');
    const sole = new THREE.CylinderGeometry(0.058, 0.058, 0.018, 20); sole.scale(0.9, 1, 1.45); sole.translate(0, 0.009, 0.03); add(sole, '#3a3a3a');
    const toe = new THREE.SphereGeometry(0.035, 12, 8); toe.scale(1.2, 0.7, 0.8); toe.translate(0, 0.03, 0.095); add(toe, '#f2f2f2');
    for (let i = 0; i < 3; i++) { const l = new THREE.BoxGeometry(0.05, 0.006, 0.008); l.translate(0, 0.072 - i * 0.004, 0.02 + i * 0.022); add(l, '#fafafa'); }
    return mergeGeometries(parts);
  });
}

// --------- accessory builders ----------
function buildHat(kind, r, look) {
  const g = new THREE.Group();
  const c1 = mat(look.cloth, { physical: true, rough: 0.5, sheen: 0.4 });
  const c2 = mat(look.cloth2, { physical: true, rough: 0.5 });
  switch (kind) {
    case 'top':
      mesh(cyl(r * 0.75, r * 0.75, 0.025, 28), P().black, 0, 0.0, 0, { parent: g });
      mesh(cyl(r * 0.5, r * 0.47, 0.3, 28), P().black, 0, 0.16, 0, { parent: g });
      mesh(cyl(r * 0.51, r * 0.51, 0.05, 28), mat('#c92a2a', { rough: 0.4 }), 0, 0.05, 0, { parent: g });
      break;
    case 'cap':
      mesh(sphere(r * 0.62, 24, 12), c1, 0, 0, 0, { parent: g, s: [1, 0.7, 1] });
      mesh(cyl(r * 0.5, r * 0.5, 0.012, 24), c2, 0, 0.0, r * 0.55, { parent: g, s: [1, 1, 0.8] });
      mesh(sphere(0.018, 8, 6), c2, 0, r * 0.42, 0, { parent: g });
      break;
    case 'beanie':
      mesh(sphere(r * 0.64, 24, 14, 0), c1, 0, 0, 0, { parent: g, s: [1, 0.85, 1] });
      for (let i = 0; i < 3; i++) mesh(torus(r * 0.63, 0.016, 8, 28), c2, 0, 0.012 + i * 0.025, 0, { parent: g, rx: Math.PI / 2 });
      mesh(sphere(0.055, 12, 10), mat('#ffffff', { physical: true, rough: 0.9, sheen: 1 }), 0, r * 0.58, 0, { parent: g });
      break;
    case 'cowboy': {
      const brim = lathe([[0.0001, 0.01], [r * 0.5, 0.0], [r * 1.05, 0.02], [r * 1.2, 0.06], [r * 1.18, 0.07], [r * 1.0, 0.035], [r * 0.5, 0.015], [0.0001, 0.025]], 32, 0, 'cbrim' + r.toFixed(2));
      mesh(brim, mat('#a0662c', { rough: 0.7 }), 0, 0, 0, { parent: g });
      mesh(lathe([[r * 0.52, 0], [r * 0.5, 0.16], [r * 0.3, 0.2], [r * 0.05, 0.17], [0.0001, 0.18]], 28, 0, 'ccrown' + r.toFixed(2)), mat('#a0662c', { rough: 0.7 }), 0, 0, 0, { parent: g });
      mesh(cyl(r * 0.53, r * 0.53, 0.03, 28), mat('#4a2a14'), 0, 0.03, 0, { parent: g });
      break;
    }
    case 'party':
      mesh(cone(r * 0.42, 0.32, 24), new THREE.MeshStandardMaterial({ map: stripeTex(look.cloth, '#ffffff'), roughness: 0.5 }), 0, 0.16, 0, { parent: g });
      mesh(sphere(0.04, 10, 8), mat('#ffd43b', { rough: 0.9 }), 0, 0.33, 0, { parent: g });
      break;
    case 'propeller': {
      mesh(sphere(r * 0.6, 24, 12), new THREE.MeshStandardMaterial({ map: stripeTex('#e03131', '#ffd43b', true), roughness: 0.5 }), 0, 0, 0, { parent: g, s: [1, 0.7, 1] });
      mesh(cyl(0.008, 0.008, 0.08, 6), M.chrome, 0, r * 0.45, 0, { parent: g });
      const prop = new THREE.Group(); prop.position.y = r * 0.45 + 0.04; g.add(prop);
      mesh(rbox(0.28, 0.006, 0.05, 0.003), mat('#1c7ed6', { physical: true, rough: 0.3, clearcoat: 1 }), 0, 0, 0, { parent: prop, rx: 0.2 });
      mesh(rbox(0.05, 0.006, 0.28, 0.003), mat('#ffd43b', { physical: true, rough: 0.3, clearcoat: 1 }), 0, 0.004, 0, { parent: prop, rz: 0.2 });
      g.userData.spin = prop; prop.userData.noBake = true;
      break;
    }
    case 'chef':
      mesh(cyl(r * 0.55, r * 0.6, 0.12, 28), P().white, 0, 0.06, 0, { parent: g });
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; mesh(sphere(r * 0.32, 14, 10), P().white, Math.cos(a) * r * 0.32, 0.2, Math.sin(a) * r * 0.32, { parent: g }); }
      mesh(sphere(r * 0.38, 14, 10), P().white, 0, 0.25, 0, { parent: g });
      break;
    case 'fez':
      mesh(cyl(r * 0.36, r * 0.44, 0.18, 24), mat('#c92a2a', { physical: true, rough: 0.6, sheen: 0.6 }), 0, 0.09, 0, { parent: g });
      mesh(tubeAlong([[0, 0.18, 0], [0.04, 0.17, 0], [0.08, 0.1, 0.01]], 0.006, 10, 4), mat('#111'), 0, 0, 0, { parent: g });
      mesh(cone(0.02, 0.05, 8), mat('#111'), 0.08, 0.08, 0.01, { parent: g });
      break;
    case 'beret':
      mesh(sphere(r * 0.75, 24, 12), mat('#212529', { physical: true, rough: 0.9, sheen: 0.8 }), 0.04, 0.02, 0, { parent: g, s: [1, 0.3, 1], rz: -0.2 });
      mesh(cyl(0.008, 0.008, 0.04, 6), mat('#212529'), 0.04, 0.08, 0, { parent: g });
      break;
    case 'bucket':
      mesh(lathe([[r * 0.95, 0], [r * 0.62, 0.05], [r * 0.5, 0.16], [0.0001, 0.17]], 28, 0, 'bucket' + r.toFixed(2)), c1, 0, 0, 0, { parent: g });
      break;
    case 'viking':
      mesh(sphere(r * 0.66, 24, 12), P().silver, 0, 0, 0, { parent: g, s: [1, 0.85, 1] });
      mesh(torus(r * 0.65, 0.018, 8, 28), mat('#8a5a2b'), 0, 0.01, 0, { parent: g, rx: Math.PI / 2 });
      for (const s of [-1, 1]) mesh(tubeAlong([[s * r * 0.55, 0.08, 0], [s * r * 0.95, 0.18, 0], [s * r * 1.0, 0.34, 0]], 0.03, 12, 8), mat('#f1e7d0', { rough: 0.5 }), 0, 0, 0, { parent: g });
      break;
    case 'crown':
      mesh(cyl(r * 0.5, r * 0.5, 0.1, 24, true), P().gold, 0, 0.05, 0, { parent: g });
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; mesh(cone(0.028, 0.08, 6), P().gold, Math.cos(a) * r * 0.48, 0.13, Math.sin(a) * r * 0.48, { parent: g }); mesh(sphere(0.013, 8, 6), mat(['#e03131', '#1c7ed6', '#2f9e44'][i % 3], { physical: true, rough: 0, clearcoat: 1 }), Math.cos(a) * r * 0.5, 0.05, Math.sin(a) * r * 0.5, { parent: g }); }
      break;
    case 'flower':
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; mesh(sphere(0.03, 10, 8), mat('#ffffff'), Math.cos(a) * 0.04, 0.02, Math.sin(a) * 0.04, { parent: g, s: [1, 0.4, 1] }); }
      mesh(sphere(0.025, 10, 8), mat('#ffd43b'), 0, 0.03, 0, { parent: g });
      g.position.x = r * 0.3;
      break;
    case 'wizard': {
      const tip = tubeAlong([[0, 0, 0], [0, 0.2, 0], [0.04, 0.38, 0], [0.16, 0.45, 0.02]], 0.01, 16, 6);
      mesh(cone(r * 0.65, 0.42, 28), mat('#3b2c8f', { physical: true, rough: 0.6, sheen: 0.6 }), 0, 0.2, 0, { parent: g });
      mesh(tip, mat('#3b2c8f'), 0, 0.3, 0, { parent: g });
      mesh(cyl(r * 1.05, r * 1.05, 0.02, 32), mat('#3b2c8f'), 0, 0, 0, { parent: g });
      for (let i = 0; i < 6; i++) mesh(sphere(0.015, 6, 4), mat('#ffd43b', { emissive: '#ffd43b', ei: 1.5 }), Math.cos(i * 2) * r * 0.45 * (1 - i * 0.12), 0.06 + i * 0.05, Math.sin(i * 2) * r * 0.45 * (1 - i * 0.12), { parent: g });
      break;
    }
    case 'tricorne':
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; mesh(rbox(r * 1.3, 0.12, 0.04, 0.02), P().black, Math.cos(a) * r * 0.4, 0.06, Math.sin(a) * r * 0.4, { parent: g, ry: -a + Math.PI / 2, rx: -0.3 }); }
      mesh(sphere(r * 0.55, 18, 10), P().black, 0, 0.02, 0, { parent: g, s: [1, 0.6, 1] });
      mesh(sphere(0.03, 8, 6), P().white, 0, 0.1, r * 0.55, { parent: g });
      break;
    case 'knight':
      mesh(sphere(r * 0.72, 24, 16), P().silver, 0, -0.05, 0, { parent: g, s: [1, 1.1, 1] });
      mesh(rbox(r * 0.9, 0.025, 0.04, 0.008), P().black, 0, -0.06, r * 0.66, { parent: g });
      mesh(tubeAlong([[0, 0.12, -0.05], [0, 0.3, -0.1], [0, 0.32, -0.3]], 0.035, 12, 8), mat('#e03131', { rough: 0.9 }), 0, 0, 0, { parent: g });
      break;
    case 'fishbowl':
      mesh(sphere(r * 1.25, 28, 20), M.glass, 0, -0.18, 0, { parent: g });
      mesh(torus(r * 0.9, 0.04, 10, 28), P().white, 0, -0.5, 0, { parent: g, rx: Math.PI / 2 });
      break;
    case 'halo':
      mesh(torus(r * 0.5, 0.018, 8, 32), mat('#fff3a0', { emissive: '#ffe066', ei: 2.5 }), 0, 0.18, 0, { parent: g, rx: Math.PI / 2 });
      break;
    case 'antennae':
      for (const s of [-1, 1]) {
        mesh(tubeAlong([[s * 0.04, -0.02, 0], [s * 0.08, 0.15, 0], [s * 0.14, 0.26, 0.03]], 0.008, 10, 5), mat('#5fd068'), 0, 0, 0, { parent: g });
        mesh(sphere(0.035, 12, 10), mat('#d0ff6a', { emissive: '#a8ff3a', ei: 2 }), s * 0.14, 0.27, 0.03, { parent: g });
      }
      break;
    case 'ringlight':
      mesh(torus(0.16, 0.02, 8, 32), mat('#ffffff', { emissive: '#ffffff', ei: 2.5 }), 0, 0.25, 0.35, { parent: g });
      break;
    case 'helmet_robot':
      mesh(cyl(0.01, 0.01, 0.16, 6), M.chrome, 0, 0.08, 0, { parent: g });
      mesh(sphere(0.03, 10, 8), mat('#ff3b3b', { emissive: '#ff2020', ei: 2 }), 0, 0.17, 0, { parent: g });
      g.userData.blink = g.children[1];
      break;
    case 'bandana':
      mesh(sphere(r * 0.66, 24, 12), mat('#212529', { rough: 0.8 }), 0, -0.03, 0, { parent: g, s: [1, 0.55, 1] });
      mesh(tubeAlong([[0, 0, -r * 0.6], [0.02, -0.04, -r * 0.8], [0.04, -0.12, -r * 0.85]], 0.02, 8, 5), mat('#212529'), 0, 0, 0, { parent: g });
      break;
    default: break;
  }
  return g;
}
function P() { return pm(); }

const stripeCache = new Map();
function stripeTex(a, b, radial = false) {
  const key = a + b + radial;
  if (stripeCache.has(key)) return stripeCache.get(key);
  const c = TX.makeCanvas(128, 128), x = c.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? b : a; if (radial) x.fillRect(i * 16, 0, 16, 128); else { x.save(); x.translate(0, i * 16); x.fillRect(0, 0, 128, 16); x.restore(); } }
  const t = TX.toTex(c);
  stripeCache.set(key, t);
  return t;
}

function buildHair(kind, r, color) {
  const g = new THREE.Group();
  const m = mat(color, { physical: true, rough: 0.6, sheen: 0.8, sheenColor: '#ffffff' });
  switch (kind) {
    case 'afro':
      for (let i = 0; i < 22; i++) { const a = i * 2.4, y = (i / 22); mesh(sphere(r * 0.32, 10, 8), m, Math.cos(a) * r * 0.55 * Math.sqrt(1 - y * 0.6), 0.02 + y * 0.18, Math.sin(a) * r * 0.55 * Math.sqrt(1 - y * 0.6) - 0.03, { parent: g }); }
      break;
    case 'mohawk':
      for (let i = 0; i < 6; i++) mesh(cone(0.035, 0.14, 8), m, 0, 0.05, (i - 2.5) * 0.05, { parent: g, rx: (i - 2.5) * 0.18 });
      break;
    case 'spikes':
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; mesh(cone(0.03, 0.12, 8), m, Math.cos(a) * r * 0.3, 0.03, Math.sin(a) * r * 0.3, { parent: g, rx: Math.sin(a) * 0.7, rz: -Math.cos(a) * 0.7 }); }
      mesh(cone(0.035, 0.15, 8), m, 0, 0.06, 0, { parent: g });
      break;
    case 'bun':
      mesh(sphere(r * 0.6, 20, 12), m, 0, -0.02, -0.02, { parent: g, s: [1, 0.5, 1] });
      mesh(sphere(0.07, 14, 10), m, 0, 0.1, -0.06, { parent: g });
      break;
    case 'pigtails':
      mesh(sphere(r * 0.6, 20, 12), m, 0, -0.02, -0.02, { parent: g, s: [1, 0.5, 1] });
      for (const s of [-1, 1]) { mesh(sphere(0.06, 12, 10), m, s * r * 0.7, -0.06, -0.04, { parent: g, s: [0.8, 1.4, 0.8] }); mesh(torus(0.02, 0.008, 6, 10), mat('#ff6b8b'), s * r * 0.62, 0.0, -0.04, { parent: g, ry: Math.PI / 2 }); }
      break;
    case 'curl':
      mesh(tubeAlong([[0, 0, 0], [0.03, 0.08, 0.02], [-0.02, 0.12, 0.03], [-0.03, 0.07, 0.04], [0.0, 0.06, 0.05]], 0.012, 24, 6), m, 0, 0, 0, { parent: g });
      break;
    case 'combover':
      for (let i = 0; i < 4; i++) mesh(tubeAlong([[-r * 0.4, -0.02, (i - 1.5) * 0.04], [0, 0.04, (i - 1.5) * 0.04], [r * 0.45, -0.01, (i - 1.5) * 0.04]], 0.006, 12, 4), m, 0, 0, 0, { parent: g });
      break;
    case 'bowl':
      mesh(sphere(r * 0.7, 24, 12, 0), m, 0, -0.04, 0, { parent: g, s: [1, 0.62, 1] });
      break;
    case 'long':
      mesh(sphere(r * 0.66, 22, 14), m, 0, -0.04, -0.03, { parent: g, s: [1, 0.6, 1] });
      mesh(cyl(r * 0.6, r * 0.75, 0.4, 20, true), m, 0, -0.25, -0.08, { parent: g, s: [1, 1, 0.7] });
      break;
    case 'beardfull':
      break;
    default: break;
  }
  return g;
}

// shared blob shadow
let _blobGeo = null, _blobMat = null;
function blobGeo() { return _blobGeo || (_blobGeo = new THREE.CircleGeometry(0.5, 20)); }
function blobMat() {
  if (_blobMat) return _blobMat;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(0.55, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  _blobMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return _blobMat;
}

// ------------- The NPC ---------------
let NPC_ID = 0;
export class JellyNPC {
  constructor(look = randomLook(), opts = {}) {
    this.id = ++NPC_ID;
    this.look = look;
    this.root = new THREE.Group();
    this.root.userData.npc = this;
    this.ghost = !!look.ghost;
    this.floaty = !!look.floaty || this.ghost;
    const geo = bodyGeo(look);
    this.H = geo.userData.H;
    this.prof = geo.userData.f;
    this.R = look.R;
    this.legLen = this.ghost ? 0.12 : look.legLen;
    this.armLen = look.armLen;
    this.mat = makeJellyMaterial(look.color, {
      vertexColors: true, transparent: this.ghost || look.transparent, opacity: this.ghost ? 0.55 : look.opacity ?? 1,
      metal: look.metal ?? 0, rough: look.rough ?? 0.28, rim: look.rim || '#ffffff', rimStr: this.ghost ? 1.2 : 0.55, glow: look.glow ?? 0.12
    });
    this.mat.userData.u.uHeight.value = this.H;
    this.limbMat = makeJellyMaterial(look.color, {
      u: this.mat.userData.u, vertexColors: false, transparent: this.ghost || look.transparent, opacity: this.ghost ? 0.55 : look.opacity ?? 1,
      metal: look.metal ?? 0, rough: look.rough ?? 0.28, rim: look.rim || '#ffffff', rimStr: this.ghost ? 1.2 : 0.55, glow: look.glow ?? 0.12
    });
    this.baseColor = new THREE.Color(look.color);

    // body
    this.body = new THREE.Group();
    this.body.position.y = this.legLen;
    this.root.add(this.body);
    this.bodyMesh = mesh(geo, this.mat, 0, 0, 0, { parent: this.body });
    if (this.ghost) this.bodyMesh.castShadow = false;
    // face anchor
    const tFace = look.shape === 'pear' || look.shape === 'cone' ? 0.72 : look.shape === 'chonk' ? 0.62 : 0.68;
    this.faceT = tFace;
    this.face = new THREE.Group();
    this.body.add(this.face);
    this.faceY = tFace * this.H;
    this.faceR = this.R * this.prof(tFace);
    this.buildFace();
    // top anchor (hats/hair)
    this.top = new THREE.Group();
    this.body.add(this.top);
    const tTop = 0.9;
    this.topY = tTop * this.H;
    this.top.position.y = this.topY;
    const rTop = this.R * this.prof(tTop) * 1.6;
    if (look.hair && look.hair !== 'none') this.top.add(buildHair(look.hair, rTop, look.hairColor));
    if (look.hat && look.hat !== 'none') { this.hat = buildHat(look.hat, rTop, look); this.hat.position.y = 0.02; this.top.add(this.hat); }
    if (look.extraHat) { const h2 = buildHat(look.extraHat, rTop, look); this.top.add(h2); this.hat2 = h2; }
    this.buildBodyAcc();
    // limbs
    const limbMat = this.limbMat;
    this.arms = [new Noodle(limbMat, 0.03, 10, 8, 0.85), new Noodle(limbMat, 0.03, 10, 8, 0.85)];
    this.legs = [new Noodle(limbMat, 0.034, 6, 8, 0.9), new Noodle(limbMat, 0.034, 6, 8, 0.9)];
    for (const a of this.arms) this.root.add(a.mesh);
    if (!this.ghost) for (const l of this.legs) this.root.add(l.mesh);
    const gloveM = look.gloves === '#ffffff' ? pm().glove : mat(look.gloves, { physical: true, rough: 0.4, clearcoat: 0.4 });
    this.hands = [0, 1].map((i) => { const h = mesh(gloveGeo(), gloveM, 0, 0, 0, { parent: this.root }); h.scale.x = i === 0 ? 1 : -1; return h; });
    const shoeM = new PhysMat({ vertexColors: true, color: look.shoes, roughness: 0.35, clearcoat: 0.6 });
    this.shoes = [0, 1].map(() => mesh(shoeGeo(), shoeM, 0, 0, 0, { parent: this.root }));
    if (this.ghost) this.shoes.forEach((s) => (s.visible = false));
    this.buildProp();

    // soft blob shadow (NPCs don't cast into the static shadow map; this is much cheaper and also works on low quality)
    this.blob = new THREE.Mesh(blobGeo(), blobMat());
    this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.012;
    this.blob.scale.setScalar(this.R * 2.6); this.blob.renderOrder = -2;
    this.blob.castShadow = false; this.blob.receiveShadow = false;
    this.root.add(this.blob);
    this.lodT = rand(0, 0.3); this.lodFar = false;

    // hitbox
    const hb = new THREE.Mesh(new THREE.CylinderGeometry(this.R * 1.05, this.R * 1.05, this.H + this.legLen, 10), M.invisible);
    hb.position.y = (this.H + this.legLen) / 2;
    hb.castShadow = false;
    hb.userData.npc = this;
    this.root.add(hb);
    this.hitbox = hb;

    // state
    this.t = rand(0, 10);
    this.phase = 0;
    this.walking = false;
    this.speed = 0;
    this.pose = this.floaty ? 'float' : 'stand';
    this.gesture = null; this.gestureT = 0;
    this.mood = 'neutral';
    this.lookTarget = null;
    this.lookYaw = 0;
    this.squash = 0; this.squashV = 0;
    this.jig = new THREE.Vector3(); this.jigV = new THREE.Vector3();
    this.prevPos = new THREE.Vector3(); this.prevVel = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.firstFrame = true;
    this.rag = null;
    this.tint = 0; this.tintColor = new THREE.Color('#ff2020');
    this.scaleMul = 1;
    this.dizzy = 0;
    this.talkT = 0;
    this.seatH = 0.46;
    this.hoverY = 0;
    this.shoulder = [new THREE.Vector3(), new THREE.Vector3()];
    this.handPos = [new THREE.Vector3(), new THREE.Vector3()];
    this.footPos = [new THREE.Vector3(), new THREE.Vector3()];
    this.blinkT = rand(2, 5);
    // merge the rigid decorations (hat/hair, clothes, face accessories) into a few meshes: an NPC used to be ~35 draw calls
    for (const g of [this.top, this.acc, this.faceAcc]) if (g) bakeLocal(g);
  }

  buildFace() {
    const L = this.look, p = pm();
    this.lodParts = []; // purely decorative bits hidden when the NPC is far from the camera
    const fy = this.faceY, fr = this.faceR;
    const onSurface = (ang, dy, out = 0) => {
      const t = clamp((fy + dy) / this.H, 0.05, 0.95);
      const r = this.R * this.prof(t);
      return new THREE.Vector3(Math.sin(ang) * (r + out), fy + dy, Math.cos(ang) * (r + out));
    };
    this.eyes = [];
    const n = L.eyes;
    const angs = n === 1 ? [0] : n === 2 ? [-L.eyeSpread, L.eyeSpread] : [-L.eyeSpread * 1.2, 0, L.eyeSpread * 1.2];
    angs.forEach((a, i) => {
      let re = L.eyeSize * (n === 1 ? 1.5 : 1) * (i === 1 && n === 2 ? L.eyeMismatch : 1);
      if (n === 3 && i === 1) re *= 1.15;
      const g = new THREE.Group();
      const pos = onSurface(a, n === 3 && i === 1 ? 0.06 : 0, 0.01);
      g.position.copy(pos);
      const outward = new THREE.Vector3(Math.sin(a), 0.08, Math.cos(a)).normalize();
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), outward);
      mesh(sphere(re, 22, 16), p.eyeWhite, 0, 0, 0, { parent: g, s: [1, 1, 0.5], cast: false });
      this.lodParts.push(mesh(torus(re, re * 0.07, 6, 24), p.eyeRim, 0, 0, 0, { parent: g, cast: false }));
      const pupil = mesh(cachedGeo('pupil', () => new THREE.CircleGeometry(1, 20)), p.pupil, 0, 0, re * 0.52, { parent: g, s: re * 0.48, cast: false });
      this.lodParts.push(mesh(sphere(re * 1.0, 18, 12), p.dome, 0, 0, re * 0.12, { parent: g, s: [1, 1, 0.55], cast: false }));
      const spec = mesh(sphere(re * 0.13, 8, 6), mat('#ffffff', { emissive: '#ffffff', ei: 1 }), -re * 0.38, re * 0.38, re * 0.6, { parent: g, s: [1, 1, 0.3], cast: false });
      this.lodParts.push(spec);
      spec.userData.noOutline = true;
      this.face.add(g);
      this.eyes.push({ g, pupil, re, rp: re * 0.48, off: new THREE.Vector2(0, -re * 0.3), vel: new THREE.Vector2(), prevW: new THREE.Vector3(), prevV: new THREE.Vector3(), init: false, lid: null });
    });
    // brows
    this.brows = [];
    if (n === 2 || n === 3) {
      for (const [i, a] of [[0, angs[0]], [1, angs[angs.length - 1]]]) {
        const b = mesh(rbox(0.07, 0.016, 0.02, 0.007), p.brow, 0, 0, 0, { parent: this.face, cast: false });
        const pos = onSurface(a, L.eyeSize * 1.25, 0.015);
        b.position.copy(pos);
        b.rotation.y = a;
        b.userData.side = i === 0 ? -1 : 1;
        this.brows.push(b);
      }
    }
    // mouth
    this.mouth = new THREE.Group();
    const mp = onSurface(0, -L.eyeSize - 0.07, 0.005);
    this.mouth.position.copy(mp);
    this.mouth.rotation.x = -0.15;
    this.face.add(this.mouth);
    this.smile = mesh(torus(0.065, 0.012, 8, 20, Math.PI), p.mouth, 0, 0.03, 0, { parent: this.mouth, rz: Math.PI, cast: false });
    this.open = new THREE.Group(); this.mouth.add(this.open);
    mesh(sphere(0.07, 18, 12), p.mouth, 0, 0, -0.01, { parent: this.open, s: [1, 0.65, 0.35], cast: false });
    mesh(sphere(0.04, 12, 8), p.tongue, 0, -0.02, 0.008, { parent: this.open, s: [1, 0.5, 0.5], cast: false });
    if (L.mouth === 'teeth' || L.mouth === 'buck') {
      const tw = L.mouth === 'buck' ? 0.026 : 0.09;
      mesh(rbox(tw, 0.022, 0.014, 0.005), p.teeth, 0, 0.028, 0.012, { parent: this.open, cast: false });
      if (L.mouth === 'buck') mesh(rbox(tw, 0.022, 0.014, 0.005), p.teeth, 0.028, 0.028, 0.012, { parent: this.open, cast: false });
    }
    if (L.fangs) for (const s of [-1, 1]) mesh(cone(0.009, 0.03, 6), p.teeth, s * 0.03, 0.01, 0.014, { parent: this.open, rx: Math.PI, cast: false });
    this.openAmt = L.mouth === 'tongue' ? 0.6 : 0;
    const fa = new THREE.Group(); this.face.add(fa); this.faceAcc = fa; // rigid face accessories, merged after building
    // nose
    const nz = onSurface(0, -L.eyeSize * 0.35, 0);
    if (L.nose === 'ball') mesh(sphere(0.035, 14, 10), mat('#ff8787', { physical: true, rough: 0.3, clearcoat: 1 }), nz.x, nz.y, nz.z + 0.02, { parent: fa });
    if (L.nose === 'button') mesh(sphere(0.022, 12, 8), this.limbMat, nz.x, nz.y, nz.z + 0.012, { parent: fa });
    if (L.nose === 'long') mesh(cone(0.025, 0.14, 12), this.limbMat, nz.x, nz.y, nz.z + 0.06, { parent: fa, rx: Math.PI / 2 + 0.2 });
    if (L.nose === 'pig') { const pn = mesh(cyl(0.035, 0.035, 0.03, 16), mat('#ffa8c5', { physical: true, rough: 0.4 }), nz.x, nz.y, nz.z + 0.012, { parent: fa, rx: Math.PI / 2 }); for (const s of [-1, 1]) mesh(sphere(0.008, 6, 4), mat('#7a2a40'), s * 0.012, 0.016, 0, { parent: pn }); }
    if (L.face === 'clownnose' || L.clownNose) mesh(sphere(0.05, 16, 12), mat('#ff1f1f', { physical: true, rough: 0.15, clearcoat: 1 }), nz.x, nz.y, nz.z + 0.035, { parent: fa });
    // blush
    if (L.blush && n !== 1) for (const s of [-1, 1]) { const bp = onSurface(s * (L.eyeSpread + 0.12), -L.eyeSize - 0.02, 0.006); const b = mesh(cachedGeo('blush', () => new THREE.CircleGeometry(0.035, 16)), p.blush, bp.x, bp.y, bp.z, { parent: fa, cast: false }); b.rotation.y = s * (L.eyeSpread + 0.12); this.lodParts.push(b); }
    // face accessories
    const ey = L.eyeSize;
    const eyePos = this.eyes.map((e) => e.g.position);
    const F = L.face;
    if ((F === 'glasses' || F === 'sunglasses' || F === 'heartglasses') && n >= 2) {
      const lensM = F === 'sunglasses' ? p.sunLens : F === 'heartglasses' ? mat('#ff4d8b', { physical: true, rough: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 }) : p.lens;
      const frameM = F === 'glasses' ? mat('#2b1d16', { physical: true, rough: 0.3, clearcoat: 1 }) : p.black;
      for (const e of [this.eyes[0], this.eyes[this.eyes.length - 1]]) {
        const fr2 = new THREE.Group(); fr2.position.copy(e.g.position); fr2.quaternion.copy(e.g.quaternion); fr2.translateZ(e.re * 0.62);
        mesh(torus(e.re * 1.15, 0.008, 6, 24), frameM, 0, 0, 0, { parent: fr2, cast: false });
        mesh(cachedGeo('lensdisc', () => new THREE.CircleGeometry(1, 24)), lensM, 0, 0, 0.002, { parent: fr2, s: e.re * 1.12, cast: false });
        fa.add(fr2);
      }
      const a = eyePos[0], b = eyePos[eyePos.length - 1];
      mesh(tubeAlong([[a.x + 0.06, a.y + 0.01, a.z + 0.06], [0, a.y + 0.03, (a.z + b.z) / 2 + 0.085], [b.x - 0.06, b.y + 0.01, b.z + 0.06]], 0.006, 8, 4), frameM, 0, 0, 0, { parent: fa, cast: false });
    }
    if (F === 'monocle' && n >= 1) {
      const e = this.eyes[this.eyes.length - 1];
      const fr2 = new THREE.Group(); fr2.position.copy(e.g.position); fr2.quaternion.copy(e.g.quaternion); fr2.translateZ(e.re * 0.62);
      mesh(torus(e.re * 1.2, 0.007, 6, 24), p.gold, 0, 0, 0, { parent: fr2 });
      mesh(cachedGeo('lensdisc', () => new THREE.CircleGeometry(1, 24)), p.lens, 0, 0, 0.002, { parent: fr2, s: e.re * 1.15, cast: false });
      mesh(tubeAlong([[e.re * 1.2, 0, 0], [e.re * 1.5, -0.1, 0.02], [e.re * 1.2, -0.22, 0.04]], 0.002, 10, 3), p.gold, 0, 0, 0, { parent: fr2, cast: false });
      fa.add(fr2);
    }
    if (F === 'mustache' || F === 'walrus' || L.mustache) {
      const mm = mat(L.hairColor || '#3b2314', { physical: true, rough: 0.7, sheen: 0.6 });
      const m2 = new THREE.Group(); m2.position.copy(onSurface(0, -ey * 0.75, 0.012)); fa.add(m2);
      if (F === 'walrus') mesh(capsule(0.03, 0.12, 4, 10), mm, 0, 0, 0, { parent: m2, rz: Math.PI / 2, s: [1, 1, 0.6] });
      else for (const s of [-1, 1]) mesh(tubeAlong([[0, 0, 0], [s * 0.05, -0.012, 0.004], [s * 0.09, 0.012, 0], [s * 0.1, 0.035, -0.008]], 0.013, 14, 6), mm, 0, 0, 0, { parent: m2 });
    }
    if (F === 'beard' || L.beard) {
      const bm = mat(L.beardColor || L.hairColor || '#3b2314', { physical: true, rough: 0.8, sheen: 0.7 });
      const bp = onSurface(0, -ey - 0.13, -0.02);
      mesh(sphere(0.12, 16, 12), bm, bp.x, bp.y, bp.z, { parent: fa, s: [1.1, L.beardLong ? 1.9 : 1.1, 0.6] });
    }
    if (F === 'freckles') for (let i = 0; i < 8; i++) { const s = i < 4 ? -1 : 1; const fp = onSurface(s * (L.eyeSpread + 0.05 + (i % 2) * 0.05), -ey - 0.01 - (i % 3) * 0.015, 0.004); this.lodParts.push(mesh(sphere(0.006, 4, 3), mat('#a0522d'), fp.x, fp.y, fp.z, { parent: fa, cast: false })); }
    if (L.eyepatch && n >= 2) {
      const e = this.eyes[0];
      const pg = new THREE.Group(); pg.position.copy(e.g.position); pg.quaternion.copy(e.g.quaternion); pg.translateZ(e.re * 0.7);
      mesh(cachedGeo('lensdisc', () => new THREE.CircleGeometry(1, 24)), p.black, 0, 0, 0, { parent: pg, s: e.re * 1.1 });
      fa.add(pg);
      mesh(torus(this.faceR * 1.02, 0.006, 4, 40), p.black, 0, this.faceY + 0.03, 0, { parent: this.body, rx: Math.PI / 2 - 0.25, cast: false });
      e.g.visible = false;
    }
  }

  buildBodyAcc() {
    const L = this.look, H = this.H, R = this.R, f = this.prof;
    const rAt = (t) => R * f(t);
    const cm = mat(L.cloth, { physical: true, rough: 0.55, sheen: 0.5, sheenColor: '#ffffff' });
    const cm2 = mat(L.cloth2, { physical: true, rough: 0.5, sheen: 0.4 });
    const band = (t0, t1, m, grow = 1.04) => {
      const pts = [];
      for (let i = 0; i <= 8; i++) { const t = t0 + (t1 - t0) * (i / 8); pts.push([rAt(t) * grow + 0.004, t * H]); }
      const g = lathe(pts, 32);
      return mesh(g, m, 0, 0, 0, { parent: acc });
    };
    const acc = new THREE.Group(); this.body.add(acc); this.acc = acc; // rigid accessories, merged after building
    const B = L.body;
    if (B === 'pants' || B === 'overalls' || L.pants) band(0.02, 0.32, cm);
    if (B === 'skirt') { const pts = [[rAt(0.33) * 1.03, 0.33 * H], [rAt(0.12) * 1.35, 0.1 * H]]; mesh(lathe([...pts.reverse()], 32), cm, 0, 0, 0, { parent: acc }); }
    if (B === 'belt') { band(0.3, 0.35, mat('#3b2314', { rough: 0.5 })); const bp = new THREE.Vector3(0, 0.325 * H, rAt(0.325) * 1.05); mesh(rbox(0.07, 0.05, 0.015, 0.005), pm().gold, bp.x, bp.y, bp.z, { parent: acc }); }
    if (B === 'overalls') for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 6; i++) { const t = 0.3 + i * 0.07; const a = s * 0.45; pts.push(new THREE.Vector3(Math.sin(a) * rAt(t) * 1.05, t * H, Math.cos(a) * rAt(t) * 1.05)); } mesh(tubeAlong(pts, 0.018, 10, 5), cm, 0, 0, 0, { parent: acc }); }
    if (B === 'tie') { const tp = rAt(0.55); const tg = new THREE.Group(); tg.position.set(0, 0.58 * H, tp * 1.03); acc.add(tg); mesh(rbox(0.06, 0.04, 0.02, 0.008), cm2, 0, 0, 0, { parent: tg }); mesh(cachedGeo('tieBody', () => { const s = new THREE.Shape(); s.moveTo(-0.025, 0); s.lineTo(0.025, 0); s.lineTo(0.04, -0.22); s.lineTo(0, -0.27); s.lineTo(-0.04, -0.22); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }); }), cm2, 0, -0.01, -0.005, { parent: tg, rx: -0.15 }); }
    if (B === 'bowtie' || L.bowtie) { const tp = rAt(0.58); const tg = new THREE.Group(); tg.position.set(0, 0.6 * H, tp * 1.03); acc.add(tg); for (const s of [-1, 1]) mesh(cone(0.035, 0.07, 4), L.bowtie ? pm().black : cm2, s * 0.035, 0, 0, { parent: tg, rz: s * Math.PI / 2 }); mesh(sphere(0.016, 8, 6), L.bowtie ? pm().black : cm2, 0, 0, 0.005, { parent: tg }); }
    if (B === 'scarf') { band(0.56, 0.62, cm2, 1.12); mesh(rbox(0.07, 0.24, 0.02, 0.01), cm2, 0.08, 0.5 * H, rAt(0.5) * 1.06, { parent: acc, rz: 0.15 }); }
    if (B === 'necklace' || L.goldChain) { const t = 0.6; const r = rAt(t) * 1.03; for (let i = 0; i < 14; i++) { const a = -1.2 + i / 13 * 2.4; mesh(sphere(L.goldChain ? 0.02 : 0.016, 8, 6), L.goldChain ? pm().gold : mat('#fffdf0', { physical: true, rough: 0.1, clearcoat: 1 }), Math.sin(a) * r, t * H - Math.cos(a) * 0.07 + 0.07, Math.cos(a) * r, { parent: acc }); } }
    if (B === 'tutu') { mesh(lathe([[rAt(0.3) * 1.02, 0.34 * H], [rAt(0.3) * 1.7, 0.27 * H], [rAt(0.3) * 1.65, 0.25 * H], [rAt(0.3) * 1.02, 0.28 * H]], 40), mat('#ffb3d9', { physical: true, rough: 0.5, sheen: 1, side: THREE.DoubleSide }), 0, 0, 0, { parent: acc }); }
    if (B === 'apron') { mesh(rbox(rAt(0.4) * 1.3, 0.38 * H, 0.02, 0.02), mat('#ffffff', { rough: 0.7 }), 0, 0.32 * H, rAt(0.35) * 0.95, { parent: acc, rx: -0.12 }); }
    if (B === 'backpack') { mesh(rbox(0.3, 0.32, 0.14, 0.05), cm2, 0, 0.5 * H, -rAt(0.5) - 0.05, { parent: acc }); mesh(rbox(0.22, 0.12, 0.06, 0.03), cm, 0, 0.42 * H, -rAt(0.45) - 0.13, { parent: acc }); }
    if (L.cape) { const cg = cachedGeo('cape', () => { const g = new THREE.PlaneGeometry(0.6, 0.8, 6, 8); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 6) * 0.03 - Math.pow(p.getX(i), 2) * 0.5); g.computeVertexNormals(); g.translate(0, -0.4, 0); return g; }); this.cape = mesh(cg, mat(L.cape, { physical: true, rough: 0.5, sheen: 0.7, side: THREE.DoubleSide }), 0, 0.7 * H, -rAt(0.6) - 0.04, { parent: acc }); this.cape.userData.noBake = true; }
    if (L.trenchcoat) { band(0.0, 0.85, mat('#8a6a3a', { rough: 0.7 }), 1.07); for (let i = 0; i < 3; i++) mesh(sphere(0.015, 8, 6), pm().black, 0.04, (0.3 + i * 0.15) * H, rAt(0.3 + i * 0.15) * 1.08, { parent: acc }); }
    if (L.suit) { band(0.05, 0.68, mat(L.suit, { physical: true, rough: 0.55, sheen: 0.3 }), 1.035); mesh(rbox(0.14, 0.3 * H, 0.02, 0.01), mat('#ffffff'), 0, 0.52 * H, rAt(0.52) * 1.02, { parent: acc }); }
    if (L.armor) { band(0.1, 0.7, pm().silver, 1.05); }
    if (L.stripes) { for (let i = 0; i < 5; i++) band(0.12 + i * 0.12, 0.17 + i * 0.12, pm().black, 1.02); }
    if (L.dogEars) for (const s of [-1, 1]) mesh(sphere(0.09, 14, 10), mat('#7a4a25', { physical: true, rough: 0.6, sheen: 1 }), s * rAt(0.85) * 0.95, 0.8 * H, 0, { parent: acc, s: [0.45, 1.3, 0.8], rz: s * 0.35 });
    if (L.fur) {
      const fm = mat(L.color, { physical: true, rough: 0.8, sheen: 1, sheenColor: '#ffffff' });
      const g = cachedGeo('fur' + L.shape + H.toFixed(2), () => {
        const parts = [];
        for (let i = 0; i < 90; i++) { const t = 0.1 + Math.random() * 0.8, a = Math.random() * TAU; const r = rAt(t); const c = new THREE.ConeGeometry(0.03, 0.09, 4); c.rotateX(Math.PI / 2); c.lookAt(new THREE.Vector3(Math.sin(a), 0.3, Math.cos(a))); c.translate(Math.sin(a) * r, t * H, Math.cos(a) * r); parts.push(c.toNonIndexed()); }
        return mergeGeometries(parts);
      });
      mesh(g, fm, 0, 0, 0, { parent: acc });
    }
  }

  buildProp() {
    const L = this.look;
    this.prop = null;
    const g = new THREE.Group();
    switch (L.prop) {
      case 'balloon': {
        const col = pick(['#ff3b3b', '#3b82f6', '#ffd23f', '#22c55e', '#e64980']);
        mesh(sphere(0.13, 20, 16), mat(col, { physical: true, rough: 0.15, clearcoat: 1 }), 0, 0.75, 0, { parent: g, s: [1, 1.15, 1] });
        mesh(cone(0.015, 0.03, 8), mat(col), 0, 0.6, 0, { parent: g, rx: Math.PI });
        mesh(cachedGeo('bstring', () => tubeAlong([[0, 0, 0], [0.03, 0.2, 0], [-0.02, 0.4, 0], [0, 0.6, 0]], 0.002, 16, 3)), pm().white, 0, 0, 0, { parent: g, cast: false });
        this.balloon = g;
        break;
      }
      case 'phone': mesh(rbox(0.06, 0.11, 0.012, 0.008), pm().black, 0, 0.05, 0, { parent: g }); mesh(new THREE.PlaneGeometry(0.05, 0.09), mat('#4cc9f0', { emissive: '#4cc9f0', ei: 1 }), 0, 0.05, 0.007, { parent: g, cast: false }); break;
      case 'newspaper': mesh(rbox(0.22, 0.28, 0.01, 0.003), new THREE.MeshStandardMaterial({ map: TX.labelTex('DAILY CHAOS', '#f4f1e8', '#222', 256, 256, 30), roughness: 0.9 }), 0, 0.1, 0, { parent: g }); break;
      case 'coffee': mesh(cyl(0.035, 0.028, 0.1, 16), mat('#f4f0e6'), 0, 0.05, 0, { parent: g }); mesh(cyl(0.037, 0.037, 0.02, 16), mat('#6b3b1f'), 0, 0.105, 0, { parent: g }); break;
      case 'purse': mesh(rbox(0.16, 0.12, 0.06, 0.02), mat(L.cloth2, { physical: true, rough: 0.3, clearcoat: 0.8 }), 0, -0.08, 0, { parent: g }); mesh(torus(0.05, 0.006, 6, 16, Math.PI), pm().gold, 0, -0.02, 0, { parent: g }); break;
      case 'flower': mesh(cyl(0.004, 0.004, 0.2, 5), mat('#2f9e44'), 0, 0.1, 0, { parent: g }); for (let i = 0; i < 5; i++) mesh(sphere(0.022, 8, 6), mat('#ff6b8b'), Math.cos(i * 1.26) * 0.025, 0.21, Math.sin(i * 1.26) * 0.025, { parent: g }); break;
      case 'clipboard': mesh(rbox(0.2, 0.28, 0.012, 0.005), mat('#8a5a2b', { rough: 0.6 }), 0, 0.08, 0, { parent: g }); mesh(new THREE.PlaneGeometry(0.17, 0.22), new THREE.MeshStandardMaterial({ map: TX.labelTex('INSPECTION ✓✗', '#fff', '#222', 256, 256, 28) }), 0, 0.07, 0.007, { parent: g, cast: false }); mesh(rbox(0.07, 0.02, 0.015, 0.004), pm().silver, 0, 0.21, 0.004, { parent: g }); break;
      case 'notepad': mesh(rbox(0.1, 0.14, 0.012, 0.004), mat('#fff8d8'), 0, 0.06, 0, { parent: g }); mesh(cyl(0.004, 0.004, 0.16, 5), mat('#ffd43b'), 0.07, 0.07, 0.02, { parent: g, rz: 0.4 }); break;
      case 'camera': mesh(rbox(0.14, 0.09, 0.07, 0.015), pm().black, 0, 0.04, 0, { parent: g }); mesh(cyl(0.03, 0.03, 0.05, 16), pm().black, 0, 0.04, 0.05, { parent: g, rx: Math.PI / 2 }); mesh(cyl(0.024, 0.024, 0.01, 16), M.glassDark, 0, 0.04, 0.076, { parent: g, rx: Math.PI / 2 }); break;
      case 'wand': mesh(cyl(0.006, 0.008, 0.3, 6), mat('#4a2a14'), 0, 0.12, 0, { parent: g }); mesh(sphere(0.02, 8, 6), mat('#fff3a0', { emissive: '#ffe066', ei: 3 }), 0, 0.28, 0, { parent: g }); this.wandTip = g.children[1]; break;
      case 'club': mesh(cyl(0.05, 0.02, 0.4, 10), mat('#8a5a2b', { rough: 0.8 }), 0, 0.15, 0, { parent: g }); break;
      case 'sword': mesh(rbox(0.04, 0.55, 0.008, 0.003), pm().silver, 0, 0.32, 0, { parent: g }); mesh(rbox(0.14, 0.02, 0.025, 0.006), pm().gold, 0, 0.05, 0, { parent: g }); mesh(cyl(0.012, 0.012, 0.08, 6), mat('#4a2a14'), 0, 0.0, 0, { parent: g }); break;
      case 'brain': mesh(sphere(0.07, 14, 10), mat('#ff9ab0', { physical: true, rough: 0.3, clearcoat: 0.8 }), 0, 0.05, 0, { parent: g, s: [1.2, 0.9, 1] }); break;
      case 'mic': mesh(cyl(0.012, 0.008, 0.12, 8), pm().black, 0, 0.05, 0, { parent: g }); mesh(sphere(0.03, 10, 8), pm().silver, 0, 0.12, 0, { parent: g }); break;
      case 'walker': break;
      default: return;
    }
    this.prop = g;
    this.root.add(g);
  }

  setTint(color, amt) { this.tintColor.set(color); this.tint = amt; }

  // ---------- emotes / talk ----------
  emote(type) {
    const hp = this.headWorld(tv);
    const fx = G.fx;
    if (!fx) return;
    if (type === 'heart') fx.burst('heart', hp, 4, { spread: 0.15 });
    if (type === 'angry') { fx.burst('anger', hp, 3, { spread: 0.2 }); fx.burst('darksmoke', hp, 2, { spread: 0.1, size: 0.6 }); }
    if (type === 'steam') fx.burst('steam', hp, 4, { spread: 0.12, size: 1.5, speed: 2 });
    if (type === 'sparkle') fx.burst('sparkle', hp, 6, { spread: 0.25 });
    if (type === 'zzz') fx.burst('zzz', hp, 1, { spread: 0.05 });
    if (type === 'note') fx.burst('note', hp, 2, { spread: 0.2 });
    if (type === 'sweat') fx.burst('water', hp, 3, { spread: 0.2 });
  }
  talk(dur = 1.2) { this.talkT = dur; }

  headWorld(out = new THREE.Vector3()) {
    out.set(0, this.H + 0.15, 0);
    return this.body.localToWorld(out);
  }

  // ---------- ragdoll ----------
  ragdoll(impulse = new THREE.Vector3(0, 3, 0), spin = 1) {
    if (this.rag) { for (const p of this.rag.pts) p.prev.addScaledVector(impulse, -1 / 60); this.rag.t = Math.min(this.rag.t, 0.5); return; }
    this.root.updateMatrixWorld(true);
    const pts = [];
    const add = (local, rad) => { const w = this.root.localToWorld(local.clone()); pts.push({ p: w, prev: w.clone(), rad }); };
    add(new THREE.Vector3(0, this.legLen + this.body.position.y - this.legLen + this.H, 0), this.R * 0.8); // top
    add(new THREE.Vector3(0, this.body.position.y, 0), this.R * 0.8);   // bottom
    add(this.handPos[0].clone(), 0.05); add(this.handPos[1].clone(), 0.05);
    add(this.footPos[0].clone(), 0.04); add(this.footPos[1].clone(), 0.04);
    const dt = 1 / 60;
    pts.forEach((p, i) => {
      const imp = impulse.clone().multiplyScalar(1 + (i === 0 ? 0.4 : 0) + Math.random() * 0.3);
      p.prev.addScaledVector(imp, -dt);
      if (i === 0) p.prev.add(new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).multiplyScalar(spin * dt * 2));
    });
    this.body.rotation.set(0, 0, 0);
    this.lookYaw = 0;
    this.rag = { pts, t: 0, L: this.H * 0.9, fwd: new THREE.Vector3(Math.sin(this.root.rotation.y), 0, Math.cos(this.root.rotation.y)), getUp: 0, yaw: this.root.rotation.y };
    this.mood = 'surprised';
    this.walking = false;
    G.meta && (G.meta.ragdolls = (G.meta.ragdolls || 0) + 1);
  }

  updateRagdoll(dt) {
    const R = this.rag;
    R.t += dt;
    const g = -9.8 * (G.mods ? G.mods.gravity : 1);
    const damping = 0.995;
    for (const p of R.pts) {
      const vx = (p.p.x - p.prev.x) * damping, vy = (p.p.y - p.prev.y) * damping, vz = (p.p.z - p.prev.z) * damping;
      p.prev.copy(p.p);
      p.p.x += vx; p.p.y += vy + g * dt * dt; p.p.z += vz;
    }
    const [top, bot, hl, hr, fl, fr] = R.pts;
    for (let it = 0; it < 4; it++) {
      // body segment
      tv.subVectors(top.p, bot.p);
      const d = tv.length() || 0.001;
      const diff = (d - R.L) / d * 0.5;
      top.p.addScaledVector(tv, -diff); bot.p.addScaledVector(tv, diff);
      const axis = tv.subVectors(top.p, bot.p).normalize();
      const side = tv2.crossVectors(axis, R.fwd);
      if (side.lengthSq() < 0.001) side.set(1, 0, 0);
      side.normalize();
      const sh = (s) => bot.p.clone().addScaledVector(axis, R.L * 0.55).addScaledVector(side, s * this.R * 0.9);
      const hip = (s) => bot.p.clone().addScaledVector(side, s * this.R * 0.4);
      const rope = (pt, anchor, len) => { const v = pt.p.clone().sub(anchor); const l = v.length(); if (l > len) pt.p.copy(anchor).addScaledVector(v, len / l); };
      rope(hl, sh(1), this.armLen); rope(hr, sh(-1), this.armLen);
      rope(fl, hip(1), this.legLen * 1.6 + 0.05); rope(fr, hip(-1), this.legLen * 1.6 + 0.05);
      for (const p of R.pts) {
        if (p.p.y < p.rad) {
          p.p.y = p.rad;
          const fx2 = (p.p.x - p.prev.x), fz = (p.p.z - p.prev.z);
          p.prev.x = p.p.x - fx2 * 0.8; p.prev.z = p.p.z - fz * 0.8;
          if (p.prev.y < p.p.y) p.prev.y = p.p.y + (p.prev.y - p.p.y) * -0.3;
        }
        const b = G.world ? G.world.bounds : null;
        if (b) { p.p.x = clamp(p.p.x, b.minX + p.rad, b.maxX - p.rad); p.p.z = clamp(p.p.z, b.minZ + p.rad, b.maxZ - p.rad); }
      }
    }
    // apply to transforms
    const axis = tv.subVectors(top.p, bot.p).normalize();
    const fwd = tv2.copy(R.fwd).addScaledVector(axis, -R.fwd.dot(axis));
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, 1).addScaledVector(axis, -axis.z);
    fwd.normalize();
    R.fwd.copy(fwd);
    const right = new THREE.Vector3().crossVectors(axis, fwd).normalize();
    tm.makeBasis(right, axis, fwd);
    this.root.quaternion.setFromRotationMatrix(tm);
    this.root.position.copy(bot.p).addScaledVector(axis, -this.legLen);
    this.body.position.y = this.legLen;
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      this.handPos[i].copy(R.pts[2 + i].p); this.root.worldToLocal(this.handPos[i]);
      this.footPos[i].copy(R.pts[4 + i].p); this.root.worldToLocal(this.footPos[i]);
    }
    const speed = top.p.distanceTo(top.prev) / dt;
    if ((R.t > 2.2 && speed < 0.4) || R.t > 5) this.endRagdoll();
  }

  endRagdoll() {
    const R = this.rag;
    const bot = R.pts[1].p;
    this.rag = null;
    const startPos = this.root.position.clone(), startQ = this.root.quaternion.clone();
    const yaw = Math.atan2(R.fwd.x, R.fwd.z);
    const endQ = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    this.gettingUp = { t: 0, startPos, startQ, endQ, endPos: new THREE.Vector3(bot.x, 0, bot.z) };
    this.dizzy = 2.2;
    this.mood = 'dizzy';
  }

  // ---------- main update ----------
  update(dt) {
    this.t += dt;
    // level of detail: tiny decorative face parts are invisible from across the room anyway
    if ((this.lodT -= dt) <= 0 && G.camera) {
      this.lodT = 0.3;
      const far = G.camera.position.distanceToSquared(this.root.position) > 30; // ~5.5 m
      if (far !== this.lodFar) { this.lodFar = far; for (const m of this.lodParts) m.visible = !far; }
    }
    const u = this.mat.userData.u;
    u.uTime.value = this.t;
    if (this.rag) { this.updateRagdoll(dt); this.updateFace(dt); this.updateLimbs(dt, true); this.updateJelly(dt); return; }
    if (this.gettingUp) {
      const gu = this.gettingUp; gu.t += dt;
      const k = clamp(gu.t / 0.6);
      const e = k * k * (3 - 2 * k);
      this.root.position.lerpVectors(gu.startPos, gu.endPos, e);
      this.root.quaternion.slerpQuaternions(gu.startQ, gu.endQ, e);
      if (k >= 1) { this.gettingUp = null; this.root.rotation.set(0, Math.atan2(2 * (gu.endQ.w * gu.endQ.y), 1 - 2 * gu.endQ.y * gu.endQ.y), 0); this.squashV = -3; }
    }
    const S = this.scaleMul * (G.mods ? G.mods.npcScale : 1);
    this.root.scale.setScalar(damp(this.root.scale.x, S, 6, dt));
    const hs = G.mods ? G.mods.headScale : 1;
    this.face.scale.setScalar(damp(this.face.scale.x, hs, 5, dt));
    this.top.scale.setScalar(damp(this.top.scale.x, hs, 5, dt));

    // pose
    let bodyY = this.legLen;
    if (this.pose === 'sit') bodyY = this.seatH;
    if (this.pose === 'float' || this.floaty) { this.hoverY = 0.25 + Math.sin(this.t * 2) * 0.06; bodyY = this.legLen + this.hoverY; }
    if (this.pose === 'lie') bodyY = 0.1;
    // walking bounce
    if (this.walking) {
      this.phase += dt * (5 + this.speed * 4.5);
      const bounce = Math.abs(Math.sin(this.phase)) * 0.06 * Math.min(1, this.speed);
      bodyY += bounce;
      if (Math.cos(this.phase) * Math.cos(this.phase - dt * 9) < 0) this.squashV -= 1.2;
    }
    // gestures
    if (this.gesture === 'dance') { bodyY += Math.abs(Math.sin(this.t * 7)) * 0.1; this.body.rotation.z = Math.sin(this.t * 3.5) * 0.18; }
    else if (this.gesture === 'panic') { bodyY += Math.abs(Math.sin(this.t * 14)) * 0.05; this.body.rotation.z = Math.sin(this.t * 25) * 0.08; }
    else if (this.gesture === 'cower') { this.squash = damp(this.squash, 0.25, 8, dt); }
    else if (this.gesture === 'cheer') { bodyY += Math.abs(Math.sin(this.t * 9)) * 0.12; }
    else this.body.rotation.z = damp(this.body.rotation.z, this.walking ? Math.sin(this.phase) * 0.06 : 0, 8, dt);
    this.body.position.y = damp(this.body.position.y, bodyY, this.pose === 'sit' ? 10 : 14, dt);
    this.body.rotation.x = damp(this.body.rotation.x, this.walking ? 0.12 * Math.min(1, this.speed) : this.pose === 'sit' ? -0.05 : 0, 6, dt);
    // look at target (rotate body around y)
    let targetYaw = 0;
    if (this.lookTarget) {
      this.root.getWorldPosition(tv);
      const dx = this.lookTarget.x - tv.x, dz = this.lookTarget.z - tv.z;
      const ang = Math.atan2(dx, dz) - this.root.rotation.y;
      let a = ang; while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU;
      targetYaw = clamp(a, -0.9, 0.9);
    }
    if (this.gesture === 'dance') targetYaw = Math.sin(this.t * 2) * 0.8;
    this.lookYaw = damp(this.lookYaw, targetYaw, 5, dt);
    this.body.rotation.y = this.lookYaw;
    // squash spring
    const sk = 180, sd = 10;
    this.squashV += (-sk * this.squash - sd * this.squashV) * dt;
    this.squash += this.squashV * dt;
    if (this.gesture !== 'cower') this.squash = clamp(this.squash, -0.3, 0.3);
    const sq = this.squash;
    this.body.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
    // tint
    this.mat.color.copy(this.baseColor).lerp(this.tintColor, this.tint);
    if (G.mods && G.mods.zombieTint) this.mat.color.lerp(ZOMBIE, 0.6);
    this.limbMat.color.copy(this.mat.color);
    if (this.hat && this.hat.userData.spin) this.hat.userData.spin.rotation.y += dt * (8 + this.speed * 20);
    if (this.cape) this.cape.rotation.x = -0.1 - Math.min(1, this.speed) * 0.6 + Math.sin(this.t * 6) * 0.05;
    if (this.dizzy > 0) {
      this.dizzy -= dt;
      if (Math.random() < dt * 8) { const hp = this.headWorld(tv); hp.y += 0.05; hp.x += Math.cos(this.t * 6) * 0.2; hp.z += Math.sin(this.t * 6) * 0.2; G.fx && G.fx.spawn('star', hp, { speed: 0.2 }); }
      if (this.dizzy <= 0 && this.mood === 'dizzy') this.mood = 'neutral';
    }
    this.updateJelly(dt);
    this.updateFace(dt);
    this.updateLimbs(dt, false);
    // keep the click hitbox wrapped around the body (sitting / floating raise it)
    this.hitbox.position.y = this.body.position.y - this.legLen + (this.H + this.legLen) / 2;
  }

  updateJelly(dt) {
    // spring jiggle from acceleration
    this.root.getWorldPosition(tv);
    if (this.firstFrame) { this.prevPos.copy(tv); this.firstFrame = false; }
    const v = tv2.subVectors(tv, this.prevPos).divideScalar(Math.max(dt, 1e-3));
    this.prevPos.copy(tv);
    const acc = v.clone().sub(this.prevVel).divideScalar(Math.max(dt, 1e-3));
    this.prevVel.copy(v);
    this.vel.copy(v);
    acc.clampLength(0, 40);
    // to local
    tq.copy(this.root.quaternion).invert();
    acc.applyQuaternion(tq);
    const k = 90, d = 7;
    this.jigV.x += (-k * this.jig.x - d * this.jigV.x - acc.x * 0.6) * dt;
    this.jigV.y += (-k * this.jig.y - d * this.jigV.y - acc.y * 0.3) * dt;
    this.jigV.z += (-k * this.jig.z - d * this.jigV.z - acc.z * 0.6) * dt;
    if (this.gesture === 'dance') this.jigV.x += Math.sin(this.t * 7) * dt * 6;
    this.jig.addScaledVector(this.jigV, dt);
    this.jig.clampLength(0, 0.12);
    const u = this.mat.userData.u;
    u.uJiggle.value.copy(this.jig);
    u.uWobble.value = 0.004 + Math.min(0.02, this.jig.length() * 0.15);
    const fh = this.faceT * this.faceT;
    this.face.position.copy(this.jig).multiplyScalar(fh);
    this.top.position.set(this.jig.x * 0.81, this.topY + this.jig.y * 0.81, this.jig.z * 0.81);
  }

  updateFace(dt) {
    const L = this.look;
    // googly pupils
    this.face.updateMatrixWorld(true);
    const grav = G.mods ? -9.8 * G.mods.gravity : -9.8;
    for (const e of this.eyes) {
      e.g.getWorldPosition(tv);
      if (!e.init) { e.prevW.copy(tv); e.init = true; }
      const vel = tv2.subVectors(tv, e.prevW).divideScalar(Math.max(dt, 1e-3));
      e.prevW.copy(tv);
      const acc = vel.clone().sub(e.prevV).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 60);
      e.prevV.copy(vel);
      const F = new THREE.Vector3(0, grav, 0).sub(acc);
      e.g.getWorldQuaternion(tq);
      F.applyQuaternion(tq.invert());
      const s = 0.06;
      e.vel.x += F.x * s * dt; e.vel.y += F.y * s * dt;
      e.vel.multiplyScalar(Math.exp(-2.5 * dt));
      e.off.addScaledVector(e.vel, dt * 4);
      const maxR = e.re - e.rp - e.re * 0.04;
      const l = e.off.length();
      if (l > maxR) {
        const nx = e.off.x / l, ny = e.off.y / l;
        e.off.set(nx * maxR, ny * maxR);
        const vn = e.vel.x * nx + e.vel.y * ny;
        if (vn > 0) { e.vel.x -= 1.5 * vn * nx; e.vel.y -= 1.5 * vn * ny; }
      }
      let px = e.off.x, py = e.off.y;
      if (this.mood === 'dizzy') { px = Math.cos(this.t * 12) * maxR; py = Math.sin(this.t * 12) * maxR; }
      e.pupil.position.set(px, py, e.re * 0.52);
      let ps = e.rp;
      if (this.mood === 'surprised') ps *= 0.6;
      if (this.mood === 'love') ps *= 1.2;
      e.pupil.scale.setScalar(ps);
    }
    // blink by squashing eye group
    this.blinkT -= dt;
    let blink = 1;
    if (this.blinkT < 0) { blink = Math.abs(this.blinkT) < 0.12 ? 0.15 : 1; if (this.blinkT < -0.15) this.blinkT = rand(2, 6); }
    if (this.mood === 'sleepy') blink = 0.25;
    for (const e of this.eyes) e.g.scale.y = damp(e.g.scale.y, blink, 30, dt);
    // brows
    let browA = 0, browY = 0;
    if (this.mood === 'angry') { browA = 0.5; browY = -0.015; }
    if (this.mood === 'sad' || this.mood === 'worried') { browA = -0.4; browY = 0.01; }
    if (this.mood === 'surprised' || this.mood === 'happy') { browY = 0.03; }
    for (const b of this.brows) { b.rotation.z = damp(b.rotation.z, browA * b.userData.side, 10, dt); b.userData.y0 = b.userData.y0 ?? b.position.y; b.position.y = damp(b.position.y, b.userData.y0 + browY, 10, dt); }
    // mouth
    let open = L.mouth === 'tongue' ? 0.4 : 0;
    let smile = 1;
    if (this.mood === 'happy' || this.mood === 'love') { open = 0.6; }
    if (this.mood === 'angry') { smile = -1; open = 0.1; }
    if (this.mood === 'sad') { smile = -1; }
    if (this.mood === 'surprised' || this.gesture === 'panic') { open = 1; smile = 0; }
    if (this.mood === 'eating') open = (Math.sin(this.t * 14) * 0.5 + 0.5) * 0.9;
    if (this.talkT > 0) { this.talkT -= dt; open = Math.max(open, Math.abs(Math.sin(this.t * 18)) * 0.8); }
    this.openAmt = damp(this.openAmt, open, 14, dt);
    this.open.scale.set(1, Math.max(0.01, this.openAmt), 1);
    this.open.visible = this.openAmt > 0.05;
    this.smile.visible = this.openAmt < 0.35;
    this.smile.rotation.z = smile >= 0 ? Math.PI : 0;
    this.smile.position.y = smile >= 0 ? 0.03 : -0.03;
    this.smile.scale.x = smile === 0 ? 0.3 : 1;
  }

  updateLimbs(dt, ragdoll) {
    const L = this.look;
    const H = this.H, R = this.R;
    const by = this.body.position.y;
    const t = this.t;
    if (!ragdoll) {
      // shoulders/hips in root space follow body rotation roughly
      const yaw = this.body.rotation.y;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const shY = by + H * 0.5 * this.body.scale.y;
      const shR = R * this.prof(0.5) * 0.92 * this.body.scale.x;
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 1 : -1;
        this.shoulder[i].set(s * shR * cy, shY, -s * shR * sy);
        // hand target
        const hp = this.handPos[i];
        let hx = s * (shR + 0.12), hy = shY - this.armLen * 0.75, hz = 0.04;
        if (this.walking) { hz += Math.sin(this.phase + (i ? Math.PI : 0)) * 0.18 * Math.min(1, this.speed); hy += 0.04; }
        const g = this.gesture;
        if (g === 'wave' && i === 1) { hx = s * (shR + 0.18); hy = shY + 0.35; hz = 0.1 + Math.sin(t * 12) * 0.08; hx += Math.sin(t * 12) * 0.08; }
        if (g === 'talk') { hy = shY - 0.15 + Math.sin(t * 6 + i * 2) * 0.08; hz = 0.22; hx = s * (shR + 0.05); }
        if (g === 'eat') { const k = Math.sin(t * 5 + i * Math.PI) * 0.5 + 0.5; hy = shY - 0.1 + k * 0.25; hz = 0.28 - k * 0.05; hx = s * (shR * 0.4); }
        if (g === 'panic' || g === 'cheer') { hx = s * (shR + 0.2 + Math.sin(t * 20 + i) * 0.08); hy = shY + 0.35 + Math.sin(t * 22 + i * 2) * 0.12; hz = Math.cos(t * 18 + i) * 0.1; }
        if (g === 'dance') { hx = s * (shR + 0.2); hy = shY + (Math.sin(t * 7 + i * Math.PI) > 0 ? 0.35 : -0.05); hz = 0.1; }
        if (g === 'cower') { hx = s * 0.08; hy = this.faceY + by; hz = this.faceR + 0.06; }
        if (g === 'angry') { hx = s * (shR + 0.05); hy = shY - 0.05 + Math.abs(Math.sin(t * 10)) * 0.15 * (i ? 1 : 0); hz = 0.25; }
        if (g === 'point' && i === 1) { hx = s * shR; hy = shY + 0.1; hz = 0.45; }
        if (g === 'phone' && i === 0) { hx = s * (this.faceR + 0.02); hy = by + this.faceY; hz = 0.02; }
        if (g === 'hold' ) { hx = s * (shR * 0.6); hy = shY - 0.1; hz = 0.3; }
        if (g === 'arms_out') { hx = s * (shR + this.armLen * 0.8); hy = shY + 0.05; hz = 0.15; }
        if (g === 'zombie') { hx = s * shR * 0.8; hy = shY + 0.05; hz = this.armLen * 0.9; }
        if (g === 'kneel' && i === 1) { hx = s * shR * 0.5; hy = shY + 0.05; hz = 0.4; }
        if (this.pose === 'sit' && !g) { hx = s * (shR + 0.03); hy = shY - 0.2; hz = 0.25; }
        if (this.floaty && !g) { hy += Math.sin(t * 3 + i) * 0.06; }
        // rotate by body yaw
        const rx = hx * cy + hz * sy, rz = -hx * sy + hz * cy;
        hp.x = damp(hp.x, rx, 14, dt); hp.y = damp(hp.y, hy, 14, dt); hp.z = damp(hp.z, rz, 14, dt);
        // foot target
        const fp = this.footPos[i];
        let fx = s * R * 0.42, fy = 0.0, fz = 0.02;
        if (this.walking) {
          const ph = this.phase + (i ? Math.PI : 0);
          fz += Math.sin(ph) * 0.16 * Math.min(1, this.speed + 0.3);
          fy = Math.max(0, Math.cos(ph)) * 0.08;
        }
        if (this.pose === 'sit') { fx = s * R * 0.35; fy = 0.05 + Math.max(0, Math.sin(t * 3 + i * 2)) * 0.06; fz = 0.32; }
        if (this.floaty) { fy = this.hoverY * 0.6 + Math.sin(t * 2 + i) * 0.03; fz = -0.02; }
        if (this.gesture === 'dance') { fy = Math.max(0, Math.sin(t * 7 + i * Math.PI)) * 0.1; }
        if (this.gesture === 'kneel' && i === 0) { fy = 0.0; fz = -0.25; }
        fp.x = damp(fp.x, fx, 20, dt); fp.y = damp(fp.y, fy, 20, dt); fp.z = damp(fp.z, fz, 20, dt);
      }
    } else {
      // ragdoll: shoulders follow body orientation
      const shY = this.legLen + H * 0.55;
      const shR = R * this.prof(0.5) * 0.92;
      this.shoulder[0].set(shR, shY, 0); this.shoulder[1].set(-shR, shY, 0);
    }
    if (this.gettingUp) {
      // nothing special, limbs already damp toward targets
    }
    // build noodles
    const hipY = this.body.position.y + 0.06;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      const a = this.shoulder[i], b = this.handPos[i];
      const c = tv.set((a.x + b.x) / 2 + s * 0.08, Math.min(a.y, b.y) - 0.08, (a.z + b.z) / 2 - 0.02);
      this.arms[i].update(a, c, b);
      const hand = this.hands[i];
      hand.position.copy(this.arms[i].endPoint);
      tq.setFromUnitVectors(tv2.set(0, -1, 0), this.arms[i].endTangent);
      hand.quaternion.copy(tq);
      // legs
      const hip = tv2.set(s * R * 0.38, hipY, 0.02);
      const f = this.footPos[i];
      const lc = new THREE.Vector3((hip.x + f.x) / 2 + s * 0.04, (hip.y + f.y) / 2, (hip.z + f.z) / 2 + 0.06);
      const fEnd = new THREE.Vector3(f.x, f.y + 0.06, f.z);
      this.legs[i].update(hip, lc, fEnd);
      const shoe = this.shoes[i];
      shoe.position.copy(f);
      shoe.rotation.set(this.walking ? -Math.sin(this.phase + (i ? Math.PI : 0)) * 0.3 : 0, 0, 0);
    }
    if (this.prop) {
      const hi = this.look.propHand ?? 1;
      this.prop.position.copy(this.handPos[hi]);
      if (this.balloon) { this.prop.position.y += 0.0; this.prop.rotation.z = Math.sin(this.t * 1.5) * 0.15; }
    }
  }

  setVisible(v) { this.root.visible = v; }
  dispose() {
    this.root.parent && this.root.parent.remove(this.root);
    this.root.traverse((o) => { if (o.isMesh && o.userData.baked) o.geometry.dispose(); }); // per-NPC merged geometry
    for (const n of [...this.arms, ...this.legs]) n.geometry.dispose();
    this.mat.dispose(); this.limbMat.dispose();
  }
}

// ---------- Special presets ----------
export function presetLook(name) {
  const L = randomLook();
  const set = (o) => Object.assign(L, { hat: 'none', hair: 'none', face: 'none', body: 'none', prop: 'none' }, o);
  switch (name) {
    case 'alien': return set({ color: '#7cf05a', shape: 'pear', eyes: 3, eyeSize: 0.095, eyeSpread: 0.33, hat: 'antennae', suit: '#c0c6d0', mouth: 'smile', floaty: true, voice: 2.2, rim: '#d0ff8a', glow: 0.3, nose: 'none' });
    case 'ghost': return set({ color: '#e8f2ff', shape: 'ghost', ghost: true, eyes: 2, eyeSize: 0.08, mouth: 'flat', voice: 0.6, rim: '#9fd8ff', glow: 0.5 });
    case 'sal': return set({ color: '#dff0ff', shape: 'ghost', ghost: true, eyes: 2, eyeSize: 0.085, hat: 'chef', face: 'mustache', mustache: true, hairColor: '#f1f3f5', mouth: 'teeth', voice: 0.75, rim: '#9fd8ff', glow: 0.5, R: 0.3, H: 0.95 });
    case 'inspector': return set({ color: '#c9d1d9', shape: 'tall', face: 'glasses', suit: '#495057', body: 'tie', cloth2: '#c92a2a', prop: 'clipboard', mouth: 'flat', hat: 'none', hair: 'combover', hairColor: '#495057', voice: 0.8 });
    case 'critic': return set({ color: '#f3d9fa', shape: 'pill', face: 'monocle', hat: 'beret', suit: '#212529', bowtie: true, prop: 'notepad', mouth: 'flat', mustache: true, hairColor: '#212529', voice: 1.1 });
    case 'celebrity': return set({ color: '#ffd8a8', shape: 'bean', face: 'sunglasses', goldChain: true, hair: 'afro', hairColor: '#ffd43b', suit: '#e64980', mouth: 'teeth', voice: 1.2, glow: 0.25 });
    case 'robot': return set({ color: '#adb5bd', shape: 'box', metal: 0.85, rough: 0.25, eyes: 2, eyeSize: 0.08, hat: 'helmet_robot', mouth: 'teeth', voice: 1.8, rim: '#80ffea', glow: 0.05 });
    case 'pirate': return set({ color: '#ffc9a8', shape: 'chonk', hat: 'tricorne', eyepatch: true, beard: true, hairColor: '#3b2314', body: 'belt', prop: 'sword', voice: 0.7 });
    case 'wizard': return set({ color: '#d0bfff', shape: 'pear', hat: 'wizard', beard: true, beardLong: true, beardColor: '#f1f3f5', prop: 'wand', cape: '#3b2c8f', voice: 0.75 });
    case 'clown': return set({ color: '#ffffff', shape: 'ball', hair: 'afro', hairColor: '#ff6b6b', clownNose: true, body: 'bowtie', cloth2: '#ffd43b', shoes: '#ff3b3b', mouth: 'teeth', voice: 1.6 });
    case 'knight': return set({ color: '#ced4da', shape: 'pill', hat: 'knight', armor: true, prop: 'sword', voice: 0.85, eyes: 2, eyeSize: 0.06 });
    case 'astronaut': return set({ color: '#f8f9fa', shape: 'chonk', hat: 'fishbowl', suit: '#f1f3f5', floaty: true, voice: 1.0 });
    case 'caveman': return set({ color: '#e8b98a', shape: 'chonk', hair: 'afro', hairColor: '#3b2314', beard: true, prop: 'club', body: 'pants', cloth: '#8a5a2b', mouth: 'buck', voice: 0.6 });
    case 'timetraveler': return set({ color: '#99e9f2', shape: 'tall', face: 'glasses', hair: 'spikes', hairColor: '#f8f9fa', suit: '#868e96', voice: 1.3 });
    case 'vampire': return set({ color: '#e9ecef', shape: 'tall', hair: 'combover', hairColor: '#111', cape: '#8b0000', fangs: true, mouth: 'teeth', bowtie: true, voice: 0.7 });
    case 'bigfoot': return set({ color: '#7a4a25', shape: 'chonk', fur: true, H: 1.25, R: 0.42, eyes: 2, eyeSize: 0.06, mouth: 'teeth', voice: 0.45 });
    case 'mime': return set({ color: '#ffffff', shape: 'pill', hat: 'beret', stripes: true, mouth: 'flat', voice: 0 });
    case 'cowboy': return set({ color: '#ffd8a8', shape: 'bean', hat: 'cowboy', mustache: true, hairColor: '#8a5a2b', body: 'scarf', cloth2: '#c92a2a', voice: 0.8 });
    case 'grandma': return set({ color: '#ffdeeb', shape: 'pear', hair: 'bun', hairColor: '#dee2e6', face: 'glasses', body: 'necklace', prop: 'purse', voice: 1.4, H: 0.85 });
    case 'influencer': return set({ color: '#ffb3d9', shape: 'bean', hair: 'long', hairColor: '#ffd43b', face: 'heartglasses', prop: 'phone', extraHat: 'ringlight', voice: 1.6 });
    case 'speedrunner': return set({ color: '#4dabf7', shape: 'tall', hat: 'cap', cloth: '#e03131', body: 'backpack', voice: 1.7 });
    case 'king': return set({ color: '#ffe066', shape: 'chonk', hat: 'crown', cape: '#c92a2a', beard: true, hairColor: '#f8f9fa', voice: 0.7, glow: 0.2 });
    case 'superhero': return set({ color: '#4dabf7', shape: 'pill', cape: '#e03131', hair: 'curl', hairColor: '#111', mouth: 'teeth', voice: 0.9, floaty: true });
    case 'ninja': return set({ color: '#343a40', shape: 'pill', hat: 'bandana', eyes: 2, eyeSize: 0.06, mouth: 'flat', voice: 0.9 });
    case 'zombie': return set({ color: '#82c91e', shape: 'bean', eyeMismatch: 0.6, mouth: 'teeth', body: 'pants', cloth: '#5c5f66', prop: 'brain', voice: 0.55 });
    case 'sumo': return set({ color: '#ffd8a8', shape: 'chonk', R: 0.46, H: 1.0, hair: 'bun', hairColor: '#111', body: 'belt', voice: 0.6 });
    case 'golden': return set({ color: '#ffcc33', metal: 0.9, rough: 0.2, shape: 'bean', hat: 'top', face: 'monocle', voice: 1.0, glow: 0.35 });
    case 'tourist': return set({ color: pick(JELLY_COLORS), hat: 'bucket', face: 'sunglasses', prop: 'camera', body: 'backpack', voice: rand(1, 1.6) });
    case 'kid': return set({ color: pick(JELLY_COLORS), H: 0.55, R: 0.22, shape: 'ball', hat: pick(['cap', 'propeller', 'party']), voice: 1.9 });
    case 'karen': return set({ color: '#ffc078', shape: 'tall', hair: 'bowl', hairColor: '#f2c14e', face: 'sunglasses', prop: 'purse', mouth: 'flat', voice: 1.25 });
    case 'businessman': return set({ color: pick(JELLY_COLORS), shape: 'tall', suit: '#343a40', body: 'tie', prop: 'phone', hair: 'combover', voice: 0.9 });
    case 'mystery': return set({ color: '#868e96', shape: 'tall', trenchcoat: true, hat: 'cowboy', face: 'sunglasses', voice: 0.6 });
    case 'chef': return set({ color: '#ffd8a8', shape: 'bean', hat: 'chef', mustache: true, hairColor: '#212529', body: 'apron', voice: 0.9 });
    case 'opera': return set({ color: '#e599f7', shape: 'pear', hair: 'bun', hairColor: '#ae3ec9', body: 'necklace', mouth: 'tongue', voice: 1.6, H: 1.05 });
    case 'dog': return set({ color: '#c68b59', shape: 'bean', nose: 'ball', suit: '#343a40', body: 'tie', voice: 1.2, dogEars: true });
    case 'dasher': return set({ color: '#ced4da', shape: 'pill', hat: 'beanie', face: 'sunglasses', mouth: 'teeth', voice: 1.4 });
    case 'sleepy': return set({ color: '#a5d8ff', shape: 'ball', hat: 'beanie', mouth: 'flat', voice: 0.7 });
    default: return L;
  }
}
