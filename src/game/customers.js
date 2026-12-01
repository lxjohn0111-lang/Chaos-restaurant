// Customers: AI, ordering, patience, serving, eating, paying and leaving.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { JellyNPC, randomLook, presetLook } from '../models/npc.js';
import { orders } from './orders.js';
import { pick, rand, chance, clamp, angleDiff, damp, tween, ease } from '../core/util.js';
import { detach } from './items.js';

const tv = new THREE.Vector3();
const FIRST = ['Kevin', 'Brenda', 'Gary', 'Linda', 'Doug', 'Pam', 'Stan', 'Karen', 'Todd', 'Barb', 'Chad', 'Deb', 'Phil', 'Tina', 'Ron', 'Gus', 'Wanda', 'Norm', 'Fiona', 'Moe', 'Zed', 'Patty', 'Herb', 'Olive', 'Burt'];
const LAST = ['McJelly', 'Wobbleton', 'Gloopman', 'Squishy', 'Bean', 'Jigglesworth', 'Puddington', 'Blobfish', 'Gummington', 'Wobbles', 'Jellison', 'Splat'];

export const LINES = {
  greet: ['Hiiii!', 'Table for one, please!', 'I\'m SO hungry.', 'Nice place! Smells like... fire?', 'Is the goat back?', 'Heard about this place on the news!', 'I\'ll have what they\'re having.', 'Hello! I am a normal customer.'],
  order: ['I\'d like...', 'Gimme...', 'One of these, please:', 'Surprise me! Just kidding, I want:', 'Okay okay okay:', 'The usual!'],
  waiting: ['Tick tock...', '*taps foot*', 'Is my food coming?', 'I\'m wasting away here!', 'Hellooo?', 'Any day now...'],
  angry: ['THIS IS RIDICULOUS!', 'One star! ONE!', 'I\'m telling my mom!', 'I\'m leaving a REVIEW!', 'Unbelievable!', 'My grandma cooks faster and she\'s a ghost!'],
  happy: ['DELICIOUS!', 'Chef\'s kiss! 💋', 'This changed my life.', 'Mmmm!', 'Five stars!', 'I\'m crying. It\'s so good.', 'You\'re a legend!'],
  meh: ['It\'s... food.', 'Edible.', 'Interesting choice.', 'Crunchy. Too crunchy.', 'I\'ve had worse. Not recently.'],
  bonk: ['OW!', 'HEY!', 'MY FACE!', 'Was that a burger?!', 'RUDE!', 'I\'M SUING!'],
  slip: ['WHOAAA!', 'Floor is wet!', 'My spine!', 'Wheee!'],
  fire: ['FIRE!!!', 'Is that normal?!', 'AAAAAH!', 'Somebody do something!']
};

const OUT_L = new THREE.Vector3(-15, 0, 8.7), OUT_R = new THREE.Vector3(15, 0, 8.7);
const DOOR_OUT = new THREE.Vector3(0, 0, 8.4), DOOR_IN = new THREE.Vector3(0, 0, 6.2);

export class Customer {
  constructor({ look = null, table = null, special = null, name = null, instantSeat = false } = {}) {
    this.special = special;
    const L = look || (special && special.look ? (typeof special.look === 'string' ? presetLook(special.look) : special.look()) : randomLook());
    this.npc = new JellyNPC(L);
    this.npc.hitbox.userData.ia = this;
    G.hitboxSet.add(this.npc.hitbox);
    G.world.dyn.add(this.npc.root);
    this.name = name || (special && special.npcName) || `${pick(FIRST)} ${pick(LAST)}`;
    this.table = table;
    this.state = 'arrive';
    this.path = [];
    this.speed = (special && special.speed) || rand(1.15, 1.5);
    this.patience = 1;
    this.patMul = (special && special.patienceMul) || 1;
    this.order = null;
    this.delivered = [];
    this.t = 0;
    this.sayCd = rand(3, 8);
    this.hitCount = 0;
    this.tag = G.ui.createTag(this);
    this.id = Customer.N = (Customer.N || 0) + 1;
    if (table) table.occupant = this;
    const side = Math.random() < 0.5 ? OUT_L : OUT_R;
    this.npc.root.position.copy(side).add(new THREE.Vector3(rand(-1, 1), 0, rand(-0.3, 0.3)));
    if (special && special.spawnPos) this.npc.root.position.copy(special.spawnPos);
    if (table) this.path = this.pathToTable(table);
    if (instantSeat && table) { this.npc.root.position.copy(table.chair); this.path = []; this.sit(); }
    special && special.onSpawn && special.onSpawn(this);
  }
  get pos() { return this.npc.root.position; }

