// Dining room furniture, wall decor, purchasable decorations, mascots and the street outside.
import * as THREE from 'three';
import { rbox, cyl, sphere, torus, cone, mesh, cachedGeo, tubeAlong, lathe, capsule } from '../gfx/geom.js';
import { mat, M } from '../gfx/materials.js';
import * as TX from '../gfx/textures.js';
import { buildVisual } from './food.js';
import { seeded, TAU } from '../core/util.js';

export const VINYL = { red: '#c8312b', teal: '#16a085', yellow: '#f2b705', purple: '#7b3fbf', green: '#2f9e44', black: '#2b2b2e', pink: '#e64980' };
export const TABLETOPS = { wood: 'Walnut', marble: 'Marble', red: 'Cherry Formica', mint: 'Mint Formica', black: 'Midnight' };

export function tableTopMaterial(style) {
  if (style === 'wood') return new THREE.MeshPhysicalMaterial({ map: TX.woodTex('#7a4a25', 'tt'), roughness: 0.35, clearcoat: 0.6 });
  if (style === 'marble') {
    const c = TX.makeCanvas(256, 256), x = c.getContext('2d');
    x.fillStyle = '#f4f2ee'; x.fillRect(0, 0, 256, 256);
    const r = seeded(4);
    for (let i = 0; i < 18; i++) { x.strokeStyle = `rgba(120,120,130,${0.1 + r() * 0.25})`; x.lineWidth = 0.5 + r() * 2; x.beginPath(); let px = r() * 256, py = r() * 256; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (r() - 0.3) * 50; py += (r() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); }
    return new THREE.MeshPhysicalMaterial({ map: TX.toTex(c), roughness: 0.15, clearcoat: 1 });
  }
  const col = { red: '#d9433b', mint: '#8fe3c8', black: '#26262a' }[style] || '#d9433b';
  const c = TX.makeCanvas(128, 128), x = c.getContext('2d');
  x.fillStyle = col; x.fillRect(0, 0, 128, 128);
  const r = seeded(9);
  for (let i = 0; i < 200; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.25})`; x.fillRect(r() * 128, r() * 128, 2, 1); }
  return new THREE.MeshPhysicalMaterial({ map: TX.toTex(c), roughness: 0.3, clearcoat: 0.8 });
}

export function diningTable(topMat) {
  const g = new THREE.Group();
  const top = mesh(cyl(0.48, 0.48, 0.04, 40), topMat, 0, 0.76, 0, { parent: g });
  top.userData.isTableTop = true;
  mesh(torus(0.48, 0.022, 8, 48), M.chrome, 0, 0.76, 0, { parent: g, rx: Math.PI / 2 });
  mesh(cyl(0.045, 0.06, 0.7, 16), M.chrome, 0, 0.38, 0, { parent: g });
  mesh(cyl(0.3, 0.32, 0.03, 32), M.chrome, 0, 0.015, 0, { parent: g });
  // napkin dispenser
  const nd = new THREE.Group(); nd.position.set(-0.22, 0.78, -0.2); g.add(nd);
  mesh(rbox(0.12, 0.13, 0.08, 0.01), M.chrome, 0, 0.065, 0, { parent: nd });
  mesh(rbox(0.1, 0.11, 0.01, 0.003), mat('#ffffff', { rough: 0.9 }), 0, 0.07, 0.04, { parent: nd });
  // condiments
  for (const [i, k] of ['ketchup', 'mustard'].entries()) { const v = buildVisual(k, {}); v.root.scale.setScalar(0.8); v.root.position.set(-0.05 + i * 0.08, 0.78, -0.25); g.add(v.root); }
  // salt & pepper
  for (const [i, c] of ['#ffffff', '#3a3a3a'].entries()) {
    const sp = new THREE.Group(); sp.position.set(0.12 + i * 0.06, 0.78, -0.24); g.add(sp);
    mesh(cachedGeo('shaker', () => lathe([[0.0001, 0], [0.022, 0], [0.024, 0.01], [0.022, 0.06], [0.0001, 0.06]], 14)), new THREE.MeshPhysicalMaterial({ color: '#eef6fb', roughness: 0.05, transparent: true, opacity: 0.5, clearcoat: 1 }), 0, 0, 0, { parent: sp, cast: false });
    mesh(cyl(0.019, 0.02, 0.04, 12), mat(c, { rough: 0.9 }), 0, 0.02, 0, { parent: sp, cast: false });
    mesh(cachedGeo('shakerTop', () => new THREE.SphereGeometry(0.023, 14, 8, 0, TAU, 0, Math.PI / 2)), M.chrome, 0, 0.06, 0, { parent: sp });
  }
  // little vase with flower
  const vz = new THREE.Group(); vz.position.set(0.24, 0.78, -0.12); g.add(vz);
  mesh(cachedGeo('vase', () => lathe([[0.0001, 0], [0.025, 0], [0.035, 0.04], [0.015, 0.09], [0.02, 0.1]], 16)), mat('#4dabf7', { physical: true, rough: 0.1, clearcoat: 1 }), 0, 0, 0, { parent: vz });
  mesh(cyl(0.003, 0.003, 0.12, 4), mat('#2f9e44'), 0, 0.14, 0, { parent: vz });
  for (let i = 0; i < 5; i++) mesh(sphere(0.016, 8, 6), mat('#ffd43b'), Math.cos(i * 1.26) * 0.018, 0.2, Math.sin(i * 1.26) * 0.018, { parent: vz });
  mesh(sphere(0.012, 8, 6), mat('#e8590c'), 0, 0.205, 0, { parent: vz });
  // menu card stand
  mesh(rbox(0.12, 0.16, 0.004, 0.002), new THREE.MeshStandardMaterial({ map: TX.labelTex('MENU', '#fff8e8', '#c8312b', 128, 160, 40) }), 0.0, 0.86, -0.32, { parent: g, rx: -0.15 });
  return g;
}

export function vinylMaterial(color) {
  const vt = TX.vinylTex(color);
  return new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: vt.map, normalMap: vt.normalMap, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
}
export function setVinyl(m, color) { const vt = TX.vinylTex(color); m.map = vt.map; m.normalMap = vt.normalMap; m.needsUpdate = true; }
export function setTableTop(m, style) { const n = tableTopMaterial(style); m.map = n.map; m.roughness = n.roughness; m.clearcoat = n.clearcoat; m.needsUpdate = true; }
export function diningChair(vm) {
  const g = new THREE.Group();
  mesh(cyl(0.22, 0.22, 0.1, 28), vm, 0, 0.46, 0, { parent: g });
  mesh(torus(0.22, 0.02, 8, 32), M.chrome, 0, 0.42, 0, { parent: g, rx: Math.PI / 2 });
  // back
  mesh(rbox(0.42, 0.36, 0.08, 0.04), vm, 0, 0.78, 0.2, { parent: g, rx: 0.12 });
  for (const s of [-1, 1]) mesh(cyl(0.012, 0.012, 0.45, 8), M.chrome, s * 0.19, 0.65, 0.2, { parent: g, rx: 0.12 });
  for (const [x, z] of [[0.16, 0.16], [-0.16, 0.16], [0.16, -0.16], [-0.16, -0.16]]) mesh(cyl(0.014, 0.012, 0.42, 8), M.chrome, x, 0.21, z, { parent: g });
  for (const [x, z] of [[0.16, 0.16], [-0.16, 0.16], [0.16, -0.16], [-0.16, -0.16]]) mesh(cyl(0.018, 0.018, 0.01, 8), M.rubber, x, 0.005, z, { parent: g, cast: false });
  return g;
}

export function jukebox() {
  const g = new THREE.Group();
  const wood = new THREE.MeshPhysicalMaterial({ map: TX.woodTex('#8a4b20', 'jb'), roughness: 0.3, clearcoat: 1 });
  mesh(rbox(0.9, 1.1, 0.6, 0.05), wood, 0, 0.55, 0, { parent: g });
  // arched top
  const arch = new THREE.Shape(); arch.moveTo(-0.45, 0); arch.lineTo(0.45, 0); arch.absarc(0, 0, 0.45, 0, Math.PI, false);
  mesh(new THREE.ExtrudeGeometry(arch, { depth: 0.6, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, curveSegments: 24 }), wood, 0, 1.1, -0.3, { parent: g });
  // rainbow bubble tubes
  const tubes = [];
  const cols = ['#ff3b3b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#b197fc'];
  cols.forEach((c, i) => {
    const r = 0.4 - i * 0.025;
    const t = mesh(torus(r, 0.012, 8, 40, Math.PI), mat(c, { emissive: c, ei: 2.2 }), 0, 1.1, 0.31, { parent: g, cast: false });
    tubes.push(t);
  });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) mesh(cyl(0.012, 0.012, 1.0, 8), mat(cols[i * 2], { emissive: cols[i * 2], ei: 2 }), s * (0.4 - i * 0.03), 0.55, 0.31, { parent: g, cast: false });
  // window with records
  mesh(rbox(0.6, 0.35, 0.02, 0.02), M.glassDark, 0, 1.05, 0.3, { parent: g, cast: false });
  for (let i = 0; i < 5; i++) mesh(cyl(0.12, 0.12, 0.008, 24), mat('#111', { rough: 0.2 }), -0.2 + i * 0.1, 1.05, 0.2 - i * 0.01, { parent: g, rx: Math.PI / 2 + 0.3 });
  // chrome grille
  for (let i = 0; i < 9; i++) mesh(cyl(0.008, 0.008, 0.5, 6), M.chrome, -0.2 + i * 0.05, 0.42, 0.305, { parent: g });
  mesh(rbox(0.7, 0.12, 0.05, 0.02), M.chrome, 0, 0.75, 0.3, { parent: g });
  for (let i = 0; i < 10; i++) mesh(rbox(0.04, 0.025, 0.02, 0.005), mat('#fffaf0', { emissive: '#ffd27a', ei: 0.4 }), -0.27 + i * 0.06, 0.75, 0.33, { parent: g, cast: false });
  g.userData.tubes = tubes;
  return g;
}

export function neonSignMesh(text, color, w = 3.2, h = 0.8) {
  const tex = new THREE.CanvasTexture(TX.neonTextCanvas(text, color));
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(2.2, 2.2, 2.2) });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  plane.userData.setText = (t, c) => { tex.image = TX.neonTextCanvas(t, c); tex.needsUpdate = true; };
  return plane;
}

export function menuBoardCanvas(name, items) {
  const W = 1024, H = 512;
  const c = TX.makeCanvas(W, H), x = c.getContext('2d');
  x.fillStyle = '#23302a'; x.fillRect(0, 0, W, H);
  const r = seeded(3);
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.04})`; x.beginPath(); x.arc(r() * W, r() * H, 20 + r() * 60, 0, 7); x.fill(); }
  x.fillStyle = '#fef9e7'; x.textAlign = 'center';
  x.font = '64px "Lilita One", Arial Black';
  x.fillText(name.toUpperCase(), W / 2, 78);
  x.strokeStyle = '#ffd43b'; x.lineWidth = 3; x.beginPath(); x.moveTo(140, 100); x.lineTo(W - 140, 100); x.stroke();
  x.textAlign = 'left';
  x.font = '36px "Lilita One", Arial Black';
  items.forEach((it, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const px = 70 + col * 480, py = 165 + row * 62;
    x.fillStyle = ['#ffd43b', '#ff8787', '#8ce99a', '#74c0fc', '#e599f7', '#ffc078'][i % 6];
    x.fillText(it.name, px, py);
    x.fillStyle = '#fef9e7';
    x.textAlign = 'right'; x.fillText('$' + it.price, px + 420, py); x.textAlign = 'left';
    x.fillStyle = 'rgba(254,249,231,0.35)'; for (let d = px + x.measureText(it.name).width + 14; d < px + 340; d += 12) x.fillRect(d, py - 8, 4, 4);
  });
  x.font = 'italic 26px Nunito, Arial'; x.fillStyle = 'rgba(254,249,231,0.7)'; x.textAlign = 'center';
  x.fillText('* not responsible for aliens, fires, goats, or ghosts *', W / 2, H - 28);
  // doodles
  x.strokeStyle = '#fef9e7'; x.lineWidth = 3;
  x.beginPath(); x.arc(70, 60, 26, Math.PI, 0); x.stroke(); x.beginPath(); x.moveTo(44, 66); x.lineTo(96, 66); x.stroke(); x.beginPath(); x.moveTo(46, 76); x.lineTo(94, 76); x.stroke();
  x.beginPath(); x.arc(W - 70, 60, 22, 0, 7); x.stroke(); x.beginPath(); x.arc(W - 70, 60, 8, 0, 7); x.fill();
  return c;
}

