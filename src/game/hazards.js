// Fires, messes, critters and other event entities.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { mesh, cachedGeo } from '../gfx/geom.js';
import { mat, M } from '../gfx/materials.js';
import * as TX from '../gfx/textures.js';
import { CRITTERS, animateCritter } from '../models/critters.js';
import { rand, pick, clamp, chance, angleDiff, seeded, tween, ease } from '../core/util.js';

const tv = new THREE.Vector3(), tv2 = new THREE.Vector3();

// ---------- Fire ----------
class Fire {
  constructor(pos, intensity, station = null, follow = null) {
    this.pos = pos.clone(); this.I = intensity; this.station = station; this.follow = follow;
    this.age = 0; this.spreadT = 0; this.dead = false; this.sprinkT = 0;
    if (station) station.onFire = true;
    G.audio.play('sizzleBurst', { pos }); G.audio.play('alert');
  }
  update(dt) {
    this.age += dt;
    if (this.follow) this.follow(this.pos);
    const I = this.I;
    this.I = Math.min(1.6, this.I + dt * 0.035 * (G.day.has('insurance') ? 0.8 : 1));
    const p = this.pos;
    const n = dt * (20 + I * 45);
    for (let i = 0; i < n; i++) G.fx.spawn('fire', p, { spread: 0.08 + I * 0.15, size: 0.7 + I * 0.8, speed: 0.8 + I * 0.4 });
    if (Math.random() < dt * 10 * I) G.fx.spawn('ember', p, { spread: 0.2 });
    if (Math.random() < dt * 5 * I) G.fx.spawn('darksmoke', tv.copy(p).setY(p.y + 0.3 + I * 0.3), { spread: 0.2, size: 0.8 + I });
    // spread
    if (I > 1.0 && !this.follow) {
      this.spreadT += dt;
      if (this.spreadT > 9 && G.hazards.fires.length < 6) {
        this.spreadT = 0;
        const np = p.clone().add(new THREE.Vector3(rand(-1.4, 1.4), 0, rand(-1.4, 1.4)));
        np.x = clamp(np.x, -8.5, 8.5); np.z = clamp(np.z, -6.6, 6.5);
        np.y = Math.random() < 0.5 ? p.y : 0.05;
        G.hazards.spawnFire(np, 0.35);
        G.ui.toast('🔥 The fire is SPREADING!', 'bad');
      }
    }
    // sprinklers upgrade
    if (G.day.has('sprinklers') && this.age > 5) {
      this.sprinkT += dt;
      for (let i = 0; i < dt * 60; i++) G.fx.spawn('water', tv.set(p.x + rand(-0.6, 0.6), 3.5, p.z + rand(-0.6, 0.6)), {});
      this.I -= dt * 0.35;
    }
    G.day.rep(-dt * 0.35 * I, 'fire');
    G.day.damage(dt * 1.5 * I);
    if (this.I <= 0) this.extinguish();
  }
  extinguish() {
    if (this.dead) return;
    this.dead = true;
    if (this.station) this.station.onFire = false;
    G.fx.burst('steam', this.pos, 20, { spread: 0.3, size: 2 });
    G.fx.burst('poof', this.pos, 6, { size: 1.2, color: [0.8, 0.8, 0.8] });
    G.audio.play('extinguish', { pos: this.pos });
    G.ui.popupWorld(this.pos, 'FIRE OUT! 🧯', 'good');
    G.prog.stat('firesOut', 1);
    G.prog.addXP(8);
    G.events.emit('fireOut', { fire: this });
  }
}

