// Items: everything the player can hold, stack, cook, throw and serve.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { buildVisual, FLAVORS, SHAKES } from '../models/food.js';
import { M } from '../gfx/materials.js';
import { clamp, rand, tween, ease, chance, pick } from '../core/util.js';

export const DEFS = {
  plate: { name: 'Plate', icon: '🍽️', r: 0.2, container: true, hold: [-0.02, -0.02, -0.06, 0.72], rot: [0.42, -0.25, 0] },
  bun: { name: 'Burger Bun', icon: '🍔', r: 0.12, base: true, cost: 0.25 },
  bread: { name: 'Bread', icon: '🍞', r: 0.12, base: true, cost: 0.25 },
  hotdog_bun: { name: 'Hot Dog Bun', icon: '🌭', r: 0.14, base: true, cost: 0.25 },
  patty: { name: 'Patty', icon: '🥩', r: 0.11, filling: true, cook: 'grill', flip: true, cost: 1.0 },
  bacon: { name: 'Bacon', icon: '🥓', r: 0.12, filling: true, cook: 'grill', cost: 0.6 },
  sausage: { name: 'Sausage', icon: '🌭', r: 0.13, filling: true, cook: 'grill', cost: 0.6 },
  cheese: { name: 'Cheese', icon: '🧀', r: 0.11, filling: true, cost: 0.3 },
  lettuce: { name: 'Lettuce Head', icon: '🥬', r: 0.1, chop: 'lettuce_chopped', cost: 0.2 },
  lettuce_chopped: { name: 'Lettuce', icon: '🥬', r: 0.12, filling: true },
  tomato: { name: 'Tomato', icon: '🍅', r: 0.08, chop: 'tomato_sliced', cost: 0.2 },
  tomato_sliced: { name: 'Tomato Slices', icon: '🍅', r: 0.1, filling: true },
  onion: { name: 'Onion', icon: '🧅', r: 0.08, chop: 'onion_rings', cost: 0.2 },
  onion_rings: { name: 'Onion Rings', icon: '🧅', r: 0.08, filling: true },
  ham: { name: 'Ham', icon: '🍖', r: 0.11, filling: true, cost: 0.5 },
  egg: { name: 'Egg', icon: '🥚', r: 0.06, crack: true, cost: 0.2 },
  fried_egg: { name: 'Fried Egg', icon: '🍳', r: 0.11, filling: true, cook: 'pan' },
  fries_raw: { name: 'Raw Fries', icon: '🍟', r: 0.09, fry: true, cost: 0.4 },
  fries: { name: 'Fries', icon: '🍟', r: 0.09, dish: true, hold: [0, -0.06, 0, 1], rot: [0.15, -0.4, 0] },
  cup: { name: 'Cup', icon: '🥤', r: 0.08, drink: true, cost: 0.15, hold: [0, -0.1, 0, 0.95], rot: [0.12, 0, 0] },
  mug: { name: 'Mug', icon: '☕', r: 0.07, drink: true, cost: 0, hold: [0, -0.06, 0, 1] },
  shake: { name: 'Milkshake', icon: '🥤', r: 0.07, drink: true, hold: [0, -0.12, 0, 0.9] },
  ketchup: { name: 'Ketchup', icon: '🍅', r: 0.05, tool: 'sauce', hold: [0, -0.1, 0, 1] },
  mustard: { name: 'Mustard', icon: '🌭', r: 0.05, tool: 'sauce', hold: [0, -0.1, 0, 1] },
  ketchup_layer: { name: 'Ketchup', icon: '🍅', r: 0.05, filling: true, internal: true },
  mustard_layer: { name: 'Mustard', icon: '🌭', r: 0.05, filling: true, internal: true },
  extinguisher: { name: 'Fire Extinguisher', icon: '🧯', r: 0.08, tool: 'spray', hold: [0.06, -0.36, 0.0, 0.62], rot: [0.55, 0.9, 0.1] },
  mop: { name: 'Mop', icon: '🧹', r: 0.1, tool: 'mop', hold: [0.05, -0.95, 0.15, 0.8], rot: [0.5, 0.2, 0.1] },
  package: { name: 'Mystery Box', icon: '📦', r: 0.22, special: 'open' },
  gnome: { name: 'Garden Gnome', icon: '🍄', r: 0.1, special: 'collect' },
  cake: { name: 'Birthday Cake', icon: '🎂', r: 0.17, dish: true },
  briefcase: { name: 'Briefcase', icon: '💼', r: 0.2, special: 'open' },
  coins: { name: 'Coins', icon: '🪙', r: 0.06, special: 'collect' }
};