export function wallClock() {
  const g = new THREE.Group();
  mesh(cyl(0.32, 0.32, 0.06, 40), mat('#c8312b', { physical: true, rough: 0.3, clearcoat: 1 }), 0, 0, 0, { parent: g, rx: Math.PI / 2 });
  mesh(torus(0.32, 0.025, 8, 48), M.chrome, 0, 0, 0.03, { parent: g });
  mesh(new THREE.CircleGeometry(0.29, 40), new THREE.MeshStandardMaterial({ map: TX.clockFaceTex(), roughness: 0.4 }), 0, 0, 0.031, { parent: g, cast: false });
  const hour = new THREE.Group(); hour.position.z = 0.04; g.add(hour); hour.userData.noBake = true;
  mesh(rbox(0.025, 0.16, 0.008, 0.004), mat('#2b1d16'), 0, 0.07, 0, { parent: hour, cast: false });
  const minute = new THREE.Group(); minute.position.z = 0.045; g.add(minute); minute.userData.noBake = true;
  mesh(rbox(0.016, 0.24, 0.008, 0.004), mat('#2b1d16'), 0, 0.11, 0, { parent: minute, cast: false });
  const sec = new THREE.Group(); sec.position.z = 0.05; g.add(sec); sec.userData.noBake = true;
  mesh(rbox(0.006, 0.26, 0.004, 0.002), mat('#c8312b'), 0, 0.1, 0, { parent: sec, cast: false });
  mesh(cyl(0.02, 0.02, 0.02, 12), mat('#2b1d16'), 0, 0, 0.05, { parent: g, rx: Math.PI / 2, cast: false });
  g.userData = { hour, minute, sec };
  return g;
}