// ---------- Mess ----------
export const MESS_TYPES = {
  soda: { name: 'soda puddle', color: '#3a1a0c', slip: true, shiny: true },
  ketchup: { name: 'ketchup splat', color: '#c8100f', slip: true, shiny: true },
  glitter: { name: 'glitter pile', color: '#ff6fd8', slip: false, sparkle: true },
  slime: { name: 'alien slime', color: '#7dff4a', slip: true, shiny: true, glow: true },
  banana: { name: 'banana peels', color: '#ffe066', slip: true, peels: true, slipMul: 2 },
  feathers: { name: 'feather pile', color: '#f8f9fa', slip: false },
  foam: { name: 'soap foam', color: '#eef6ff', slip: true, foam: true },
  mud: { name: 'mud tracks', color: '#5a3a1a', slip: false },
  popcorn: { name: 'popcorn', color: '#fff3bf', slip: false, bits: '#ffe8a3' },
  jelly: { name: 'jelly beans', color: '#ff8787', slip: true, bits: 'rainbow' },
  spaghetti: { name: 'spaghetti', color: '#f2c14e', slip: true, noodles: true },
  confetti: { name: 'confetti', color: '#4dabf7', slip: false, bits: 'rainbow' },
  oil: { name: 'oil slick', color: '#1a1208', slip: true, shiny: true, slipMul: 2 },
  milk: { name: 'milk puddle', color: '#fffdf5', slip: true, shiny: true },
  water: { name: 'water puddle', color: '#8fc8ff', slip: true, shiny: true },
  coffee: { name: 'coffee spill', color: '#4a2a14', slip: true, shiny: true },
  yolk: { name: 'egg yolk', color: '#ffb51e', slip: true, shiny: true },
  scorch: { name: 'scorch mark', color: '#1a1a1a', slip: false }
};

const decalCache = new Map();
function messTex(type, colorOverride) {
  const key = type + (colorOverride || '');
  if (decalCache.has(key)) return decalCache.get(key);
  const T = MESS_TYPES[type];
  const S = 256, c = TX.makeCanvas(S, S), x = c.getContext('2d');
  const r = seeded(type.length * 17 + 3);
  const col = colorOverride || T.color;
  x.fillStyle = col;
  // main blob + droplets
  x.beginPath();
  const N = 24;
  for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; const rr = S * (0.3 + r() * 0.12); x.lineTo(S / 2 + Math.cos(a) * rr, S / 2 + Math.sin(a) * rr); }
  x.fill();
  for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = S * (0.3 + r() * 0.17); x.beginPath(); x.arc(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 4 + r() * 14, 0, 7); x.fill(); }
  if (T.bits || T.sparkle) {
    for (let i = 0; i < 160; i++) { x.fillStyle = T.bits === 'rainbow' || T.sparkle ? `hsl(${r() * 360},90%,65%)` : T.bits; x.fillRect(S * 0.15 + r() * S * 0.7, S * 0.15 + r() * S * 0.7, 4 + r() * 6, 4 + r() * 6); }
  }
  if (type === 'mud') { x.clearRect(0, 0, S, S); x.fillStyle = col; for (let i = 0; i < 10; i++) { const px = 40 + i * 18, py = (i % 2 ? 80 : 150) + r() * 20; x.beginPath(); x.ellipse(px, py, 10, 22, 0.2, 0, 7); x.fill(); for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(px - 8 + k * 5, py - 26, 4, 0, 7); x.fill(); } } }
  if (type === 'scorch') { const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.clearRect(0, 0, S, S); x.fillStyle = g; x.fillRect(0, 0, S, S); }
  if (T.shiny) { const g = x.createRadialGradient(S * 0.4, S * 0.4, 0, S * 0.4, S * 0.4, S * 0.25); g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'source-over'; }
  const t = TX.toTex(c, { wrap: false });
  decalCache.set(key, t);
  return t;
}

