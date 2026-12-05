// Builds the restaurant, the street outside, lighting, sky, colliders and placement surfaces.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { rbox, mesh, bakeStatic, bakeLocal, cachedGeo } from '../gfx/geom.js';
import { PhysMat, mat, M } from '../gfx/materials.js';
import * as TX from '../gfx/textures.js';
import * as K from '../models/kitchen.js';
import * as D from '../models/decor.js';
import { lerp, clamp, seeded } from '../core/util.js';
import { setCupBrand } from '../models/food.js';

export const ROOM = { minX: -9, maxX: 9, minZ: -7, maxZ: 7, H: 3.6 };
export const KITCHEN_Z = -1.3;

const SHADOW_LAYER = 1; // the key light's shadow camera only sees this layer

export const WALL_COLORS = { mint: '#a8e6cf', butter: '#ffe8a3', salmon: '#ffb4a2', sky: '#a5d8ff', lavender: '#d0bfff', sage: '#b2c9ab', peach: '#ffd8b1', charcoal: '#4a4e57', bubblegum: '#ffc2e2' };

export const TABLES = [
  { id: 1, x: -2.8, z: 0.9 }, { id: 2, x: 2.8, z: 0.9 }, { id: 3, x: -2.8, z: 3.8 }, { id: 4, x: 2.8, z: 3.8 },
  { id: 5, x: -6.4, z: 0.9 }, { id: 6, x: 6.4, z: 0.9 }, { id: 7, x: -6.4, z: 3.8 }, { id: 8, x: 6.4, z: 3.8 }
];

const DECOR_SLOTS = {
  monstera: { pos: [-8.4, 0, 6.4], ry: 0 },
  aquarium: { pos: [-8.6, 0, 2.3], ry: Math.PI / 2 },
  arcade: { pos: [8.5, 0, 6.3], ry: -Math.PI / 2 - 0.4 },
  disco: { pos: [0, 3.6, 2.4], ry: 0 },
  flamingo: { pos: [-8.95, 1.6, 4.9], ry: Math.PI / 2 },
  stringlights: { pos: [0, 3.45, 5.6], ry: 0 },
  lavalamp: { pos: [-1.6, 1.0, -1.65], ry: 0 },
  moose: { pos: [8.95, 2.35, 0.6], ry: -Math.PI / 2 },
  duck: { pos: [1.4, 0, 6.3], ry: Math.PI },
  trophies: { pos: [-8.85, 1.3, -0.3], ry: Math.PI / 2 },
  cat: { pos: [-7.2, 0, 6.45], ry: 0 },
  tv: { pos: [8.7, 2.5, 4.4], ry: -Math.PI / 2 + 0.2 },
  golden: { pos: [-1.4, 0, 6.3], ry: Math.PI },
  fireplace: { pos: [8.7, 0, 2.6], ry: -Math.PI / 2 },
  bookshelf: { pos: [-8.75, 0, 0.9], ry: Math.PI / 2 },
  piano: { pos: [-6.3, 0, 6.2], ry: Math.PI },
  gnomes: { pos: [5.2, 0, 6.5], ry: Math.PI },
  bonsai: { pos: [4.2, 1.0, -1.65], ry: 0 },
  rug: { pos: [0, 0, 2.4], ry: 0 },
  luckycat: { pos: [-3.4, 1.0, -1.65], ry: 0 },
  cactus: { pos: [8.4, 0, -0.8], ry: 0 }
};

export const DECOR = {
  monstera: { name: 'Potted Monstera', icon: '🪴', cost: 10, cozy: 2, build: () => D.pottedPlant('monstera', 1.3), desc: 'Leafy. Judgmental. Lovely.' },
  rug: { name: 'Fancy Rug', icon: '🟥', cost: 15, cozy: 2, build: D.rug, desc: 'Really ties the room together.' },
  bonsai: { name: 'Bonsai Tree', icon: '🌳', cost: 15, cozy: 2, build: D.bonsai, desc: 'Tiny tree, big vibes.' },
  lavalamp: { name: 'Lava Lamp', icon: '🫧', cost: 15, cozy: 2, build: () => D.lavaLamp('#ff6b6b'), desc: 'Groovy goo in a tube.' },
  stringlights: { name: 'String Lights', icon: '💡', cost: 20, cozy: 3, build: () => D.stringLights(8, 0.35), desc: 'Instant cozy. +ambience.' },
  cactus: { name: 'Cactus Buddy', icon: '🌵', cost: 20, cozy: 2, build: () => D.pottedPlant('cactus', 1.2), desc: 'Hug at your own risk.' },
  gnomes: { name: 'Gnome Garden', icon: '🍄', cost: 20, cozy: 3, build: D.gnomeGarden, desc: 'They move when you\'re not looking.' },
  flamingo: { name: 'Neon Flamingo', icon: '🦩', cost: 25, cozy: 3, build: D.neonFlamingo, desc: 'Pink. Glowing. Fabulous.' },
  duck: { name: 'Giant Rubber Duck', icon: '🦆', cost: 25, cozy: 3, build: D.giantDuck, desc: 'Nobody knows why. Everyone loves it.' },
  moose: { name: 'Gerald the Moose', icon: '🫎', cost: 30, cozy: 3, build: D.mooseHead, desc: 'Has googly eyes. Watches you work.' },
  bookshelf: { name: 'Bookshelf', icon: '📚', cost: 30, cozy: 3, build: D.bookshelf, desc: 'Customers feel smarter. +patience.' },
  disco: { name: 'Disco Ball', icon: '🪩', cost: 35, cozy: 4, build: D.discoBall, desc: 'Sparkle. Occasionally triggers dancing.' },
  tv: { name: 'Retro TV', icon: '📺', cost: 35, cozy: 4, build: D.tvSet, desc: 'Live news about YOUR chaos.' },
  aquarium: { name: 'Aquarium', icon: '🐠', cost: 40, cozy: 5, build: D.aquarium, desc: 'Six fish. Zero responsibilities.' },
  luckycat: { name: 'Lucky Cat', icon: '🐱', cost: 40, cozy: 4, build: D.luckyCat, desc: 'Waves. Brings luck. More good events!' },
  trophies: { name: 'Trophy Shelf', icon: '🏆', cost: 45, cozy: 4, build: () => D.trophyShelf(6), desc: 'Show off your glory.' },
  arcade: { name: 'Arcade Cabinet', icon: '🕹️', cost: 50, cozy: 5, build: D.arcadeCabinet, desc: 'BURGER BLASTER! Customers wait happier.' },
  cat: { name: 'Shop Cat "Meatball"', icon: '😺', cost: 60, cozy: 6, build: D.catBed, desc: 'A real cat who lives here now. Purrs.' },
  fireplace: { name: 'Cozy Fireplace', icon: '🔥', cost: 70, cozy: 6, build: D.fireplace, desc: 'A fire you DON\'T have to put out.' },
  piano: { name: 'Self-Playing Piano', icon: '🎹', cost: 80, cozy: 6, build: D.piano, desc: 'Plays itself. Spooky. Classy.' },
  golden: { name: 'Golden Burger Statue', icon: '🍔', cost: 100, cozy: 10, build: D.goldenBurgerStatue, desc: 'The ultimate flex. +tips.' }
};