export function framedPoster(kind, w = 0.6, h = 0.8) {
  const g = new THREE.Group();
  mesh(rbox(w + 0.06, h + 0.06, 0.04, 0.01), mat('#2b1d16', { physical: true, rough: 0.4, clearcoat: 0.6 }), 0, 0, 0, { parent: g });
  mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: TX.posterTex(kind), roughness: 0.6 }), 0, 0, 0.021, { parent: g, cast: false });
  mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: 0.08, roughness: 0, clearcoat: 1, depthWrite: false }), 0, 0, 0.024, { parent: g, cast: false });
  return g;
}

export function pottedPlant(kind = 'monstera', s = 1) {
  const g = new THREE.Group();
  const pot = mat(kind === 'cactus' ? '#e8590c' : '#d9480f', { physical: true, rough: 0.5, clearcoat: 0.3 });
  mesh(cachedGeo('pot', () => lathe([[0.0001, 0], [0.16, 0], [0.2, 0.32], [0.22, 0.34], [0.21, 0.36], [0.0001, 0.36]], 28)), pot, 0, 0, 0, { parent: g, s });
  mesh(cachedGeo('soil', () => new THREE.CircleGeometry(0.19, 20).rotateX(-Math.PI / 2)), mat('#3b2314', { rough: 1 }), 0, 0.34 * s, 0, { parent: g, s, cast: false });
  const leafM = mat(kind === 'cactus' ? '#2f9e44' : '#2b8a3e', { physical: true, rough: 0.45, clearcoat: 0.4, side: THREE.DoubleSide });
  const r = seeded(kind.length);
  if (kind === 'cactus') {
    mesh(capsule(0.09, 0.5, 6, 12), leafM, 0, 0.7 * s, 0, { parent: g, s });
    for (const sd of [-1, 1]) { mesh(capsule(0.05, 0.16, 4, 10), leafM, sd * 0.13 * s, 0.75 * s, 0, { parent: g, s, rz: sd * 0.2 }); mesh(capsule(0.05, 0.1, 4, 10), leafM, sd * 0.11 * s, 0.62 * s, 0, { parent: g, s, rz: sd * Math.PI / 2 }); }
    mesh(sphere(0.04, 8, 6), mat('#ff6b8b'), 0, 1.05 * s, 0, { parent: g, s });
  } else {
    const leafShape = new THREE.Shape(); leafShape.moveTo(0, 0); leafShape.bezierCurveTo(0.15, 0.05, 0.18, 0.25, 0, 0.36); leafShape.bezierCurveTo(-0.18, 0.25, -0.15, 0.05, 0, 0);
    const lg = cachedGeo('leaf', () => { const gg = new THREE.ShapeGeometry(leafShape, 10); const p = gg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -Math.pow(p.getX(i), 2) * 2.5 + Math.pow(p.getY(i), 2) * 0.6); gg.computeVertexNormals(); return gg; });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, h = 0.3 + r() * 0.5;
      mesh(cyl(0.006, 0.008, h, 5), mat('#2f9e44'), Math.cos(a) * 0.05 * s, (0.34 + h / 2) * s, Math.sin(a) * 0.05 * s, { parent: g, rx: Math.sin(a) * 0.2, rz: -Math.cos(a) * 0.2, s });
      const l = mesh(lg, leafM, Math.cos(a) * 0.12 * s, (0.34 + h) * s, Math.sin(a) * 0.12 * s, { parent: g, s: s * (1 + r() * 0.5) });
      l.rotation.set(-0.6 - r() * 0.6, -a + Math.PI / 2, 0, 'YXZ');
    }
  }
  return g;
}

export function ceilingFan() {
  const g = new THREE.Group();
  mesh(cyl(0.012, 0.012, 0.4, 8), M.chrome, 0, -0.2, 0, { parent: g });
  mesh(cyl(0.1, 0.12, 0.12, 20), mat('#c9a66b', { metal: 0.8, rough: 0.3 }), 0, -0.42, 0, { parent: g });
  const blades = new THREE.Group(); blades.position.y = -0.47; g.add(blades);
  const wood = new THREE.MeshStandardMaterial({ map: TX.woodTex('#7a4a25', 'fan'), roughness: 0.5 });
  for (let i = 0; i < 5; i++) { const b = new THREE.Group(); b.rotation.y = i * TAU / 5; blades.add(b); mesh(rbox(0.6, 0.012, 0.14, 0.006), wood, 0.42, 0, 0, { parent: b, rx: 0.12 }); mesh(rbox(0.12, 0.015, 0.04, 0.004), mat('#c9a66b', { metal: 0.8, rough: 0.3 }), 0.12, 0, 0, { parent: b }); }
  mesh(sphere(0.09, 16, 10), mat('#fff6e0', { emissive: '#ffe2a8', ei: 1.5 }), 0, -0.55, 0, { parent: g, s: [1, 0.7, 1], cast: false });
  g.userData.blades = blades;
  return g;
}

export function pendantLamp(color = '#c8312b') {
  const g = new THREE.Group();
  mesh(cyl(0.004, 0.004, 1.0, 4), mat('#111'), 0, -0.5, 0, { parent: g, cast: false });
  mesh(cachedGeo('shade', () => lathe([[0.03, 0.0], [0.06, -0.03], [0.2, -0.2], [0.21, -0.22]], 24)), mat(color, { physical: true, rough: 0.3, clearcoat: 1, side: THREE.DoubleSide }), 0, -1.0, 0, { parent: g });
  mesh(sphere(0.06, 14, 10), mat('#fff3d6', { emissive: '#ffd89a', ei: 3 }), 0, -1.15, 0, { parent: g, cast: false });
  return g;
}

export function fluorescentPanel() {
  const g = new THREE.Group();
  mesh(rbox(1.2, 0.05, 0.6, 0.01), mat('#f1f3f5', { rough: 0.4 }), 0, 0, 0, { parent: g, cast: false });
  const light = mesh(new THREE.PlaneGeometry(1.1, 0.5), mat('#ffffff', { emissive: '#fff8ea', ei: 2.0 }), 0, -0.026, 0, { parent: g, rx: Math.PI / 2, cast: false });
  g.userData.light = light;
  return g;
}

export function tvSet() {
  const g = new THREE.Group();
  mesh(rbox(0.9, 0.55, 0.08, 0.02), mat('#1d1d1f', { physical: true, rough: 0.3, clearcoat: 0.6 }), 0, 0, 0, { parent: g });
  const canvas = TX.makeCanvas(512, 288);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const screen = mesh(new THREE.PlaneGeometry(0.84, 0.48), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 0, 0.041, { parent: g, cast: false });
  mesh(rbox(0.2, 0.03, 0.2, 0.01), M.blackMetal, 0, 0.29, -0.15, { parent: g });
  g.userData = { canvas, tex, screen };
  return g;
}