class Mess {
  constructor(type, pos, opts = {}) {
    this.type = type;
    this.T = MESS_TYPES[type];
    this.isMess = true;
    this.pos = new THREE.Vector3(pos.x, 0, pos.z);
    this.r = opts.r || rand(0.45, 0.7);
    this.progress = 0;
    this.group = new THREE.Group();
    this.group.position.copy(this.pos);
    const m = new THREE.MeshStandardMaterial({ map: messTex(type, opts.color), transparent: true, depthWrite: false, roughness: this.T.shiny ? 0.08 : 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, emissive: this.T.glow ? '#5aff2a' : '#000000', emissiveIntensity: this.T.glow ? 0.6 : 0 });
    this.mat = m;
    const d = mesh(cachedGeo('decal', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), m, 0, 0.004 + Math.random() * 0.003, 0, { parent: this.group, cast: false, s: [this.r * 2.3, 1, this.r * 2.3] });
    d.rotation.y = rand(0, 6.28);
    if (this.T.peels) for (let i = 0; i < 3; i++) this.group.add(bananaPeel(rand(-this.r, this.r) * 0.6, rand(-this.r, this.r) * 0.6));
    if (this.T.foam) for (let i = 0; i < 9; i++) mesh(cachedGeo('foamball', () => new THREE.SphereGeometry(0.08, 10, 8)), mat('#ffffff', { physical: true, rough: 0.2, clearcoat: 1, transparent: true, opacity: 0.85 }), rand(-this.r, this.r) * 0.6, 0.03, rand(-this.r, this.r) * 0.6, { parent: this.group, s: rand(0.6, 1.4) });
    if (this.T.noodles) for (let i = 0; i < 6; i++) { const pts = []; for (let k = 0; k < 8; k++) pts.push(new THREE.Vector3(rand(-0.25, 0.25), 0.01, rand(-0.25, 0.25))); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.006, 4), mat('#f2c14e', { physical: true, rough: 0.3, clearcoat: 0.6 }), 0, 0.01, 0, { parent: this.group }); }
    this.group.scale.setScalar(0.2);
    tween(0.35, (k) => this.group.scale.setScalar(0.2 + 0.8 * k), null, ease.outBack);
    G.world.dyn.add(this.group);
    // mop hitbox
    const hb = new THREE.Mesh(new THREE.BoxGeometry(this.r * 2, 0.08, this.r * 2), M.invisible);
    hb.position.set(0, 0.04, 0); hb.userData.ia = this;
    this.group.add(hb);
    this.hb = hb;
    G.hitboxSet.add(hb);
    this.outlineRoot = this.group;
  }
  get name() { return this.T.name; }
  prompt(ctx) {
    if (ctx.held && ctx.held.type === 'mop') return { text: `HOLD to mop the ${this.name} 🧹 (${Math.round(this.progress * 100)}%)`, hot: true };
    return { text: `${this.name} — grab the mop (left kitchen wall)`, info: true };
  }
  interact() { return false; }
  scrub(dt) {
    this.progress += dt / (G.day.has('turbo_mop') ? 0.6 : 1.1);
    this.mat.opacity = 1 - this.progress * 0.8;
    if (Math.random() < dt * 14) G.fx.spawn('bubble', tv.copy(this.pos).add(new THREE.Vector3(rand(-this.r, this.r) * 0.5, 0.05, rand(-this.r, this.r) * 0.5)), { size: 0.6 });
    if (Math.random() < dt * 8) G.audio.play('scrub', { pos: this.pos });
    this.group.rotation.y += dt * 0.5;
    if (this.progress >= 1) this.clean();
  }
  clean(silent = false) {
    if (this.dead) return;
    this.dead = true;
    G.hitboxSet.delete(this.hb);
    if (!silent) {
      G.fx.burst('sparkle', tv.copy(this.pos).setY(0.15), 10, { spread: this.r * 0.5 });
      G.audio.play('magic', { pos: this.pos });
      G.ui.popupWorld(tv, 'SPARKLING! ✨', 'good');
      G.prog.stat('messes', 1);
      G.prog.addXP(4);
      G.events.emit('messClean', { mess: this });
    }
    const g = this.group;
    tween(0.25, (k) => g.scale.setScalar(1 - k), () => g.parent && g.parent.remove(g));
  }
}