function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color('#6fb2ff') }, bottom: { value: new THREE.Color('#ffe3c0') }, sunDir: { value: new THREE.Vector3(0.3, 0.5, 1).normalize() }, sunCol: { value: new THREE.Color('#fff2c0') }, night: { value: 0 }, stars: { value: TX.skyGradientTex() }, time: { value: 0 } },
    vertexShader: `varying vec3 vDir; varying vec2 vUv; void main(){ vDir = normalize(position); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top, bottom, sunDir, sunCol; uniform float night, time; uniform sampler2D stars; varying vec3 vDir; varying vec2 vUv;
      void main(){ float h = clamp(vDir.y*1.4+0.15, 0.0, 1.0); vec3 c = mix(bottom, top, pow(h, 0.7));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0); c += sunCol * (pow(s, 600.0) * 4.0 + pow(s, 12.0) * 0.35);
        vec3 st = texture2D(stars, vUv * vec2(6.0, 3.0)).rgb; c += st * night * smoothstep(0.1, 0.4, vDir.y) * (0.7 + 0.3*sin(time*3.0 + vUv.x*200.0));
        float cl = smoothstep(0.55, 0.8, sin(vUv.x*40.0 + time*0.02) * sin(vUv.y*30.0) * 0.5 + 0.5) * smoothstep(0.05, 0.3, vDir.y) * (1.0 - night*0.7);
        c = mix(c, vec3(1.0, 0.98, 0.95) * (1.0 - night * 0.85), cl * 0.55);
        gl_FragColor = vec4(c, 1.0); }`,
    side: THREE.BackSide, depthWrite: false
  });
}