// ---------- Purchasable decor ----------
export function aquarium() {
  const g = new THREE.Group();
  mesh(rbox(1.0, 0.7, 0.4, 0.02), mat('#2b1d16', { physical: true, rough: 0.4, clearcoat: 0.6 }), 0, 0.35, 0, { parent: g });
  const tank = new THREE.Group(); tank.position.y = 0.7; g.add(tank);
  mesh(rbox(1.0, 0.55, 0.4, 0.01), new THREE.MeshPhysicalMaterial({ color: '#7fd3ff', roughness: 0.05, transparent: true, opacity: 0.35, clearcoat: 1, depthWrite: false, emissive: '#1c7ed6', emissiveIntensity: 0.25 }), 0, 0.28, 0, { parent: tank, cast: false });
  mesh(rbox(0.98, 0.05, 0.38, 0.01), mat('#e9d8a6', { rough: 1 }), 0, 0.03, 0, { parent: tank, cast: false });
  for (let i = 0; i < 5; i++) mesh(cone(0.02, 0.2 + i * 0.03, 5), mat('#2f9e44', { rough: 0.5 }), -0.4 + i * 0.18, 0.15, -0.1 + (i % 2) * 0.15, { parent: tank, cast: false });
  mesh(rbox(0.15, 0.12, 0.1, 0.02), mat('#868e96'), 0.3, 0.1, 0.05, { parent: tank, cast: false });
  const fish = [];
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Group(); tank.add(f);
    const c = ['#ff922b', '#ffd43b', '#f06595', '#4dabf7', '#ff6b6b', '#94d82d'][i];
    mesh(sphere(0.035, 12, 8), mat(c, { physical: true, rough: 0.3, clearcoat: 1 }), 0, 0, 0, { parent: f, s: [1.5, 1, 0.6] });
    mesh(cone(0.025, 0.04, 4), mat(c), -0.06, 0, 0, { parent: f, rz: Math.PI / 2 });
    mesh(sphere(0.01, 6, 4), mat('#fff'), 0.035, 0.01, 0.015, { parent: f });
    fish.push({ f, ph: i * 1.3, sp: 0.5 + i * 0.1, y: 0.12 + (i % 3) * 0.12 });
  }
  g.userData.fish = fish;
  g.userData.update = (t) => { for (const F of fish) { const a = t * F.sp + F.ph; F.f.position.set(Math.cos(a) * 0.38, F.y + Math.sin(a * 2) * 0.03, Math.sin(a) * 0.1); F.f.rotation.y = -a - Math.PI / 2 * Math.sign(Math.sin(a) || 1) * 0 + (Math.sin(a) > 0 ? Math.PI : 0); } };
  return g;
}

export function arcadeCabinet() {
  const g = new THREE.Group();
  const body = mat('#5f3dc4', { physical: true, rough: 0.35, clearcoat: 0.8 });
  mesh(rbox(0.7, 1.75, 0.7, 0.03), body, 0, 0.875, 0, { parent: g });
  const canvas = TX.makeCanvas(256, 200);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  mesh(new THREE.PlaneGeometry(0.55, 0.42), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 1.28, 0.33, { parent: g, rx: -0.15, cast: false });
  mesh(rbox(0.68, 0.08, 0.35, 0.02), mat('#212529'), 0, 0.95, 0.45, { parent: g, rx: 0.2 });
  mesh(cyl(0.01, 0.01, 0.08, 6), M.chrome, -0.15, 1.02, 0.48, { parent: g });
  mesh(sphere(0.03, 10, 8), mat('#e03131', { physical: true, clearcoat: 1, rough: 0.2 }), -0.15, 1.07, 0.48, { parent: g });
  for (let i = 0; i < 3; i++) mesh(cyl(0.025, 0.025, 0.02, 12), mat(['#ffd43b', '#4dabf7', '#69db7c'][i], { emissive: ['#ffd43b', '#4dabf7', '#69db7c'][i], ei: 0.8 }), 0.03 + i * 0.08, 1.0, 0.5, { parent: g, rx: 0.2 });
  mesh(new THREE.PlaneGeometry(0.66, 0.18), new THREE.MeshBasicMaterial({ map: TX.labelTex('BURGER BLASTER', '#ffd43b', '#c8312b', 512, 140, 60), toneMapped: false }), 0, 1.62, 0.36, { parent: g, cast: false });
  let t0 = 0;
  g.userData.update = (t) => {
    if (t - t0 < 0.08) return; t0 = t;
    const x = canvas.getContext('2d');
    x.fillStyle = '#0b0b20'; x.fillRect(0, 0, 256, 200);
    for (let i = 0; i < 30; i++) { x.fillStyle = '#ffffff'; x.fillRect((i * 37 + t * 40) % 256, (i * 53) % 200, 2, 2); }
    const bx = 128 + Math.sin(t * 2) * 80;
    x.fillStyle = '#ffa94d'; x.beginPath(); x.arc(bx, 160, 18, Math.PI, 0); x.fill(); x.fillStyle = '#8a4b20'; x.fillRect(bx - 18, 160, 36, 8);
    for (let i = 0; i < 4; i++) { const ey = (t * 60 + i * 50) % 200; x.fillStyle = '#69db7c'; x.fillRect(40 + i * 50, ey, 20, 14); x.fillStyle = '#fff'; x.fillRect(44 + i * 50, ey + 3, 4, 4); x.fillRect(52 + i * 50, ey + 3, 4, 4); }
    x.fillStyle = '#ffd43b'; x.font = '16px monospace'; x.fillText('SCORE ' + Math.floor(t * 10) % 99999, 8, 18);
    tex.needsUpdate = true;
  };
  return g;
}

export function discoBall() {
  const g = new THREE.Group();
  mesh(cyl(0.005, 0.005, 0.5, 4), mat('#ccc'), 0, -0.25, 0, { parent: g, cast: false });
  const ball = new THREE.Group(); ball.position.y = -0.7; g.add(ball);
  const geo = new THREE.IcosahedronGeometry(0.22, 3);
  mesh(geo, new THREE.MeshStandardMaterial({ color: '#e9ecef', metalness: 1, roughness: 0.05, flatShading: true, envMapIntensity: 2.5 }), 0, 0, 0, { parent: ball, cast: false });
  g.userData.ball = ball;
  g.userData.update = (t) => { ball.rotation.y = t * 0.6; };
  return g;
}

export function neonFlamingo() {
  const g = new THREE.Group();
  const pink = mat('#ff6fb5', { emissive: '#ff4fa8', ei: 2.5 });
  mesh(tubeAlong([[0, 0, 0], [0.1, 0.08, 0], [0.15, 0.28, 0], [0.05, 0.45, 0], [-0.02, 0.55, 0], [0.04, 0.62, 0], [0.12, 0.58, 0]], 0.014, 60, 6), pink, 0, 0.5, 0, { parent: g, cast: false });
  mesh(tubeAlong([[-0.2, 0.05, 0], [0, -0.1, 0], [0.2, 0.05, 0], [0.05, 0.12, 0], [-0.2, 0.05, 0]], 0.014, 60, 6), pink, 0, 0.45, 0, { parent: g, cast: false });
  mesh(tubeAlong([[0, 0, 0], [0, -0.4, 0], [0.08, -0.45, 0]], 0.012, 20, 6), pink, 0, 0.35, 0, { parent: g, cast: false });
  mesh(rbox(0.6, 0.9, 0.02, 0.01), mat('#1d1d1f', { rough: 0.4 }), 0, 0.5, -0.03, { parent: g });
  return g;
}