export const FILLING_H = { patty: 0.03, bacon: 0.014, sausage: 0.03, cheese: 0.007, lettuce_chopped: 0.016, tomato_sliced: 0.013, onion_rings: 0.01, ham: 0.012, fried_egg: 0.02, ketchup_layer: 0.004, mustard_layer: 0.004 };

let NEXT = 1;
const tmp = new THREE.Vector3();

export class Item {
  constructor(type, data = {}) {
    this.id = NEXT++;
    this.type = type;
    this.def = DEFS[type] || { name: type, r: 0.1 };
    this.cook = 0; this.cookA = 0; this.cookB = 0; this.fill = 0; this.flavor = null; this.lid = false;
    Object.assign(this, data);
    this.group = new THREE.Group();
    this.group.userData.item = this;
    this.vis = buildVisual(type, this);
    this.group.add(this.vis.root);
    this.vel = new THREE.Vector3();
    this.spin = new THREE.Vector3();
    this.state = 'world';
    this.asleep = false;
    this.slot = null; this.station = null; this.onPlate = null;
    this.floorT = 0; this.dirty = false;
    this.flyT = 0;
    if (this.def.container) { this.base = null; this.fillings = []; this.stack = new THREE.Group(); this.group.add(this.stack); }
    // hitbox
    const r = this.def.r || 0.1;
    const hb = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.09, r * 1.05), 8, 6), M.invisible);
    hb.position.y = Math.max(0.05, r * 0.6);
    hb.userData.ia = this;
    hb.castShadow = false;
    this.group.add(hb);
    this.hitbox = hb;
    this.ia = true;
    this.updateVisual();
    G.items.list.push(this);
  }

  get name() {
    const d = this.def;
    if (this.type === 'plate') return this.dishName();
    if (this.type === 'cup') return this.fill > 0.05 ? (FLAVORS[this.flavor]?.name || 'Soda') : 'Empty Cup';
    if (this.type === 'mug') return this.fill > 0.5 ? 'Coffee' : 'Empty Mug';
    if (this.type === 'shake') return SHAKES[this.flavor]?.name || 'Milkshake';
    if (d.cook) return `${cookWord(this.cookLevel())} ${d.name}`.trim();
    if (this.type === 'fries') return `${cookWord(this.cook)} Fries`.trim();
    return d.name;
  }
  cookLevel() { return this.def.flip ? Math.min(this.cookA, this.cookB) : this.cook; }
  maxCook() { return this.def.flip ? Math.max(this.cookA, this.cookB) : this.cook; }

  dishName() {
    if (!this.base && !this.fillings.length) return 'Empty Plate';
    const k = G.orders ? G.orders.analyze(this).kind : '';
    const names = { burger: 'Burger', sandwich: 'Sandwich', hotdog: 'Hot Dog', breakfast: 'Breakfast Plate', meat: 'Plate of Meat', mess: 'Mystery Plate', bun: 'Plain Bun' };
    return names[k] || 'Plate';
  }

  setHitbox(on) {
    const H = G.hitboxSet;
    if (on) H.add(this.hitbox); else H.delete(this.hitbox);
  }
  updateVisual() { if (this.vis.update) this.vis.update(this); }

  // ------- interactable interface -------
  prompt(ctx) {
    const h = ctx.held;
    if (this.state === 'held' || this.state === 'served') return null;
    if (this.def.special === 'open') return { text: `Open ${this.def.name}` };
    if (this.def.special === 'collect') return { text: `Grab ${this.def.name}` };
    if (!h) return { text: `Pick up ${this.name}` + (this.dirty ? ' (dirty!)' : '') };
    if (this.type === 'plate') {
      const r = canAddToPlate(this, h);
      if (r === true) return { text: `Add ${h.name} to plate` };
      if (h.def.tool === 'sauce') return { text: `Squirt ${h.def.name}` };
      return { text: r || 'Hands full', bad: true };
    }
    if (h.type === 'plate') {
      const r = canAddToPlate(h, this);
      if (r === true) return { text: `Scoop ${this.name} onto plate` };
      return { text: r || 'Hands full', bad: true };
    }
    return { text: 'Hands full (Q to drop / throw)', bad: true };
  }

  interact(ctx) {
    const h = ctx.held;
    const P = G.player;
    if (this.def.special === 'open') { G.events.openPackage(this); return true; }
    if (this.def.special === 'collect') { G.events.collectItem(this); return true; }
    if (!h) { P.take(this); return true; }
    if (this.type === 'plate') {
      if (h.def.tool === 'sauce') { addSauce(this, h.type); return true; }
      if (canAddToPlate(this, h) === true) { P.release(); addToPlate(this, h); return true; }
      G.audio.play('error'); return false;
    }
    if (h.type === 'plate' && canAddToPlate(h, this) === true) { detach(this); addToPlate(h, this); return true; }
    G.audio.play('error');
    return false;
  }
}

