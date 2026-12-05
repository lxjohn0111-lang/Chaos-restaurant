// Detailed kitchen equipment. Each builder returns a Group; animated sub-parts are exposed in group.userData.
import * as THREE from 'three';
import { rbox, cyl, sphere, torus, cone, mesh, cachedGeo, tubeAlong, lathe, bakeLocal, noBake } from '../gfx/geom.js';
import { PhysMat, mat, M } from '../gfx/materials.js';
import * as TX from '../gfx/textures.js';
import { buildVisual, FLAVORS, makeEggShellHalf } from './food.js';
import { seeded } from '../core/util.js';

export const COUNTER_H = 0.95;

function knob(parent, x, y, z, color = '#1d1d1f', rotX = Math.PI / 2) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.x = rotX; parent.add(g);
  mesh(cyl(0.028, 0.032, 0.03, 18), M.chrome, 0, 0.01, 0, { parent: g });
  mesh(cyl(0.024, 0.026, 0.035, 14), mat(color, { physical: true, rough: 0.3, clearcoat: 0.8 }), 0, 0.035, 0, { parent: g });
  mesh(rbox(0.008, 0.012, 0.04, 0.003), mat('#ffffff'), 0, 0.055, 0, { parent: g });
  return g;
}

function cabinetBase(g, w, d, h, opts = {}) {
  // body
  // (body stops 2 cm below h so its top face is hidden inside the counter-top slab instead of z-fighting with it)
  mesh(rbox(w, h - 0.12, d - 0.02, 0.01), opts.bodyMat || M.steel, 0, (h - 0.12) / 2 + 0.1, -0.01, { parent: g });
  // kick plate
  mesh(rbox(w - 0.04, 0.1, d - 0.08, 0.005), M.blackMetal, 0, 0.05, -0.03, { parent: g });
  // doors with handles
  const doors = opts.doors ?? Math.max(1, Math.round(w / 0.6));
  const dw = (w - 0.06) / doors;
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + 0.03 + dw * (i + 0.5);
    mesh(rbox(dw - 0.03, h - 0.28, 0.02, 0.008), opts.doorMat || M.steel, x, (h - 0.28) / 2 + 0.14, d / 2 - 0.01, { parent: g });
    mesh(cyl(0.008, 0.008, Math.min(0.3, dw - 0.15), 8), M.chrome, x, h - 0.22, d / 2 + 0.03, { parent: g, rz: Math.PI / 2 });
    for (const s of [-1, 1]) mesh(cyl(0.006, 0.006, 0.03, 6), M.chrome, x + s * Math.min(0.15, (dw - 0.15) / 2), h - 0.22, d / 2 + 0.012, { parent: g, rx: Math.PI / 2 });
    if (opts.vents) for (let k = 0; k < 4; k++) mesh(rbox(dw * 0.5, 0.008, 0.006, 0.002), M.blackMetal, x, 0.2 + k * 0.03, d / 2 + 0.004, { parent: g, cast: false });
  }
}

export function counter(w, d, h = COUNTER_H, opts = {}) {
  const g = new THREE.Group();
  cabinetBase(g, w, d, h, opts);
  const topM = opts.topMat || M.steel;
  mesh(rbox(w + 0.02, 0.04, d + 0.02, 0.012), topM, 0, h - 0.02, 0, { parent: g });
  if (opts.backsplash) mesh(rbox(w + 0.02, 0.18, 0.025, 0.008), M.steel, 0, h + 0.09, -d / 2 + 0.0125, { parent: g });
  // front edge chrome strip
  mesh(rbox(w + 0.02, 0.012, 0.01, 0.004), M.chrome, 0, h - 0.035, d / 2 + 0.008, { parent: g, cast: false });
  return g;
}

export function coldWell(w = 2.0, d = 0.8) {
  const g = counter(w, d, COUNTER_H, { doors: 3, vents: true, backsplash: true });
  const pans = [];
  const kinds = ['patty', 'bacon', 'sausage', 'cheese', 'ham'];
  const pw = (w - 0.2) / kinds.length;
  // recessed well
  mesh(rbox(w - 0.1, 0.02, d - 0.25, 0.005), M.steelDark, 0, COUNTER_H + 0.003, 0.02, { parent: g, cast: false });
  kinds.forEach((k, i) => {
    const x = -w / 2 + 0.1 + pw * (i + 0.5);
    const pan = new THREE.Group(); pan.position.set(x, COUNTER_H + 0.012, 0.02); g.add(pan);
    mesh(rbox(pw - 0.03, 0.03, d - 0.3, 0.006), M.steel, 0, 0.0, 0, { parent: pan });
    mesh(rbox(pw - 0.05, 0.02, d - 0.32, 0.004), mat('#cfe8f5', { rough: 0.3, metal: 0.3 }), 0, 0.008, 0, { parent: pan, cast: false });
    // display items
    const rnd = seeded(i + 3);
    const count = k === 'cheese' || k === 'ham' ? 4 : 3;
    for (let j = 0; j < count; j++) {
      const it = { cook: 0, cookA: 0, cookB: 0 };
      const v = buildVisual(k, it);
      if (v.update) v.update(it);
      v.root.position.set((rnd() - 0.5) * 0.08, 0.02 + j * (k === 'cheese' || k === 'ham' ? 0.008 : 0.006), (j - count / 2) * 0.09 * (k === 'cheese' ? 0.3 : 1));
      v.root.rotation.y = rnd() * 0.6;
      v.root.scale.setScalar(k === 'bacon' ? 0.7 : 0.8);
      pan.add(v.root);
    }
    const lab = mesh(new THREE.PlaneGeometry(pw - 0.06, 0.06), new THREE.MeshStandardMaterial({ map: TX.labelTex(k.toUpperCase(), '#fff8e8', '#2b1d16', 256, 64, 40), roughness: 0.6 }), x, COUNTER_H - 0.05, d / 2 + 0.012, { parent: g, cast: false });
    pans.push({ kind: k, pan, x, label: lab });
  });
  // sneeze guard glass lid (tilted)
  mesh(rbox(w - 0.06, 0.008, 0.42, 0.003), M.glass, 0, COUNTER_H + 0.38, -0.12, { parent: g, rx: 0.5, cast: false });
  for (const s of [-1, 1]) mesh(cyl(0.008, 0.008, 0.4, 8), M.chrome, s * (w / 2 - 0.05), COUNTER_H + 0.2, -0.28, { parent: g });
  mesh(cyl(0.008, 0.008, w - 0.1, 8), M.chrome, 0, COUNTER_H + 0.4, -0.28, { parent: g, rz: Math.PI / 2 });
  // temp display
  const disp = mesh(rbox(0.16, 0.06, 0.02, 0.006), M.blackMetal, w / 2 - 0.2, COUNTER_H - 0.12, d / 2 + 0.015, { parent: g });
  mesh(new THREE.PlaneGeometry(0.12, 0.04), new THREE.MeshBasicMaterial({ map: TX.labelTex('34°F', '#001a10', '#3cff8a', 128, 48, 36) }), 0, 0, 0.011, { parent: disp, cast: false });
  g.userData.pans = pans;
  return g;
}