export function stringLights(len = 6, sag = 0.3) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(new THREE.Vector3((t - 0.5) * len, -Math.sin(t * Math.PI) * sag, 0)); }
  mesh(tubeAlong(pts, 0.004, 60, 3), mat('#222'), 0, 0, 0, { parent: g, cast: false });
  const cols = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#e599f7'];
  for (let i = 0; i < 18; i++) { const t = (i + 0.5) / 18; mesh(sphere(0.03, 8, 6), mat(cols[i % 5], { emissive: cols[i % 5], ei: 3 }), (t - 0.5) * len, -Math.sin(t * Math.PI) * sag - 0.04, 0, { parent: g, s: [1, 1.3, 1], cast: false }); }
  return g;
}

export function lavaLamp(color = '#ff6b6b') {
  const g = new THREE.Group();
  mesh(cachedGeo('lavaBase', () => lathe([[0.0001, 0], [0.08, 0], [0.05, 0.12], [0.04, 0.14]], 20)), mat('#c9a66b', { metal: 0.9, rough: 0.3 }), 0, 0, 0, { parent: g });
  mesh(cachedGeo('lavaGlass', () => lathe([[0.04, 0.14], [0.065, 0.32], [0.035, 0.45]], 20)), new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.5, roughness: 0.05, emissive: color, emissiveIntensity: 0.6, depthWrite: false }), 0, 0, 0, { parent: g, cast: false });
  const blobs = [];
  for (let i = 0; i < 3; i++) blobs.push(mesh(sphere(0.022, 10, 8), mat(color, { emissive: color, ei: 2.5 }), 0, 0.2 + i * 0.08, 0, { parent: g, cast: false }));
  mesh(cachedGeo('lavaCap', () => lathe([[0.035, 0.45], [0.03, 0.5], [0.0001, 0.51]], 16)), mat('#c9a66b', { metal: 0.9, rough: 0.3 }), 0, 0, 0, { parent: g });
  g.userData.update = (t) => blobs.forEach((b, i) => { b.position.y = 0.2 + (Math.sin(t * 0.5 + i * 2) * 0.5 + 0.5) * 0.2; b.scale.set(1 + Math.sin(t + i) * 0.3, 1 + Math.cos(t * 1.3 + i) * 0.3, 1); });
  return g;
}

export function mooseHead() {
  const g = new THREE.Group();
  mesh(rbox(0.5, 0.6, 0.06, 0.03), new THREE.MeshPhysicalMaterial({ map: TX.woodTex('#6b3b1f', 'mh'), roughness: 0.4, clearcoat: 0.8 }), 0, 0, 0, { parent: g });
  const fur = mat('#7a4a25', { physical: true, rough: 0.8, sheen: 1, sheenColor: '#c9a06a' });
  mesh(sphere(0.2, 16, 12), fur, 0, 0, 0.18, { parent: g, s: [0.9, 1, 1.1] });
  mesh(sphere(0.13, 14, 10), fur, 0, -0.12, 0.36, { parent: g, s: [0.9, 0.8, 1.3] });
  mesh(sphere(0.06, 10, 8), mat('#3b2314', { rough: 0.4 }), 0, -0.1, 0.5, { parent: g });
  const antler = mat('#e9dcc2', { rough: 0.6 });
  for (const s of [-1, 1]) {
    mesh(tubeAlong([[0, 0, 0], [s * 0.15, 0.08, 0], [s * 0.35, 0.15, 0]], 0.03, 10, 6), antler, s * 0.12, 0.14, 0.2, { parent: g });
    mesh(sphere(0.12, 12, 8), antler, s * 0.5, 0.32, 0.2, { parent: g, s: [1.2, 0.8, 0.25] });
    for (let i = 0; i < 4; i++) mesh(cone(0.025, 0.12, 5), antler, s * (0.4 + i * 0.06), 0.42, 0.2, { parent: g, rz: -s * 0.3 });
    // googly eyes, obviously
    mesh(sphere(0.045, 12, 10), mat('#fff', { physical: true, clearcoat: 1, rough: 0.2 }), s * 0.11, 0.06, 0.33, { parent: g, s: [1, 1, 0.5] });
    mesh(new THREE.CircleGeometry(0.02, 12), new THREE.MeshBasicMaterial({ color: '#111' }), s * 0.11, 0.04, 0.354, { parent: g, cast: false });
  }
  mesh(rbox(0.12, 0.06, 0.04, 0.01), mat('#c92a2a'), 0, -0.25, 0.25, { parent: g });
  return g;
}

export function giantDuck() {
  const g = new THREE.Group();
  const y = mat('#ffd43b', { physical: true, rough: 0.2, clearcoat: 1 });
  mesh(sphere(0.35, 24, 16), y, 0, 0.3, 0, { parent: g, s: [1, 0.8, 1.3] });
  mesh(sphere(0.22, 20, 14), y, 0, 0.68, 0.22, { parent: g });
  mesh(sphere(0.12, 14, 10), mat('#ff922b', { physical: true, rough: 0.2, clearcoat: 1 }), 0, 0.62, 0.43, { parent: g, s: [1.3, 0.5, 1.2] });
  for (const s of [-1, 1]) { mesh(sphere(0.06, 12, 10), mat('#fff', { physical: true, clearcoat: 1 }), s * 0.1, 0.75, 0.38, { parent: g, s: [1, 1, 0.5] }); mesh(new THREE.CircleGeometry(0.028, 12), new THREE.MeshBasicMaterial({ color: '#111' }), s * 0.1, 0.73, 0.412, { parent: g, cast: false }); }
  mesh(cone(0.15, 0.25, 12), y, 0, 0.42, -0.45, { parent: g, rx: -2.2 });
  return g;
}

export function trophyShelf(count = 6) {
  const g = new THREE.Group();
  const wood = new THREE.MeshPhysicalMaterial({ map: TX.woodTex('#7a4a25', 'ts'), roughness: 0.4, clearcoat: 0.6 });
  for (let k = 0; k < 2; k++) mesh(rbox(1.2, 0.04, 0.25, 0.01), wood, 0, 0.4 + k * 0.45, 0, { parent: g });
  for (let i = 0; i < count; i++) {
    const t = new THREE.Group(); t.position.set(-0.45 + (i % 4) * 0.3, 0.42 + Math.floor(i / 4) * 0.45, 0); g.add(t);
    mesh(rbox(0.1, 0.04, 0.08, 0.01), mat('#2b1d16'), 0, 0.02, 0, { parent: t });
    mesh(cyl(0.012, 0.012, 0.1, 6), M.chrome, 0, 0.09, 0, { parent: t });
    mesh(cachedGeo('cup2', () => lathe([[0.0001, 0], [0.02, 0], [0.06, 0.08], [0.065, 0.1]], 16)), mat(['#ffcc33', '#e0e4ea', '#d08a4a'][i % 3], { metal: 1, rough: 0.2, side: THREE.DoubleSide }), 0, 0.13, 0, { parent: t });
    for (const s of [-1, 1]) mesh(torus(0.025, 0.006, 6, 12, Math.PI), mat(['#ffcc33', '#e0e4ea', '#d08a4a'][i % 3], { metal: 1, rough: 0.2 }), s * 0.065, 0.19, 0, { parent: t, rz: s * Math.PI / 2 });
  }
  return g;
}