  pathToTable(t) {
    const p = this.npc.root.position;
    const pts = [];
    if (p.z > 7) { pts.push(new THREE.Vector3(Math.sign(p.x) * 1.2, 0, 8.5)); pts.push(DOOR_OUT.clone()); pts.push(DOOR_IN.clone()); }
    pts.push(new THREE.Vector3(0, 0, t.laneZ));
    pts.push(new THREE.Vector3(t.x, 0, t.laneZ));
    pts.push(t.chair.clone().add(new THREE.Vector3(0, 0, 0.05)));
    return pts;
  }
  pathOut() {
    const p = this.npc.root.position;
    const pts = [];
    if (this.table) { pts.push(new THREE.Vector3(this.table.x, 0, this.table.laneZ)); pts.push(new THREE.Vector3(0, 0, this.table.laneZ)); }
    else if (p.z < -1.3) {
      const sx = p.x < 0 ? -6.2 : 6.2;
      if (p.z < -3.8 && Math.abs(p.x) < 3.6) pts.push(new THREE.Vector3(Math.sign(sx) * 3.7, 0, p.z));
      pts.push(new THREE.Vector3(sx, 0, -3.0)); pts.push(new THREE.Vector3(sx, 0, -0.5)); pts.push(new THREE.Vector3(sx * 0.65, 0, 2.55)); pts.push(new THREE.Vector3(0, 0, 2.55));
    }
    else if (p.z < 0) { pts.push(new THREE.Vector3(p.x < 0 ? -6.2 : 6.2, 0, -0.5)); pts.push(new THREE.Vector3(p.x < 0 ? -4 : 4, 0, 2.55)); pts.push(new THREE.Vector3(0, 0, 2.55)); }
    pts.push(DOOR_IN.clone()); pts.push(DOOR_OUT.clone());
    pts.push((Math.random() < 0.5 ? OUT_L : OUT_R).clone());
    return pts;
  }

  say(text, mood = null, dur = 2.6) {
    G.ui.say(this, text, dur);
    G.audio.babble({ pitch: this.npc.look.voice, n: Math.min(10, 3 + Math.floor(text.length / 6)), pos: this.pos, mood: mood || 'neutral', robot: this.npc.look.shape === 'box' });
    this.npc.talk(Math.min(2.5, 0.6 + text.length * 0.04));
  }

  sit() {
    const n = this.npc;
    n.walking = false; n.speed = 0;
    n.pose = this.npc.floaty ? 'float' : 'sit';
    n.root.rotation.y = Math.PI;
    if (this.table) n.root.position.set(this.table.chair.x, 0, this.table.chair.z + 0.02);
    n.squashV = -2.5;
    this.state = this.special && this.special.skipOrder ? 'waitFood' : 'wantOrder';
    if (this.state === 'waitFood') this.makeOrder();
    this.patience = 1;
    G.audio.play('squish', { pos: this.pos, pitch: 0.7 });
    if (chance(0.5)) this.say(this.special && this.special.lines && this.special.lines.greet ? pick(this.special.lines.greet) : pick(LINES.greet));
    G.events.emit('seated', { c: this });
  }

  makeOrder() {
    this.order = this.special && this.special.order ? this.special.order(this) : orders.generate();
    this.order.forEach((o) => (o.done = false));
    G.ui.addTicket(this);
  }

  takeOrder() {
    this.makeOrder();
    this.state = 'waitFood';
    this.patience = Math.min(1, this.patience + 0.4);
    const txt = this.special && this.special.lines && this.special.lines.order ? pick(this.special.lines.order) : pick(LINES.order);
    this.say(txt + ' ' + this.order.map((o) => orders.icon(o)).join(' '), 'happy', 3);
    this.npc.gesture = 'talk'; this.gestureT = 1.5;
    G.audio.play('pop', { pos: this.pos });
    this.special && this.special.onTakeOrder && this.special.onTakeOrder(this);
    G.events.emit('orderTaken', { c: this });
  }

