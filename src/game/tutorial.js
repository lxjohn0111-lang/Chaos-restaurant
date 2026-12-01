// Interactive tutorial guided by the ghost of Uncle Sal.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { JellyNPC, presetLook } from '../models/npc.js';
import { mat } from '../gfx/materials.js';
import { cone, cyl, mesh } from '../gfx/geom.js';
import { damp, clamp } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const tutorial = {
  active: false, step: -1, outlineTarget: null, allowXP: false,
  start() {
    this.active = true;
    G.day.prepTutorial();
    // Uncle Sal
    this.sal = new JellyNPC(presetLook('sal'));
    this.sal.root.position.set(1.2, 0.2, 0.5);
    G.world.dyn.add(this.sal.root);
    this.salTarget = V(1.2, 0.2, 0.5);
    // arrow
    const a = new THREE.Group();
    const am = mat('#4cf0ff', { emissive: '#4cf0ff', ei: 2.5 });
    mesh(cone(0.09, 0.2, 16), am, 0, 0, 0, { parent: a, rx: Math.PI, cast: false });
    mesh(cyl(0.03, 0.03, 0.18, 10), am, 0, 0.18, 0, { parent: a, cast: false });
    a.visible = false;
    G.world.dyn.add(a);
    this.arrow = a;
    this.flipsAtStart = G.save.data.meta.flips || 0;
    // tutorial customers
    this.kevin = G.customers.spawn({ table: G.world.tables[0], instantSeat: true, name: 'Kevin', special: { npcName: 'Kevin', order: () => [{ kind: 'burger', fills: ['patty', 'cheese', 'lettuce_chopped'] }, { kind: 'soda', flavor: 'cola', fills: [] }], lines: { greet: ['Hi! I\'m Kevin! I\'m starving!'], order: ['Can I get...'], happy: ['BEST. BURGER. EVER.'] } } });
    this.kevin.tutorial = true;
    this.kevin.special.payMul = 1.5;
    this.go(0);
  },
  T(obj) {
    // resolve a target into {obj, pos}
    if (!obj) return null;
    if (obj.isVector3) return { obj: null, pos: obj };
    if (obj.npc) return { obj: obj.npc.root, pos: obj.npc.headWorld(V()).add(V(0, 0.45, 0)) };
    if (obj.hbs) return { obj: obj.outlineRoot || null, pos: obj.hbs[0].position.clone().add(V(0, 0.35, 0)) };
    if (obj.group) return { obj: obj.group, pos: obj.group.getWorldPosition(V()).add(V(0, 0.45, 0)) };
    if (obj.isObject3D) return { obj, pos: obj.getWorldPosition(V()).add(V(0, 0.5, 0)) };
    return null;
  },
  bin(kind) { return G.stations.list.find((s) => s.kind === kind); },
  plateWith(t) { return G.items.list.find((i) => i.type === 'plate' && i.state !== 'gone' && (t === 'base' ? i.base : i.fillings.some((f) => f.type === t))); },
  anyPlate() { return G.items.list.find((i) => i.type === 'plate' && i.state !== 'gone' && i.state !== 'served'); },
  steps() {
    const P = () => G.player;
    const K = this.kevin;
    const kB = () => !!(K.order && K.order[0].done);
    const kD = () => K.dead || ['eat', 'leaving', 'exit'].includes(K.state);
    const kC = () => !!(K.order && K.order[1] && K.order[1].done) || kD();
    const B = () => this.brenda;
    const bD = () => !!B() && (B().dead || ['eat', 'leaving', 'exit'].includes(B().state));
    const hasEgg = () => G.stations.stove.pans.some((p) => p.item) || G.items.list.some((i) => i.type === 'fried_egg' && i.state !== 'station' && i.state !== 'gone');
    return [
      { say: 'Ahh, the new owner! Welcome, welcome! I\'m Uncle Sal. Well... the GHOST of Uncle Sal. Long story. Involves a grease fire. Go on, look around! <b>(move the mouse)</b>', obj: '👀 Look around', check: () => P().lookAccum > 900 },
      { say: 'This place is YOURS now, kid. And look, your first customer is already here! That\'s <b>Kevin</b>. Walk over with <b>WASD</b> and <b>click him</b> to take his order.', obj: '📝 Take Kevin\'s order', target: () => K, check: () => K.state === 'waitFood' || kB() || kD() },
      { say: 'A <b>cheeseburger with lettuce</b> and a <b>Burp Cola</b>. Orders show up on your ticket rail (top of the screen). Into the kitchen! Grab a <b>PLATE</b> from the stack on the prep island.', obj: '🍽️ Grab a plate', target: () => this.bin('plate'), check: () => (P().held && P().held.type === 'plate') || (!!this.anyPlate() && this.anyPlate().state === 'slot') || kB() },
      { say: 'Put the plate down on the <b>front edge of the prep island</b>. That\'s your assembly station.', obj: '⬇️ Put the plate on the island', target: () => V(-1.2, 1.05, -4.1), check: () => G.items.list.some((i) => i.type === 'plate' && i.state === 'slot') || !!this.plateWith('base') || kB() },
      { say: 'Every burger needs a <b>BUN</b>. Grab one from the bun basket and click the plate to add it.', obj: '🍔 Add a bun to the plate', target: () => this.bin('bun'), check: () => !!this.plateWith('base') || kB() },
      { say: 'Now the MEAT. Grab a raw <b>PATTY</b> from the Cold Well (back left, under the glass).', obj: '🥩 Grab a raw patty', target: () => this.bin('patty'), check: () => (P().held && P().held.type === 'patty') || G.stations.grill.slots.some((s) => s.item) || !!this.plateWith('patty') || kB() },
      { say: 'Slap it on the <b>GRILL</b>! Hear that sizzle? Music to my ectoplasm.', obj: '🔥 Put the patty on the grill', target: () => G.stations.grill, check: () => G.stations.grill.slots.some((s) => s.item) || !!this.plateWith('patty') || kB() },
      { say: 'Watch the gauge above it. When it yells <b>FLIP</b>, click the patty to flip it! Both sides need cooking.', obj: '🔄 Flip the patty', target: () => G.stations.grill, check: () => (G.save.data.meta.flips || 0) > this.flipsAtStart || !!this.plateWith('patty') || kB() },
      { say: 'When the gauge hits the <b>green PERFECT zone</b>, grab it and put it on your burger. (Pro tip: click the grill while holding the plate to scoop it straight on!)', obj: '✨ Put the cooked patty on the plate', target: () => this.anyPlate() || G.stations.grill, check: () => !!this.plateWith('patty') || kB() },
      { say: '<b>CHEESE!</b> Grab a slice from the Cold Well and drop it on the burger. Watch it melt on the hot patty. Beautiful.', obj: '🧀 Add cheese', target: () => this.bin('cheese'), check: () => !!this.plateWith('cheese') || kB() },
      { say: 'Lettuce has to be chopped. Grab a <b>lettuce head</b>, put it on a <b>cutting board</b>, then click it (or hold) to CHOP CHOP CHOP!', obj: '🥬 Chop lettuce & add it', target: () => (P().held && P().held.type === 'lettuce' ? G.stations.boards[0] : G.stations.boards.some((b) => b.item && b.item.type === 'lettuce_chopped') ? G.stations.boards.find((b) => b.item) : G.stations.boards.some((b) => b.item) ? G.stations.boards.find((b) => b.item) : this.bin('lettuce')), check: () => !!this.plateWith('lettuce_chopped') || kB() },
      { say: 'Gorgeous! Pick up the plate and <b>serve it to Kevin</b> (click him while holding it).', obj: '🍔 Serve the burger to Kevin', target: () => (P().held && P().held.type === 'plate' ? K : this.plateWith('lettuce_chopped')), check: () => kB() },
      { say: 'Now his <b>Burp Cola</b>. Grab a <b>CUP</b> from the stack next to the soda machine.', obj: '🥤 Grab a cup', target: () => this.bin('cup'), check: () => (P().held && P().held.type === 'cup') || G.stations.soda.noz.some((n) => n.cup) || kC() },
      { say: 'Put the cup under <b>BURP COLA</b> (the brown one), then <b>HOLD click</b> to pour. Stop in the green zone! Then click to grab it.', obj: '🥤 Pour a Burp Cola', target: () => G.stations.soda, check: () => (P().held && P().held.type === 'cup' && P().held.fill >= 0.55) || kC() },
      { say: 'Serve the cola to Kevin!', obj: '🥤 Serve the cola', target: () => K, check: () => kD() },
      { say: 'Ka-ching! Customers pay when they finish. <b>Fast + perfect = big tips and COMBOS.</b> Uh oh, here comes Brenda. She looks like an egg person. Take her order!', obj: '📝 Take Brenda\'s order', enter: () => { this.brenda = G.customers.spawn({ table: G.world.tables[1], instantSeat: true, name: 'Brenda', special: { npcName: 'Brenda', order: () => [{ kind: 'breakfast', fills: ['fried_egg'] }], lines: { greet: ['Morning, sugar!'], happy: ['Sunny side UP, baby!'] } } }); this.brenda.tutorial = true; }, target: () => this.brenda, check: () => !!B() && (B().state === 'waitFood' || bD()) },
      { say: 'Grab an <b>EGG</b> from the carton next to the stove.', obj: '🥚 Grab an egg', target: () => this.bin('egg'), check: () => (P().held && P().held.type === 'egg') || hasEgg() || bD() },
      { say: 'Click a <b>frying pan</b> on the stove to crack it in! *crack*', obj: '🍳 Crack the egg into a pan', target: () => G.stations.stove, check: () => hasEgg() || bD() },
      { say: 'When it\'s cooked, <b>put it on a plate</b> (grab a fresh plate, or scoop with one in hand) and <b>serve Brenda</b>.', obj: '🍳 Serve Brenda her egg', target: () => (P().held && P().held.type === 'plate' && P().held.fillings.length ? this.brenda : G.stations.stove), check: () => bD() },
      { say: 'Uh oh... <b>FIRE!</b> Happens all the time here. Grab the <b>fire extinguisher</b> from the left kitchen wall and <b>HOLD click</b> to spray!', obj: '🧯 Put out the fire', enter: () => { this.fire = G.hazards.spawnFire(G.world.spots.fire.trash2.clone(), 0.6); }, target: () => (P().held && P().held.type === 'extinguisher' ? this.fire.pos.clone().setY(1.2) : G.stations.tools.find((t) => t.type === 'extinguisher')), check: () => this.fire && this.fire.dead },
      { say: 'Hero! Other chaos: <b>messes</b> (grab the mop), <b>critters</b> (click them or throw stuff at them!), <b>broken machines</b> (click to bang on them). Press <b>TAB</b> any time for recipes.', obj: '', wait: 7 },
      { say: 'Oh, and... that\'s <b>Zorp</b>. He\'s an alien. He comes in every day. Just roll with it.', obj: '', wait: 7, enter: () => this.zorpCameo() },
      { say: 'That\'s the job, kid. Pay the rent, keep the stars up, and <b>survive as many days as you can</b>. Weird stuff happens here. Every. Single. Day. Now let\'s make this place YOURS...', obj: '', wait: 6 }
    ];
  },
  go(i) {
    this.step = i;
    const s = this.steps()[i];
    if (!s) return this.finish();
    this.cur = s;
    this.stepT = 0;
    s.enter && s.enter();
    G.ui.dialog({ speaker: 'Uncle Sal 👻', portrait: '<div class="salp">👻</div>', text: s.say, tutorial: true, objective: s.obj ? `<span class="oarrow">➜</span> ${s.obj}` : '' });
    G.audio.play('ghost');
    this.sal.talk(2.5);
  },
  zorpCameo() {
    const n = new JellyNPC(presetLook('alien'));
    n.root.position.set(0, 0, 8.4);
    G.world.dyn.add(n.root);
    G.world.doorSwing();
    G.audio.play('theremin');
    this.zorp = { n, t: 0 };
  },
  update(dt) {
    if (!this.active) return;
    this.stepT += dt;
    const s = this.cur;
    // Sal floats near the target, between it and the player
    const tg = s && s.target ? this.T(s.target()) : null;
    this.outlineTarget = tg ? tg.obj : null;
    if (tg) {
      this.arrow.visible = true;
      this.arrow.position.copy(tg.pos).add(V(0, 0.15 + Math.abs(Math.sin(G.time * 4)) * 0.12, 0));
      this.arrow.rotation.y += dt * 3;
      // hover beside the target, off to the player's right so he never blocks the view
      const pp = G.player.pos;
      const to = V(tg.pos.x - pp.x, 0, tg.pos.z - pp.z); const d = Math.max(0.5, to.length()); to.normalize();
      const right = V(-to.z, 0, to.x);
      const side = tg.pos.clone().addScaledVector(to, -Math.min(0.8, d * 0.4)).addScaledVector(right, 1.15);
      this.salTarget.set(side.x, 0.55, side.z);
    } else {
      this.arrow.visible = false;
      const pp = G.player.pos, fwd = V(-Math.sin(G.player.yaw), 0, -Math.cos(G.player.yaw));
      const rt = V(-fwd.z, 0, fwd.x);
      this.salTarget.set(pp.x + fwd.x * 2.2 + rt.x * 1.1, 0.45, pp.z + fwd.z * 2.2 + rt.z * 1.1);
    }
    const sp = this.sal.root.position;
    sp.x = damp(sp.x, this.salTarget.x, 1.8, dt); sp.z = damp(sp.z, this.salTarget.z, 1.8, dt); sp.y = damp(sp.y, this.salTarget.y, 2, dt);
    this.sal.root.rotation.y = Math.atan2(G.player.pos.x - sp.x, G.player.pos.z - sp.z);
    this.sal.lookTarget = G.player.pos.clone().setY(1.6);
    this.sal.gesture = tg ? 'point' : 'wave';
    this.sal.update(dt);
    if (Math.random() < dt * 3) G.fx.spawn('sparkle', this.sal.headWorld(V()), { color: [0.6, 0.9, 1], size: 0.6 });
    // zorp cameo
    if (this.zorp) {
      const z = this.zorp; z.t += dt;
      const r = z.n.root;
      if (z.t < 3) { r.position.z -= dt * 1.1; z.n.walking = true; z.n.speed = 1; r.rotation.y = Math.PI; }
      else if (z.t < 6) { z.n.walking = false; z.n.gesture = 'wave'; if (!z.said) { z.said = 1; G.audio.babble({ pitch: 2.2, n: 6, pos: r.position }); } }
      else { r.position.z += dt * 1.3; r.rotation.y = 0; z.n.walking = true; z.n.gesture = null; }
      z.n.lookTarget = G.player.pos.clone().setY(1.6);
      z.n.update(dt);
      if (z.t > 9.5) { z.n.dispose(); this.zorp = null; }
    }
    // step completion
    if (s) {
      const done = s.wait ? this.stepT > s.wait : s.check();
      if (done && this.stepT > 0.6) {
        G.audio.play('stinger_good');
        // skip straight past steps the player already did out of order (but never past a scripted step)
        const all = this.steps();
        let j = this.step + 1;
        while (j < all.length && all[j].check && !all[j].wait && !all[j].enter && all[j].check()) j++;
        this.go(j);
      }
    }
  },
  onInteract() {},
  onEvent(name, d) {
    // served the cola before the burger: tell the player it counted
    if (name === 'served' && d && d.c === this.kevin && d.item && d.item.kind === 'soda' && !this.kevin.order[0].done) {
      G.ui.toast('👻 <b>Cola first? Bold.</b> It counts! Now the burger.', 'good', 3);
    }
  },
  skip() {
    this.finish(true);
  },
  finish(skipped = false) {
    if (!this.active) return;
    this.active = false;
    this.outlineTarget = null;
    G.ui.closeDialog();
    this.arrow.parent && this.arrow.parent.remove(this.arrow);
    // Sal floats away through the ceiling
    const sal = this.sal;
    const up = () => { sal.root.position.y += 0.05; sal.update(1 / 60); if (sal.root.position.y < 5) requestAnimationFrame(up); else sal.dispose(); };
    up();
    if (this.zorp) { this.zorp.n.dispose(); this.zorp = null; }
    G.save.data.tutorialDone = true;
    G.prog.unlockAch('first_serve');
    G.prog.addXP(skipped ? 30 : 60);
    G.save.write();
    G.customers.clearAll();
    G.hazards.clearAll();
    G.afterTutorial();
  }
};