function cookWord(c) {
  if (c < 0.35) return 'Raw';
  if (c < 0.85) return 'Rare';
  if (c <= 1.3) return 'Perfect';
  if (c <= 1.75) return 'Well-Done';
  return 'Burnt';
}
export { cookWord };

export function canAddToPlate(plate, it) {
  if (!plate.def.container || it === plate) return 'Nope';
  const d = it.def;
  if (it.type === 'plate') return 'Plates don\'t stack like that';
  if (d.chop) return `Chop the ${d.name.toLowerCase()} first!`;
  if (d.crack) return 'Crack it in a pan first!';
  if (d.fry) return 'Fry those first!';
  if (d.drink || d.dish) return 'Serve that on its own';
  if (d.tool || d.special) return 'That doesn\'t go on a plate';
  if (d.base) return plate.base ? 'Already has a bun/bread' : true;
  if (d.filling) return plate.fillings.length >= 9 ? 'Too tall! It\'ll fall over' : true;
  return 'Nope';
}

export function detach(it) {
  const P = G.player;
  if (P.held === it) P.release();
  if (it.slot) { it.slot.item = null; it.slot = null; }
  if (it.station && it.station.removeItem) it.station.removeItem(it);
  it.station = null;
  it.setHitbox(false);
}

export function addToPlate(plate, it) {
  it.setHitbox(false);
  it.state = 'plate';
  it.onPlate = plate;
  it.vel.set(0, 0, 0);
  // reset transforms
  it.group.rotation.set(0, 0, 0);
  it.group.scale.setScalar(1);
  if (it.def.base) plate.base = it;
  else plate.fillings.push(it);
  plate.stack.add(it.group);
  it.dropAnim = 1;
  relayout(plate, it);
  const n = plate.fillings.length + (plate.base ? 1 : 0);
  G.audio.play('stack', { pos: plate.group.getWorldPosition(tmp), pitch: 0.85 + n * 0.08 });
  plate.group.getWorldPosition(tmp); tmp.y += 0.1;
  G.fx.burst('crumb', tmp, 4, { spread: 0.05, color: it.type === 'lettuce_chopped' ? [0.5, 0.85, 0.3] : it.type === 'tomato_sliced' ? [0.9, 0.2, 0.15] : [0.85, 0.6, 0.3] });
  // melt cheese on hot patty
  if (it.type === 'cheese') {
    const below = plate.fillings[plate.fillings.length - 2];
    if (below && (below.type === 'patty' || below.type === 'fried_egg' || below.type === 'sausage') && below.cookLevel() > 0.5) {
      tween(1.6, (k) => { it.melt = k; it.updateVisual(); }, null, ease.outCubic);
    }
  }
  G.events && G.events.emit('plateAdd', { plate, item: it });
  return true;
}