  // which undelivered order item does this dish satisfy?
  matchDish(dish) {
    const A = orders.analyze(dish);
    let firstFail = null;
    for (const o of this.order) {
      if (o.done) continue;
      const m = orders.match(o, A);
      if (m.ok) return { o, m, A };
      if (!firstFail || (A.kind === o.kind)) firstFail = m;
    }
    return { o: null, m: firstFail || { ok: false, reason: 'I didn\'t order that!' }, A };
  }

  prompt(ctx) {
    if (this.special && this.special.prompt) { const r = this.special.prompt(this, ctx); if (r !== undefined) return r; }
    const nm = `<b>${this.name}</b>`;
    if (this.state === 'wantOrder') return { text: `Take ${nm}'s order 📝`, hot: true };
    if (this.state === 'waitFood') {
      if (ctx.held) {
        const r = this.matchDish(ctx.held);
        return r.o ? { text: `Serve ${orders.label(r.o)} to ${nm} 🍽️`, hot: true } : { text: `Serve ${ctx.held.name}? (${r.m.reason})`, bad: true };
      }
      return { text: `${nm} is waiting for: ${this.order.filter((o) => !o.done).map((o) => orders.icon(o) + ' ' + orders.label(o)).join(', ')}`, info: true };
    }
    if (this.state === 'eat') return { text: `${nm} is eating. Nom nom.`, info: true };
    return null;
  }

  interact(ctx) {
    if (this.special && this.special.interact) { const r = this.special.interact(this, ctx); if (r !== undefined) return r; }
    if (this.state === 'wantOrder') { this.takeOrder(); return true; }
    if (this.state === 'waitFood' && ctx.held) return this.serve(ctx.held);
    if (this.state === 'waitFood' && !ctx.held) { this.say('I want: ' + this.order.filter((o) => !o.done).map((o) => orders.label(o)).join(' + '), null, 2.5); return true; }
    return false;
  }

  // can this customer be served "hands-free" (dish landed on their table / thrown at them)?
  autoServable() { return this.state === 'waitFood' && !(this.special && (this.special.interact || this.special.prompt)); }

  serve(dish, how = null) {
    const r = this.matchDish(dish);
    if (!r.o) {
      this.say(r.m.reason, 'angry');
      this.npc.mood = 'angry'; this.moodT = 1.5;
      this.patience = Math.max(0.05, this.patience - 0.05);
      G.audio.play('error');
      G.events.emit('wrongServe', { c: this });
      return false;
    }
    if (G.player.held === dish) G.player.release(); // (a thrown / dropped dish is no longer in hand)
    detach(dish);
    dish.vel.set(0, 0, 0); dish.spin.set(0, 0, 0); dish.asleep = true; dish.thrown = false;
    dish.state = 'served';
    dish.setHitbox(false);
    r.o.done = true;
    r.o.quality = r.m.quality; r.o.extras = r.m.extras; r.o.burnt = r.m.burnt;
    this.delivered.push(dish);
    // place on table
    const t = this.table;
    const i = this.delivered.length - 1;
    const target = t ? t.servePos.clone().add(new THREE.Vector3((i - 1) * 0.28 * (i % 2 ? -1 : 1), 0, (i > 0 ? -0.12 : 0))) : this.pos.clone().add(new THREE.Vector3(0, 0.8, 0.3));
    G.world.dyn.add(dish.group);
    dish.group.rotation.set(0, Math.PI + rand(-0.2, 0.2), 0);
    dish.group.scale.setScalar(dish.def.hold ? 1 : 1);
    const from = dish.group.position.clone();
    tween(0.3, (k) => { dish.group.position.lerpVectors(from, target, k); dish.group.position.y += Math.sin(k * Math.PI) * 0.15; }, () => G.audio.play('place', { pos: target }), ease.outCubic);
    if (how === 'catch') { G.ui.popupWorld(this.npc.headWorld(tv).clone(), 'NICE CATCH! 🙌', 'gold'); G.prog.addXP(3); }
    else if (how === 'table') G.ui.popupWorld(target.clone().setY(target.y + 0.3), 'SERVED! 🍽️', 'ok');
    const happy = r.m.quality >= 0.85;
    this.npc.mood = happy ? 'happy' : 'neutral'; this.moodT = 1.5;
    if (happy) this.npc.emote('heart');
    G.ui.updateTicket(this);
    // side effects (stats, event hooks) must never leave the customer stuck "waiting" for food they already got
    try { G.events.emit('served', { c: this, item: r.o, match: r.m, dish }); } catch (e) { console.error('[serve] event hook failed', e); }
    try { G.prog.recordServe(r.o.kind); } catch (e) { console.error('[serve] stats failed', e); }
    if (this.order.every((o) => o.done)) this.startEating();
    else this.say(pick(['Ooh! And the rest?', 'Yum! Where\'s the rest?', 'One down!']), 'happy', 1.8);
    return true;
  }