export function grill(w = 1.6, d = 0.8) {
  const g = new THREE.Group();
  cabinetBase(g, w, d, COUNTER_H - 0.05, { doors: 2 });
  // body top housing
  mesh(rbox(w, 0.12, d, 0.015), M.steel, 0, COUNTER_H - 0.06, 0, { parent: g });
  // control panel front angled
  mesh(rbox(w, 0.1, 0.06, 0.01), M.steelDark, 0, COUNTER_H - 0.07, d / 2 + 0.01, { parent: g, rx: -0.3 });
  for (let i = 0; i < 4; i++) knob(g, -w / 2 + 0.25 + i * (w - 0.5) / 3, COUNTER_H - 0.07, d / 2 + 0.05, '#1d1d1f');
  const pilot = mesh(sphere(0.012, 8, 6), new THREE.MeshStandardMaterial({ color: '#ff5a1f', emissive: '#ff3a0a', emissiveIntensity: 3 }), w / 2 - 0.08, COUNTER_H - 0.06, d / 2 + 0.05, { parent: g, cast: false });
  // griddle plate
  const plateM = new THREE.MeshStandardMaterial({ color: '#3a3a3e', map: TX.griddleTex(), metalness: 0.7, roughness: 0.42, emissive: '#ff4010', emissiveIntensity: 0 });
  const plate = mesh(rbox(w - 0.08, 0.025, d - 0.18, 0.006), plateM, 0, COUNTER_H, 0.0, { parent: g });
  // grease trough
  mesh(rbox(w - 0.08, 0.03, 0.06, 0.008), M.steelDark, 0, COUNTER_H - 0.005, d / 2 - 0.08, { parent: g });
  mesh(rbox(w - 0.12, 0.01, 0.04, 0.004), mat('#6b4a1a', { physical: true, rough: 0.1, clearcoat: 1 }), 0, COUNTER_H + 0.004, d / 2 - 0.08, { parent: g, cast: false });
  // splash guards
  mesh(rbox(w, 0.22, 0.03, 0.01), M.steel, 0, COUNTER_H + 0.11, -d / 2 + 0.03, { parent: g });
  for (const s of [-1, 1]) mesh(rbox(0.03, 0.18, d - 0.1, 0.01), M.steel, s * (w / 2 - 0.015), COUNTER_H + 0.08, -0.03, { parent: g });
  // spatula hanging on the side
  const spat = new THREE.Group(); spat.position.set(w / 2 + 0.03, COUNTER_H + 0.05, 0.1); g.add(spat);
  mesh(rbox(0.1, 0.004, 0.12, 0.003), M.steel, 0, 0, 0, { parent: spat, rz: Math.PI / 2 });
  mesh(cyl(0.012, 0.012, 0.18, 8), mat('#2b1d16', { rough: 0.5 }), 0, 0.15, 0, { parent: spat });
  // brand plate
  mesh(new THREE.PlaneGeometry(0.28, 0.06), new THREE.MeshStandardMaterial({ map: TX.labelTex('SIZZLEMASTER 9000', '#222', '#ffc93c', 512, 96, 46), metalness: 0.5, roughness: 0.4 }), 0, COUNTER_H + 0.17, -d / 2 + 0.05, { parent: g, cast: false });
  g.userData.plate = plate; g.userData.plateMat = plateM; g.userData.pilot = pilot;
  g.userData.top = COUNTER_H + 0.0125;
  return g;
}

