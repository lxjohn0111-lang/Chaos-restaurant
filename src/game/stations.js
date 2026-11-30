// Cooking stations & interactive furniture.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { M } from '../gfx/materials.js';
import { Item, DEFS, canAddToPlate, addToPlate, detach } from './items.js';
import { buildVisual, makeEggShellHalf, FLAVORS, SHAKES } from '../models/food.js';
import { clamp, rand, tween, ease, pick, lerp } from '../core/util.js';
import { COUNTER_H } from '../models/kitchen.js';

const tmp = new THREE.Vector3();
const UPV = new THREE.Vector3(0, 1, 0);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

class Station {
  constructor(name, outlineRoot = null) {
    this.name = name;
    this.outlineRoot = outlineRoot;
    this.broken = null;
    this.onFire = false;
    this.hbs = [];
  }
  addHB(w, h, d, pos, sub = null) {
    const m = new THREE.Mesh(boxGeo, M.invisible);
    m.scale.set(w, h, d);
    m.position.copy(pos);
    m.userData.ia = this; m.userData.sub = sub;
    m.castShadow = false;
    G.world.dyn.add(m);
    G.hitboxSet.add(m);
    this.hbs.push(m);
    return m;
  }
  blocked() {
    if (this.onFire) return { text: '🔥 It\'s ON FIRE! Grab an extinguisher!', bad: true };
    if (this.broken) return { text: `🔧 Broken! Click to BANG on it (${this.broken.need - this.broken.hits} more)`, fix: true };
    return null;
  }
  fixHit() {
    const b = this.broken;
    if (b.dialog) { b.dialog(); return true; }
    b.hits++;
    const p = this.hbs[0].position;
    G.audio.play('clang', { pos: p, pitch: rand(0.8, 1.3) });
    G.fx.burst('spark', p, 10, { spread: 0.2 });
    G.fx.addShake(0.15);
    G.player.punch();
    if (b.hits >= b.need) {
      this.broken = null;
      G.audio.play('stinger_good');
      G.ui.popupWorld(p, 'FIXED! 🔧', 'good');
      b.onFix && b.onFix();
    }
    return true;
  }
  prompt() { return null; }
  interact() { return false; }
  update() {}
}

// ---------------- dispensers ----------------
export class Bin extends Station {
  constructor(kind, pos, size, outlineRoot, unlockKey = null) {
    super(DEFS[kind]?.name || kind, outlineRoot);
    this.kind = kind;
    this.unlockKey = unlockKey;
    this.addHB(size[0], size[1], size[2], pos);
  }
  locked() { return this.unlockKey && !G.prog.isUnlocked(this.unlockKey) ? G.prog.unlockLevel(this.unlockKey) : 0; }
  prompt(ctx) {
    const bl = this.blocked(); if (bl) return bl;
    const lv = this.locked();
    if (lv) return { text: `🔒 ${DEFS[this.kind].name} — unlocks at Chef Level ${lv}`, bad: true };
    if (!ctx.held) return { text: `Take ${DEFS[this.kind].name}` + (DEFS[this.kind].cost ? ` <span class="cost">-$${DEFS[this.kind].cost.toFixed(2)}</span>` : '') };
    if (ctx.held.type === this.kind && ctx.held.fill === 0 && !(ctx.held.def.container && (ctx.held.base || ctx.held.fillings.length))) return { text: 'Put it back' };
    return null;
  }
  interact(ctx) {
    if (this.broken) return this.fixHit();
    if (this.locked()) { G.audio.play('error'); return false; }
    if (!ctx.held) {
      const it = G.items.spawn(this.kind);
      if (this.kind === 'patty' && G.mods.frozenMeat) { it.frozen = 4; G.ui.popupWorld(this.hbs[0].position, 'FROZEN SOLID 🧊', 'bad'); }
      G.day.spendIngredient(DEFS[this.kind].cost || 0);
      G.player.take(it, this.hbs[0].position);
      return true;
    }
    if (ctx.held.type === this.kind) { const it = G.player.release(); G.items.remove(it); G.day.spendIngredient(-(DEFS[this.kind].cost || 0)); G.audio.play('place'); return true; }
    return false;
  }
}