  startEating() {
    this.state = 'eat';
    this.eatT = 2.5 + this.order.length * 1.2;
    this.eatTotal = this.eatT;
    this.npc.gesture = 'eat';
    this.npc.mood = 'eating';
    G.ui.removeTicket(this);
    this.special && this.special.onServed && this.special.onServed(this);
  }

  pay() {
    if (this.special && this.special.skipPay) { this.leaveSoon(0.5); return; }
    const avgQ = this.order.reduce((a, o) => a + (o.quality ?? 1), 0) / this.order.length;
    const base = this.order.reduce((a, o) => a + orders.price(o) * (0.6 + 0.4 * Math.min(1, o.quality ?? 1)), 0);
    const extras = this.order.some((o) => o.extras && o.extras.length);
    const burnt = this.order.some((o) => o.burnt);
    G.day.customerPaid({ c: this, base, avgQ, patience: this.patience, extras, burnt, payMul: (this.special && this.special.payMul) || 1, tipMul: (this.special && this.special.tipMul) || 1 });
    let line;
    if (this.special && this.special.lines && this.special.lines.happy && avgQ >= 0.6) line = pick(this.special.lines.happy);
    else line = avgQ >= 0.85 ? pick(LINES.happy) : pick(LINES.meh);
    this.say(line, avgQ >= 0.85 ? 'happy' : 'neutral');
    this.npc.mood = avgQ >= 0.85 ? 'happy' : 'neutral';
    if (avgQ >= 0.85) { this.npc.gesture = 'cheer'; this.npc.emote('heart'); }
    this.special && this.special.onPaid && this.special.onPaid(this, avgQ);
    setTimeout(() => {}, 0);
    this.leaveSoon(1.2);
  }

  leaveSoon(delay = 0.8) { this.state = 'leaving'; this.leaveT = delay; }

  startLeave(angry = false) {
    this.clearDishes();
    if (this.table && this.table.occupant === this) this.table.occupant = null;
    const n = this.npc;
    n.pose = n.floaty ? 'float' : 'stand';
    n.gesture = angry ? 'angry' : null;
    this.path = this.pathOut();
    this.state = 'exit';
    if (angry) this.speed = 2.3;
  }

  clearDishes() {
    for (const d of this.delivered) {
      const p = d.group.position.clone();
      G.fx.burst('sparkle', p, 4, { spread: 0.1 });
      G.items.remove(d);
    }
    this.delivered = [];
  }

  angryLeave() {
    if (this.state === 'exit') return;
    G.ui.removeTicket(this);
    this.npc.mood = 'angry';
    this.npc.setTint('#ff2a2a', 0.45);
    this.say(this.special && this.special.lines && this.special.lines.angry ? pick(this.special.lines.angry) : pick(LINES.angry), 'angry', 3);
    this.npc.emote('angry');
    G.day.customerAngry(this);
    this.special && this.special.onAngry && this.special.onAngry(this);
    G.audio.play('stinger_bad');
    this.startLeave(true);
    this.wasAngry = true;
  }

  onHit(item, vel) {
    if (this.special && this.special.onHit) { const r = this.special.onHit(this, item, vel); if (r !== undefined) return; }
    // a thrown dish that's exactly what they ordered gets caught instead of bonking them
    if (!item.npcThrown && this.autoServable() && this.matchDish(item).o) { this.serve(item, 'catch'); return; }
    this.npc.ragdoll(vel.clone().multiplyScalar(0.35).add(new THREE.Vector3(0, 2.2, 0)), 2);
    G.audio.play('bonk', { pos: this.pos });
    this.say(pick(LINES.bonk), 'angry', 1.6);
    if (item.npcThrown) { G.ui.popupWorld(this.npc.headWorld(tv), 'SPLAT!', 'bad'); return; }
    this.patience = Math.max(0.02, this.patience - 0.15);
    G.ui.popupWorld(this.npc.headWorld(tv), 'BONK!', 'bad');
    G.day.rep(-1.5, 'bonk');
    G.prog.stat('bonks', 1);
    G.prog.unlockAch('bonk');
    G.events.emit('bonk', { c: this, item });
  }