export function catBed() {
  const g = new THREE.Group();
  mesh(cachedGeo('catbed', () => lathe([[0.0001, 0.02], [0.25, 0.02], [0.32, 0.06], [0.32, 0.14], [0.26, 0.16], [0.24, 0.08], [0.0001, 0.08]], 28)), mat('#e64980', { physical: true, rough: 0.8, sheen: 1 }), 0, 0, 0, { parent: g });
  return g;
}

export function fireplace() {
  const g = new THREE.Group();
  const b = TX.brickTex();
  const bm = new THREE.MeshStandardMaterial({ map: b.map, normalMap: b.normalMap, roughness: 0.85 });
  mesh(rbox(1.4, 1.2, 0.5, 0.02), bm, 0, 0.6, 0, { parent: g });
  mesh(rbox(0.8, 0.6, 0.3, 0.02), mat('#1a1210', { rough: 1 }), 0, 0.4, 0.12, { parent: g });
  mesh(rbox(1.6, 0.08, 0.6, 0.02), new THREE.MeshPhysicalMaterial({ map: TX.woodTex('#5a3417', 'fp'), roughness: 0.4, clearcoat: 0.6 }), 0, 1.24, 0.03, { parent: g });
  for (let i = 0; i < 3; i++) mesh(cyl(0.05, 0.05, 0.5, 10), mat('#6b3b1f', { rough: 0.9 }), 0, 0.15 + i * 0.05, 0.15 + (i % 2) * 0.05, { parent: g, rz: Math.PI / 2, ry: (i - 1) * 0.3 });
  const glow = mesh(sphere(0.15, 12, 8), mat('#ff7a1a', { emissive: '#ff5a10', ei: 4 }), 0, 0.25, 0.15, { parent: g, s: [1.6, 0.6, 0.6], cast: false });
  g.userData.firePos = new THREE.Vector3(0, 0.3, 0.2);
  g.userData.glow = glow;
  return g;
}

export function bookshelf() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: TX.woodTex('#8a5a2b', 'bs'), roughness: 0.6 });
  mesh(rbox(1.0, 1.9, 0.35, 0.02), wood, 0, 0.95, -0.02, { parent: g });
  const r = seeded(19);
  for (let k = 0; k < 4; k++) {
    const y = 0.1 + k * 0.45;
    mesh(rbox(0.92, 0.03, 0.32, 0.005), wood, 0, y, 0.02, { parent: g });
    let x = -0.42;
    while (x < 0.4) { const w = 0.04 + r() * 0.05, h = 0.25 + r() * 0.12; mesh(rbox(w, h, 0.22, 0.005), mat(['#c92a2a', '#1c7ed6', '#2f9e44', '#f08c00', '#5f3dc4', '#212529', '#e8590c'][Math.floor(r() * 7)], { rough: 0.6 }), x + w / 2, y + h / 2 + 0.015, 0.04, { parent: g, rz: r() < 0.1 ? 0.2 : 0 }); x += w + 0.005; }
  }
  return g;
}

export function piano() {
  const g = new THREE.Group();
  const black = mat('#111214', { physical: true, rough: 0.15, clearcoat: 1 });
  mesh(rbox(1.5, 1.2, 0.6, 0.03), black, 0, 0.6, 0, { parent: g });
  mesh(rbox(1.4, 0.04, 0.25, 0.01), mat('#fffff8'), 0, 0.75, 0.38, { parent: g });
  for (let i = 0; i < 20; i++) if (i % 7 !== 2 && i % 7 !== 6) mesh(rbox(0.035, 0.03, 0.14, 0.004), black, -0.66 + i * 0.07, 0.785, 0.32, { parent: g });
  mesh(rbox(1.5, 0.05, 0.3, 0.01), black, 0, 0.74, 0.35, { parent: g });
  mesh(rbox(0.7, 0.1, 0.3, 0.02), mat('#5a1414', { rough: 0.8 }), 0, 0.5, 0.8, { parent: g });
  g.userData.keys = [];
  return g;
}

export function bonsai() {
  const g = new THREE.Group();
  mesh(rbox(0.36, 0.09, 0.24, 0.02), mat('#2b4a6b', { physical: true, rough: 0.3, clearcoat: 0.8 }), 0, 0.045, 0, { parent: g });
  mesh(tubeAlong([[0, 0.08, 0], [0.05, 0.2, 0], [-0.04, 0.3, 0], [0.06, 0.4, 0]], 0.025, 16, 6), mat('#5a3417', { rough: 0.9 }), 0, 0, 0, { parent: g });
  for (const [x, y] of [[0.1, 0.42], [-0.08, 0.34], [0.03, 0.48], [0.14, 0.3]]) mesh(sphere(0.09, 10, 8), mat('#2f9e44', { physical: true, rough: 0.6, sheen: 0.5 }), x, y, 0, { parent: g, s: [1.3, 0.6, 1] });
  return g;
}

export function rug() {
  const g = new THREE.Group();
  mesh(rbox(2.6, 0.012, 1.6, 0.006), new THREE.MeshStandardMaterial({ map: TX.rugTex(), roughness: 0.95 }), 0, 0.006, 0, { parent: g, cast: false });
  return g;
}

export function luckyCat() {
  const g = new THREE.Group();
  const w = mat('#ffffff', { physical: true, rough: 0.2, clearcoat: 1 });
  mesh(sphere(0.16, 18, 14), w, 0, 0.17, 0, { parent: g, s: [1, 1.1, 0.9] });
  mesh(sphere(0.13, 16, 12), w, 0, 0.4, 0, { parent: g });
  for (const s of [-1, 1]) mesh(cone(0.05, 0.08, 4), w, s * 0.08, 0.53, 0, { parent: g, rz: -s * 0.3 });
  for (const s of [-1, 1]) { mesh(sphere(0.03, 10, 8), mat('#fff', { physical: true, clearcoat: 1 }), s * 0.05, 0.42, 0.11, { parent: g, s: [1, 1, 0.5] }); mesh(new THREE.CircleGeometry(0.014, 10), new THREE.MeshBasicMaterial({ color: '#111' }), s * 0.05, 0.41, 0.127, { parent: g, cast: false }); }
  mesh(cyl(0.06, 0.06, 0.012, 16), mat('#ffcc33', { metal: 1, rough: 0.2 }), 0, 0.2, 0.15, { parent: g, rx: Math.PI / 2 });
  mesh(torus(0.11, 0.015, 6, 20), mat('#e03131'), 0, 0.3, 0, { parent: g, rx: Math.PI / 2 });
  const arm = new THREE.Group(); arm.position.set(0.14, 0.32, 0.02); g.add(arm);
  mesh(capsule(0.035, 0.12, 4, 8), w, 0, 0.07, 0, { parent: arm });
  g.userData.update = (t) => { arm.rotation.z = Math.sin(t * 4) * 0.5 - 0.3; };
  return g;
}