function bananaPeel(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0.01, z);
  g.rotation.y = rand(0, 6.28);
  const ym = mat('#ffd43b', { physical: true, rough: 0.35, clearcoat: 0.5, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const p = mesh(cachedGeo('peel', () => { const sh = new THREE.Shape(); sh.moveTo(-0.02, 0); sh.quadraticCurveTo(-0.03, 0.08, 0, 0.14); sh.quadraticCurveTo(0.03, 0.08, 0.02, 0); sh.closePath(); const gg = new THREE.ShapeGeometry(sh, 8); gg.rotateX(-Math.PI / 2); return gg; }), ym, 0, 0.005, 0, { parent: g, ry: i * Math.PI / 2 + 0.3 });
    p.rotation.x = 0.15;
  }
  mesh(cachedGeo('peelTop', () => new THREE.CylinderGeometry(0.012, 0.016, 0.04, 8)), mat('#6b4423'), 0, 0.02, 0, { parent: g });
  return g;
}

// ---------- Critters ----------
class Critter {
  constructor(kind, pos, opts = {}) {
    this.kind = kind;
    this.def = CRITTERS[kind];
    this.model = this.def.build();
    this.root = this.model.root;
    this.scale = (this.def.scale || 1) * (opts.scale || 1);
    this.root.scale.setScalar(this.scale);
    this.root.position.copy(pos);
    G.world.dyn.add(this.root);
    const hb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), M.invisible);
    hb.position.y = 0.2; hb.userData.ia = this;
    this.root.add(hb);
    this.hb = hb;
    G.hitboxSet.add(hb);
    this.vel = new THREE.Vector3();
    this.target = null; this.t = rand(0, 10); this.state = 'wander'; this.dodges = this.def.speed > 2 ? 1 : 0;
    this.carry = null; this.flyH = this.def.flies ? rand(1.4, 2.4) : 0;
    this.leader = opts.leader || null;
    this.outlineRoot = this.root;
    this.soundCd = rand(1, 4);
    this.life = opts.life || 0;
    this.speedMul = opts.speedMul || 1;
    G.audio.play('pop', { pos });
  }
  get name() { return this.def.name; }
  prompt(ctx) {
    if (this.state === 'caught') return null;
    return { text: `CATCH the ${this.name}! 🫳` + (this.carry ? ' (it stole food!)' : ''), hot: true };
  }
  interact(ctx) {
    if (this.state === 'caught') return false;
    const d = G.player.pos.distanceTo(tv.copy(this.root.position).setY(0));
    if (this.dodges > 0 && d > 1.2 && chance(0.55)) {
      this.dodges--;
      const away = tv.copy(this.root.position).sub(G.player.pos).setY(0).normalize();
      this.vel.copy(away).multiplyScalar(5); this.vel.y = 3;
      this.jumpY = 0.01;
      G.audio.play('boing', { pos: this.root.position });
      G.ui.popupWorld(this.root.position.clone().setY(0.6), 'DODGED! 😝', 'bad');
      return true;
    }
    this.catch();
    return true;
  }
  onHit(item) { this.catch(true); }
  catch(byThrow = false) {
    if (this.state === 'caught') return;
    this.state = 'caught';
    G.hitboxSet.delete(this.hb);
    G.audio.play('pop', { pos: this.root.position, pitch: 1.5 });
    G.audio.play('whoosh', { pos: this.root.position });
    G.ui.popupWorld(this.root.position.clone().setY(0.6), byThrow ? 'BULLSEYE! 🎯' : 'GOTCHA! 🫳', 'good');
    G.fx.burst('poof', this.root.position, 8, { size: 0.8 });
    G.fx.burst('star', this.root.position, 8, {});
    G.prog.stat('critters', 1);
    G.prog.addXP(6);
    if (this.carry) { const it = this.carry; this.carry = null; it.state = 'world'; G.world.dyn.add(it.group); it.group.position.copy(this.root.position); it.asleep = false; it.vel.set(0, 2, 0); it.setHitbox(true); }
    const r = this.root, s0 = this.scale;
    tween(0.5, (k) => { r.position.y += 0.08; r.rotation.y += 0.5; r.scale.setScalar(s0 * (1 - k)); }, () => { r.parent && r.parent.remove(r); this.dead = true; });
    G.events.emit('critterCaught', { c: this });
  }
  pickTarget() {
    const B = { x0: -8.3, x1: 8.3, z0: -6.0, z1: 6.3 };
    // thieves go for food
    if ((this.def.steals || this.def.eats) && !this.carry && chance(0.6)) {
      const foods = G.items.list.filter((it) => (it.state === 'slot' || it.state === 'world') && (it.def.filling || it.def.base || it.def.dish || it.def.container) && it.group.position.y < 1.2);
      if (foods.length) { this.foodTarget = pick(foods); return this.foodTarget.group.position.clone().setY(0); }
    }
    this.foodTarget = null;
    return new THREE.Vector3(rand(B.x0, B.x1), 0, rand(B.z0, B.z1));
  }
  update(dt) {
    if (this.state === 'caught') return;
    this.t += dt;
    if (this.life) { this.life -= dt; if (this.life <= 0) { this.escape(); return; } }
    const p = this.root.position;
    const pp = G.player.pos;
    const dP = Math.hypot(p.x - pp.x, p.z - pp.z);
    let speed = this.def.speed * this.speedMul * G.mods.npcSpeed;
    let goal;
    if (this.leader && !this.leader.dead) { goal = this.leader.root.position.clone().add(new THREE.Vector3(Math.sin(this.leader.root.rotation.y) * -0.35, 0, Math.cos(this.leader.root.rotation.y) * -0.35)); speed *= 1.3; }
    else {
      if (!this.target || Math.hypot(this.target.x - p.x, this.target.z - p.z) < 0.3 || this.t > 6) { this.target = this.pickTarget(); this.t = 0; }
      goal = this.target;
      if (dP < 1.8 && this.def.speed > 0.5) { goal = tv2.set(p.x + (p.x - pp.x) * 2, 0, p.z + (p.z - pp.z) * 2); speed *= 1.4; }
    }
    // steal food
    if (this.foodTarget && this.foodTarget.state !== 'gone' && !this.carry) {
      const fp = this.foodTarget.group.position;
      if (Math.hypot(fp.x - p.x, fp.z - p.z) < 0.45) {
        const it = this.foodTarget;
        if (this.def.eats) { G.items.remove(it); G.audio.play('baa', { pos: p }); G.ui.popupWorld(p.clone().setY(0.8), 'NOM! (it ate your food)', 'bad'); G.fx.burst('crumb', p.clone().setY(0.5), 10, {}); }
        else if (it.state === 'slot' || it.state === 'world') { if (it.slot) { it.slot.item = null; it.slot = null; } it.setHitbox(false); it.state = 'carried'; this.carry = it; this.root.add(it.group); it.group.position.set(0, 0.35 / this.scale, 0.15 / this.scale); it.group.scale.setScalar(0.7 / this.scale); G.ui.popupWorld(p.clone().setY(0.8), 'STOLEN! 😱', 'bad'); G.audio.play('squeakAnimal', { pos: p }); }
        this.foodTarget = null; this.target = null;
      }
    }
    // cats knock things off counters (classic)
    if (this.def.knocks && Math.random() < dt * 0.3) {
      const cand = G.items.list.filter((it) => it.state === 'slot' && it.group.position.distanceTo(p) < 2.2);
      if (cand.length) { const it = pick(cand); if (it.slot) { it.slot.item = null; it.slot = null; } it.state = 'world'; it.asleep = false; it.vel.set(rand(-1, 1), 1, rand(0.5, 1.5)); it.spin.set(rand(-5, 5), 0, rand(-5, 5)); G.audio.play('meow', { pos: p }); G.ui.popupWorld(it.group.position, '*knocks it off*', 'bad'); }
    }
    // movement
    const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz);
    let moving = 0;
    if (d > 0.05) {
      let mx = dx / d, mz = dz / d;
      if (this.def.sideways) { this.root.rotation.y += angleDiff(this.root.rotation.y, Math.atan2(dx, dz) + Math.PI / 2) * dt * 5; }
      else this.root.rotation.y += angleDiff(this.root.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
      const hop = this.def.hops ? Math.max(0, Math.sin(this.t * 6)) : 1;
      p.x += mx * speed * dt * hop; p.z += mz * speed * dt * hop;
      moving = 1;
    }
    if (this.vel.lengthSq() > 0.01) { p.addScaledVector(this.vel, dt); this.vel.multiplyScalar(Math.pow(0.05, dt)); }
    // keep in bounds & out of counters (non-flyers)
    p.x = clamp(p.x, -8.6, 8.6); p.z = clamp(p.z, -6.7, 6.6);
    if (!this.def.flies) for (const c of G.colliders) {
      if (c.disabled || c.type !== 'box') continue;
      const r = 0.15;
      if (p.x > c.minX - r && p.x < c.maxX + r && p.z > c.minZ - r && p.z < c.maxZ + r) {
        const o = [p.x - (c.minX - r), (c.maxX + r) - p.x, p.z - (c.minZ - r), (c.maxZ + r) - p.z];
        const m = Math.min(...o);
        if (m === o[0]) p.x = c.minX - r; else if (m === o[1]) p.x = c.maxX + r; else if (m === o[2]) p.z = c.minZ - r; else p.z = c.maxZ + r;
        this.target = null;
      }
    }
    if (this.def.flies) { const h = this.flyH + Math.sin(this.t * 2) * 0.2; p.y += (h - p.y) * Math.min(1, dt * 2); this.model.flying = true; }
    else if (this.jumpY !== undefined) { this.vel.y -= 9.8 * dt; p.y = Math.max(0, p.y + this.vel.y * dt); if (p.y <= 0) { this.jumpY = undefined; this.vel.y = 0; } }
    else p.y = 0;
    animateCritter(this.model, G.time, dt, moving);
    // sounds & specials
    this.soundCd -= dt;
    if (this.soundCd <= 0) {
      this.soundCd = rand(2, 5);
      const snd = { chicken: 'cluck', duck: 'quack', duckling: 'quack', goat: 'baa', cat: 'meow', dino: 'roar', dragon: 'roar', pig: 'squeakAnimal', rat: 'squeakAnimal', raccoon: 'squeakAnimal', squirrel: 'squeakAnimal' }[this.kind] || 'squeakAnimal';
      G.audio.play(snd, { pos: p });
    }
    if (this.def.slime && Math.random() < dt * 0.15) G.hazards.spawnMess('slime', p.clone(), { r: 0.3 });
    if (this.def.fire && Math.random() < dt * 0.08 && G.hazards.fires.length < 4) { G.audio.play('roar', { pos: p }); G.hazards.spawnFire(new THREE.Vector3(p.x + rand(-0.5, 0.5), 0.05, p.z + rand(-0.5, 0.5)), 0.3); }
    // scare customers nearby
    for (const c of G.customers.all) if (c.state === 'waitFood' || c.state === 'wantOrder') { if (c.pos.distanceTo(p) < 1.2 && Math.random() < dt * 0.4) { c.npc.emote('sweat'); c.patience -= 0.03; } }
  }
  escape() {
    this.state = 'caught';
    this.escaped = true;
    G.hitboxSet.delete(this.hb);
    const r = this.root;
    G.fx.burst('poof', r.position, 6, {});
    tween(0.4, (k) => r.scale.setScalar(this.scale * (1 - k)), () => { r.parent && r.parent.remove(r); this.dead = true; });
    G.events.emit('critterEscaped', { c: this });
  }
}