export function addSauce(plate, kind) {
  const layer = new Item(kind + '_layer', { seed: 1 + Math.floor(Math.random() * 5) });
  G.items.list.splice(G.items.list.indexOf(layer), 1);
  layer.setHitbox(false);
  addToPlate(plate, layer);
  G.audio.play('squish', { pitch: 1.3 });
  plate.group.getWorldPosition(tmp); tmp.y += 0.12;
  G.fx.burst('splash', tmp, 6, { color: kind === 'ketchup' ? [0.8, 0.05, 0.05] : [0.95, 0.75, 0], spread: 0.04 });
}

// stack/arrange the plate contents with a bouncy drop animation for the new piece
export function relayout(plate, newcomer = null) {
  const y0 = 0.013;
  const hot = plate.base && plate.base.type === 'hotdog_bun';
  if (plate.base) {
    const b = plate.base;
    b.group.position.set(0, y0, 0);
    let y = b.vis.bottomH ?? 0.03;
    if (hot) y = 0.022;
    plate.fillings.forEach((f, i) => {
      f.group.position.set(hot ? 0 : (Math.sin(i * 7.3) * 0.006), y0 + y, hot ? 0 : Math.cos(i * 5.1) * 0.006);
      f.group.rotation.y = hot ? Math.PI / 2 * (f.type === 'sausage' ? 1 : 0) + (f.type.endsWith('_layer') ? Math.PI / 2 : 0) : i * 1.7;
      if (hot && f.type !== 'sausage' && !f.type.endsWith('_layer')) f.group.scale.set(0.7, 1, 0.7);
      y += (FILLING_H[f.type] || 0.015) * (hot && f.type === 'sausage' ? 0.4 : 1);
    });
    if (!hot && b.vis.top) {
      const targetY = Math.max(b.vis.bottomH + 0.001, y);
      if (newcomer && newcomer !== b) {
        const from = targetY + 0.07;
        tween(0.35, (k) => { b.vis.top.position.y = from + (targetY - from) * k; }, () => G.audio.play('squish', { pitch: 1.4 }), ease.outBounce);
      } else b.vis.top.position.y = targetY;
    }
  } else {
    const spots = [[-0.06, 0.01], [0.07, -0.03], [0.0, 0.07], [0.02, -0.07]];
    let y = y0;
    plate.fillings.forEach((f, i) => {
      if (i < spots.length && !f.type.endsWith('_layer') && f.type !== 'cheese') { f.group.position.set(spots[i][0], y0, spots[i][1]); f.group.rotation.y = i; }
      else { const prev = plate.fillings[i - 1]; f.group.position.copy(prev ? prev.group.position : new THREE.Vector3(0, y0, 0)); f.group.position.y += FILLING_H[prev?.type] || 0.015; }
      if (f.type === 'bacon' || f.type === 'sausage' || f.type === 'ham') f.group.scale.setScalar(0.75);
      else if (f.type === 'patty' || f.type === 'fried_egg') f.group.scale.setScalar(0.85);
    });
  }
  if (newcomer) {
    const g = newcomer.group;
    const ty = g.position.y;
    tween(0.3, (k) => { g.position.y = ty + (1 - k) * 0.12; g.scale.y = (g.scale.y || 1); }, () => {
      // squash the stack
      tween(0.18, (k) => { const s = 1 - Math.sin(k * Math.PI) * 0.12; plate.stack.scale.set(1 + (1 - s) * 0.5, s, 1 + (1 - s) * 0.5); }, () => plate.stack.scale.set(1, 1, 1));
    }, ease.outBounce);
  }
}