export function goldenBurgerStatue() {
  const g = new THREE.Group();
  mesh(rbox(0.5, 0.5, 0.5, 0.03), mat('#2b1d16', { physical: true, rough: 0.3, clearcoat: 0.8 }), 0, 0.25, 0, { parent: g });
  const burger = new THREE.Group(); burger.position.y = 0.5; burger.scale.setScalar(2.6); g.add(burger);
  const gold = mat('#ffcc33', { metal: 1, rough: 0.18 });
  const v = buildVisual('bun', {});
  v.root.traverse((o) => { if (o.isMesh) o.material = gold; });
  v.top.position.y = 0.075;
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.035, 32), gold); p.position.y = 0.05; v.root.add(p);
  burger.add(v.root);
  g.userData.update = (t) => { burger.rotation.y = t * 0.5; };
  return g;
}

export function gnomeGarden() {
  const g = new THREE.Group();
  mesh(rbox(1.0, 0.1, 0.4, 0.03), mat('#6b3b1f', { rough: 0.9 }), 0, 0.05, 0, { parent: g });
  mesh(rbox(0.96, 0.03, 0.36, 0.01), mat('#2f9e44', { rough: 1 }), 0, 0.1, 0, { parent: g });
  for (let i = 0; i < 3; i++) { const v = buildVisual('gnome', {}); v.root.position.set(-0.3 + i * 0.3, 0.11, 0); v.root.rotation.y = (i - 1) * 0.3; g.add(v.root); }
  return g;
}

export const MASCOTS = {
  burger: { name: 'Burger Bob' },
  egg: { name: 'Eggbert' },
  cola: { name: 'Captain Cola' },
  fries: { name: 'Sir Fries-a-lot' },
  tomato: { name: 'Tommy Tomato' }
};

export function mascotStatue(kind) {
  const g = new THREE.Group();
  mesh(cyl(0.16, 0.18, 0.08, 24), mat('#2b1d16', { physical: true, rough: 0.3, clearcoat: 0.8 }), 0, 0.04, 0, { parent: g });
  const body = new THREE.Group(); body.position.y = 0.08; g.add(body);
  let v, eyeY = 0.12, eyeZ = 0.1;
  if (kind === 'burger') { v = buildVisual('bun', {}); v.top.position.y = 0.075; const pit = { cookA: 1, cookB: 1 }; const p = buildVisual('patty', pit); p.update && p.update(pit); p.root.position.y = 0.035; v.root.add(p.root); const c = buildVisual('lettuce_chopped', {}); c.root.position.y = 0.065; v.root.add(c.root); v.root.scale.setScalar(1.6); eyeY = 0.17; eyeZ = 0.14; }
  else if (kind === 'egg') { v = buildVisual('egg', {}); v.root.scale.setScalar(2.4); eyeY = 0.14; eyeZ = 0.075; }
  else if (kind === 'cola') { const cit = { fill: 1, flavor: 'cola', lid: true }; v = buildVisual('cup', cit); v.update(cit); v.root.scale.setScalar(1.3); eyeY = 0.15; eyeZ = 0.07; }
  else if (kind === 'fries') { v = buildVisual('fries', { cook: 1 }); v.update && v.update({ cook: 1 }); v.root.scale.setScalar(1.7); eyeY = 0.09; eyeZ = 0.07; }
  else { v = buildVisual('tomato', {}); v.root.scale.setScalar(2.2); eyeY = 0.13; eyeZ = 0.12; }
  body.add(v.root);
  for (const s of [-1, 1]) {
    mesh(sphere(0.035, 12, 10), mat('#fff', { physical: true, clearcoat: 1, rough: 0.2 }), s * 0.04, eyeY, eyeZ, { parent: body, s: [1, 1, 0.5] });
    mesh(new THREE.CircleGeometry(0.016, 12), new THREE.MeshBasicMaterial({ color: '#111' }), s * 0.04, eyeY - 0.01, eyeZ + 0.018, { parent: body, cast: false });
  }
  // little noodle arms giving thumbs up
  for (const s of [-1, 1]) mesh(tubeAlong([[s * 0.1, 0.08, 0], [s * 0.16, 0.12, 0.02], [s * 0.15, 0.2, 0.04]], 0.012, 10, 6), mat('#ffd43b', { physical: true, rough: 0.3, clearcoat: 1 }), 0, 0, 0, { parent: body });
  g.userData.body = body;
  g.userData.update = (t) => { body.position.y = 0.08 + Math.abs(Math.sin(t * 2)) * 0.02; body.rotation.y = Math.sin(t * 0.8) * 0.3; };
  return g;
}

// ---------- Outdoors ----------
export function streetLamp() {
  const g = new THREE.Group();
  const iron = mat('#2b2f36', { metal: 0.6, rough: 0.5 });
  mesh(cyl(0.08, 0.12, 0.4, 12), iron, 0, 0.2, 0, { parent: g });
  mesh(cyl(0.05, 0.06, 4.2, 12), iron, 0, 2.3, 0, { parent: g });
  mesh(tubeAlong([[0, 4.3, 0], [0, 4.6, 0.2], [0, 4.5, 0.7]], 0.04, 12, 6), iron, 0, 0, 0, { parent: g });
  const bulb = mesh(sphere(0.14, 14, 10), mat('#fff3d0', { emissive: '#ffe2a0', ei: 0 }), 0, 4.32, 0.72, { parent: g, cast: false });
  mesh(cone(0.25, 0.2, 12), iron, 0, 4.46, 0.72, { parent: g });
  g.userData.bulb = bulb;
  return g;
}

export function tree() {
  const g = new THREE.Group();
  mesh(cyl(0.12, 0.18, 2.4, 10), mat('#6b4423', { rough: 0.9 }), 0, 1.2, 0, { parent: g });
  const leaf = mat('#3f9b3a', { physical: true, rough: 0.7, sheen: 0.5 });
  const r = seeded(5);
  for (let i = 0; i < 9; i++) mesh(sphere(0.7 + r() * 0.4, 12, 10), leaf, (r() - 0.5) * 1.4, 2.8 + r() * 1.2, (r() - 0.5) * 1.4, { parent: g });
  return g;
}

export function hydrant() {
  const g = new THREE.Group();
  const red = mat('#d61f1f', { physical: true, rough: 0.3, clearcoat: 0.8 });
  mesh(cyl(0.12, 0.14, 0.6, 16), red, 0, 0.3, 0, { parent: g });
  mesh(sphere(0.13, 16, 10), red, 0, 0.6, 0, { parent: g, s: [1, 0.7, 1] });
  for (const s of [-1, 1]) mesh(cyl(0.05, 0.05, 0.12, 12), red, s * 0.15, 0.4, 0, { parent: g, rz: Math.PI / 2 });
  mesh(cyl(0.04, 0.04, 0.06, 8), red, 0, 0.72, 0, { parent: g });
  return g;
}