  update(dt) {
    const n = this.npc;
    this.t += dt;
    const S = this.special;
    S && S.onUpdate && S.onUpdate(this, dt);
    // look at player if close
    const pp = G.player.pos;
    const dPlayer = Math.hypot(pp.x - this.pos.x, pp.z - this.pos.z);
    n.lookTarget = dPlayer < 4.5 && this.state !== 'exit' ? tv.set(pp.x, 1.6, pp.z).clone() : null;
    // ragdoll overrides everything
    if (n.rag || n.gettingUp) { n.update(dt); return; }
    // movement along path
    if (this.path.length) {
      const target = this.path[0];
      const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      const sp = this.speed * G.mods.npcSpeed * (n.floaty ? 0.9 : 1);
      if (d < 0.08) {
        this.path.shift();
        if ((target === DOOR_IN || target.z > 6 && target.z < 6.5) || (target.z > 8 && target.z < 8.6 && Math.abs(target.x) < 0.1)) G.world.doorSwing();
        if (!this.path.length) { if (this.state === 'arrive') this.sit(); else if (this.state === 'exit') this.despawn = true; else if (this.onArrive) { const f = this.onArrive; this.onArrive = null; f(); } }
      } else {
        const step = Math.min(d, sp * dt);
        this.pos.x += dx / d * step; this.pos.z += dz / d * step;
        const yaw = Math.atan2(dx, dz);
        n.root.rotation.y += angleDiff(n.root.rotation.y, yaw) * Math.min(1, dt * 10);
        n.walking = true; n.speed = sp / 1.3;
        // slip!
        if (!n.floaty && G.hazards.slipperyAt(this.pos.x, this.pos.z) && !this.slipCd) {
          this.slipCd = 3;
          n.ragdoll(new THREE.Vector3(dx / d * 3, 3.5, dz / d * 3), 2.5);
          G.audio.play('slip', { pos: this.pos });
          this.say(pick(LINES.slip), 'surprised', 1.5);
          G.prog.stat('npcSlips', 1);
          G.day.rep(-0.5, 'slip');
          G.events.emit('npcSlip', { c: this });
        }
      }
    } else n.walking = false;
    if (this.slipCd) this.slipCd = Math.max(0, this.slipCd - dt);

    // patience
    if (this.state === 'wantOrder' || this.state === 'waitFood') {
      let drain = this.state === 'wantOrder' ? 1 / 40 : 1 / (48 + this.order.length * 16);
      drain *= G.day.patienceDrainMul() * this.patMul * G.mods.patienceMul;
      const fire = G.hazards.nearestFire(this.pos);
      const panic = fire < 3.0;
      if (panic) { drain *= 2; if (n.gesture !== 'panic') { n.gesture = 'panic'; if (chance(0.5)) this.say(pick(LINES.fire), 'surprised', 1.5); } }
      else if (n.gesture === 'panic') n.gesture = null;
      if (G.mods.patienceFrozen || G.tutorial.active && this.tutorial) drain = 0;
      if (G.mods.dance && !panic) { n.gesture = 'dance'; drain *= 0.5; } else if (n.gesture === 'dance' && !G.mods.dance) n.gesture = null;
      if (G.mods.cower && !panic) n.gesture = 'cower'; else if (n.gesture === 'cower' && !G.mods.cower) n.gesture = null;
      this.patience -= drain * dt;
      // mood visuals
      if (!this.moodT || (this.moodT -= dt) <= 0) {
        if (this.patience > 0.6) n.mood = this.state === 'wantOrder' ? 'happy' : 'neutral';
        else if (this.patience > 0.3) n.mood = 'worried';
        else n.mood = 'angry';
      }
      n.setTint('#ff2020', this.patience < 0.3 ? (0.3 - this.patience) * 1.4 : 0);
      if (this.patience < 0.3 && Math.random() < dt * 2) n.emote('steam');
      if (this.state === 'wantOrder' && !panic && !G.mods.dance && !G.mods.cower) n.gesture = (Math.sin(this.t * 1.3) > -0.3) ? 'wave' : null;
      else if (this.state === 'waitFood' && !panic && !G.mods.dance && !G.mods.cower && n.gesture !== 'talk') n.gesture = this.patience < 0.45 ? (Math.sin(this.t * 2) > 0.5 ? 'angry' : null) : (Math.sin(this.t * 0.4) > 0.85 ? 'phone' : null);
      if (this.gestureT > 0) { this.gestureT -= dt; if (this.gestureT <= 0 && n.gesture === 'talk') n.gesture = null; }
      this.sayCd -= dt;
      if (this.sayCd <= 0) { this.sayCd = rand(8, 15); if (this.patience < 0.5) this.say(pick(LINES.waiting), 'angry', 1.8); }
      if (this.patience <= 0) this.angryLeave();
    }
    if (this.state === 'eat') {
      this.eatT -= dt;
      const k = 1 - this.eatT / this.eatTotal;
      for (const d of this.delivered) { const s = Math.max(0.05, 1 - k * 0.95); if (d.def.container) { d.stack.scale.setScalar(s); } else d.vis.root.scale.setScalar(Math.max(0.3, s)); }
      if (Math.random() < dt * 6) G.fx.spawn('crumb', this.npc.headWorld(tv).setY(tv.y - 0.25), { spread: 0.06 });
      if (Math.random() < dt * 1.5) G.audio.play('squish', { pos: this.pos, pitch: rand(1.2, 1.6) });
      if (this.eatT <= 0) { n.gesture = null; this.pay(); }
    }
    if (this.state === 'leaving') { this.leaveT -= dt; if (this.leaveT <= 0) this.startLeave(false); }
    if (this.state === 'exit' && this.wasAngry && Math.random() < dt * 3) n.emote('angry');
    n.update(dt);
  }