export class Hazards {
  constructor() { this.fires = []; this.messes = []; this.critters = []; this.entities = []; }
  spawnFire(pos, I = 0.5, station = null, follow = null) {
    const f = new Fire(pos, I, station, follow);
    this.fires.push(f);
    G.events.emit('fireStart', { fire: f });
    return f;
  }
  spawnMess(type, pos, opts = {}) {
    if (this.messes.length > 14) { const old = this.messes.shift(); old.clean(true); }
    const m = new Mess(type, pos, opts);
    this.messes.push(m);
    return m;
  }
  spawnCritter(kind, pos, opts = {}) { const c = new Critter(kind, pos, opts); this.critters.push(c); return c; }
  addEntity(e) { this.entities.push(e); return e; }
  hitCritter(p, r) {
    for (const c of this.critters) if (c.state !== 'caught' && Math.hypot(p.x - c.root.position.x, p.z - c.root.position.z) < 0.3 * c.scale + r && p.y < c.root.position.y + 0.6) return c;
    for (const e of this.entities) if (e.hitTest && e.hitTest(p, r)) return e;
    return null;
  }
  slipperyAt(x, z) {
    for (const m of this.messes) if (!m.dead && m.T.slip && Math.hypot(x - m.pos.x, z - m.pos.z) < m.r * 0.8) return m;
    if (G.mods.slippery > 0 && z > -6.5) return { T: { slip: true } };
    return null;
  }
  nearestFire(p) { let d = 99; for (const f of this.fires) if (!f.dead) d = Math.min(d, f.pos.distanceTo(tv.set(p.x, f.pos.y, p.z))); return d; }
  // extinguisher spray from the camera
  spray(dt) {
    const cam = G.camera;
    const dir = tv.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const nozzle = cam.position.clone().addScaledVector(dir, 0.6).add(new THREE.Vector3(0, -0.25, 0));
    for (let i = 0; i < dt * 140; i++) G.fx.spawn('foam', nozzle, { dir: dir.clone().multiplyScalar(6 + Math.random() * 2), spread: 0.03, speed: 1, gravity: 2.2 });
    G.fx.shake = Math.max(G.fx.shake, 0.08);
    for (const f of this.fires) {
      if (f.dead) continue;
      const to = tv2.subVectors(f.pos, cam.position);
      const dist = to.length();
      if (dist > 5.5) continue;
      const ang = to.normalize().angleTo(dir);
      if (ang < 0.32 + 0.15 / Math.max(1, dist)) {
        f.I -= dt * 1.1;
        if (Math.random() < dt * 20) G.fx.spawn('steam', f.pos, { spread: 0.2, size: 1.5 });
      }
    }
    // spraying customers = funny
    for (const c of G.customers.all) {
      const to = tv2.subVectors(c.npc.headWorld(new THREE.Vector3()), cam.position);
      if (to.length() < 3.5 && to.normalize().angleTo(dir) < 0.25 && !c._foamCd) { c._foamCd = 1; setTimeout(() => (c._foamCd = 0), 1500); c.say(pick(['PFFFT!', 'HEY! I\'m not on fire!', '*foam noises*', 'WHY?!']), 'angry', 1.5); c.patience -= 0.05; c.npc.squashV += 3; G.prog.unlockAch('foamed'); }
    }
  }
  update(dt) {
    for (const f of this.fires) f.update(dt);
    this.fires = this.fires.filter((f) => !f.dead);
    this.messes = this.messes.filter((m) => !m.dead);
    for (const c of this.critters) c.update(dt);
    this.critters = this.critters.filter((c) => !c.dead);
    for (const e of this.entities) e.update(dt);
    this.entities = this.entities.filter((e) => !e.dead);
    // fire lights
    const L = G.world.fireLights;
    const sorted = [...this.fires].sort((a, b) => b.I - a.I);
    L.forEach((l, i) => { const f = sorted[i]; if (f) { l.position.copy(f.pos).setY(f.pos.y + 0.4); l.intensity = (3 + Math.random() * 2) * f.I * 2; } else l.intensity = 0; });
    G.audio.setLoop('fire', Math.min(0.5, this.fires.reduce((a, f) => a + f.I, 0) * 0.15));
    // dirt drains reputation a little
    const dirt = this.messes.length + G.items.floorFoodCount() * 0.5;
    if (dirt > 0) G.day.rep(-dt * Math.min(0.35, dirt * 0.04), 'mess');
  }
  clearAll() {
    for (const f of this.fires) { f.dead = true; if (f.station) f.station.onFire = false; }
    this.fires = [];
    for (const m of this.messes) m.clean(true);
    this.messes = [];
    for (const c of this.critters) { c.state = 'caught'; G.hitboxSet.delete(c.hb); c.root.parent && c.root.parent.remove(c.root); if (c.carry) G.items.remove(c.carry); }
    this.critters = [];
    for (const e of this.entities) e.dispose && e.dispose();
    this.entities = [];
  }
}