export function stove(w = 1.2, d = 0.8) {
  const g = new THREE.Group();
  // oven body
  mesh(rbox(w, COUNTER_H - 0.1, d, 0.012), M.steel, 0, (COUNTER_H - 0.1) / 2 + 0.1, 0, { parent: g });
  mesh(rbox(w - 0.04, 0.1, d - 0.06, 0.005), M.blackMetal, 0, 0.05, -0.02, { parent: g });
  // oven door w/ window
  mesh(rbox(w - 0.1, 0.5, 0.03, 0.01), M.steel, 0, 0.45, d / 2 + 0.01, { parent: g });
  mesh(rbox(w - 0.3, 0.25, 0.005, 0.005), M.glassDark, 0, 0.45, d / 2 + 0.027, { parent: g, cast: false });
  mesh(cyl(0.012, 0.012, w - 0.25, 10), M.chrome, 0, 0.73, d / 2 + 0.06, { parent: g, rz: Math.PI / 2 });
  for (const s of [-1, 1]) mesh(cyl(0.008, 0.008, 0.05, 6), M.chrome, s * (w / 2 - 0.2), 0.73, d / 2 + 0.035, { parent: g, rx: Math.PI / 2 });
  // control panel
  mesh(rbox(w, 0.1, 0.05, 0.01), M.steelDark, 0, COUNTER_H - 0.08, d / 2 + 0.01, { parent: g, rx: -0.25 });
  for (let i = 0; i < 4; i++) knob(g, -w / 2 + 0.2 + i * (w - 0.4) / 3, COUNTER_H - 0.08, d / 2 + 0.04, '#c92a2a');
  // cooktop
  mesh(rbox(w, 0.03, d, 0.01), M.blackMetal, 0, COUNTER_H - 0.015, 0, { parent: g });
  const burners = [];
  const pans = [];
  for (const s of [-1, 1]) {
    const x = s * w / 4;
    const b = new THREE.Group(); b.position.set(x, COUNTER_H, 0.05); g.add(b);
    mesh(cyl(0.1, 0.1, 0.012, 24), mat('#18181a', { metal: 0.6, rough: 0.5 }), 0, 0.006, 0, { parent: b });
    const flameM = new THREE.MeshBasicMaterial({ color: '#4dabff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const flame = noBake(new THREE.Group()); b.add(flame);
    for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; mesh(cone(0.008, 0.03, 5), flameM, Math.cos(a) * 0.055, 0.025, Math.sin(a) * 0.055, { parent: flame, cast: false }); }
    // grate
    for (let k = 0; k < 4; k++) mesh(rbox(0.26, 0.012, 0.012, 0.004), M.blackMetal, 0, 0.04, 0, { parent: b, ry: k * Math.PI / 4 });
    mesh(torus(0.12, 0.007, 6, 24), M.blackMetal, 0, 0.04, 0, { parent: b, rx: Math.PI / 2 });
    // pan
    const pan = new THREE.Group(); pan.position.set(0, 0.046, 0); b.add(pan);
    const panContent = noBake(new THREE.Group()); pan.add(panContent); pan.userData.content = panContent;
    mesh(cachedGeo('pan', () => lathe([[0.0001, 0], [0.13, 0], [0.145, 0.01], [0.16, 0.045], [0.165, 0.05], [0.158, 0.05], [0.142, 0.014], [0.128, 0.006], [0.0001, 0.006]], 40)), mat('#2c2c30', { metal: 0.7, rough: 0.35 }), 0, 0, 0, { parent: pan });
    mesh(rbox(0.24, 0.02, 0.035, 0.01), mat('#1d1d1f', { rough: 0.5 }), 0.27, 0.04, 0, { parent: pan, rz: -0.12 });
    mesh(rbox(0.06, 0.012, 0.025, 0.005), M.steel, 0.15, 0.04, 0, { parent: pan });
    burners.push({ b, flame, flameM });
    pans.push(pan);
  }
  // egg carton next to stove? (separate)
  g.userData.burners = burners; g.userData.pans = pans;
  g.userData.panTop = COUNTER_H + 0.046 + 0.006;
  return g;
}

export function fryer(w = 1.4, d = 0.8) {
  const g = new THREE.Group();
  cabinetBase(g, w, d, COUNTER_H - 0.05, { doors: 2, vents: true });
  mesh(rbox(w, 0.12, d, 0.015), M.steel, 0, COUNTER_H - 0.06, 0, { parent: g });
  const vats = [];
  for (const s of [-1, 1]) {
    const x = s * w / 4;
    // vat well
    mesh(rbox(w / 2 - 0.12, 0.02, d - 0.22, 0.01), M.steelDark, x, COUNTER_H + 0.005, 0.0, { parent: g });
    const oilM = new PhysMat({ color: '#d99a1e', roughness: 0.05, clearcoat: 1, emissive: '#5a3000', emissiveIntensity: 0.3 });
    const oil = mesh(rbox(w / 2 - 0.16, 0.01, d - 0.26, 0.004), oilM, x, COUNTER_H + 0.012, 0.0, { parent: g, cast: false });
    // basket
    const basket = new THREE.Group(); basket.position.set(x, COUNTER_H + 0.05, 0.0); g.add(basket);
    const wire = mat('#c8ccd2', { metal: 0.9, rough: 0.3 });
    const bw = w / 2 - 0.2, bd = d - 0.32, bh = 0.12;
    for (let k = 0; k <= 6; k++) { mesh(cyl(0.003, 0.003, bh, 4), wire, -bw / 2 + k * bw / 6, -bh / 2, bd / 2, { parent: basket, cast: false }); mesh(cyl(0.003, 0.003, bh, 4), wire, -bw / 2 + k * bw / 6, -bh / 2, -bd / 2, { parent: basket, cast: false }); }
    for (let k = 0; k <= 4; k++) { mesh(cyl(0.003, 0.003, bh, 4), wire, bw / 2, -bh / 2, -bd / 2 + k * bd / 4, { parent: basket, cast: false }); mesh(cyl(0.003, 0.003, bh, 4), wire, -bw / 2, -bh / 2, -bd / 2 + k * bd / 4, { parent: basket, cast: false }); }
    for (const y of [0, -bh]) { mesh(rbox(bw, 0.006, 0.006, 0.002), wire, 0, y, bd / 2, { parent: basket }); mesh(rbox(bw, 0.006, 0.006, 0.002), wire, 0, y, -bd / 2, { parent: basket }); mesh(rbox(0.006, 0.006, bd, 0.002), wire, bw / 2, y, 0, { parent: basket }); mesh(rbox(0.006, 0.006, bd, 0.002), wire, -bw / 2, y, 0, { parent: basket }); }
    for (let k = 0; k <= 6; k++) mesh(rbox(0.004, 0.004, bd, 0.001), wire, -bw / 2 + k * bw / 6, -bh, 0, { parent: basket, cast: false });
    mesh(cyl(0.012, 0.012, 0.3, 8), mat('#d61f1f', { rough: 0.4 }), 0, 0.02, bd / 2 + 0.15, { parent: basket, rx: Math.PI / 2 - 0.3 });
    const content = noBake(new THREE.Group()); content.position.y = -bh + 0.02; basket.add(content);
    bakeLocal(basket); noBake(basket);
    vats.push({ x, oil, oilM, basket, content, bh });
  }
  // back panel with thermometer + lights
  mesh(rbox(w, 0.3, 0.06, 0.01), M.steel, 0, COUNTER_H + 0.15, -d / 2 + 0.03, { parent: g });
  const lights = [];
  for (let i = 0; i < 2; i++) {
    const L = mesh(sphere(0.015, 8, 6), mat('#30ff60', { emissive: '#20ff50', ei: 2 }), (i - 0.5) * w / 2, COUNTER_H + 0.22, -d / 2 + 0.065, { parent: g, cast: false });
    lights.push(L);
    const th = mesh(cyl(0.035, 0.035, 0.015, 20), M.chrome, (i - 0.5) * w / 2 + 0.12, COUNTER_H + 0.2, -d / 2 + 0.065, { parent: g, rx: Math.PI / 2 });
    mesh(new THREE.CircleGeometry(0.03, 20), mat('#fffaf0'), 0, 0.009, 0, { parent: th, rx: -Math.PI / 2, cast: false });
  }
  mesh(new THREE.PlaneGeometry(0.4, 0.07), new THREE.MeshStandardMaterial({ map: TX.labelTex('DEEP DIVE', '#ffc93c', '#c8312b', 512, 96, 60) }), 0, COUNTER_H + 0.1, -d / 2 + 0.062, { parent: g, cast: false });
  g.userData.vats = vats; g.userData.lights = lights;
  return g;
}

export function sodaFountain() {
  const g = new THREE.Group();
  const w = 1.4, d = 0.55, h = 0.75;
  const body = new THREE.Group(); body.position.y = COUNTER_H; g.add(body);
  mesh(rbox(w, h, d, 0.04), mat('#c8312b', { physical: true, rough: 0.25, clearcoat: 1 }), 0, h / 2 + 0.12, -0.1, { parent: body });
  mesh(rbox(w + 0.02, 0.08, d + 0.02, 0.02), M.chrome, 0, h + 0.12, -0.1, { parent: body });
  mesh(rbox(w - 0.1, 0.1, 0.02, 0.01), M.chrome, 0, 0.14, d / 2 - 0.09, { parent: body });
  // drip tray
  mesh(rbox(w - 0.05, 0.035, 0.28, 0.008), M.steel, 0, 0.018, 0.12, { parent: body });
  mesh(new THREE.PlaneGeometry(w - 0.1, 0.24), new THREE.MeshStandardMaterial({ map: (() => { const t = TX.grateTex().clone(); t.repeat.set(10, 2); t.needsUpdate = true; return t; })(), metalness: 0.7, roughness: 0.4 }), 0, 0.037, 0.12, { parent: body, rx: -Math.PI / 2, cast: false });
  const nozzles = [];
  const flavors = Object.keys(FLAVORS);
  flavors.forEach((f, i) => {
    const x = -w / 2 + 0.2 + i * (w - 0.4) / 3;
    // backlit panel
    const fl = FLAVORS[f];
    const panel = mesh(rbox(0.26, 0.3, 0.02, 0.01), new THREE.MeshStandardMaterial({ map: TX.labelTex(fl.name.toUpperCase(), fl.color, '#ffffff', 256, 300, 34), emissive: '#ffffff', emissiveMap: TX.labelTex(fl.name.toUpperCase(), fl.color, '#ffffff', 256, 300, 34), emissiveIntensity: 0.6 }), x, 0.55, d / 2 - 0.08, { parent: body, cast: false });
    // nozzle + lever
    mesh(cyl(0.02, 0.014, 0.06, 12), M.chrome, x, 0.27, 0.07, { parent: body });
    mesh(cyl(0.024, 0.024, 0.02, 12), M.chrome, x, 0.31, 0.06, { parent: body });
    const lever = noBake(new THREE.Group()); lever.position.set(x, 0.3, 0.1); body.add(lever);
    mesh(rbox(0.05, 0.14, 0.015, 0.006), mat('#f4f2ec', { physical: true, rough: 0.3, clearcoat: 1 }), 0, -0.07, 0, { parent: lever });
    const stream = mesh(cyl(0.007, 0.007, 0.22, 8), new PhysMat({ color: fl.color, roughness: 0.05, transparent: true, opacity: 0.85, clearcoat: 1 }), x, 0.14, 0.07, { parent: body, cast: false });
    stream.visible = false; noBake(stream);
    nozzles.push({ flavor: f, x, lever, stream, cupPos: new THREE.Vector3(x, COUNTER_H + 0.04, 0.07) });
  });
  // ice chute
  mesh(rbox(0.16, 0.14, 0.12, 0.02), M.chrome, w / 2 - 0.1, h - 0.05, 0.18, { parent: body });
  mesh(new THREE.PlaneGeometry(0.6, 0.09), new THREE.MeshStandardMaterial({ map: TX.labelTex('SODA-TRON', '#c8312b', '#ffffff', 512, 80, 56), emissive: '#ffffff', emissiveIntensity: 0.2, emissiveMap: TX.labelTex('SODA-TRON', '#c8312b', '#ffffff', 512, 80, 56) }), 0, h + 0.03, d / 2 - 0.09 + 0.012, { parent: body, cast: false });
  g.userData.nozzles = nozzles;
  return g;
}

export function coffeeMachine() {
  const g = new THREE.Group();
  const b = new THREE.Group(); b.position.y = COUNTER_H; g.add(b);
  const red = mat('#e8e0d0', { physical: true, rough: 0.25, clearcoat: 1 });
  mesh(rbox(0.7, 0.5, 0.5, 0.05), red, 0, 0.3, -0.05, { parent: b });
  mesh(rbox(0.72, 0.06, 0.52, 0.02), M.chrome, 0, 0.58, -0.05, { parent: b });
  mesh(rbox(0.6, 0.03, 0.22, 0.01), M.steel, 0, 0.03, 0.14, { parent: b });
  // group head + portafilter
  mesh(cyl(0.05, 0.05, 0.06, 16), M.chrome, 0, 0.32, 0.18, { parent: b });
  const pf = new THREE.Group(); pf.position.set(0, 0.28, 0.2); b.add(pf);
  mesh(cyl(0.045, 0.04, 0.04, 16), M.chrome, 0, 0, 0, { parent: pf });
  mesh(cyl(0.012, 0.012, 0.16, 8), mat('#2b1d16'), 0.0, -0.01, 0.1, { parent: pf, rx: Math.PI / 2 - 0.1 });
  // gauges
  for (const s of [-1, 1]) {
    const ga = mesh(cyl(0.05, 0.05, 0.02, 24), M.chrome, s * 0.2, 0.44, 0.2, { parent: b, rx: Math.PI / 2 });
    mesh(new THREE.CircleGeometry(0.042, 24), mat('#fffaf0'), 0, 0.011, 0, { parent: ga, rx: -Math.PI / 2, cast: false });
    const needle = noBake(mesh(rbox(0.004, 0.035, 0.003, 0.001), mat('#c8312b'), 0, 0.013, 0.012, { parent: ga, rx: -Math.PI / 2, cast: false }));
    if (s < 0) g.userData.needle = needle; else g.userData.needle2 = needle;
  }
  // steam wand
  mesh(tubeAlong([[0.28, 0.4, 0.15], [0.3, 0.3, 0.22], [0.3, 0.12, 0.22]], 0.008, 12, 6), M.chrome, 0, 0, 0, { parent: b });
  // button
  const btn = mesh(cyl(0.03, 0.03, 0.02, 16), mat('#30ff60', { emissive: '#20ff50', ei: 1.5 }), -0.22, 0.25, 0.205, { parent: b, rx: Math.PI / 2, cast: false });
  // cups on top
  for (let i = 0; i < 3; i++) { const v = buildVisual('mug', {}); v.root.scale.setScalar(0.7); v.root.position.set(-0.2 + i * 0.2, 0.61, -0.1); v.root.rotation.y = i; b.add(v.root); }
  const stream = mesh(cyl(0.005, 0.005, 0.15, 6), mat('#5a3417', { physical: true, rough: 0.1, clearcoat: 1 }), 0, 0.17, 0.2, { parent: b, cast: false });
  stream.visible = false; noBake(stream); noBake(btn);
  g.userData.button = btn; g.userData.stream = stream;
  g.userData.cupPos = new THREE.Vector3(0, COUNTER_H + 0.045, 0.2);
  return g;
}

export function blender() {
  const g = new THREE.Group();
  const b = new THREE.Group(); b.position.y = COUNTER_H; g.add(b);
  mesh(rbox(0.22, 0.14, 0.2, 0.04), mat('#5c7cfa', { physical: true, rough: 0.25, clearcoat: 1 }), 0, 0.07, 0, { parent: b });
  const buttons = [];
  ['vanilla', 'chocolate', 'strawberry'].forEach((f, i) => {
    const c = { vanilla: '#fff1cf', chocolate: '#6b3a1e', strawberry: '#ff8fb0' }[f];
    buttons.push({ flavor: f, mesh: mesh(cyl(0.018, 0.018, 0.015, 12), mat(c, { physical: true, rough: 0.2, clearcoat: 1 }), -0.06 + i * 0.06, 0.08, 0.102, { parent: b, rx: Math.PI / 2 }) });
  });
  const jar = noBake(new THREE.Group()); jar.position.y = 0.14; b.add(jar);
  mesh(cachedGeo('jar', () => lathe([[0.06, 0], [0.065, 0.02], [0.08, 0.22], [0.082, 0.23]], 24)), new PhysMat({ color: '#eaf6ff', roughness: 0.03, transparent: true, opacity: 0.3, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, { parent: jar, cast: false });
  mesh(cyl(0.085, 0.085, 0.03, 24), mat('#212529', { rough: 0.5 }), 0, 0.245, 0, { parent: jar });
  const blend = mesh(cyl(0.07, 0.06, 0.1, 20), mat('#fff1cf', { rough: 0.5 }), 0, 0.06, 0, { parent: jar, cast: false });
  blend.visible = false;
  g.userData.buttons = buttons; g.userData.jar = jar; g.userData.blend = blend;
  g.userData.cupPos = new THREE.Vector3(0.22, COUNTER_H, 0.05);
  return g;
}

export function cuttingBoard() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#d9a066', map: TX.woodTex('#c98d55', 'cb'), roughness: 0.7 });
  mesh(rbox(0.5, 0.035, 0.34, 0.012), wood, 0, 0.0175, 0, { parent: g });
  mesh(cyl(0.02, 0.02, 0.04, 12), mat('#2b1d16'), 0.21, 0.02, 0.13, { parent: g });
  const knife = noBake(new THREE.Group()); knife.position.set(0.05, 0.05, -0.1); g.add(knife);
  const blade = new THREE.Shape(); blade.moveTo(0, 0); blade.lineTo(0.22, 0); blade.quadraticCurveTo(0.26, 0.0, 0.25, 0.05); blade.lineTo(0, 0.055); blade.closePath();
  mesh(cachedGeo('blade', () => new THREE.ExtrudeGeometry(blade, { depth: 0.003, bevelEnabled: false })), mat('#e8ecf0', { metal: 1, rough: 0.18 }), -0.12, 0, 0, { parent: knife, rx: Math.PI / 2 });
  mesh(rbox(0.12, 0.028, 0.02, 0.008), mat('#2b1d16', { rough: 0.5 }), -0.18, 0.0, 0.025, { parent: knife });
  for (const x of [-0.21, -0.15]) mesh(cyl(0.004, 0.004, 0.022, 6), M.chrome, x, 0.0, 0.025, { parent: knife, rx: Math.PI / 2 });
  g.userData.knife = knife;
  g.userData.top = 0.035;
  return g;
}

export function wireBin(kind, w = 0.5, d = 0.34) {
  // basket/crate with a pile of ingredient display models
  const g = new THREE.Group();
  const isCrate = ['tomato', 'lettuce', 'onion'].includes(kind);
  if (isCrate) {
    const wood = new THREE.MeshStandardMaterial({ color: '#c99b62', map: TX.woodTex('#b88a52', 'cr'), roughness: 0.8 });
    mesh(rbox(w, 0.02, d, 0.005), wood, 0, 0.01, 0, { parent: g });
    for (const s of [-1, 1]) {
      for (let k = 0; k < 2; k++) mesh(rbox(w, 0.04, 0.015, 0.004), wood, 0, 0.04 + k * 0.06, s * (d / 2), { parent: g });
      for (let k = 0; k < 2; k++) mesh(rbox(0.015, 0.04, d, 0.004), wood, s * (w / 2), 0.04 + k * 0.06, 0, { parent: g });
      mesh(rbox(0.03, 0.14, 0.03, 0.006), wood, s * w / 2, 0.07, d / 2, { parent: g }); mesh(rbox(0.03, 0.14, 0.03, 0.006), wood, s * w / 2, 0.07, -d / 2, { parent: g });
    }
  } else if (kind !== 'plate' && kind !== 'cup' && kind !== 'mug' && kind !== 'egg') {
    const wire = mat('#c8ccd2', { metal: 0.9, rough: 0.3 });
    mesh(rbox(w, 0.01, d, 0.004), wire, 0, 0.005, 0, { parent: g });
    for (let k = 0; k < 7; k++) { mesh(cyl(0.003, 0.003, 0.1, 4), wire, -w / 2 + k * w / 6, 0.05, d / 2, { parent: g, cast: false }); mesh(cyl(0.003, 0.003, 0.1, 4), wire, -w / 2 + k * w / 6, 0.05, -d / 2, { parent: g, cast: false }); }
    for (const y of [0.05, 0.1]) { mesh(rbox(w, 0.005, 0.005, 0.002), wire, 0, y, d / 2, { parent: g }); mesh(rbox(w, 0.005, 0.005, 0.002), wire, 0, y, -d / 2, { parent: g }); mesh(rbox(0.005, 0.005, d, 0.002), wire, w / 2, y, 0, { parent: g }); mesh(rbox(0.005, 0.005, d, 0.002), wire, -w / 2, y, 0, { parent: g }); }
  }
  const rnd = seeded(kind.length * 31);
  const place = (n, fn) => { for (let i = 0; i < n; i++) fn(i); };
  if (kind === 'plate') {
    place(9, (i) => { const v = buildVisual('plate', {}); v.root.position.y = i * 0.013; g.add(v.root); });
  } else if (kind === 'cup') {
    for (let s = 0; s < 2; s++) place(5, (i) => { const v = buildVisual('cup', { fill: 0 }); v.update && v.update({ fill: 0 }); v.root.position.set((s - 0.5) * 0.15, i * 0.025, 0); g.add(v.root); });
  } else if (kind === 'mug') {
    mesh(rbox(0.45, 0.02, 0.18, 0.006), M.steel, 0, 0.01, 0, { parent: g });
    place(6, (i) => { const v = buildVisual('mug', {}); v.update && v.update({}); v.root.position.set(-0.18 + (i % 3) * 0.18, 0.02 + Math.floor(i / 3) * 0.105, (i >= 3 ? -0.0 : 0)); v.root.rotation.y = rnd() * 6; g.add(v.root); });
  } else if (kind === 'egg') {
    const pulp = mat('#c9b48c', { rough: 0.95 });
    mesh(rbox(0.36, 0.04, 0.2, 0.01), pulp, 0, 0.02, 0, { parent: g });
    mesh(rbox(0.36, 0.01, 0.2, 0.005), pulp, 0, 0.12, -0.1, { parent: g, rx: -1.2 });
    place(10, (i) => { const v = buildVisual('egg', {}); v.root.position.set(-0.144 + (i % 5) * 0.072, 0.025, i < 5 ? -0.045 : 0.045); v.root.scale.setScalar(0.85); g.add(v.root); });
  } else if (kind === 'fries_raw') {
    // chest freezer handled elsewhere; show bags
    place(3, (i) => { mesh(rbox(0.16, 0.06, 0.24, 0.03), new THREE.MeshStandardMaterial({ map: TX.labelTex('FRIES', '#ffd43b', '#c8312b', 256, 128, 64), roughness: 0.4 }), (i - 1) * 0.15, 0.04 + (i % 2) * 0.03, 0, { parent: g, ry: (i - 1) * 0.2 }); });
  } else if (kind === 'bun' || kind === 'bread' || kind === 'hotdog_bun') {
    place(kind === 'bread' ? 3 : 4, (i) => { const v = buildVisual(kind, {}); v.root.position.set((i % 2 - 0.5) * (kind === 'hotdog_bun' ? 0.05 : 0.2), 0.012 + Math.floor(i / 2) * (kind === 'bread' ? 0.05 : 0.08), (kind === 'hotdog_bun' ? (i - 1.5) * 0.07 : (Math.floor(i / 2) - 0.5) * 0.05)); v.root.rotation.y = rnd() * 0.8 + (kind === 'hotdog_bun' ? Math.PI / 2 : 0); v.root.scale.setScalar(0.85); g.add(v.root); });
  } else {
    place(kind === 'lettuce' ? 3 : 6, (i) => { const v = buildVisual(kind, {}); v.root.position.set((rnd() - 0.5) * (w - 0.14), 0.02 + (i > 3 ? 0.05 : 0), (rnd() - 0.5) * (d - 0.12)); v.root.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6, (rnd() - 0.5) * 0.5); v.root.scale.setScalar(kind === 'lettuce' ? 0.85 : 0.9); g.add(v.root); });
  }
  // label tag
  const names = { bun: 'BUNS', bread: 'BREAD', hotdog_bun: 'HOTDOG BUNS', tomato: 'TOMATO', lettuce: 'LETTUCE', onion: 'ONION', plate: 'PLATES', cup: 'CUPS', mug: 'MUGS', egg: 'EGGS', fries_raw: 'FRIES' };
  if (names[kind]) mesh(new THREE.PlaneGeometry(0.2, 0.05), new THREE.MeshStandardMaterial({ map: TX.labelTex(names[kind], '#fff8e8', '#c8312b', 256, 64, 34), roughness: 0.6 }), 0, 0.06, d / 2 + 0.012, { parent: g, cast: false });
  return g;
}

export function trashCan() {
  const g = new THREE.Group();
  const body = mat('#3b5bdb', { physical: true, rough: 0.35, clearcoat: 0.6 });
  mesh(cachedGeo('trash', () => lathe([[0.0001, 0], [0.18, 0], [0.2, 0.02], [0.22, 0.65], [0.225, 0.66]], 28)), body, 0, 0, 0, { parent: g });
  const lid = noBake(new THREE.Group()); lid.position.set(0, 0.67, -0.2); g.add(lid);
  mesh(cachedGeo('trashLid', () => lathe([[0.0001, 0.06], [0.12, 0.05], [0.22, 0.02], [0.235, 0.0]], 28)), M.steel, 0, 0, 0.2, { parent: lid });
  mesh(rbox(0.12, 0.03, 0.08, 0.01), M.blackMetal, 0, 0.02, 0.24, { parent: g });
  mesh(new THREE.PlaneGeometry(0.2, 0.08), new THREE.MeshStandardMaterial({ map: TX.labelTex('TRASH', '#ffffff', '#3b5bdb', 256, 96, 56), roughness: 0.5 }), 0, 0.45, 0.215, { parent: g, rx: -0.03, cast: false });
  g.userData.lid = lid;
  return g;
}

export function sink() {
  const g = counter(1.4, 0.8, COUNTER_H, { doors: 2 });
  mesh(rbox(0.9, 0.02, 0.5, 0.01), M.steelDark, 0, COUNTER_H + 0.001, 0.0, { parent: g, cast: false });
  mesh(rbox(0.86, 0.01, 0.46, 0.01), mat('#9fb4c4', { physical: true, rough: 0.05, transparent: true, opacity: 0.6, clearcoat: 1 }), 0, COUNTER_H + 0.004, 0.0, { parent: g, cast: false });
  mesh(tubeAlong([[0, 0, -0.3], [0, 0.35, -0.3], [0, 0.42, -0.2], [0, 0.35, -0.1]], 0.018, 16, 8), M.chrome, 0, COUNTER_H, 0, { parent: g });
  for (const s of [-1, 1]) mesh(cyl(0.025, 0.03, 0.05, 12), M.chrome, s * 0.12, COUNTER_H + 0.03, -0.3, { parent: g });
  // dish rack with plates
  const rack = new THREE.Group(); rack.position.set(0.5, COUNTER_H, -0.1); g.add(rack);
  for (let i = 0; i < 4; i++) { const v = buildVisual('plate', {}); v.root.rotation.x = Math.PI / 2 - 0.2; v.root.position.set(0, 0.17, -0.15 + i * 0.06); v.root.scale.setScalar(0.85); rack.add(v.root); }
  return g;
}

export function shelfUnit(w = 1.2, h = 2.0) {
  const g = new THREE.Group();
  const wire = M.chrome;
  for (const x of [-w / 2, w / 2]) for (const z of [-0.2, 0.2]) mesh(cyl(0.012, 0.012, h, 8), wire, x, h / 2, z, { parent: g });
  const rnd = seeded(91);
  for (let k = 0; k < 4; k++) {
    const y = 0.15 + k * (h - 0.3) / 3;
    mesh(rbox(w, 0.02, 0.44, 0.005), M.steel, 0, y, 0, { parent: g });
    // stock: cans, jars, boxes
    let x = -w / 2 + 0.08;
    while (x < w / 2 - 0.1) {
      const t = rnd();
      if (t < 0.4) { const c = ['#c92a2a', '#2b8a3e', '#e67700', '#1971c2'][Math.floor(rnd() * 4)]; mesh(cyl(0.045, 0.045, 0.12, 14), mat(c, { physical: true, rough: 0.3, metal: 0.3, clearcoat: 0.6 }), x, y + 0.07, (rnd() - 0.5) * 0.2, { parent: g }); x += 0.1; }
      else if (t < 0.7) { mesh(rbox(0.14, 0.2 + rnd() * 0.1, 0.12, 0.01), mat(['#ffd43b', '#f8f9fa', '#e8590c', '#7048e8'][Math.floor(rnd() * 4)], { rough: 0.7 }), x + 0.04, y + 0.12, 0, { parent: g }); x += 0.17; }
      else { mesh(cachedGeo('jar2', () => lathe([[0.0001, 0], [0.05, 0], [0.055, 0.02], [0.055, 0.14], [0.04, 0.16], [0.04, 0.18], [0.0001, 0.18]], 18)), new PhysMat({ color: ['#c3fae8', '#fff3bf', '#ffe3e3'][Math.floor(rnd() * 3)], roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1 }), x + 0.02, y + 0.01, 0, { parent: g }); mesh(cyl(0.042, 0.042, 0.02, 14), mat('#c92a2a'), x + 0.02, y + 0.2, 0, { parent: g }); x += 0.13; }
    }
  }
  return g;
}

export function tallFridge() {
  const g = new THREE.Group();
  mesh(rbox(1.1, 2.1, 0.75, 0.03), M.steel, 0, 1.05, 0, { parent: g });
  for (const s of [-1, 1]) {
    mesh(rbox(0.53, 2.0, 0.03, 0.01), M.steel, s * 0.27, 1.07, 0.39, { parent: g });
    mesh(cyl(0.012, 0.012, 0.7, 8), M.chrome, s * 0.04, 1.2, 0.44, { parent: g });
  }
  const rnd = seeded(14);
  // magnets + notes
  const notes = ['BUY EGGS', 'DON\'T FEED THE GOAT', 'ALIEN = 5x TIP', 'fire ext. → wall', 'Zorp\'s order: ???'];
  notes.forEach((n, i) => {
    const p = mesh(new THREE.PlaneGeometry(0.16, 0.12), new THREE.MeshStandardMaterial({ map: TX.labelTex(n, ['#fff3bf', '#d3f9d8', '#ffe3e3', '#d0ebff', '#f3d9fa'][i], '#333', 256, 192, 26), roughness: 0.9 }), (i % 2 ? 0.27 : -0.27) + (rnd() - 0.5) * 0.15, 1.0 + i * 0.18, 0.407, { parent: g, rz: (rnd() - 0.5) * 0.3, cast: false });
    mesh(sphere(0.012, 8, 6), mat(['#e03131', '#1c7ed6', '#2f9e44', '#f08c00'][i % 4], { physical: true, rough: 0.2, clearcoat: 1 }), 0, 0.05, 0.006, { parent: p });
  });
  return g;
}

export function heatLamp(w) {
  const g = new THREE.Group();
  mesh(rbox(w, 0.06, 0.18, 0.02), M.steel, 0, 0, 0, { parent: g });
  const bulbs = [];
  for (let i = 0; i < Math.round(w / 0.5); i++) {
    const x = -w / 2 + 0.25 + i * 0.5;
    bulbs.push(mesh(cyl(0.025, 0.025, 0.02, 12), mat('#ff7a2a', { emissive: '#ff5a10', ei: 4 }), x, -0.035, 0, { parent: g, cast: false }));
  }
  return g;
}

export function ticketRail(w) {
  const g = new THREE.Group();
  mesh(rbox(w, 0.04, 0.04, 0.01), M.chrome, 0, 0, 0, { parent: g });
  const rnd = seeded(66);
  for (let i = 0; i < 6; i++) mesh(new THREE.PlaneGeometry(0.1, 0.16), new THREE.MeshStandardMaterial({ map: TX.labelTex('#' + (100 + i * 7), '#fffdf6', '#444', 128, 200, 28), roughness: 0.9, side: THREE.DoubleSide }), -w / 2 + 0.2 + i * (w - 0.4) / 5, -0.09, 0.022, { parent: g, rz: (rnd() - 0.5) * 0.2, cast: false });
  return g;
}

export function mopStation() {
  const g = new THREE.Group();
  const y = mat('#ffd43b', { physical: true, rough: 0.3, clearcoat: 0.8 });
  mesh(cachedGeo('bucket', () => lathe([[0.0001, 0.04], [0.16, 0.04], [0.18, 0.06], [0.2, 0.32], [0.21, 0.33]], 24)), y, 0, 0, 0, { parent: g });
  mesh(cachedGeo('bucketIn', () => new THREE.CircleGeometry(0.19, 24).rotateX(-Math.PI / 2)), mat('#8fb3c9', { physical: true, rough: 0.05, transparent: true, opacity: 0.85, clearcoat: 1 }), 0, 0.26, 0, { parent: g, cast: false });
  for (const [x, z] of [[0.13, 0.13], [-0.13, 0.13], [0.13, -0.13], [-0.13, -0.13]]) mesh(sphere(0.025, 8, 6), M.blackMetal, x, 0.025, z, { parent: g });
  mesh(rbox(0.25, 0.18, 0.08, 0.02), mat('#adb5bd', { metal: 0.5, rough: 0.4 }), 0, 0.42, -0.1, { parent: g });
  mesh(torus(0.2, 0.006, 6, 20, Math.PI), M.chrome, 0, 0.33, 0, { parent: g, rx: -0.3 });
  // wet floor sign
  const sign = new THREE.Group(); sign.position.set(0.45, 0, 0.1); g.add(sign);
  const sm = new THREE.MeshStandardMaterial({ map: TX.cautionSignTex(), roughness: 0.4, side: THREE.DoubleSide });
  mesh(rbox(0.3, 0.55, 0.01, 0.01), sm, 0, 0.28, 0.08, { parent: sign, rx: -0.25 });
  mesh(rbox(0.3, 0.55, 0.01, 0.01), sm, 0, 0.28, -0.08, { parent: sign, rx: 0.25 });
  return g;
}

export function extinguisherMount() {
  const g = new THREE.Group();
  mesh(rbox(0.18, 0.06, 0.12, 0.01), M.blackMetal, 0, 0.3, -0.02, { parent: g });
  mesh(rbox(0.3, 0.22, 0.01, 0.005), new THREE.MeshStandardMaterial({ map: TX.labelTex('FIRE ↓', '#d61f1f', '#ffffff', 256, 192, 70), roughness: 0.5 }), 0, 0.8, -0.06, { parent: g, cast: false });
  return g;
}

export function wallPhone() {
  const g = new THREE.Group();
  const red = mat('#c92a2a', { physical: true, rough: 0.2, clearcoat: 1 });
  mesh(rbox(0.18, 0.28, 0.08, 0.03), red, 0, 0, 0, { parent: g });
  for (let i = 0; i < 12; i++) mesh(cyl(0.012, 0.012, 0.01, 10), mat('#f8f9fa'), -0.04 + (i % 3) * 0.04, 0.05 - Math.floor(i / 3) * 0.035, 0.045, { parent: g, rx: Math.PI / 2, cast: false });
  const handset = noBake(new THREE.Group()); handset.position.set(-0.13, 0.0, 0.03); g.add(handset);
  mesh(rbox(0.05, 0.26, 0.05, 0.02), red, 0, 0, 0, { parent: handset });
  for (const s of [-1, 1]) mesh(sphere(0.04, 12, 10), red, 0, s * 0.13, 0.015, { parent: handset, s: [1, 0.8, 0.7] });
  const pts = [];
  for (let i = 0; i < 80; i++) { const t = i / 80; pts.push(new THREE.Vector3(-0.13 + Math.cos(i * 0.9) * 0.015, -0.13 - t * 0.35, 0.03 + Math.sin(i * 0.9) * 0.015 + t * 0.05)); }
  mesh(tubeAlong(pts, 0.004, 160, 4), mat('#8a1c1c'), 0, 0, 0, { parent: g, cast: false });
  g.userData.handset = handset;
  return g;
}

export function register() {
  const g = new THREE.Group();
  const body = mat('#495057', { physical: true, rough: 0.35, clearcoat: 0.6 });
  mesh(rbox(0.42, 0.12, 0.4, 0.02), body, 0, 0.06, 0, { parent: g });
  mesh(rbox(0.4, 0.14, 0.2, 0.02), body, 0, 0.17, -0.08, { parent: g, rx: -0.4 });
  for (let i = 0; i < 16; i++) mesh(rbox(0.035, 0.015, 0.03, 0.005), mat(i % 5 === 0 ? '#ffd43b' : '#f8f9fa', { rough: 0.4 }), -0.1 + (i % 4) * 0.05, 0.2 - Math.floor(i / 4) * 0.012 + 0.01, -0.04 + Math.floor(i / 4) * 0.035 - 0.08, { parent: g, rx: -0.4, cast: false });
  const disp = mesh(rbox(0.24, 0.08, 0.04, 0.01), M.blackMetal, 0, 0.32, -0.15, { parent: g });
  const screen = mesh(new THREE.PlaneGeometry(0.2, 0.05), new THREE.MeshBasicMaterial({ map: TX.labelTex('$ 0.00', '#06200f', '#40ff80', 256, 64, 44) }), 0, 0, 0.021, { parent: disp, cast: false });
  const drawer = noBake(mesh(rbox(0.38, 0.05, 0.36, 0.01), mat('#343a40', { rough: 0.4 }), 0, -0.025, 0.02, { parent: g }));
  g.userData.drawer = drawer; g.userData.screen = screen;
  return g;
}

export function bellOnCounter() {
  const g = new THREE.Group();
  mesh(cyl(0.05, 0.055, 0.012, 20), mat('#2b1d16', { rough: 0.5 }), 0, 0.006, 0, { parent: g });
  mesh(sphere(0.045, 20, 10), mat('#ffd43b', { metal: 1, rough: 0.15 }), 0, 0.012, 0, { parent: g, s: [1, 0.8, 1] });
  mesh(cyl(0.006, 0.006, 0.02, 6), M.chrome, 0, 0.055, 0, { parent: g });
  return g;
}

export function chestFreezer() {
  const g = new THREE.Group();
  mesh(rbox(0.75, 0.85, 0.75, 0.04), mat('#f1f3f5', { physical: true, rough: 0.3, clearcoat: 0.6 }), 0, 0.425, 0, { parent: g });
  mesh(rbox(0.6, 0.02, 0.6, 0.01), M.glassDark, 0, 0.86, 0, { parent: g, cast: false });
  const contents = wireBin('fries_raw', 0.5, 0.4);
  contents.position.set(0, 0.68, 0); contents.scale.setScalar(1);
  g.add(contents);
  mesh(rbox(0.66, 0.03, 0.02, 0.008), M.chrome, 0, 0.82, 0.38, { parent: g });
  mesh(new THREE.PlaneGeometry(0.3, 0.08), new THREE.MeshStandardMaterial({ map: TX.labelTex('FROZEN FRIES', '#4dabf7', '#ffffff', 256, 64, 30) }), 0, 0.6, 0.376, { parent: g, cast: false });
  return g;
}

export function cupStack() { return wireBin('cup', 0.3, 0.2); }

export function swingDoor(w) {
  const g = new THREE.Group();
  const door = noBake(new THREE.Group()); g.add(door);
  mesh(rbox(w, 0.9, 0.04, 0.02), mat('#c8312b', { physical: true, rough: 0.3, clearcoat: 0.8 }), w / 2, 0.55, 0, { parent: door });
  mesh(cyl(0.06, 0.06, 0.02, 20), M.chrome, w / 2, 0.75, 0.025, { parent: door, rx: Math.PI / 2 });
  g.userData.door = door;
  return g;
}

export { makeEggShellHalf };