export class ItemManager {
  constructor() { this.list = []; }
  spawn(type, data = {}, pos = null) {
    const it = new Item(type, data);
    G.world.dyn.add(it.group);
    if (pos) it.group.position.copy(pos);
    it.setHitbox(true);
    return it;
  }
  remove(it) {
    if (it.state === 'gone') return;
    if (it.def.container) { for (const f of [...it.fillings, it.base].filter(Boolean)) this.remove(f); }
    it.state = 'gone';
    it.setHitbox(false);
    if (it.slot) { it.slot.item = null; it.slot = null; }
    if (it.station && it.station.removeItem) it.station.removeItem(it);
    if (G.player && G.player.held === it) G.player.held = null;
    it.group.parent && it.group.parent.remove(it.group);
    const i = this.list.indexOf(it); if (i >= 0) this.list.splice(i, 1);
  }
  // put item on a surface slot
  placeInSlot(it, surface, slot) {
    detach(it);
    it.state = 'slot';
    slot.item = it; it.slot = slot;
    G.world.dyn.add(it.group);
    it.group.position.set(slot.x, surface.y, slot.z);
    it.group.rotation.set(0, (Math.random() - 0.5) * 0.4, 0);
    it.group.scale.setScalar(1);
    it.setHitbox(true);
    const g = it.group;
    tween(0.22, (k) => { g.position.y = surface.y + (1 - k) * 0.08; }, null, ease.outBounce);
    G.audio.play('place', { pos: g.position });
  }
  throwItem(it, origin, dir, speed = 8) {
    it.state = 'world';
    it.asleep = false;
    G.world.dyn.add(it.group);
    it.group.position.copy(origin);
    it.group.scale.setScalar(1);
    it.vel.copy(dir).multiplyScalar(speed); it.vel.y += speed * 0.18;
    it.spin.set(rand(-8, 8), rand(-8, 8), rand(-8, 8)).multiplyScalar(speed / 8);
    it.flyT = 0;
    it.thrown = true;
    it.setHitbox(true);
  }
  update(dt) {
    const grav = 9.8 * G.mods.gravity;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i];
      if (it.state !== 'world') continue;
      const p = it.group.position;
      if (!it.asleep) {
        it.flyT += dt;
        it.vel.y -= grav * dt;
        p.addScaledVector(it.vel, dt);
        it.group.rotation.x += it.spin.x * dt; it.group.rotation.y += it.spin.y * dt; it.group.rotation.z += it.spin.z * dt;
        let grounded = false;
        // boxes
        for (const b of G.boxes3D) {
          if (b.disabled) continue;
          const r = 0.06;
          if (p.x > b.min.x - r && p.x < b.max.x + r && p.z > b.min.z - r && p.z < b.max.z + r && p.y < b.max.y && p.y > b.min.y - 0.2) {
            const fromTop = p.y - it.vel.y * dt >= b.max.y - 0.06;
            if (fromTop && it.vel.y <= 0) { p.y = b.max.y; grounded = true; }
            else {
              const dx1 = p.x - (b.min.x - r), dx2 = (b.max.x + r) - p.x, dz1 = p.z - (b.min.z - r), dz2 = (b.max.z + r) - p.z;
              const m = Math.min(dx1, dx2, dz1, dz2);
              if (m === dx1) { p.x = b.min.x - r; it.vel.x = -Math.abs(it.vel.x) * 0.4; }
              else if (m === dx2) { p.x = b.max.x + r; it.vel.x = Math.abs(it.vel.x) * 0.4; }
              else if (m === dz1) { p.z = b.min.z - r; it.vel.z = -Math.abs(it.vel.z) * 0.4; }
              else { p.z = b.max.z + r; it.vel.z = Math.abs(it.vel.z) * 0.4; }
            }
          }
        }
        if (p.y <= 0) { p.y = 0; grounded = true; }
        // room bounds (door gap lets things fly outside)
        const outsideDoor = Math.abs(p.x) < 0.8;
        if (p.x < -8.9) { p.x = -8.9; it.vel.x = Math.abs(it.vel.x) * 0.4; }
        if (p.x > 8.9) { p.x = 8.9; it.vel.x = -Math.abs(it.vel.x) * 0.4; }
        if (p.z < -6.9) { p.z = -6.9; it.vel.z = Math.abs(it.vel.z) * 0.4; }
        if (p.z > 6.9 && !outsideDoor && p.z < 7.3) { p.z = 6.9; it.vel.z = -Math.abs(it.vel.z) * 0.4; }
        if (p.y > 3.5) { p.y = 3.5; it.vel.y = -Math.abs(it.vel.y) * 0.3; }
        // hits on NPCs / critters while flying fast
        const sp = it.vel.length();
        if (sp > 3 && it.flyT > 0.05) {
          const hit = G.customers.hitTest(p, 0.25) || (G.hazards && G.hazards.hitCritter(p, 0.25));
          if (hit && hit !== it.lastHit) {
            it.lastHit = hit;
            hit.onHit && hit.onHit(it, it.vel.clone());
            if (it.state !== 'world') continue; // caught / served
            it.vel.multiplyScalar(-0.3);
          }
        }
        // trash basket!
        for (const tp of [[-3.4, -4.3], [3.4, -4.3]]) {
          if (Math.hypot(p.x - tp[0], p.z - tp[1]) < 0.24 && p.y < 0.75 && p.y > 0.45 && it.vel.y < 0 && it.thrown) {
            G.audio.play('trash', { pos: p });
            if (it.flyT > 0.35) { G.ui.popupWorld(p, 'NICE SHOT! 🏀', 'gold'); G.prog.addXP(5); G.prog.stat('trickshots', 1); }
            G.stations.trashed(it);
            continue;
          }
        }
        if (grounded) {
          if (Math.abs(it.vel.y) > 1.6) {
            G.audio.play(it.def.filling || it.def.dish ? 'splat' : 'drop', { pos: p });
            it.vel.y = -it.vel.y * 0.3;
            it.vel.x *= 0.6; it.vel.z *= 0.6;
            it.spin.multiplyScalar(0.5);
          } else {
            it.vel.y = 0;
            it.vel.x *= Math.pow(0.02, dt); it.vel.z *= Math.pow(0.02, dt);
            it.spin.multiplyScalar(Math.pow(0.01, dt));
            // settle upright
            it.group.rotation.x *= Math.pow(0.002, dt); it.group.rotation.z *= Math.pow(0.002, dt);
            if (it.vel.lengthSq() < 0.01 && it.spin.lengthSq() < 0.05) {
              it.asleep = true; it.group.rotation.x = 0; it.group.rotation.z = 0; it.thrown = false;
              // landed on a customer's table? if it's their order, that counts as serving it
              if (G.customers.tableServe(it)) continue;
            }
          }
        }
      }
      // floor dirt timer
      if (p.y < 0.02 && p.z < 7) {
        it.floorT += dt;
        if (it.floorT > 5 && !it.dirty) { it.dirty = true; }
        if (it.dirty && Math.random() < dt * 1.5) { tmp.copy(p); tmp.y += 0.15 + Math.random() * 0.1; G.fx.spawn('crumb', tmp, { color: [0.1, 0.1, 0.1], gravity: 0, speed: 0.2 }); if (Math.random() < 0.05) G.audio.play('buzz', { pos: p }); }
      }
      // wake if support vanished
      if (it.asleep && p.y > 0.02) {
        let supported = false;
        for (const b of G.boxes3D) if (!b.disabled && p.x > b.min.x - 0.06 && p.x < b.max.x + 0.06 && p.z > b.min.z - 0.06 && p.z < b.max.z + 0.06 && Math.abs(p.y - b.max.y) < 0.02) { supported = true; break; }
        if (!supported) it.asleep = false;
      }
      // fell out of the world
      if (p.z > 12 || p.y < -2) { if (it.def.tool && it.home) { G.stations.returnHome(it); G.ui.toast(`${it.def.icon} The ${it.def.name} magically returned to its spot.`, 'small'); } else this.remove(it); }
    }
  }
  floorFoodCount() { return this.list.filter((it) => it.state === 'world' && it.group.position.y < 0.05 && it.dirty && !it.def.tool).length; }
  clearAll(keepTools = true) {
    for (const it of [...this.list]) {
      if (keepTools && it.def.tool) continue;
      this.remove(it);
    }
  }
}