function ceilingTex() {
  const S = 256, c = TX.makeCanvas(S, S), x = c.getContext('2d');
  x.fillStyle = '#ece9e2'; x.fillRect(0, 0, S, S);
  const r = seeded(31);
  for (let i = 0; i < 800; i++) { x.fillStyle = `rgba(120,110,100,${r() * 0.25})`; x.fillRect(r() * S, r() * S, 1.5, 1.5); }
  x.fillStyle = '#b8b4ab'; x.fillRect(0, 0, S, 4); x.fillRect(0, 0, 4, S);
  return TX.toTex(c, { repeat: [12, 9] });
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group(); scene.add(this.root);
    this.staticRoot = new THREE.Group(); scene.add(this.staticRoot);
    this.dyn = new THREE.Group(); scene.add(this.dyn);
    this.bounds = { minX: ROOM.minX + 0.05, maxX: ROOM.maxX - 0.05, minZ: ROOM.minZ + 0.05, maxZ: ROOM.maxZ - 0.05 };
    this.tables = TABLES.map((t) => ({ ...t, chair: new THREE.Vector3(t.x, 0, t.z + 0.72), laneZ: t.z < 2 ? 2.55 : 5.45, occupant: null, locked: t.id > 6, servePos: new THREE.Vector3(t.x, 0.78, t.z + 0.22), group: null }));
    this.decor = {};
    this.animated = [];
    this.lights = { interior: [] };
    this.tod = 0;
    this.spots = {};
    this.mats = {};
  }

  addCollider(c) { G.colliders.push(c); return c; }
  boxCollider(minX, maxX, minZ, maxZ, h = 1, opts = {}) {
    const c = { type: 'box', minX, maxX, minZ, maxZ, h, ...opts };
    G.colliders.push(c);
    G.boxes3D.push({ min: new THREE.Vector3(minX, 0, minZ), max: new THREE.Vector3(maxX, h, maxZ) });
    return c;
  }
  addSurface(name, minX, maxX, minZ, maxZ, y, slotsAlong = 'x', spacing = 0.45, rowZ = null) {
    const s = { name, minX, maxX, minZ, maxZ, y, slots: [] };
    if (slotsAlong === 'x') {
      const z = rowZ ?? (minZ + maxZ) / 2;
      for (let x = minX + spacing / 2; x <= maxX - spacing / 2 + 0.001; x += spacing) s.slots.push({ x, z, item: null });
    } else if (slotsAlong === 'z') {
      const x = rowZ ?? (minX + maxX) / 2;
      for (let z = minZ + spacing / 2; z <= maxZ - spacing / 2 + 0.001; z += spacing) s.slots.push({ x, z, item: null });
    }
    G.surfaces.push(s);
    return s;
  }

  build(profile) {
    this.profile = profile;
    const S = this.staticRoot, R = ROOM;
    // ---------- floors ----------
    const ft = TX.floorTextures(profile.floor);
    this.mats.floor = new THREE.MeshStandardMaterial({ map: ft.map, normalMap: ft.normalMap, roughnessMap: ft.roughnessMap, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.6 });
    for (const t of [ft.map, ft.normalMap, ft.roughnessMap].filter(Boolean)) t.repeat.set(18 / 2.4, (R.maxZ - KITCHEN_Z) / 2.4);
    const dfloor = mesh(new THREE.PlaneGeometry(18, R.maxZ - KITCHEN_Z), this.mats.floor, 0, 0, (R.maxZ + KITCHEN_Z) / 2, { rx: -Math.PI / 2, cast: false });
    dfloor.userData.noBake = true; this.root.add(dfloor); this.dfloor = dfloor;
    const kt = TX.floorTextures('quarry');
    const kfm = new THREE.MeshStandardMaterial({ map: kt.map, normalMap: kt.normalMap, roughnessMap: kt.roughnessMap, roughness: 0.9, envMapIntensity: 0.5 });
    for (const t of [kt.map, kt.normalMap, kt.roughnessMap].filter(Boolean)) t.repeat.set(18 / 1.6, (KITCHEN_Z - R.minZ) / 1.6);
    mesh(new THREE.PlaneGeometry(18, KITCHEN_Z - R.minZ), kfm, 0, 0, (KITCHEN_Z + R.minZ) / 2, { rx: -Math.PI / 2, cast: false, parent: S });
    // ceiling
    mesh(new THREE.PlaneGeometry(18, 14), new THREE.MeshStandardMaterial({ map: ceilingTex(), roughness: 0.9 }), 0, R.H, 0, { rx: Math.PI / 2, cast: false, parent: S });
    // ---------- walls ----------
    const tile = TX.subwayTile('#f5f3ec');
    const tileMat = new THREE.MeshStandardMaterial({ map: tile.map, normalMap: tile.normalMap, roughness: 0.25, envMapIntensity: 0.8 });
    this.mats.tile = tileMat;
    this.mats.paint = new THREE.MeshStandardMaterial({ map: TX.wallPaint('#ffffff'), color: WALL_COLORS[profile.wall] || '#a8e6cf', roughness: 0.85 });
    const wainH = 1.15;
    const wall = (x, z, w, h, y, ry, m, tileRepeat = true) => {
      const g = new THREE.PlaneGeometry(w, h);
      if (tileRepeat) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 0.9, uv.getY(i) * h / 0.6); }
      else { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 3, uv.getY(i) * h / 3); }
      const m2 = mesh(g, m, x, y, z, { ry, cast: false, parent: S });
      return m2;
    };
    // back wall (kitchen): full tile
    wall(0, R.minZ, 18, R.H, R.H / 2, 0, tileMat);
    // side walls: kitchen part tile, dining part wainscot + paint
    for (const side of [-1, 1]) {
      const x = side * R.maxX, ry = -side * Math.PI / 2;
      const kLen = KITCHEN_Z - R.minZ, kMid = (KITCHEN_Z + R.minZ) / 2;
      wall(x, kMid, kLen, R.H, R.H / 2, ry, tileMat);
      const dLen = R.maxZ - KITCHEN_Z, dMid = (R.maxZ + KITCHEN_Z) / 2;
      wall(x, dMid, dLen, wainH, wainH / 2, ry, tileMat);
      const pw = wall(x, dMid, dLen, R.H - wainH, wainH + (R.H - wainH) / 2, ry, this.mats.paint, false);
      pw.userData.noBake = true; S.remove(pw); this.root.add(pw);
    }
    // front wall with door + two windows
    const FZ = R.maxZ;
    const front = (x0, x1, y0, y1, m) => { const w = x1 - x0, h = y1 - y0; const pm = wall((x0 + x1) / 2, FZ, w, h, (y0 + y1) / 2, Math.PI, m, m === tileMat); if (m === this.mats.paint) { pm.userData.noBake = true; S.remove(pm); this.root.add(pm); } };
    const winY0 = 0.9, winY1 = 2.9, doorH = 2.6;
    front(-9, -8, 0, wainH, tileMat); front(-9, -8, wainH, R.H, this.mats.paint);
    front(8, 9, 0, wainH, tileMat); front(8, 9, wainH, R.H, this.mats.paint);
    front(-1.6, -0.8, 0, wainH, tileMat); front(-1.6, -0.8, wainH, R.H, this.mats.paint);
    front(0.8, 1.6, 0, wainH, tileMat); front(0.8, 1.6, wainH, R.H, this.mats.paint);
    front(-8, -1.6, 0, winY0, tileMat); front(1.6, 8, 0, winY0, tileMat);
    front(-8, -1.6, winY1, R.H, this.mats.paint); front(1.6, 8, winY1, R.H, this.mats.paint);
    front(-0.8, 0.8, doorH, R.H, this.mats.paint);
    // thick outer shell so the sun casts proper window light patches
    const shell = mat('#d9cfc0', { rough: 0.9 });
    const shellBox = (x0, x1, y0, y1) => { const b = mesh(rbox(x1 - x0, y1 - y0, 0.25, 0.01, 1), shell, (x0 + x1) / 2, (y0 + y1) / 2, FZ + 0.13, { parent: S, recv: false }); b.castShadow = true; };
    shellBox(-9.2, -8, 0, R.H + 0.3); shellBox(8, 9.2, 0, R.H + 0.3); shellBox(-1.6, -0.8, 0, R.H + 0.3); shellBox(0.8, 1.6, 0, R.H + 0.3);
    shellBox(-8, -1.6, 0, winY0); shellBox(1.6, 8, 0, winY0); shellBox(-8, -1.6, winY1, R.H + 0.3); shellBox(1.6, 8, winY1, R.H + 0.3); shellBox(-0.8, 0.8, doorH, R.H + 0.3);
    for (const side of [-1, 1]) { const b = mesh(rbox(0.25, R.H + 0.3, 14.5, 0.01, 1), shell, side * 9.13, (R.H + 0.3) / 2, 0, { parent: S, recv: false }); }
    mesh(rbox(18.5, 0.25, 14.5, 0.01, 1), shell, 0, R.H + 0.13, 0, { parent: S, recv: false });
    mesh(rbox(18.5, R.H + 0.3, 0.25, 0.01, 1), shell, 0, (R.H + 0.3) / 2, R.minZ - 0.13, { parent: S, recv: false });
    // window frames + glass
    const frameM = mat('#c8312b', { physical: true, rough: 0.35, clearcoat: 0.7 });
    for (const [x0, x1] of [[-8, -1.6], [1.6, 8]]) {
      const w = x1 - x0, cx = (x0 + x1) / 2;
      mesh(rbox(w + 0.1, 0.08, 0.2, 0.02), frameM, cx, winY0, FZ - 0.02, { parent: S });
      mesh(rbox(w + 0.1, 0.12, 0.3, 0.02), mat('#f1ede4', { rough: 0.5 }), cx, winY0 - 0.02, FZ - 0.1, { parent: S });
      mesh(rbox(w + 0.1, 0.08, 0.2, 0.02), frameM, cx, winY1, FZ - 0.02, { parent: S });
      for (let k = 0; k <= 4; k++) mesh(rbox(0.07, winY1 - winY0, 0.18, 0.02), frameM, x0 + k * w / 4, (winY0 + winY1) / 2, FZ - 0.02, { parent: S });
      mesh(rbox(w, 0.05, 0.12, 0.01), frameM, cx, 2.25, FZ - 0.02, { parent: S });
      const glass = mesh(new THREE.PlaneGeometry(w, winY1 - winY0), new PhysMat({ color: '#cfe9ff', roughness: 0.02, transparent: true, opacity: 0.08, clearcoat: 1, depthWrite: false, envMapIntensity: 0.7 }), cx, (winY0 + winY1) / 2, FZ, { ry: Math.PI, cast: false, recv: false });
      glass.userData.noBake = true; this.root.add(glass);
    }
    // window decals: restaurant name letters (painted on glass, mirrored from inside), OPEN neon facing out
    this.openSign = D.neonSignMesh('OPEN', '#ff3b3b', 1.0, 0.36);
    this.openSign.position.set(-4.8, 2.0, FZ + 0.03);
    this.root.add(this.openSign);
    // door
    this.door = new THREE.Group(); this.door.position.set(-0.8, 0, FZ - 0.02); this.root.add(this.door);
    const doorM = mat('#c8312b', { physical: true, rough: 0.35, clearcoat: 0.7 });
    mesh(rbox(1.6, 0.1, 0.06, 0.02), doorM, 0.8, 2.55, 0, { parent: this.door });
    mesh(rbox(1.6, 0.12, 0.06, 0.02), doorM, 0.8, 0.06, 0, { parent: this.door });
    for (const x of [0.03, 1.57]) mesh(rbox(0.06, 2.6, 0.06, 0.02), doorM, x, 1.3, 0, { parent: this.door });
    mesh(new THREE.PlaneGeometry(1.5, 2.4), M.glass, 0.8, 1.3, 0, { parent: this.door, cast: false });
    mesh(rbox(1.2, 0.05, 0.05, 0.02), M.chrome, 0.8, 1.1, -0.06, { parent: this.door });
    const ocs = mesh(new THREE.PlaneGeometry(0.4, 0.2), new THREE.MeshStandardMaterial({ map: TX.labelTex('OPEN', '#fff8e8', '#c8312b', 256, 128, 64), side: THREE.DoubleSide }), 0.8, 1.7, -0.04, { parent: this.door, cast: false });
    this.doorBell = new THREE.Group(); this.doorBell.position.set(0, 2.68, FZ - 0.15); this.root.add(this.doorBell);
    mesh(cachedGeo('dbell', () => new THREE.SphereGeometry(0.06, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat('#ffcc33', { metal: 1, rough: 0.2, side: THREE.DoubleSide }), 0, -0.1, 0, { parent: this.doorBell });
    this.doorOpen = 0; this.doorTarget = 0; this.bellSwing = 0;

    // ---------- kitchen equipment (back wall) ----------
    const BZ = -6.6;
    this.equip = {};
    const place = (obj, x, z, ry = 0, parent = this.root) => { obj.position.set(x, 0, z); obj.rotation.y = ry; parent.add(obj); return obj; };
    const sh1 = place(K.shelfUnit(1.2, 2.1), -8.3, -6.75, 0, S);
    this.boxCollider(-8.95, -7.7, -7, -6.5, 2.1);
    this.equip.coldWell = place(K.coldWell(2.0, 0.8), -6.6, BZ);
    this.equip.grill = place(K.grill(1.6, 0.8), -4.7, BZ);
    this.equip.stove = place(K.stove(1.2, 0.8), -3.2, BZ);
    place(K.counter(0.9, 0.8, K.COUNTER_H, { backsplash: true }), -2.05, BZ, 0, S);
    this.equip.eggs = place(K.wireBin('egg', 0.4, 0.24), -2.05, BZ + 0.05);
    this.equip.eggs.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.equip.fryer = place(K.fryer(1.4, 0.8), -0.8, BZ);
    this.equip.freezer = place(K.chestFreezer(), 0.35, BZ + 0.02);
    place(K.counter(1.6, 0.8, K.COUNTER_H, { backsplash: true }), 1.65, BZ, 0, S);
    this.equip.soda = place(K.sodaFountain(), 1.65, BZ - 0.05);
    place(K.counter(0.6, 0.8, K.COUNTER_H), 2.8, BZ, 0, S);
    this.equip.cups = place(K.cupStack(), 2.8, BZ + 0.05); this.equip.cups.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    place(K.counter(1.0, 0.8, K.COUNTER_H, { backsplash: true }), 3.65, BZ, 0, S);
    this.equip.coffee = place(K.coffeeMachine(), 3.65, BZ - 0.05);
    place(K.counter(1.2, 0.8, K.COUNTER_H, { backsplash: true }), 4.8, BZ, 0, S);
    this.equip.mugs = place(K.wireBin('mug', 0.45, 0.2), 4.45, BZ + 0.05); this.equip.mugs.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.equip.blender = place(K.blender(), 5.15, BZ);
    place(K.sink(), 6.2, BZ, 0, S);
    place(K.tallFridge(), 7.6, -6.6, 0, S);
    this.boxCollider(-9, 9, -7, -6.18, K.COUNTER_H);
    this.boxCollider(7.0, 8.2, -7, -6.2, 2.1);
    this.boxCollider(-0.05, 0.75, -7, -6.2, 0.86);

    // ---------- island ----------
    const IZ = -4.3;
    place(K.counter(6.0, 1.0, K.COUNTER_H, { doors: 8 }), 0, IZ, 0, S);
    this.boxCollider(-3.0, 3.0, IZ - 0.5, IZ + 0.5, K.COUNTER_H);
    const binZ = IZ - 0.24;
    this.equip.plates = place(K.wireBin('plate', 0.4, 0.4), -2.6, binZ); this.equip.plates.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.equip.buns = place(K.wireBin('bun', 0.5, 0.34), -1.95, binZ); this.equip.buns.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.equip.bread = place(K.wireBin('bread', 0.5, 0.34), -1.35, binZ); this.equip.bread.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.equip.hdbuns = place(K.wireBin('hotdog_bun', 0.5, 0.34), -0.75, binZ); this.equip.hdbuns.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.equip.boardA = place(K.cuttingBoard(), -0.05, binZ); this.equip.boardA.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.equip.boardB = place(K.cuttingBoard(), 0.6, binZ); this.equip.boardB.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.equip.tomato = place(K.wireBin('tomato', 0.5, 0.34), 1.25, binZ); this.equip.tomato.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.equip.lettuce = place(K.wireBin('lettuce', 0.5, 0.34), 1.85, binZ); this.equip.lettuce.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.equip.onion = place(K.wireBin('onion', 0.5, 0.34), 2.45, binZ); this.equip.onion.position.y = K.COUNTER_H + 0.002; // lifted 2mm: no coplanar faces with the counter top
    this.islandSurface = this.addSurface('island', -2.95, 2.4, IZ + 0.02, IZ + 0.48, K.COUNTER_H, 'x', 0.48, IZ + 0.22);
    this.spots.ketchupHome = new THREE.Vector3(2.62, K.COUNTER_H, IZ + 0.24);
    this.spots.mustardHome = new THREE.Vector3(2.82, K.COUNTER_H, IZ + 0.24);
    // trash cans
    this.equip.trashA = place(K.trashCan(), -3.4, IZ); this.equip.trashB = place(K.trashCan(), 3.4, IZ);
    this.addCollider({ type: 'circle', x: -3.4, z: IZ, r: 0.25 }); this.addCollider({ type: 'circle', x: 3.4, z: IZ, r: 0.25 });

    // ---------- service counter ----------
    const SCZ = -1.65, SCH = 1.0;
    for (const [x0, x1] of [[-5.4, -0.75], [0.75, 5.4]]) {
      const w = x1 - x0, cx = (x0 + x1) / 2;
      const c = K.counter(w, 0.7, SCH, { doors: Math.round(w / 0.75), topMat: new PhysMat({ map: TX.woodTex('#7a4a25', 'sc'), roughness: 0.3, clearcoat: 0.8 }), bodyMat: mat('#c8312b', { physical: true, rough: 0.4, clearcoat: 0.6 }), doorMat: mat('#d9433b', { physical: true, rough: 0.4, clearcoat: 0.6 }) });
      place(c, cx, SCZ, Math.PI, S);
      this.boxCollider(x0, x1, SCZ - 0.36, SCZ + 0.36, SCH);
      this.addSurface('counter' + (x0 < 0 ? 'L' : 'R'), x0 + 0.05, x1 - 0.05, SCZ - 0.3, SCZ + 0.3, SCH, 'x', 0.5);
    }
    this.serviceDoor = K.swingDoor(1.5); this.serviceDoor.position.set(-0.75, 0, SCZ); this.root.add(this.serviceDoor);
    this.equip.register = place(K.register(), -4.7, SCZ); this.equip.register.position.y = SCH; this.equip.register.rotation.y = Math.PI;
    this.equip.bell = place(K.bellOnCounter(), -1.15, SCZ + 0.1); this.equip.bell.position.y = SCH;
    // heat lamps + ticket rails
    for (const cx of [-3.07, 3.07]) { const hl = K.heatLamp(4.4); hl.position.set(cx, 2.05, SCZ); S.add(hl); const tr = K.ticketRail(4.4); tr.position.set(cx, 2.25, SCZ - 0.1); tr.rotation.y = Math.PI; S.add(tr); }
    for (const cx of [-5.2, -1.0, 1.0, 5.2]) mesh(rbox(0.02, 1.4, 0.02, 0.005), M.chrome, cx, 2.9, SCZ, { parent: S });
    // left kitchen wall stuff
    this.equip.mopStation = place(K.mopStation(), -8.4, -2.7, Math.PI / 2);
    this.addCollider({ type: 'circle', x: -8.4, z: -2.7, r: 0.3 });
    this.spots.mopHome = new THREE.Vector3(-8.15, 0, -2.45);
    this.equip.extA = place(K.extinguisherMount(), -8.93, -4.6, Math.PI / 2, S); this.equip.extA.position.y = 0.6;
    this.spots.extHomeA = new THREE.Vector3(-8.78, 0.62, -4.6);
    this.equip.extB = place(K.extinguisherMount(), 8.93, 1.8, -Math.PI / 2, S); this.equip.extB.position.y = 0.6;
    this.spots.extHomeB = new THREE.Vector3(8.78, 0.62, 1.8);
    this.equip.phone = place(K.wallPhone(), -8.92, -3.4, Math.PI / 2); this.equip.phone.position.y = 1.45;
    // back door (right kitchen wall)
    const bd = new THREE.Group(); bd.position.set(8.97, 0, -4.0); bd.rotation.y = -Math.PI / 2; S.add(bd);
    mesh(rbox(1.0, 2.2, 0.06, 0.02), M.steelDark, 0, 1.1, 0, { parent: bd });
    mesh(rbox(0.8, 0.05, 0.05, 0.02), M.chrome, 0, 1.05, 0.05, { parent: bd });
    mesh(new THREE.PlaneGeometry(0.5, 0.18), new THREE.MeshStandardMaterial({ map: TX.labelTex('DELIVERIES', '#fff', '#c8312b', 256, 96, 40) }), 0, 1.7, 0.035, { parent: bd, cast: false });
    this.spots.backDoor = new THREE.Vector3(8.4, 0, -4.0);

    // ---------- dining ----------
    this.mats.tableTop = D.tableTopMaterial(profile.tabletop);
    this.mats.vinyl = D.vinylMaterial(D.VINYL[profile.vinyl] || '#c8312b');
    this.chairs = [];
    for (const t of this.tables) {
      const tg = D.diningTable(this.mats.tableTop);
      tg.position.set(t.x, 0, t.z);
      (t.locked ? this.root : S).add(tg);
      t.group = tg;
      const ch = D.diningChair(this.mats.vinyl);
      ch.position.copy(t.chair);
      (t.locked ? this.root : S).add(ch);
      t.chairGroup = ch;
      this.chairs.push(ch);
      t.collider = this.addCollider({ type: 'circle', x: t.x, z: t.z, r: 0.5 });
      G.boxes3D.push({ min: new THREE.Vector3(t.x - 0.45, 0, t.z - 0.45), max: new THREE.Vector3(t.x + 0.45, 0.78, t.z + 0.45), table: t });
      if (t.locked) { tg.visible = false; ch.visible = false; t.collider.disabled = true; }
    }
    // jukebox
    this.jukebox = place(D.jukebox(), -8.5, 5.5, Math.PI / 2);
    this.boxCollider(-9, -8.15, 5.0, 6.0, 1.5);
    // neon name sign hanging above the counter gap
    this.nameSign = D.neonSignMesh(profile.name, TX.NEON_COLORS[profile.neon] || '#ff4fa8', 3.6, 0.8);
    this.nameSign.position.set(0, 2.95, -1.55);
    this.root.add(this.nameSign);
    const backing = mesh(rbox(3.8, 0.9, 0.05, 0.03), mat('#1d1d1f', { physical: true, rough: 0.3, clearcoat: 0.8 }), 0, 2.95, -1.6, { parent: S });
    // menu board on back wall
    this.menuCanvas = TX.makeCanvas(1024, 512);
    this.menuTex = new THREE.CanvasTexture(this.menuCanvas); this.menuTex.colorSpace = THREE.SRGBColorSpace;
    const mb = new THREE.Group(); mb.position.set(0, 2.55, R.minZ + 0.04); this.root.add(mb);
    mesh(rbox(3.9, 1.95, 0.08, 0.03), new PhysMat({ map: TX.woodTex('#5a3417', 'mb'), roughness: 0.4, clearcoat: 0.6 }), 0, 0, 0, { parent: mb });
    mesh(new THREE.PlaneGeometry(3.7, 1.8), new THREE.MeshStandardMaterial({ map: this.menuTex, roughness: 0.9, emissive: '#ffffff', emissiveMap: this.menuTex, emissiveIntensity: 0.12 }), 0, 0, 0.045, { parent: mb, cast: false });
    // clock
    this.clock = D.wallClock(); this.clock.position.set(8.96, 2.55, 3.4); this.clock.rotation.y = -Math.PI / 2; this.root.add(this.clock);
    // posters
    for (const [kind, x, y, z, ry] of [['eggs', -8.96, 2.2, 3.0, Math.PI / 2], ['employee', 8.96, 2.2, -0.3, -Math.PI / 2], ['alien', 8.96, 2.1, 5.5, -Math.PI / 2], ['wash', -8.96, 2.2, -5.3, Math.PI / 2], ['health', 4.5, 1.9, -6.95, 0], ['burger', -8.96, 2.3, -0.3 + 2.0, Math.PI / 2]]) {
      if (kind === 'burger') continue;
      const p = D.framedPoster(kind, 0.6, 0.8); p.position.set(x, y, z); p.rotation.y = ry; S.add(p);
    }
    // plants (base set)
    for (const [x, z, k] of [[8.4, 6.4, 'monstera'], [-1.3, 6.55, 'cactus'], [1.3, 6.55, 'cactus']]) {
      if (x === -1.3 || x === 1.3) continue;
      const p = D.pottedPlant(k, 1.2); p.position.set(x, 0, z); S.add(p); this.addCollider({ type: 'circle', x, z, r: 0.3 });
    }
    // ceiling fixtures
    for (const x of [-5.5, 0, 5.5]) { const f = D.fluorescentPanel(); f.position.set(x, R.H - 0.03, -4.3); this.root.add(f); }
    this.fans = [];
    for (const x of [-4.6, 4.6]) { const f = D.ceilingFan(); f.position.set(x, R.H, 2.4); this.root.add(f); this.fans.push(f); }
    for (const t of this.tables) { if (t.locked) continue; const p = D.pendantLamp(['#c8312b', '#f2b705', '#16a085', '#7b3fbf'][t.id % 4]); p.position.set(t.x, R.H, t.z); S.add(p); }
    // baseboards / trims
    const trim = mat('#3b2314', { physical: true, rough: 0.4, clearcoat: 0.5 });
    for (const side of [-1, 1]) {
      mesh(rbox(0.04, 0.12, 14, 0.01), trim, side * 8.98, 0.06, 0, { parent: S, cast: false });
      mesh(rbox(0.05, 0.05, 8.3, 0.01), trim, side * 8.98, wainH, (R.maxZ + KITCHEN_Z) / 2, { parent: S, cast: false });
      mesh(rbox(0.06, 0.1, 14, 0.01), trim, side * 8.97, R.H - 0.05, 0, { parent: S, cast: false });
    }
    mesh(rbox(18, 0.05, 0.05, 0.01), trim, 0, wainH, R.maxZ - 0.02, { parent: S, cast: false });
    mesh(rbox(18, 0.1, 0.06, 0.01), trim, 0, R.H - 0.05, R.maxZ - 0.03, { parent: S, cast: false });
    mesh(rbox(18, 0.1, 0.06, 0.01), trim, 0, R.H - 0.05, R.minZ + 0.03, { parent: S, cast: false });
    // mascot statue on counter
    this.mascotSpot = new THREE.Vector3(1.25, SCH, SCZ);
    this.setMascot(profile.mascot);

    this.buildOutside();
    this.buildLights();
    // walls as colliders
    G.boxes3D.push({ min: new THREE.Vector3(-20, -1, R.maxZ), max: new THREE.Vector3(20, 5, R.maxZ + 0.3), wall: true });

    // bake static meshes
    for (const m of Object.values(this.mats)) if (m && m.userData) m.userData.noMerge = true; // customisable: keep their own material
    this.bakedMeshes = bakeStatic(S, this.staticRoot);
    for (const k of Object.keys(this.equip)) bakeLocal(this.equip[k]);
    bakeLocal(this.jukebox); bakeLocal(this.clock); bakeLocal(this.door);
    for (const f of this.fans) { bakeLocal(f.userData.blades); f.userData.blades.userData.noBake = true; bakeLocal(f); }
    this.applyProfile(profile, true);
    // static shadows: only the room itself casts, into a shadow map that is redrawn only when the room changes
    this.key.shadow.camera.layers.set(SHADOW_LAYER);
    this.key.shadow.autoUpdate = false;
    this.addStaticCasters(this.staticRoot); this.addStaticCasters(this.root);
    this.spots.fire = {
      grill: new THREE.Vector3(-4.7, K.COUNTER_H + 0.05, -6.55), fryer: new THREE.Vector3(-0.8, K.COUNTER_H + 0.05, -6.55),
      stove: new THREE.Vector3(-3.2, K.COUNTER_H + 0.08, -6.5), trash: new THREE.Vector3(3.4, 0.7, -4.3), trash2: new THREE.Vector3(-3.4, 0.7, -4.3),
      jukebox: new THREE.Vector3(-8.3, 1.5, 5.5), menu: new THREE.Vector3(1.2, 2.2, -6.85), soda: new THREE.Vector3(1.65, 1.3, -6.5),
      island: new THREE.Vector3(1.0, K.COUNTER_H + 0.05, -4.1), counter: new THREE.Vector3(-3.0, 1.05, -1.65), outlet: new THREE.Vector3(8.85, 0.4, -2.5),
      coffee: new THREE.Vector3(3.65, 1.3, -6.5), sink: new THREE.Vector3(6.2, 1.0, -6.5)
    };
  }

  buildOutside() {
    const O = new THREE.Group(); this.staticRoot.add(O);
    this.outsideStatic = O;
    const sw = TX.concreteTex(4, true); sw.repeat.set(30, 2);
    mesh(new THREE.PlaneGeometry(80, 3.5), new THREE.MeshStandardMaterial({ map: sw, roughness: 0.9 }), 0, 0.01, 8.95, { rx: -Math.PI / 2, cast: false, parent: O });
    mesh(rbox(80, 0.15, 0.25, 0.02), mat('#b5b2ab', { rough: 0.9 }), 0, 0.075, 10.7, { parent: O, cast: false });
    const as = TX.asphaltTex(); as.repeat.set(12, 1);
    mesh(new THREE.PlaneGeometry(80, 7), new THREE.MeshStandardMaterial({ map: as, roughness: 0.85 }), 0, -0.02, 14.3, { rx: -Math.PI / 2, cast: false, parent: O });
    const sw2 = TX.concreteTex(5, true); sw2.repeat.set(30, 2);
    mesh(new THREE.PlaneGeometry(80, 3), new THREE.MeshStandardMaterial({ map: sw2, roughness: 0.9 }), 0, 0.01, 19.3, { rx: -Math.PI / 2, cast: false, parent: O });
    // buildings across the street
    this.buildingLit = [];
    const cols = ['#b65d4b', '#5b7db1', '#d9a441', '#7a9a6a', '#a05c8a', '#c97b4b', '#6b6f78'];
    const names = ['LAUNDROMAT', 'PAWN SHOP', 'DENTIST', 'COMICS', 'TACO HUT', 'YOGA', 'VIDEO RENTAL'];
    let x = -36;
    let i = 0;
    while (x < 36) {
      const w = 7 + (i % 3) * 2, h = 9 + (i * 7 % 5) * 2;
      const tex = TX.buildingTex(i + 1, cols[i % cols.length]);
      tex.repeat.set(Math.round(w / 3), Math.round(h / 4));
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      const lit = TX.buildingTex(i + 1, cols[i % cols.length], true);
      lit.repeat.copy(tex.repeat); lit.wrapS = lit.wrapT = THREE.RepeatWrapping;
      const bm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: '#ffffff', emissiveMap: lit, emissiveIntensity: 0 });
      this.buildingLit.push(bm);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 6), bm);
      b.position.set(x + w / 2, h / 2, 24);
      b.userData.noBake = true;
      this.root.add(b);
      const sign = mesh(new THREE.PlaneGeometry(Math.min(w - 1, 5), 0.8), new THREE.MeshStandardMaterial({ map: TX.labelTex(names[i % names.length], ['#ffd43b', '#ff6b6b', '#4dabf7', '#69db7c'][i % 4], '#2b1d16', 512, 96, 60), emissive: '#ffffff', emissiveIntensity: 0.15, emissiveMap: TX.labelTex(names[i % names.length], ['#ffd43b', '#ff6b6b', '#4dabf7', '#69db7c'][i % 4], '#2b1d16', 512, 96, 60) }), x + w / 2, 3.2, 20.98, { ry: Math.PI, cast: false, parent: O });
      const aw = D.awning(Math.min(w - 1, 5), ['#c8312b', '#2b8a3e', '#1c7ed6', '#f08c00'][i % 4]); aw.position.set(x + w / 2, 2.6, 21); aw.rotation.y = Math.PI; O.add(aw);
      x += w + 0.2; i++;
    }
    // neighbors on our side of the street
    const bt = TX.brickTex();
    const brickM = new THREE.MeshStandardMaterial({ map: bt.map, normalMap: bt.normalMap, roughness: 0.85 });
    bt.map.repeat.set(6, 4); if (bt.normalMap) bt.normalMap.repeat.set(6, 4);
    mesh(new THREE.BoxGeometry(25, 10, 1), brickM, -21.6, 5, 7.6, { parent: O, cast: false });
    mesh(new THREE.BoxGeometry(25, 10, 1), brickM, 21.6, 5, 7.6, { parent: O, cast: false });
    // our facade top + awning over windows
    mesh(new THREE.BoxGeometry(18.6, 6, 0.4), brickM, 0, 6.6, 7.4, { parent: O, cast: false });
    for (const cx of [-4.8, 4.8]) { const aw = D.awning(6.6, '#c8312b'); aw.position.set(cx, 3.35, 7.35); O.add(aw); }
    // street furniture
    this.streetLamps = [];
    for (const lx of [-15, -6, 6, 15]) { const l = D.streetLamp(); l.position.set(lx, 0, 10.35); l.rotation.y = Math.PI; l.userData.noBake = true; this.root.add(l); this.streetLamps.push(l); }
    for (const tx of [-11, 11, -24, 24]) { const t = D.tree(); t.position.set(tx, 0, 10.0); O.add(t); }
    const hy = D.hydrant(); hy.position.set(3.2, 0, 10.2); O.add(hy);
    const be = D.bench(); be.position.set(-9.8, 0, 9.4); be.rotation.y = Math.PI; O.add(be);
    const car = D.parkedCar('#4dabf7'); car.position.set(-5, 0, 12.4); car.rotation.y = Math.PI / 2; O.add(car);
    const car2 = D.parkedCar('#ffd43b'); car2.position.set(10, 0, 12.4); car2.rotation.y = Math.PI / 2; O.add(car2);
    // sky
    this.skyMat = skyMaterial();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), this.skyMat);
    this.sky.userData.noBake = true;
    this.scene.add(this.sky);
  }

  buildLights() {
    const sc = this.scene;
    this.hemi = new THREE.HemisphereLight('#fff1dc', '#6a5040', 0.5);
    sc.add(this.hemi);
    // sunlight through the windows (no shadows; the overhead key light handles those)
    this.sun = new THREE.DirectionalLight('#fff0d0', 1.6);
    this.sun.position.set(6, 9, 20);
    this.sun.target.position.set(0, 0, 0);
    sc.add(this.sun, this.sun.target);
    // overhead key light: soft, mostly-downward shadows that ground everything in the room
    this.key = new THREE.DirectionalLight('#fff6ea', 1.25);
    this.key.position.set(2.5, 12, 4);
    this.key.target.position.set(0, 0, 0);
    sc.add(this.key, this.key.target);
    this.key.castShadow = G.quality !== 'low';
    const s = this.key.shadow;
    s.mapSize.set(G.quality === 'high' ? 2048 : 1024, G.quality === 'high' ? 2048 : 1024);
    s.camera.left = -10; s.camera.right = 10; s.camera.top = 8.5; s.camera.bottom = -8.5; s.camera.near = 2; s.camera.far = 25;
    s.bias = -0.0005; s.normalBias = 0.025; s.radius = 4;
    // interior: kitchen cool, dining warm
    // every light costs every lit pixel, so keep the count small: 2 on low, 4 otherwise
    const pts = G.quality === 'low'
      ? [[0, 3.2, -4.3, '#fff6ea', 10, 11], [0, 3.0, 2.6, '#ffd9a8', 15, 14]]
      : [[-3.6, 3.25, -4.3, '#f4f8ff', 7, 11], [3.6, 3.25, -4.3, '#f4f8ff', 7, 11], [-4.4, 2.9, 2.8, '#ffd2a0', 9.5, 12], [4.4, 2.9, 2.8, '#ffd2a0', 9.5, 12]];
    for (const [x, y, z, c, i, dist] of pts) {
      const L = new THREE.PointLight(c, i, dist, 1.6);
      L.position.set(x, y, z);
      L.userData.base = i;
      sc.add(L);
      this.lights.interior.push(L);
    }
    // ONE shared effect light for the flashlight (power outage), the biggest fire and the disco ball.
    // (Lights cost GPU time even at intensity 0, so this replaces a spotlight + 3 point lights.)
    this.fxLight = new THREE.PointLight('#ffffff', 0, 8, 1.6);
    sc.add(this.fxLight);
    this.fireFocus = null;
  }

  // ---------- static shadow map ----------
  // Put everything static that casts a shadow on the shadow layer (animated parts, doors and fans stay off it),
  // then ask for one shadow-map redraw. NPCs, food, critters live in this.dyn and never go on the layer.
  addStaticCasters(obj) {
    const skip = new Set([this.door, this.serviceDoor, ...this.fans.map((f) => f.userData.blades)].filter(Boolean));
    const walk = (o) => {
      if (o === this.dyn || skip.has(o) || (o.userData && o.userData.noBake && o !== obj)) return;
      if (o.isMesh && o.castShadow && o.visible) o.layers.enable(SHADOW_LAYER);
      for (const c of o.children) walk(c);
    };
    walk(obj);
    this.shadowsDirty();
  }
  shadowsDirty() { this.shadowDirty = true; }

  // ---------- customization ----------
  applyProfile(p, initial = false) {
    this.profile = p;
    this.mats.paint.color.set(WALL_COLORS[p.wall] || '#a8e6cf');
    if (!initial || true) {
      const ft = TX.floorTextures(p.floor);
      for (const t of [ft.map, ft.normalMap, ft.roughnessMap].filter(Boolean)) t.repeat.set(18 / 2.4, (ROOM.maxZ - KITCHEN_Z) / 2.4);
      this.mats.floor.map = ft.map; this.mats.floor.normalMap = ft.normalMap; this.mats.floor.roughnessMap = ft.roughnessMap; this.mats.floor.needsUpdate = true;
    }
    D.setTableTop(this.mats.tableTop, p.tabletop);
    D.setVinyl(this.mats.vinyl, D.VINYL[p.vinyl] || '#c8312b');
    this.nameSign.userData.setText(p.name, TX.NEON_COLORS[p.neon] || '#ff4fa8');
    this.redrawMenu();
    setCupBrand(p.name.split(' ').slice(-1)[0] || 'CHAOS');
    this.setMascot(p.mascot);
  }
  redrawMenu() {
    const items = (G.prog ? G.prog.menuItems() : [{ name: 'Burger', price: 8 }, { name: 'Soda', price: 3 }]);
    const c = D.menuBoardCanvas(this.profile.name, items);
    const ctx = this.menuCanvas.getContext('2d');
    ctx.drawImage(c, 0, 0);
    this.menuTex.needsUpdate = true;
  }
  setMascot(kind) {
    if (this.mascot) { this.mascot.parent && this.mascot.parent.remove(this.mascot); }
    this.mascot = D.mascotStatue(kind);
    this.mascot.position.copy(this.mascotSpot);
    this.mascot.rotation.y = Math.PI;
    this.mascot.rotation.y = 0;
    this.root.add(this.mascot);
    this.addStaticCasters(this.mascot);
  }
  setDecor(id, on) {
    const def = DECOR[id];
    if (!def) return;
    if (on && !this.decor[id]) {
      const obj = def.build();
      const slot = DECOR_SLOTS[id];
      obj.position.set(...slot.pos); obj.rotation.y = slot.ry;
      this.root.add(obj);
      this.decor[id] = obj;
      this.addStaticCasters(obj);
      if (obj.userData.update) this.animated.push(obj);
      if (id === 'tv') this.tv = obj;
      if (id === 'fireplace') this.fireplace = obj;
      // colliders for floor decor
      if (slot.pos[1] === 0 && !['rug', 'disco', 'stringlights'].includes(id)) this.addCollider({ type: 'circle', x: slot.pos[0], z: slot.pos[2], r: id === 'piano' ? 0.8 : id === 'aquarium' || id === 'fireplace' ? 0.55 : 0.4, decor: id });
    } else if (!on && this.decor[id]) {
      this.root.remove(this.decor[id]); this.shadowsDirty();
      this.animated = this.animated.filter((o) => o !== this.decor[id]);
      delete this.decor[id];
    }
  }
  unlockTable(id) {
    const t = this.tables.find((x) => x.id === id);
    if (!t || !t.locked) return;
    t.locked = false; t.group.visible = true; t.chairGroup.visible = true; t.collider.disabled = false;
    const p = D.pendantLamp('#c8312b'); p.position.set(t.x, ROOM.H, t.z); this.root.add(p);
    this.addStaticCasters(t.group); this.addStaticCasters(t.chairGroup); this.addStaticCasters(p);
  }

  // ---------- time of day: t in [0,1] for 9:00 -> 21:00 ----------
  setTimeOfDay(t) {
    this.tod = t;
    const keys = [
      [0.0, '#79b8ff', '#ffd9b0', '#ffe8c8', 2.2],
      [0.35, '#4a95ff', '#cfe8ff', '#fff6e8', 2.8],
      [0.7, '#5c8fe0', '#ffd9a0', '#ffd8a0', 2.2],
      [0.83, '#ff8a5c', '#ffcf8a', '#ff9a5c', 1.6],
      [0.92, '#3a2a6a', '#ff8a6a', '#ff7a5a', 0.6],
      [1.0, '#0b1640', '#2a2350', '#6a7aff', 0.15]
    ];
    let a = keys[0], b = keys[keys.length - 1];
    for (let i = 0; i < keys.length - 1; i++) if (t >= keys[i][0] && t <= keys[i + 1][0]) { a = keys[i]; b = keys[i + 1]; break; }
    const k = (t - a[0]) / Math.max(0.0001, b[0] - a[0]);
    const U = this.skyMat.uniforms;
    U.top.value.set(a[1]).lerp(new THREE.Color(b[1]), k);
    U.bottom.value.set(a[2]).lerp(new THREE.Color(b[2]), k);
    this.sun.color.set(a[3]).lerp(new THREE.Color(b[3]), k);
    this.sun.intensity = lerp(a[4], b[4], k) * 0.6 * (G.mods ? G.mods.lights * 0.5 + 0.5 : 1);
    const ang = lerp(-0.9, 0.9, t);
    this.sun.position.set(Math.sin(ang) * 14, lerp(9, 4, Math.abs(t - 0.45) * 1.6), 18);
    U.sunDir.value.copy(this.sun.position).normalize();
    const night = clamp((t - 0.85) / 0.15);
    U.night.value = night;
    for (const m of this.buildingLit) m.emissiveIntensity = night * 1.2;
    for (const l of this.streetLamps) { const bm = l.userData.bulb.material; bm.emissiveIntensity = night * 4; }
    this.hemi.intensity = (0.38 + (1 - night) * 0.14) * (G.mods ? 0.4 + 0.6 * G.mods.lights : 1);
    if (this.key) this.key.intensity = 1.1 * (G.mods ? G.mods.lights : 1);
  }

  update(dt, t) {
    // clock
    const hours = 9 + this.tod * 12;
    if (this.clock) {
      const u = this.clock.userData;
      u.hour.rotation.z = -((hours % 12) / 12) * Math.PI * 2;
      u.minute.rotation.z = -((hours % 1)) * Math.PI * 2;
      u.sec.rotation.z = -((t * 1) % 60) / 60 * Math.PI * 2;
    }
    this.skyMat.uniforms.time.value = t;
    for (const f of this.fans) f.userData.blades.rotation.y += dt * (G.mods && G.mods.fanSpeed ? G.mods.fanSpeed : 2.5);
    for (const o of this.animated) o.userData.update(t);
    if (this.jukebox) this.jukebox.userData.tubes.forEach((tb, i) => { tb.material.emissiveIntensity = 1.6 + Math.sin(t * 3 + i) * 0.8; });
    if (this.mascot && this.mascot.userData.update) this.mascot.userData.update(t);
    // door
    this.doorOpen = lerp(this.doorOpen, this.doorTarget, 1 - Math.exp(-8 * dt));
    this.door.rotation.y = -this.doorOpen * 1.3;
    this.doorTarget = Math.max(0, this.doorTarget - dt * 0.8);
    this.bellSwing *= Math.exp(-3 * dt);
    this.doorBell.rotation.z = Math.sin(t * 18) * this.bellSwing;
    // service swing door: opens when the player is near
    if (G.player) {
      const p = G.player.pos;
      const near = Math.abs(p.x) < 1.2 && Math.abs(p.z + 1.65) < 1.2;
      const target = near ? (p.z < -1.65 ? 1.4 : -1.4) : 0;
      const d = this.serviceDoor.userData.door;
      d.rotation.y = lerp(d.rotation.y, target, 1 - Math.exp(-10 * dt));
    }
    // interior lights (events)
    const L = G.mods ? G.mods.lights : 1;
    for (const l of this.lights.interior) l.intensity = l.userData.base * L * (L < 1 && Math.random() < 0.02 ? 0.3 : 1);
    this.updateFxLight(t);
    if (this.tv) this.updateTV(t);
    if (this.fireplace && Math.random() < dt * 20 && G.fx) { const fp = this.fireplace.localToWorld(this.fireplace.userData.firePos.clone()); G.fx.spawn('fire', fp, { spread: 0.15, size: 0.8 }); }
  }

  updateFxLight(t) {
    const fx = this.fxLight, M = G.mods || {}, f = this.fireFocus;
    if (M.flashlight && G.state === 'playing' && G.camera) {
      // flashlight: light what you're looking at
      fx.color.set('#fff6e0'); fx.distance = 8;
      fx.position.set(0, 0, -1.1).applyQuaternion(G.camera.quaternion).add(G.camera.position);
      fx.intensity = 9;
    } else if (f && !f.dead) {
      fx.color.set('#ff7a2a'); fx.distance = 6;
      fx.position.copy(f.pos); fx.position.y += 0.4;
      fx.intensity = (3 + Math.random() * 2) * f.I * 2;
    } else if (M.discoLights) {
      fx.distance = 12;
      fx.position.set(Math.cos(t * 1.5) * 6, 2.2, 2.4 + Math.sin(t * 1.2) * 3);
      fx.color.setHSL((t * 0.25) % 1, 1, 0.55);
      fx.intensity = 32 + Math.sin(t * 8) * 10;
    } else fx.intensity = 0;
  }

  updateTV(t) {
    const u = this.tv.userData;
    if (t - (u.last || 0) < 0.1) return;
    u.last = t;
    const x = u.canvas.getContext('2d');
    x.fillStyle = '#1a3d7c'; x.fillRect(0, 0, 512, 288);
    x.fillStyle = '#c8312b'; x.fillRect(0, 0, 512, 46);
    x.fillStyle = '#fff'; x.font = 'bold 30px Arial'; x.fillText('CHAOS NEWS 24/7', 16, 33);
    x.fillStyle = '#ffd43b'; x.font = 'bold 26px Arial';
    const head = (G.events && G.events.headline) || 'Local restaurant still standing, experts baffled';
    const lines = head.match(/.{1,30}(\s|$)/g) || [head];
    lines.slice(0, 3).forEach((l, i) => x.fillText(l.trim(), 20, 100 + i * 36));
    x.fillStyle = '#000'; x.fillRect(0, 240, 512, 48);
    x.fillStyle = '#fff'; x.font = '22px Arial';
    const ticker = '  BREAKING: ' + ((G.events && G.events.tickerText) || 'Burgers remain delicious. Goats remain banned. Weather: chaotic.') + '   ';
    const off = (t * 80) % (x.measureText(ticker).width + 512);
    x.fillText(ticker, 512 - off, 272);
    u.tex.needsUpdate = true;
  }

  doorSwing() { this.doorTarget = 1; this.bellSwing = 0.6; G.audio.play('bell', { pos: { x: 0, z: 6.9 } }); }
}