// ---------------- grill ----------------
export class Grill extends Station {
  constructor(group) {
    super('Grill', group);
    this.g = group;
    this.top = COUNTER_H + 0.0125;
    this.slots = [];
    for (const z of [-0.13, 0.16]) for (const x of [-0.5, 0, 0.5]) this.slots.push({ pos: new THREE.Vector3(group.position.x + x, this.top, group.position.z + z), item: null, warned: {} });
    this.addHB(1.5, 0.16, 0.62, new THREE.Vector3(group.position.x, this.top + 0.06, group.position.z + 0.02));
  }
  nearestSlot(point, filled) {
    let best = null, bd = 1e9;
    for (const s of this.slots) { if (filled !== undefined && !!s.item !== filled) continue; const d = s.pos.distanceToSquared(point); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  sides(it) { tmp.copy(UPV).applyQuaternion(it.group.quaternion); const up = tmp.y > 0; return { bottom: up ? 'cookB' : 'cookA', top: up ? 'cookA' : 'cookB' }; }
  needsFlip(it) { if (!it.def.flip) return false; const s = this.sides(it); return it[s.bottom] >= 0.45 && it[s.top] < 0.45; }
  prompt(ctx) {
    const b = this.blocked(); if (b) return b;
    const h = ctx.held;
    if (h && h.def.cook === 'grill') { const s = this.nearestSlot(ctx.point, false); return s ? { text: `Slap ${h.def.name} on the grill` } : { text: 'Grill is full!', bad: true }; }
    const s = this.nearestSlot(ctx.point, true);
    if (!s) return h ? null : { text: 'Grill (grab meat from the Cold Well)', info: true };
    const it = s.item;
    if (h && h.type === 'plate') { const r = canAddToPlate(h, it); return r === true ? { text: `Scoop ${it.name} onto plate`, outline: it.group } : { text: r, bad: true }; }
    if (h) return { text: 'Hands full', bad: true };
    if (this.needsFlip(it)) return { text: `FLIP the ${it.def.name}!`, outline: it.group, hot: true };
    if (it.type === 'sausage' && it.cook < 0.85) return { text: 'Roll the sausage', outline: it.group };
    return { text: `Take ${it.name}`, outline: it.group };
  }
  interact(ctx) {
    if (this.broken) return this.fixHit();
    if (this.onFire) { G.audio.play('error'); return false; }
    const h = ctx.held;
    if (h && h.def.cook === 'grill') {
      const s = this.nearestSlot(ctx.point, false);
      if (!s) { G.audio.play('error'); return false; }
      G.player.release();
      this.put(h, s);
      return true;
    }
    const s = this.nearestSlot(ctx.point, true);
    if (!s) return false;
    const it = s.item;
    if (h && h.type === 'plate') { if (canAddToPlate(h, it) !== true) return false; this.removeItem(it); this.judgeTake(it); addToPlate(h, it); return true; }
    if (h) return false;
    if (this.needsFlip(it)) { this.flip(it); return true; }
    if (it.type === 'sausage' && it.cook < 0.85) { it.roll = (it.roll || 0) + Math.PI / 2; G.audio.play('flip', { pos: it.group.position }); it.updateVisual(); return true; }
    this.removeItem(it);
    this.judgeTake(it);
    G.player.take(it, it.group.position);
    return true;
  }
  judgeTake(it) {
    const c = it.cookLevel(), mx = it.maxCook();
    if (c >= 0.85 && mx <= 1.3) { G.day.perfectCook(it); G.ui.popupWorld(it.group.getWorldPosition(tmp), 'PERFECT! ✨', 'perfect'); G.audio.play('perfect'); G.fx.burst('sparkle', tmp, 10, { spread: 0.1 }); }
  }
  put(it, s) {
    it.state = 'station'; it.station = this; s.item = it; s.warned = {};
    it.setHitbox(false);
    G.world.dyn.add(it.group);
    it.group.position.copy(s.pos).add(new THREE.Vector3(0, 0.15, 0));
    it.group.rotation.set(0, rand(-0.3, 0.3), 0);
    it.group.scale.setScalar(1);
    const g = it.group, y = s.pos.y;
    tween(0.25, (k) => { g.position.y = y + (1 - k) * 0.15; }, () => { G.audio.play('sizzleBurst', { pos: g.position }); G.fx.burst('steam', g.position, 8, { spread: 0.06, size: 1.4 }); G.fx.addShake(0.05); }, ease.outBounce);
    G.audio.play('splat', { pos: s.pos });
  }
  flip(it) {
    const g = it.group, y0 = g.position.y, r0 = g.rotation.x;
    it.flipping = true;
    G.audio.play('flip', { pos: g.position });
    G.player.punch();
    tween(0.42, (k) => { g.position.y = y0 + Math.sin(k * Math.PI) * 0.22; g.rotation.x = r0 + Math.PI * k; }, () => {
      g.rotation.x = r0 + Math.PI;
      it.flipping = false;
      G.audio.play('sizzleBurst', { pos: g.position });
      G.fx.burst('steam', g.position, 10, { spread: 0.08, size: 1.5 });
      G.fx.burst('spark', g.position, 6, { spread: 0.06, color: [1, 0.7, 0.3] });
      G.fx.addShake(0.08);
      G.prog.stat('flips', 1);
    }, ease.inOutCubic);
  }
  removeItem(it) { for (const s of this.slots) if (s.item === it) s.item = null; it.station = null; }
  update(dt) {
    let n = 0;
    const rate = (1 / 8.5) * G.mods.cookMul.grill * (G.day.has('turbo_grill') ? 1.45 : 1);
    for (const s of this.slots) {
      const it = s.item; if (!it) continue;
      n++;
      if (it.flipping || this.broken) continue;
      if (it.frozen) { it.frozen -= dt; if (Math.random() < dt * 5) G.fx.spawn('steam', it.group.position, { spread: 0.05 }); continue; }
      let c;
      if (it.def.flip) { const sd = this.sides(it); it[sd.bottom] += rate * dt; c = it[sd.bottom]; } else { it.cook += rate * dt * (it.type === 'sausage' ? 0.85 : 0.95); c = it.cook; }
      it.updateVisual();
      const p = it.group.position;
      if (Math.random() < dt * (4 + c * 6)) G.fx.spawn(c > 1.4 ? 'darksmoke' : 'smoke', tmp.copy(p).setY(p.y + 0.04), { spread: 0.06, size: c > 1.4 ? 1 : 0.6, alpha: c > 1.4 ? 0.7 : 0.25 });
      if (Math.random() < dt * 3) G.fx.spawn('spark', tmp.copy(p).setY(p.y + 0.03), { spread: 0.08, size: 0.5, color: [1, 0.85, 0.5] });
      if (c >= 0.9 && !s.warned.done) { s.warned.done = 1; G.audio.play('ding', { pos: p }); G.ui.popupWorld(p, it.def.flip && this.needsFlip(it) ? 'FLIP ME!' : 'DONE!', 'ok'); G.fx.burst('sparkle', p, 6, { spread: 0.08 }); }
      if (it.def.flip && s.warned.done && !s.warned.flipped && !this.needsFlip(it)) { s.warned.flipped = 1; s.warned.done = 0; }
      if (c >= 1.55 && !s.warned.burn) { s.warned.burn = 1; G.ui.popupWorld(p, 'BURNING! 🔥', 'bad'); G.audio.play('alert'); }
      if (c >= 2.5 && !this.onFire && !s.warned.fire) { s.warned.fire = 1; G.hazards.spawnFire(tmp.copy(p).setY(p.y + 0.05), 0.6, this); }
      G.ui.gauge('grill' + this.slots.indexOf(s), tmp.copy(p).setY(p.y + 0.12), c, { type: 'cook', flip: it.def.flip && this.needsFlip(it) });
    }
    G.audio.setLoop('sizzle', Math.min(0.4, (n + (G.stations.stove ? G.stations.stove.sizzleN || 0 : 0)) * 0.08) * (this.broken ? 0 : 1));
    const pm = this.g.userData.plateMat;
    if (pm) pm.emissiveIntensity = lerp(pm.emissiveIntensity, n ? 0.1 + Math.sin(G.time * 3) * 0.03 : 0.015, 0.05);
  }
}

// ---------------- stove (eggs) ----------------
export class Stove extends Station {
  constructor(group) {
    super('Stove', group);
    this.g = group;
    this.pans = group.userData.pans.map((pan, i) => {
      const pos = new THREE.Vector3(group.position.x + (i ? 0.3 : -0.3), group.userData.panTop, group.position.z + 0.05);
      this.addHB(0.36, 0.14, 0.36, pos.clone().setY(pos.y + 0.03), i);
      return { pan, pos, item: null, warned: {} };
    });
    group.userData.burners.forEach((b) => (b.flame.visible = false));
  }
  prompt(ctx) {
    const b = this.blocked(); if (b) return b;
    const P = this.pans[ctx.sub ?? 0]; const h = ctx.held;
    if (h && h.type === 'egg') return P.item ? { text: 'This pan is busy', bad: true } : { text: 'Crack the egg into the pan! 🥚' };
    if (!P.item) return h ? { text: 'Pans are for eggs 🍳', bad: true } : { text: 'Frying pan (bring an egg)', info: true };
    if (h && h.type === 'plate') { const r = canAddToPlate(h, P.item); return r === true ? { text: `Slide ${P.item.name} onto plate`, outline: P.item.group } : { text: r, bad: true }; }
    if (h) return { text: 'Hands full', bad: true };
    return { text: `Take ${P.item.name}` + (P.item.cook < 0.4 ? ' (runny!)' : ''), outline: P.item.group };
  }
  interact(ctx) {
    if (this.broken) return this.fixHit();
    if (this.onFire) return false;
    const P = this.pans[ctx.sub ?? 0]; const h = ctx.held;
    if (h && h.type === 'egg' && !P.item) { G.player.release(); this.crack(h, P); return true; }
    if (!P.item) return false;
    if (h && h.type === 'plate' && canAddToPlate(h, P.item) === true) { const it = P.item; this.removeItem(it); this.judge(it); addToPlate(h, it); return true; }
    if (h) return false;
    const it = P.item; this.removeItem(it); this.judge(it);
    G.player.take(it, P.pos);
    return true;
  }
  judge(it) { if (it.cook >= 0.85 && it.cook <= 1.3) { G.day.perfectCook(it); G.ui.popupWorld(P2(it), 'PERFECT EGG! 🍳', 'perfect'); G.audio.play('perfect'); } }
  crack(egg, P) {
    const g = egg.group;
    G.world.dyn.add(g);
    g.position.copy(P.pos).add(new THREE.Vector3(0, 0.3, 0));
    egg.state = 'station';
    tween(0.3, (k) => { g.position.y = P.pos.y + 0.3 - k * 0.12; g.rotation.z = k * 2.5; }, () => {
      G.items.remove(egg);
      G.audio.play('crack', { pos: P.pos });
      // shell halves fly off
      for (const s of [-1, 1]) {
        const sh = makeEggShellHalf(); sh.position.copy(P.pos).add(new THREE.Vector3(0, 0.18, 0)); sh.rotation.z = s * 2.5; G.world.dyn.add(sh);
        const v = new THREE.Vector3(s * rand(0.6, 1.2), 1.8, rand(-0.3, 0.8));
        tween(0.8, (k) => { sh.position.x += v.x * 0.016; sh.position.z += v.z * 0.016; sh.position.y += (v.y - 9 * k * 0.8) * 0.016; sh.rotation.x += 0.2; }, () => sh.parent && sh.parent.remove(sh));
      }
      const fe = new Item('fried_egg', { cook: 0 });
      fe.state = 'station'; fe.station = this;
      fe.setHitbox(false);
      G.world.dyn.add(fe.group);
      fe.group.position.copy(P.pos);
      fe.group.rotation.y = rand(0, 6);
      P.item = fe; P.warned = {};
      tween(0.5, (k) => fe.group.scale.set(0.3 + k * 0.7, 1, 0.3 + k * 0.7), null, ease.outElastic);
      G.audio.play('sizzleBurst', { pos: P.pos });
      G.fx.burst('steam', P.pos, 10, { spread: 0.08, size: 1.4 });
      G.events.emit('eggCracked');
    }, ease.outCubic);
  }
  removeItem(it) { for (const P of this.pans) if (P.item === it) P.item = null; it.station = null; }
  update(dt) {
    let n = 0;
    const rate = (1 / 7) * G.mods.cookMul.pan * (G.day.has('nonstick') ? 1.3 : 1);
    this.pans.forEach((P, i) => {
      const b = this.g.userData.burners[i];
      b.flame.visible = !!P.item;
      if (b.flame.visible) b.flame.scale.y = 0.8 + Math.random() * 0.4;
      const it = P.item; if (!it) return;
      n++;
      it.cook += rate * dt;
      it.updateVisual();
      const c = it.cook, p = P.pos;
      if (Math.random() < dt * (3 + c * 5)) G.fx.spawn(c > 1.5 ? 'darksmoke' : 'steam', tmp.copy(p).setY(p.y + 0.05), { spread: 0.08, size: 0.8 });
      if (c >= 0.9 && !P.warned.done) { P.warned.done = 1; G.audio.play('ding', { pos: p }); G.ui.popupWorld(p, 'EGG DONE!', 'ok'); }
      if (c >= 1.6 && !P.warned.burn) { P.warned.burn = 1; G.ui.popupWorld(p, 'BURNING! 🔥', 'bad'); G.audio.play('alert'); }
      if (c >= 2.5 && !this.onFire && !P.warned.fire && !G.day.has('nonstick_fireproof')) { P.warned.fire = 1; G.hazards.spawnFire(tmp.copy(p).setY(p.y + 0.06), 0.5, this); }
      G.ui.gauge('pan' + i, tmp.copy(p).setY(p.y + 0.14), c, { type: 'cook' });
    });
    this.sizzleN = n;
  }
}
function P2(it) { return it.group.getWorldPosition(new THREE.Vector3()); }

// ---------------- fryer ----------------
export class Fryer extends Station {
  constructor(group) {
    super('Fryer', group);
    this.g = group;
    this.vats = group.userData.vats.map((v, i) => {
      const pos = new THREE.Vector3(group.position.x + v.x, COUNTER_H + 0.05, group.position.z);
      this.addHB(0.55, 0.25, 0.55, pos.clone().setY(pos.y + 0.05), i);
      return { ...v, pos, cooking: null, warned: {}, lift: 1, visual: null };
    });
  }
  prompt(ctx) {
    const b = this.blocked(); if (b) return b;
    const V = this.vats[ctx.sub ?? 0]; const h = ctx.held;
    if (!G.prog.isUnlocked('fries')) return { text: `🔒 Fryer unlocks at Chef Level ${G.prog.unlockLevel('fries')}`, bad: true };
    if (h && h.type === 'fries_raw') return V.cooking ? { text: 'Basket is busy', bad: true } : { text: 'Drop the fries in! 🍟' };
    if (!V.cooking) return h ? { text: 'Only raw fries go in here', bad: true } : { text: 'Fryer (grab raw fries from the freezer)', info: true };
    if (h) return { text: 'Hands full — need empty hands to lift the basket', bad: true };
    return { text: `Lift basket → ${V.cooking.cook < 0.6 ? 'Soggy' : V.cooking.cook > 1.7 ? 'Burnt' : V.cooking.cook <= 1.3 && V.cooking.cook >= 0.85 ? 'Perfect' : 'Golden'} Fries` };
  }
  interact(ctx) {
    if (this.broken) return this.fixHit();
    if (this.onFire || !G.prog.isUnlocked('fries')) return false;
    const V = this.vats[ctx.sub ?? 0]; const h = ctx.held;
    if (h && h.type === 'fries_raw' && !V.cooking) {
      G.player.release(); G.items.remove(h);
      V.cooking = { cook: 0 }; V.warned = {};
      V.visual = buildVisual('fries_raw', {}); V.visual.root.scale.setScalar(1.4); V.content.add(V.visual.root);
      tween(0.4, (k) => { V.lift = 1 - k; }, null, ease.outCubic);
      G.audio.play('splat', { pos: V.pos }); G.audio.play('sizzleBurst', { pos: V.pos });
      G.fx.burst('splash', V.pos, 12, { color: [0.9, 0.7, 0.2], spread: 0.1 });
      return true;
    }
    if (V.cooking && !h) {
      const c = V.cooking.cook;
      V.content.remove(V.visual.root); V.visual = null; V.cooking = null;
      tween(0.3, (k) => { V.lift = k; }, null, ease.outBack);
      const it = G.items.spawn('fries', { cook: c });
      G.player.take(it, V.pos);
      G.audio.play('pop', { pos: V.pos });
      if (c >= 0.85 && c <= 1.3) { G.day.perfectCook(it); G.ui.popupWorld(V.pos, 'PERFECT FRIES! 🍟', 'perfect'); G.audio.play('perfect'); }
      return true;
    }
    return false;
  }
  update(dt) {
    let n = 0;
    const rate = (1 / 9) * G.mods.cookMul.fryer * (G.day.has('big_fryer') ? 1.4 : 1);
    for (const [i, V] of this.vats.entries()) {
      V.basket.position.y = COUNTER_H + 0.05 + V.lift * 0.12 - 0.02;
      V.oilM.emissiveIntensity = V.cooking ? 0.5 + Math.sin(G.time * 8) * 0.1 : 0.25;
      if (!V.cooking) continue;
      n++;
      V.cooking.cook += rate * dt;
      const c = V.cooking.cook;
      const fc = V.visual.root.children.find((o) => o.isMesh && o.material && o.material.vertexColors);
      if (fc) fc.material.color.set('#fff8dc').lerp(new THREE.Color('#ffffff'), clamp(c)).lerp(new THREE.Color('#5a3a1a'), clamp((c - 1.3) / 0.8));
      if (Math.random() < dt * 25) G.fx.spawn('bubble', tmp.copy(V.pos).add(new THREE.Vector3(rand(-0.2, 0.2), -0.02, rand(-0.2, 0.2))), { size: 0.3, lifeMul: 0.2, color: [1, 0.9, 0.6] });
      if (Math.random() < dt * 4) G.fx.spawn(c > 1.5 ? 'darksmoke' : 'steam', V.pos, { spread: 0.15 });
      if (c >= 0.9 && !V.warned.done) { V.warned.done = 1; G.audio.play('ding', { pos: V.pos }); G.ui.popupWorld(V.pos, 'FRIES READY!', 'ok'); }
      if (c >= 1.6 && !V.warned.burn) { V.warned.burn = 1; G.ui.popupWorld(V.pos, 'BURNING! 🔥', 'bad'); G.audio.play('alert'); }
      if (c >= 2.4 && !this.onFire && !V.warned.fire) { V.warned.fire = 1; G.hazards.spawnFire(V.pos.clone(), 0.7, this); }
      G.ui.gauge('fry' + i, tmp.copy(V.pos).setY(V.pos.y + 0.25), c, { type: 'cook' });
    }
    G.audio.setLoop('fryer', Math.min(0.3, n * 0.15));
    this.g.userData.lights.forEach((L, i) => L.material.emissiveIntensity = this.vats[i].cooking ? (this.vats[i].cooking.cook > 0.9 ? 3 + Math.sin(G.time * 10) * 2 : 2) : 0.4);
  }
}

// ---------------- cutting board ----------------
export class Board extends Station {
  constructor(group) {
    super('Cutting Board', group);
    this.g = group;
    this.pos = group.position.clone().setY(group.position.y + 0.035);
    this.addHB(0.5, 0.18, 0.34, this.pos.clone().setY(this.pos.y + 0.06));
    this.item = null; this.chops = 0; this.knifeT = 0; this.autoT = 0;
  }
  prompt(ctx) {
    const h = ctx.held;
    if (h && h.def.chop) return this.item ? { text: 'Board is busy', bad: true } : { text: `Put ${h.def.name} on the board` };
    if (!this.item) return h ? null : { text: 'Cutting board (bring a tomato, lettuce or onion)', info: true };
    if (this.item.def.chop) return h ? { text: 'Empty your hands to chop', bad: true } : { text: `CHOP! 🔪 (${this.chops}/4)`, hold: 'Hold to chop fast', outline: this.item.group };
    if (h && h.type === 'plate') { const r = canAddToPlate(h, this.item); return r === true ? { text: `Add ${this.item.name} to plate`, outline: this.item.group } : { text: r, bad: true }; }
    if (h) return { text: 'Hands full', bad: true };
    return { text: `Take ${this.item.name}`, outline: this.item.group };
  }
  interact(ctx) {
    const h = ctx.held;
    if (h && h.def.chop && !this.item) {
      G.player.release();
      this.item = h; h.state = 'station'; h.station = this; h.setHitbox(false);
      G.world.dyn.add(h.group); h.group.position.copy(this.pos); h.group.rotation.set(0, rand(0, 6), 0);
      this.chops = 0;
      G.audio.play('place', { pos: this.pos });
      return true;
    }
    if (!this.item) return false;
    if (this.item.def.chop) { if (h) return false; this.chop(); return true; }
    if (h && h.type === 'plate' && canAddToPlate(h, this.item) === true) { const it = this.item; this.removeItem(it); addToPlate(h, it); return true; }
    if (h) return false;
    const it = this.item; this.removeItem(it); G.player.take(it, this.pos); return true;
  }
  hold(ctx, dt) {
    if (!this.item || !this.item.def.chop || ctx.held) return false;
    this.autoT -= dt;
    if (this.autoT <= 0) { this.autoT = 0.16; this.chop(); }
    return true;
  }
  chop() {
    this.chops++;
    this.knifeT = 1;
    const it = this.item;
    const p = this.pos;
    G.audio.play('chop', { pos: p, pitch: 0.9 + this.chops * 0.08 });
    G.player.punch(0.4);
    const col = it.type === 'tomato' ? [0.9, 0.15, 0.1] : it.type === 'lettuce' ? [0.5, 0.85, 0.3] : [0.95, 0.9, 0.95];
    G.fx.burst('crumb', tmp.copy(p).setY(p.y + 0.05), 6, { color: col, spread: 0.05, speed: 1.2 });
    if (it.type === 'tomato') G.fx.burst('splash', tmp, 4, { color: [0.85, 0.1, 0.05] });
    if (it.type === 'onion' && Math.random() < 0.3) { G.ui.toast('😭 The onion made you cry.', 'small'); G.post.damage = 0; }
    const g = it.group;
    tween(0.12, (k) => { const s = 1 - Math.sin(k * Math.PI) * 0.25; g.scale.set(1 + (1 - s), s, 1 + (1 - s)); }, () => g.scale.set(1, 1, 1));
    if (this.chops >= 4) {
      const newType = it.def.chop;
      G.items.remove(it);
      const ch = new Item(newType);
      ch.state = 'station'; ch.station = this; ch.setHitbox(false);
      G.world.dyn.add(ch.group); ch.group.position.copy(p);
      this.item = ch;
      G.audio.play('pop', { pos: p, pitch: 1.3 });
      G.fx.burst('crumb', tmp.copy(p).setY(p.y + 0.08), 14, { color: col, spread: 0.08, speed: 1.6 });
      tween(0.3, (k) => ch.group.scale.setScalar(0.5 + k * 0.5), null, ease.outBack);
      G.prog.stat('chops', 1);
      G.events.emit('chopped', { item: ch });
    }
  }
  removeItem(it) { if (this.item === it) this.item = null; it.station = null; this.chops = 0; }
  update(dt) {
    const k = this.g.userData.knife;
    this.knifeT = Math.max(0, this.knifeT - dt * 7);
    const a = Math.sin(this.knifeT * Math.PI);
    k.position.set(0.05 - a * 0.1, 0.05 + a * 0.12 - (this.item && this.item.def.chop && this.knifeT > 0 ? 0 : 0), -0.1 + a * 0.12);
    k.rotation.z = a * 0.6;
  }
}

// ---------------- soda fountain ----------------
export class Soda extends Station {
  constructor(group) {
    super('Soda Fountain', group);
    this.g = group;
    this.noz = group.userData.nozzles.map((n, i) => {
      const cupPos = new THREE.Vector3(group.position.x + n.x, COUNTER_H + 0.04, group.position.z + 0.12);
      this.addHB(0.3, 0.42, 0.34, cupPos.clone().setY(cupPos.y + 0.18), i);
      return { ...n, cupPos, cup: null, pouring: false, spilled: false };
    });
  }
  prompt(ctx) {
    const b = this.blocked(); if (b) return b;
    const N = this.noz[ctx.sub ?? 0]; const h = ctx.held; const F = FLAVORS[N.flavor];
    if (h && h.type === 'cup') {
      if (h.fill > 0.02) return { text: 'That cup is already full', bad: true };
      return N.cup ? { text: 'Nozzle busy', bad: true } : { text: `Put cup under ${F.name}` };
    }
    if (!N.cup) return h ? null : { text: `${F.name} (bring an empty cup)`, info: true };
    if (h) return { text: 'Hands full', bad: true };
    return { text: N.cup.fill > 0.05 ? `Take ${F.name} ${fillWord(N.cup.fill)}` : `Hold to pour ${F.name}`, hold: `HOLD to pour ${F.name}`, fill: true };
  }
  interact(ctx) {
    if (this.broken) return this.fixHit();
    const N = this.noz[ctx.sub ?? 0]; const h = ctx.held;
    if (h && h.type === 'cup' && h.fill <= 0.02 && !N.cup) {
      G.player.release();
      N.cup = h; h.state = 'station'; h.station = this; h.setHitbox(false);
      G.world.dyn.add(h.group); h.group.position.copy(N.cupPos); h.group.rotation.set(0, 0, 0);
      h.flavor = N.flavor; N.spilled = false;
      G.audio.play('place', { pos: N.cupPos });
      return true;
    }
    if (N.cup && !h && N.cup.fill > 0.05) {
      const cup = N.cup; this.removeItem(cup);
      cup.lid = true; cup.updateVisual();
      G.audio.play('lidpop', { pos: N.cupPos });
      if (cup.fill >= 0.8 && cup.fill <= 1.0) { G.ui.popupWorld(N.cupPos, 'PERFECT POUR! 🥤', 'perfect'); G.audio.play('perfect'); G.day.perfectCook(cup); }
      G.player.take(cup, N.cupPos);
      return true;
    }
    return false;
  }
  hold(ctx, dt) {
    if (this.broken) return false;
    const N = this.noz[ctx.sub ?? 0];
    if (!N.cup || ctx.held) return false;
    N.pouring = true; N.pourT = 0.1;
    const cup = N.cup;
    const before = cup.fill;
    cup.fill += dt * 0.42;
    cup.updateVisual();
    if (before < 1 && cup.fill >= 1) { G.ui.popupWorld(N.cupPos, 'OVERFLOW!', 'bad'); }
    if (cup.fill > 1.02) {
      cup.fill = 1.0;
      if (!N.spilled) { N.spilled = true; G.hazards.spawnMess('soda', new THREE.Vector3(N.cupPos.x, 0, N.cupPos.z + 0.45), { color: FLAVORS[N.flavor].color }); G.audio.play('splat'); }
      if (Math.random() < dt * 20) G.fx.spawn('splash', N.cupPos.clone().setY(N.cupPos.y + 0.2), { color: new THREE.Color(FLAVORS[N.flavor].color).toArray() });
    }
    G.ui.gauge('soda', N.cupPos.clone().setY(N.cupPos.y + 0.3), cup.fill, { type: 'fill' });
    return true;
  }
  removeItem(it) { for (const N of this.noz) if (N.cup === it) N.cup = null; it.station = null; }
  update(dt) {
    let pouring = 0;
    for (const N of this.noz) {
      if (N.pourT > 0) N.pourT -= dt; else N.pouring = false;
      N.stream.visible = N.pouring;
      if (N.pouring) { N.stream.scale.x = N.stream.scale.z = 0.8 + Math.random() * 0.4; pouring = Math.max(pouring, N.cup ? N.cup.fill : 0); if (Math.random() < dt * 10) G.fx.spawn('bubble', N.cupPos.clone().setY(N.cupPos.y + 0.18), { size: 0.15, lifeMul: 0.25 }); }
      N.lever.rotation.x = lerp(N.lever.rotation.x, N.pouring ? -0.5 : 0, 0.3);
      if (N.cup && N.cup.fill > 0.02 && !N.pouring) G.ui.gauge('sodaIdle' + N.flavor, N.cupPos.clone().setY(N.cupPos.y + 0.3), N.cup.fill, { type: 'fill' });
    }
    G.audio.setLoop('pour', pouring ? 0.25 : 0, 300 + pouring * 900);
  }
}
function fillWord(f) { return f < 0.55 ? '(half empty...)' : f < 0.8 ? '(a bit low)' : f <= 1.0 ? '(perfect!)' : '(sticky)'; }

// ---------------- coffee machine ----------------
export class Coffee extends Station {
  constructor(group) {
    super('Espresso Machine', group);
    this.g = group;
    this.cupPos = group.userData.cupPos.clone().add(new THREE.Vector3(group.position.x, 0, group.position.z));
    this.addHB(0.7, 0.62, 0.55, new THREE.Vector3(group.position.x, COUNTER_H + 0.3, group.position.z));
    this.mug = null; this.brewT = 0;
  }
  prompt(ctx) {
    const b = this.blocked(); if (b) return b;
    if (!G.prog.isUnlocked('coffee')) return { text: `🔒 Coffee unlocks at Chef Level ${G.prog.unlockLevel('coffee')}`, bad: true };
    const h = ctx.held;
    if (h && h.type === 'mug') return this.mug ? { text: 'Machine busy', bad: true } : h.fill > 0 ? { text: 'Already full', bad: true } : { text: 'Brew coffee ☕' };
    if (!this.mug) return h ? null : { text: 'Espresso machine (grab a mug)', info: true };
    if (this.brewT > 0) return { text: 'Brewing... ☕', info: true };
    if (h) return { text: 'Hands full', bad: true };
    return { text: 'Take Coffee' };
  }
  interact(ctx) {
    if (this.broken) return this.fixHit();
    if (!G.prog.isUnlocked('coffee')) return false;
    const h = ctx.held;
    if (h && h.type === 'mug' && !this.mug && h.fill === 0) {
      G.player.release();
      this.mug = h; h.state = 'station'; h.station = this; h.setHitbox(false);
      G.world.dyn.add(h.group); h.group.position.copy(this.cupPos); h.group.rotation.set(0, -0.5, 0);
      this.brewT = 3.2 / (G.mods.cookMul.coffee * (G.day.has('espresso') ? 3 : 1));
      this.brewTotal = this.brewT;
      G.audio.play('brew', { pos: this.cupPos });
      return true;
    }
    if (this.mug && this.brewT <= 0 && !h) { const m = this.mug; this.removeItem(m); G.player.take(m, this.cupPos); return true; }
    return false;
  }
  removeItem(it) { if (this.mug === it) this.mug = null; it.station = null; }
  update(dt) {
    const u = this.g.userData;
    u.stream.visible = this.brewT > 0;
    if (this.brewT > 0 && !this.broken) {
      this.brewT -= dt;
      this.mug.fill = clamp(1 - this.brewT / this.brewTotal);
      this.mug.updateVisual();
      if (Math.random() < dt * 8) G.fx.spawn('steam', this.cupPos.clone().setY(this.cupPos.y + 0.15), { spread: 0.03 });
      G.ui.gauge('coffee', this.cupPos.clone().setY(this.cupPos.y + 0.25), this.mug.fill, { type: 'progress' });
      if (this.brewT <= 0) { this.mug.fill = 1; this.mug.updateVisual(); G.audio.play('ding', { pos: this.cupPos }); G.ui.popupWorld(this.cupPos, 'COFFEE READY! ☕', 'ok'); }
    }
    if (u.needle) u.needle.rotation.y = Math.sin(G.time * (this.brewT > 0 ? 9 : 1)) * (this.brewT > 0 ? 0.8 : 0.2);
    if (u.needle2) u.needle2.rotation.y = Math.cos(G.time * 1.3) * 0.3;
    if (this.mug && this.brewT <= 0 && Math.random() < dt * 3) G.fx.spawn('steam', this.cupPos.clone().setY(this.cupPos.y + 0.1), { spread: 0.02 });
  }
}

// ---------------- blender (milkshakes) ----------------
export class Blender extends Station {
  constructor(group) {
    super('Blender', group);
    this.g = group;
    const base = group.position;
    group.userData.buttons.forEach((b, i) => this.addHB(0.08, 0.08, 0.08, new THREE.Vector3(base.x - 0.06 + i * 0.06, COUNTER_H + 0.08, base.z + 0.11), b.flavor));
    this.addHB(0.25, 0.45, 0.25, new THREE.Vector3(base.x, COUNTER_H + 0.35, base.z), 'jar');
    this.outPos = new THREE.Vector3(base.x + 0.25, COUNTER_H, base.z + 0.1);
    this.blendT = 0; this.out = null; this.flavor = null;
  }
  prompt(ctx) {
    const b = this.blocked(); if (b) return b;
    if (!G.prog.isUnlocked('shake')) return { text: `🔒 Milkshakes unlock at Chef Level ${G.prog.unlockLevel('shake')}`, bad: true };
    if (this.blendT > 0) return { text: 'BRRRRRRR... 🌪️', info: true };
    if (this.out) return ctx.held ? { text: 'Hands full', bad: true } : { text: `Take ${SHAKES[this.out.flavor].name}` };
    if (ctx.sub && SHAKES[ctx.sub]) return { text: `Blend a ${SHAKES[ctx.sub].name} 🥤` };
    return { text: 'Blender: click a flavor button (vanilla / choco / berry)', info: true };
  }
  interact(ctx) {
    if (this.broken) return this.fixHit();
    if (!G.prog.isUnlocked('shake') || this.blendT > 0) return false;
    if (this.out) { if (ctx.held) return false; const it = this.out; this.out = null; it.station = null; G.player.take(it, this.outPos); return true; }
    if (ctx.sub && SHAKES[ctx.sub]) {
      this.flavor = ctx.sub; this.blendT = 3 / G.mods.cookMul.coffee;
      const bl = this.g.userData.blend; bl.visible = true; bl.material.color.set(SHAKES[ctx.sub].color);
      G.audio.play('blend', { pos: this.outPos });
      return true;
    }
    return false;
  }
  removeItem(it) { if (this.out === it) this.out = null; it.station = null; }
  update(dt) {
    const jar = this.g.userData.jar;
    if (this.blendT > 0) {
      this.blendT -= dt;
      jar.position.x = Math.sin(G.time * 60) * 0.006; jar.rotation.y = Math.sin(G.time * 50) * 0.05;
      G.ui.gauge('blend', this.outPos.clone().setY(COUNTER_H + 0.5), 1 - this.blendT / 3, { type: 'progress' });
      if (this.blendT <= 0) {
        jar.position.x = 0; this.g.userData.blend.visible = false;
        const it = G.items.spawn('shake', { flavor: this.flavor, fill: 1, done: true });
        it.state = 'station'; it.station = this; it.setHitbox(false);
        it.group.position.copy(this.outPos);
        this.out = it;
        G.audio.play('ding', { pos: this.outPos });
        G.ui.popupWorld(this.outPos, 'SHAKE IT! 🥤', 'ok');
      }
    }
  }
}

// ---------------- trash ----------------
export class Trash extends Station {
  constructor(group) {
    super('Trash Can', group);
    this.g = group;
    this.addHB(0.5, 0.75, 0.5, group.position.clone().setY(0.38));
    this.lidT = 0;
  }
  prompt(ctx) { return ctx.held ? { text: ctx.held.def.tool ? `Return ${ctx.held.def.name} to its spot` : `Throw away ${ctx.held.name} 🗑️` } : { text: 'Trash (throw stuff in it... or AT it)', info: true }; }
  interact(ctx) { if (!ctx.held) return false; const it = G.player.release(); G.stations.trashed(it); return true; }
  update(dt) { this.lidT = Math.max(0, this.lidT - dt * 3); this.g.userData.lid.rotation.x = -Math.sin(Math.min(1, this.lidT) * Math.PI / 2) * 1.2; }
}

// ---------------- surfaces (counters) ----------------
export class SurfaceStation extends Station {
  constructor(surface) {
    super('Counter');
    this.s = surface;
    const w = surface.maxX - surface.minX, d = surface.maxZ - surface.minZ;
    this.addHB(w, 0.08, d, new THREE.Vector3((surface.minX + surface.maxX) / 2, surface.y + 0.02, (surface.minZ + surface.maxZ) / 2));
  }
  nearestFree(point) { let best = null, bd = 1e9; for (const sl of this.s.slots) { if (sl.item) continue; const d = (sl.x - point.x) ** 2 + (sl.z - point.z) ** 2; if (d < bd) { bd = d; best = sl; } } return best; }
  prompt(ctx) { if (!ctx.held) return null; return this.nearestFree(ctx.point) ? { text: `Put down ${ctx.held.name}` } : { text: 'No room here!', bad: true }; }
  interact(ctx) {
    if (!ctx.held) return false;
    const sl = this.nearestFree(ctx.point); if (!sl) { G.audio.play('error'); return false; }
    const it = G.player.release();
    G.items.placeInSlot(it, this.s, sl);
    G.events.emit('placed', { item: it, surface: this.s });
    return true;
  }
}

// ---------------- tool homes ----------------
export class ToolHome extends Station {
  constructor(name, toolType, homePos, hbPos, hbSize) {
    super(name);
    this.toolType = toolType; this.home = homePos;
    this.addHB(hbSize[0], hbSize[1], hbSize[2], hbPos);
  }
  prompt(ctx) { if (ctx.held && ctx.held.type === this.toolType) return { text: `Hang up the ${ctx.held.def.name}` }; return null; }
  interact(ctx) { if (!(ctx.held && ctx.held.type === this.toolType)) return false; const it = G.player.release(); G.stations.returnHome(it, this.home); return true; }
}

// ---------------- fun props ----------------
export class FunProp extends Station {
  constructor(name, pos, size, text, fn, outlineRoot) { super(name, outlineRoot); this.text = text; this.fn = fn; this.addHB(size[0], size[1], size[2], pos); }
  prompt(ctx) { const b = this.blocked(); if (b) return b; return typeof this.text === 'function' ? this.text(ctx) : (this.text.text ? this.text : { text: this.text }); }
  interact(ctx) { if (this.broken) return this.fixHit(); return this.fn(ctx); }
}

export class TableStation extends Station {
  constructor(table) {
    super('Table ' + table.id, table.group);
    this.t = table;
    const hb = this.addHB(0.95, 0.2, 0.95, new THREE.Vector3(table.x, 0.75, table.z));
    this.hb = hb;
  }
  prompt(ctx) { const c = this.t.occupant; if (!c || this.t.locked) return null; return c.prompt(ctx); }
  interact(ctx) { const c = this.t.occupant; if (!c) return false; return c.interact(ctx); }
}

// ---------------- manager ----------------
export class Stations {
  constructor() { this.list = []; }
  build() {
    const W = G.world, E = W.equip;
    const add = (s) => { this.list.push(s); return s; };
    // cold well bins
    const cw = E.coldWell;
    const unlockMap = { bacon: 'bacon', sausage: 'hotdog', ham: 'sandwich', cheese: null, patty: null };
    cw.userData.pans.forEach((p) => add(new Bin(p.kind, new THREE.Vector3(cw.position.x + p.x, COUNTER_H + 0.08, cw.position.z + 0.02), [0.36, 0.2, 0.5], cw, unlockMap[p.kind])));
    const binAt = (kind, g, size, unlock = null, dy = 0.08) => add(new Bin(kind, new THREE.Vector3(g.position.x, g.position.y + dy, g.position.z), size, g, unlock));
    binAt('plate', E.plates, [0.42, 0.2, 0.42]);
    binAt('bun', E.buns, [0.5, 0.2, 0.34]);
    binAt('bread', E.bread, [0.5, 0.2, 0.34], 'sandwich');
    binAt('hotdog_bun', E.hdbuns, [0.5, 0.2, 0.34], 'hotdog');
    binAt('tomato', E.tomato, [0.5, 0.2, 0.34], 'tomato');
    binAt('lettuce', E.lettuce, [0.5, 0.2, 0.34]);
    binAt('onion', E.onion, [0.5, 0.2, 0.34], 'onion');
    binAt('egg', E.eggs, [0.42, 0.18, 0.28], 'egg');
    binAt('cup', E.cups, [0.35, 0.3, 0.25], null, 0.12);
    binAt('mug', E.mugs, [0.5, 0.25, 0.25], 'coffee', 0.1);
    add(new Bin('fries_raw', new THREE.Vector3(E.freezer.position.x, 0.8, E.freezer.position.z), [0.7, 0.2, 0.7], E.freezer, 'fries'));
    this.grill = add(new Grill(E.grill));
    this.stove = add(new Stove(E.stove));
    this.fryer = add(new Fryer(E.fryer));
    this.boards = [add(new Board(E.boardA)), add(new Board(E.boardB))];
    this.soda = add(new Soda(E.soda));
    this.coffee = add(new Coffee(E.coffee));
    this.blender = add(new Blender(E.blender));
    this.trash = [add(new Trash(E.trashA)), add(new Trash(E.trashB))];
    for (const s of G.surfaces) add(new SurfaceStation(s));
    add(new ToolHome('Extinguisher Mount', 'extinguisher', W.spots.extHomeA, W.spots.extHomeA.clone().setY(0.9), [0.3, 0.8, 0.3]));
    add(new ToolHome('Extinguisher Mount', 'extinguisher', W.spots.extHomeB, W.spots.extHomeB.clone().setY(0.9), [0.3, 0.8, 0.3]));
    add(new ToolHome('Mop Bucket', 'mop', W.spots.mopHome, new THREE.Vector3(-8.4, 0.35, -2.7), [0.5, 0.7, 0.5]));
    this.tables = W.tables.map((t) => add(new TableStation(t)));
    // fun props
    const reg = E.register;
    add(new FunProp('Register', reg.position.clone().setY(1.2), [0.45, 0.4, 0.45], { text: 'Cha-ching! 💰' }, () => {
      G.audio.play('cash', {}); const d = reg.userData.drawer; tween(0.6, (k) => { d.position.z = 0.02 + Math.sin(k * Math.PI) * 0.3; });
      G.ui.toast(pick(['You count the money. It\'s still there.', 'The register says hi.', 'Ka-ching! (no money was made)', 'You find a button. It\'s just a button.']), 'small'); return true;
    }, reg));
    add(new FunProp('Bell', E.bell.position.clone().setY(1.05), [0.15, 0.12, 0.15], { text: 'Ding the bell 🛎️' }, () => { G.audio.play('bell', { pos: E.bell.position }); G.customers.all.forEach((c) => c.npc.lookTarget = G.player.pos.clone().setY(1.5)); return true; }, E.bell));
    add(new FunProp('Jukebox', new THREE.Vector3(-8.5, 0.9, 5.5), [0.7, 1.8, 1.0], { text: 'Change the music 🎵' }, () => { G.ui.nextSong(); return true; }, W.jukebox));
    this.phone = add(new FunProp('Phone', E.phone.position.clone(), [0.35, 0.4, 0.35], () => (G.events.phoneRinging ? { text: '📞 ANSWER THE PHONE!', hot: true } : { text: 'Phone (no calls right now)', info: true }), () => { if (G.events.phoneRinging) { G.events.answerPhone(); return true; } G.audio.play('tick'); G.ui.toast(pick(['*dial tone*', 'You call yourself. It\'s busy.', 'Nobody to call. Get back to work!']), 'small'); return true; }, E.phone));
    // tools
    this.spawnTools();
  }
  spawnTools() {
    const W = G.world;
    const mk = (type, pos) => { const it = G.items.spawn(type); it.group.position.copy(pos); it.home = pos.clone(); it.asleep = true; it.state = 'world'; return it; };
    this.tools = [
      mk('extinguisher', W.spots.extHomeA), mk('extinguisher', W.spots.extHomeB),
      mk('mop', W.spots.mopHome), mk('ketchup', W.spots.ketchupHome), mk('mustard', W.spots.mustardHome)
    ];
    for (const t of this.tools) if (t.type === 'mop') { t.group.rotation.z = 0.25; }
  }
  returnHome(it, home = null) {
    it.state = 'world';
    G.world.dyn.add(it.group);
    it.group.position.copy(home || it.home);
    it.group.rotation.set(0, 0, it.type === 'mop' ? 0.25 : 0);
    it.vel.set(0, 0, 0); it.asleep = true; it.dirty = false; it.floorT = 0;
    it.setHitbox(true);
    G.fx.burst('poof', it.group.position, 4, { size: 0.5 });
    G.audio.play('place', { pos: it.group.position });
  }
  trashed(it) {
    if (it.def.tool) { this.returnHome(it); return; }
    const p = G.player.pos;
    let best = this.trash[0];
    if (this.trash[1].g.position.distanceTo(p) < best.g.position.distanceTo(p)) best = this.trash[1];
    best.lidT = 1.5;
    G.audio.play('trash', { pos: best.g.position });
    G.fx.burst('poof', best.g.position.clone().setY(0.8), 3, { size: 0.4, color: [0.8, 0.8, 0.8] });
    G.items.remove(it);
    G.prog.stat('trashed', 1);
  }
  update(dt) { for (const s of this.list) s.update(dt); }
  all() { return this.list; }
  byName(n) { return this.list.find((s) => s.name === n); }
}