export function parkedCar(color = '#4dabf7') {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05 });
  mesh(rbox(1.9, 0.6, 4.2, 0.25), paint, 0, 0.62, 0, { parent: g });
  mesh(rbox(1.7, 0.55, 2.2, 0.25), paint, 0, 1.15, -0.2, { parent: g });
  mesh(rbox(1.72, 0.42, 2.0, 0.2), M.glassDark, 0, 1.17, -0.2, { parent: g, cast: false });
  for (const [x, z] of [[0.85, 1.3], [-0.85, 1.3], [0.85, -1.3], [-0.85, -1.3]]) {
    mesh(cyl(0.36, 0.36, 0.25, 20), M.rubber, x, 0.36, z, { parent: g, rz: Math.PI / 2 });
    mesh(cyl(0.2, 0.2, 0.26, 16), M.chrome, x, 0.36, z, { parent: g, rz: Math.PI / 2 });
  }
  for (const s of [-1, 1]) { mesh(sphere(0.12, 12, 8), mat('#fff8d0', { emissive: '#fff2b0', ei: 1.5 }), s * 0.6, 0.65, 2.1, { parent: g, s: [1, 0.7, 0.4], cast: false }); mesh(sphere(0.1, 10, 8), mat('#ff3b3b', { emissive: '#ff2020', ei: 1 }), s * 0.65, 0.7, -2.1, { parent: g, s: [1, 0.7, 0.4], cast: false }); }
  mesh(rbox(1.95, 0.15, 0.2, 0.05), M.chrome, 0, 0.4, 2.12, { parent: g });
  mesh(rbox(1.95, 0.15, 0.2, 0.05), M.chrome, 0, 0.4, -2.12, { parent: g });
  return g;
}

export function bench() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: TX.woodTex('#a0662c', 'bn'), roughness: 0.7 });
  for (let i = 0; i < 3; i++) mesh(rbox(1.6, 0.04, 0.12, 0.01), wood, 0, 0.45, -0.15 + i * 0.14, { parent: g });
  for (let i = 0; i < 2; i++) mesh(rbox(1.6, 0.12, 0.04, 0.01), wood, 0, 0.7 + i * 0.16, -0.25, { parent: g, rx: -0.15 });
  for (const s of [-1, 1]) mesh(rbox(0.06, 0.45, 0.45, 0.01), M.blackMetal, s * 0.7, 0.22, 0, { parent: g });
  return g;
}

export function awning(w, color = '#c8312b') {
  const g = new THREE.Group();
  const c = TX.makeCanvas(256, 64), x = c.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : color; x.fillRect(i * 32, 0, 32, 64); }
  const tex = TX.toTex(c); tex.repeat.set(w / 2, 1);
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide });
  mesh(new THREE.PlaneGeometry(w, 1.2, 1, 1), m, 0, 0, 0.5, { parent: g, rx: -1.1 });
  // scalloped edge
  for (let i = 0; i < w / 0.25; i++) mesh(cachedGeo('scallop', () => new THREE.CircleGeometry(0.125, 10, Math.PI, Math.PI)), m, -w / 2 + 0.125 + i * 0.25, -0.27, 1.05, { parent: g });
  return g;
}

export function ufo() {
  const g = new THREE.Group();
  const hull = mat('#c0c6d0', { metal: 0.9, rough: 0.25 });
  mesh(sphere(1.6, 32, 12), hull, 0, 0, 0, { parent: g, s: [1, 0.22, 1] });
  mesh(sphere(0.75, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#9fffd1', roughness: 0, transparent: true, opacity: 0.45, clearcoat: 1, emissive: '#40ffa0', emissiveIntensity: 0.4 }), 0, 0.25, 0, { parent: g, s: [1, 0.7, 1] });
  const lights = [];
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; lights.push(mesh(sphere(0.09, 8, 6), mat('#ff4fa8', { emissive: '#ff4fa8', ei: 3 }), Math.cos(a) * 1.45, -0.05, Math.sin(a) * 1.45, { parent: g, cast: false })); }
  const beam = mesh(new THREE.CylinderGeometry(0.4, 1.6, 6, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#a8ffcf', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, -3.1, 0, { parent: g, cast: false });
  g.userData = { lights, beam };
  return g;
}

export function kaiju() {
  const g = new THREE.Group();
  const skin = mat('#2f4f3a', { rough: 0.7 });
  mesh(sphere(3, 16, 12), skin, 0, 8, 0, { parent: g, s: [1, 1.5, 0.9] });
  mesh(sphere(1.8, 14, 10), skin, 0, 13, 1.6, { parent: g, s: [1, 0.9, 1.3] });
  for (const s of [-1, 1]) { mesh(sphere(0.55, 12, 10), mat('#fff', { emissive: '#ffff99', ei: 2 }), s * 0.8, 13.6, 3.2, { parent: g }); mesh(sphere(0.3, 10, 8), mat('#111'), s * 0.8, 13.5, 3.65, { parent: g }); }
  for (let i = 0; i < 6; i++) mesh(cone(0.6, 1.6, 6), mat('#6fd08c', { emissive: '#3fff90', ei: 0.8 }), 0, 13 - i * 1.7, -2.2 + i * 0.1, { parent: g, rx: -0.6 });
  const legs = [];
  for (const s of [-1, 1]) { const l = new THREE.Group(); l.position.set(s * 1.5, 5, 0); g.add(l); mesh(capsule(1.0, 3, 6, 10), skin, 0, -2.5, 0, { parent: l }); legs.push(l); }
  g.userData.legs = legs;
  return g;
}

export function tornadoMesh() {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: '#9aa1a8', transparent: true, opacity: 0.35, roughness: 1, side: THREE.DoubleSide, depthWrite: false });
  const layers = [];
  for (let i = 0; i < 8; i++) { const l = mesh(new THREE.CylinderGeometry(0.15 + i * 0.12, 0.1 + i * 0.1, 0.35, 16, 1, true), m, 0, 0.2 + i * 0.32, 0, { parent: g, cast: false }); layers.push(l); }
  g.userData.layers = layers;
  return g;
}

export function bowlingBall() {
  const g = new THREE.Group();
  mesh(sphere(0.13, 24, 18), mat('#5f3dc4', { physical: true, rough: 0.05, clearcoat: 1, metal: 0.2 }), 0, 0.13, 0, { parent: g });
  for (const [x, y] of [[0.03, 0.05], [-0.03, 0.05], [0, -0.01]]) mesh(cyl(0.015, 0.015, 0.02, 8), mat('#111'), x, 0.13 + y, 0.125, { parent: g, rx: Math.PI / 2, cast: false });
  return g;
}

export function cursedBurger() {
  const g = new THREE.Group();
  const v = buildVisual('bun', {});
  const pit = { cookA: 2.2, cookB: 2.2 }; const p = buildVisual('patty', pit); p.update(pit);
  p.root.position.y = 0.035; v.root.add(p.root); v.top.position.y = 0.07;
  v.root.scale.setScalar(2.2);
  g.add(v.root);
  for (const s of [-1, 1]) mesh(sphere(0.045, 12, 10), mat('#ff2020', { emissive: '#ff0000', ei: 4 }), s * 0.08, 0.2, 0.2, { parent: g, cast: false });
  mesh(torus(0.09, 0.012, 6, 16, Math.PI), mat('#111'), 0, 0.12, 0.23, { parent: g });
  return g;
}

export function tumbleweed() {
  const g = new THREE.Group();
  const m = mat('#b08a4a', { rough: 1 });
  const r = seeded(3);
  for (let i = 0; i < 26; i++) { const a = r() * TAU, b = r() * Math.PI; mesh(torus(0.22 + r() * 0.08, 0.006, 4, 16), m, 0, 0.3, 0, { parent: g, rx: a, ry: b }); }
  return g;
}