  despawnNow() {
    G.hitboxSet.delete(this.npc.hitbox);
    G.ui.removeTicket(this);
    G.ui.removeTag(this);
    if (this.table && this.table.occupant === this) this.table.occupant = null;
    this.clearDishes();
    this.npc.dispose();
    this.dead = true;
  }
}

export class CustomerManager {
  constructor() { this.all = []; this.extras = []; }
  freeTables() { return G.world.tables.filter((t) => !t.locked && !t.occupant && !t.reserved); }
  spawn(opts = {}) {
    let table = opts.table;
    if (!table && !opts.noTable) {
      const free = this.freeTables();
      if (!free.length) return null;
      table = pick(free);
    }
    const c = new Customer({ ...opts, table });
    this.all.push(c);
    return c;
  }
  allNPCs() { const r = this.all.map((c) => c.npc); for (const e of this.extras) if (e.npc) r.push(e.npc); return r; }
  hitTest(p, r) {
    for (const c of this.all) {
      const n = c.npc; if (!n.root.visible || c.state === 'gone') continue;
      const np = n.root.position;
      const h = (n.H + n.legLen) * n.root.scale.y + (n.pose === 'sit' ? n.seatH : 0);
      if (Math.hypot(p.x - np.x, p.z - np.z) < n.R * n.root.scale.x + r && p.y > np.y && p.y < np.y + h + 0.2) return c;
    }
    for (const e of this.extras) { if (!e.npc || !e.onHit) continue; const np = e.npc.root.position; if (Math.hypot(p.x - np.x, p.z - np.z) < e.npc.R + r && p.y < np.y + e.npc.H + 0.5) return e; }
    return null;
  }
  update(dt) {
    for (const c of this.all) { c.update(dt); }
    for (const c of this.all) if (c.despawn && !c.dead) c.despawnNow();
    this.all = this.all.filter((c) => !c.dead);
    for (const e of this.extras) e.update && e.update(dt);
    this.extras = this.extras.filter((e) => !e.dead);
  }
  // a dish came to rest on a table: if the customer sitting there ordered it, serve it
  tableServe(it) {
    const p = it.group.position;
    if (p.y < 0.55 || p.y > 1.1) return false;
    for (const t of G.world.tables) {
      const c = t.occupant;
      if (!c || !c.autoServable() || Math.hypot(p.x - t.x, p.z - t.z) > 0.62) continue;
      if (c.matchDish(it).o) return c.serve(it, 'table');
    }
    return false;
  }
  waitingCount() { return this.all.filter((c) => c.state === 'wantOrder' || c.state === 'waitFood').length; }
  clearAll() { for (const c of [...this.all]) c.despawnNow(); this.all = []; for (const e of this.extras) e.dispose && e.dispose(); this.extras = []; }
  // customers who haven't left yet (used for closing time)
  activeCount() { return this.all.filter((c) => c.state !== 'exit').length; }
}
