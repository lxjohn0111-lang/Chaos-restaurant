// 130+ chaos events. Templates + scripted set pieces.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { M, mat } from '../gfx/materials.js';
import { mesh, sphere, cachedGeo } from '../gfx/geom.js';
import { rand, pick, chance, clamp, tween, ease, shuffle, randInt } from '../core/util.js';
import { MESS_TYPES } from './hazards.js';
import { orders } from './orders.js';
import { presetLook, JellyNPC, randomLook } from '../models/npc.js';
import * as D from '../models/decor.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tv = V();

// ---------------- helpers ----------------
function blocked(p, pad = 0.35) {
  for (const c of G.colliders) {
    if (c.disabled) continue;
    if (c.type === 'box' && p.x > c.minX - pad && p.x < c.maxX + pad && p.z > c.minZ - pad && p.z < c.maxZ + pad) return true;
    if (c.type === 'circle' && Math.hypot(p.x - c.x, p.z - c.z) < c.r + pad) return true;
  }
  return false;
}
export function randDining() { for (let i = 0; i < 30; i++) { const p = V(rand(-8, 8), 0, rand(-0.6, 6.2)); if (!blocked(p)) return p; } return V(0, 0, 2.5); }
export function randKitchen() { for (let i = 0; i < 30; i++) { const p = V(rand(-7.5, 7.5), 0, chance(0.5) ? rand(-6.0, -5.0) : rand(-3.6, -2.2)); if (!blocked(p, 0.2)) return p; } return V(0, 0, -3); }
const randFloor = () => (chance(0.6) ? randDining() : randKitchen());
const seated = () => G.customers.all.filter((c) => ['wantOrder', 'waitFood', 'eat'].includes(c.state) && !c.special);
const waiting = () => G.customers.all.filter((c) => ['wantOrder', 'waitFood'].includes(c.state));
const cancel = (ev) => { ev.ended = true; G.events.active = G.events.active.filter((e) => e !== ev); };
const fmtObj = (txt, a, b) => `${txt} (${a}/${b})`;

function entity(o) {
  const e = { dead: false, t: 0, group: o.group || new THREE.Group(), data: {}, ...o };
  if (o.pos) e.group.position.copy(o.pos);
  G.world.dyn.add(e.group);
  if (o.hb) {
    const hb = new THREE.Mesh(new THREE.BoxGeometry(...o.hb), M.invisible);
    hb.position.y = o.hbY ?? o.hb[1] / 2; hb.userData.ia = e; e.group.add(hb); G.hitboxSet.add(hb); e.hbMesh = hb; e.outlineRoot = o.outline === false ? null : e.group;
  }
  e.update = (dt) => { e.t += dt; o.tick && o.tick(e, dt); };
  e.dispose = () => { if (e.dead) return; e.dead = true; if (e.hbMesh) G.hitboxSet.delete(e.hbMesh); e.group.parent && e.group.parent.remove(e.group); o.onDispose && o.onDispose(e); };
  e.prompt = (ctx) => (o.prompt ? o.prompt(e, ctx) : null);
  e.interact = (ctx) => (o.click ? o.click(e, ctx) : false);
  G.hazards.addEntity(e);
  return e;
}

function extraNPC(look, pos, o = {}) {
  const npc = new JellyNPC(look);
  npc.root.position.copy(pos);
  G.world.dyn.add(npc.root);
  const e = { npc, path: [], speed: o.speed || 1.4, dead: false, t: 0, ...o };
  e.update = (dt) => {
    e.t += dt;
    if (e.path.length && !npc.rag) {
      const tgt = e.path[0]; const dx = tgt.x - npc.root.position.x, dz = tgt.z - npc.root.position.z, d = Math.hypot(dx, dz);
      if (d < 0.1) { e.path.shift(); if (!e.path.length && e.onArrive) e.onArrive(e); }
      else { const s = Math.min(d, e.speed * G.mods.npcSpeed * dt); npc.root.position.x += dx / d * s; npc.root.position.z += dz / d * s; npc.root.rotation.y = Math.atan2(dx, dz); npc.walking = true; npc.speed = 1; }
    } else npc.walking = false;
    o.tick && o.tick(e, dt);
    npc.update(dt);
  };
  e.dispose = () => { if (e.dead) return; e.dead = true; npc.dispose(); };
  e.poof = () => { G.fx.burst('poof', npc.root.position.clone().setY(0.6), 8, { size: 1 }); e.dispose(); };
  if (o.hittable) e.onHit = (item, vel) => { npc.ragdoll(vel.clone().multiplyScalar(0.3).add(V(0, 2, 0))); G.audio.play('bonk', { pos: npc.root.position }); o.onHitCb && o.onHitCb(e); };
  G.customers.extras.push(e);
  return e;
}

// ---------------- templates ----------------
function fireEv(id, name, icon, desc, where, o = {}) {
  return {
    id, name, icon, desc, cat: 'fire', rarity: o.rarity || 'common', minDay: o.minDay || 1, weight: o.weight ?? 1, hard: o.hard, news: o.news, needsCustomer: o.needsCustomer,
    objective: (ev) => fmtObj(`🧯 Put out the fire${ev.data.fires.length > 1 ? 's' : ''}!`, ev.data.fires.filter((f) => f.dead).length, ev.data.fires.length),
    xp: o.xp ?? 15, reward: o.reward ?? 10, successText: o.success || 'Fire extinguished! The fire department is very proud.',
    start(ev) {
      const spots = where(ev);
      if (!spots || !spots.length) return cancel(ev);
      ev.data.fires = spots.map((s) => G.hazards.spawnFire(s.pos, s.I ?? 0.6, s.station || null, s.follow || null));
      G.fx.addShake(0.3);
      o.onStart && o.onStart(ev);
    },
    update(ev, dt) { o.onUpdate && o.onUpdate(ev, dt); if (ev.data.fires.every((f) => f.dead)) ev.resolve(true); },
    end(ev, ok) { o.onEnd && o.onEnd(ev, ok); }
  };
}

function messEv(id, name, icon, desc, type, count, area, o = {}) {
  return {
    id, name, icon, desc, cat: 'mess', rarity: o.rarity || 'common', minDay: o.minDay || 1, weight: o.weight ?? 1, news: o.news,
    objective: (ev) => fmtObj(`🧹 Mop up the ${MESS_TYPES[type].name}!`, ev.data.list.filter((m) => m.dead).length, ev.data.list.length),
    xp: o.xp ?? 12, reward: o.reward ?? 5, successText: o.success || 'Squeaky clean! Customers are slightly less disgusted.',
    start(ev) {
      ev.data.list = [];
      const base = area === 'kitchen' ? randKitchen() : area === 'door' ? V(rand(-1, 1), 0, 5.6) : randDining();
      for (let i = 0; i < count; i++) {
        const p = i === 0 ? base : (area === 'trail' ? V(rand(-1, 1), 0, 6 - i * 1.4) : (chance(0.5) ? base.clone().add(V(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))) : randFloor()));
        p.x = clamp(p.x, -8.3, 8.3); p.z = clamp(p.z, -6.3, 6.4);
        ev.data.list.push(G.hazards.spawnMess(type, p, { color: o.color }));
        G.fx.burst(o.particle || 'splash', p.clone().setY(0.4), 14, { color: o.pcolor || new THREE.Color(MESS_TYPES[type].color).toArray(), spread: 0.2 });
      }
      G.audio.play('splat'); G.fx.addShake(0.15);
      o.onStart && o.onStart(ev);
    },
    update(ev) { if (ev.data.list.every((m) => m.dead)) ev.resolve(true); }
  };
}

function critterEv(id, name, icon, desc, kind, count, o = {}) {
  return {
    id, name, icon, desc, cat: 'critter', rarity: o.rarity || 'common', minDay: o.minDay || 1, weight: o.weight ?? 1, news: o.news, hard: o.hard,
    objective: (ev) => fmtObj(`🫳 Catch the ${o.plural || name}!`, ev.data.list.filter((c) => c.state === 'caught' && !c.escaped).length, ev.data.list.length),
    xp: o.xp ?? 15, reward: o.reward ?? 8, successText: o.success || 'All critters evicted! Nature is healing (elsewhere).', failText: 'Some critters escaped with your snacks...', failRep: 3,
    start(ev) {
      ev.data.list = [];
      let leader = null;
      for (let i = 0; i < count; i++) {
        let p;
        const from = o.from || pick(['door', 'back', 'random']);
        if (from === 'door') p = V(rand(-0.5, 0.5), 0, 6.3);
        else if (from === 'back') p = V(8.2, 0, -4 + rand(-0.4, 0.4));
        else p = randFloor();
        if (o.line && i > 0) p = ev.data.list[0].root.position.clone().add(V(0, 0, 0.4 * i));
        const c = G.hazards.spawnCritter(i > 0 && o.babies ? o.babies : kind, p, { life: o.life || 70, leader: o.line && i > 0 ? (leader || ev.data.list[i - 1]) : null, speedMul: o.speedMul || 1 });
        if (o.drop) { c.root.position.y = 3.4; c.jumpY = 0.01; c.vel.y = -1; }
        if (o.line) leader = c;
        ev.data.list.push(c);
      }
      o.onStart && o.onStart(ev);
    },
    update(ev) { if (ev.data.list.every((c) => c.state === 'caught')) ev.resolve(ev.data.list.every((c) => !c.escaped)); },
    mods: o.mods
  };
}

function visitorEv(id, name, icon, desc, special, o = {}) {
  return {
    id, name, icon, desc, cat: 'visitor', rarity: o.rarity || 'uncommon', minDay: o.minDay || 1, weight: o.weight ?? 1, news: o.news, good: o.good,
    needsTable: !special.noTable && !o.multi, hard: o.hard,
    objective: o.objective || null, xp: o.xp ?? 20, reward: o.reward ?? 0, successText: o.success, failText: o.fail, failRep: o.failRep,
    start(ev) {
      if (o.multi) { o.multi(ev); if (!ev.data.cs || !ev.data.cs.length) return cancel(ev); }
      else {
        const sp = { ...special, ev };
        const c = G.customers.spawn({ special: sp, noTable: !!special.noTable, instantSeat: special.instantSeat, name: special.npcName });
        if (!c) return cancel(ev);
        ev.data.c = c; ev.data.cs = [c];
      }
      o.onStart && o.onStart(ev);
    },
    update(ev, dt) {
      o.onUpdate && o.onUpdate(ev, dt);
      if (ev.data.cs.every((c) => c.dead || c.state === 'exit')) ev.resolve(ev.data.cs.every((c) => !c.wasAngry) && !ev.data.failed);
    },
    end(ev, ok) { o.onEnd && o.onEnd(ev, ok); },
    mods: o.mods
  };
}

function modEv(id, name, icon, desc, duration, modsFn, o = {}) {
  return { id, name, icon, desc, cat: 'modifier', rarity: o.rarity || 'uncommon', minDay: o.minDay || 1, weight: o.weight ?? 1, duration, good: o.good, news: o.news, group: o.group, hard: o.hard,
    mods: modsFn, start: o.start, update: o.update, end: o.end };
}

function phoneEv(id, name, desc, call, o = {}) {
  return { id, name, icon: '📞', desc, cat: 'phone', rarity: o.rarity || 'common', minDay: o.minDay || 1, weight: o.weight ?? 0.9, good: o.good,
    start(ev) { G.events.ring(ev); G.ui.toast('📞 The phone is ringing! (left kitchen wall)', 'warn'); }, call };
}

function breakEv(id, name, icon, desc, getStation, hits, o = {}) {
  return {
    id, name, icon, desc, cat: 'malfunction', rarity: o.rarity || 'common', minDay: o.minDay || 1, weight: o.weight ?? 1, news: o.news, hard: o.hard,
    objective: (ev) => `🔧 Fix the ${ev.data.s ? ev.data.s.name : 'thing'}! ${o.countdown ? `⏳${Math.max(0, Math.ceil(o.countdown - ev.t))}s` : ''}`,
    xp: o.xp ?? 15, reward: o.reward ?? 5, successText: o.success || 'Fixed it! You\'re basically an engineer now.', failText: o.failText, failRep: o.failRep,
    start(ev) {
      const s = getStation();
      if (!s || s.broken) return cancel(ev);
      ev.data.s = s;
      s.broken = { need: hits, hits: 0, onFix: () => ev.resolve(true), dialog: o.dialog ? () => o.dialog(ev) : null };
      o.start && o.start(ev);
    },
    update(ev, dt) { o.update && o.update(ev, dt); if (o.countdown && ev.t > o.countdown && !ev.ended) { o.boom && o.boom(ev); ev.resolve(false); } },
    end(ev, ok) { if (ev.data.s) ev.data.s.broken = null; o.end && o.end(ev, ok); },
    mods: o.mods
  };
}

// --------- visitor special definitions ----------
const L = (o) => o;

// ================= EVENT LIST =================
export const EVENT_DEFS = [
  // ---------- FIRES (12) ----------
  fireEv('grill_fire', 'Grease Fire!', '🔥', 'The grill has achieved sentience and chosen violence.', () => [{ pos: G.world.spots.fire.grill.clone(), I: 0.7, station: G.stations.grill }], { news: 'Grill bursts into flames; patties described as "extra crispy"' }),
  fireEv('fryer_fire', 'Fryer Inferno', '🍟', 'Hot oil + bad vibes = a tiny volcano.', () => [{ pos: G.world.spots.fire.fryer.clone(), I: 0.8, station: G.stations.fryer }], { minDay: 2 }),
  fireEv('trash_fire', 'Trash Can Fire', '🗑️', 'Somebody threw away a "warm" napkin. It was a lie.', () => [{ pos: (chance(0.5) ? G.world.spots.fire.trash : G.world.spots.fire.trash2).clone(), I: 0.6 }]),
  fireEv('stove_flare', 'Stove Flare-Up', '🍳', 'The egg pan decided it wanted to be a campfire.', () => [{ pos: G.world.spots.fire.stove.clone(), I: 0.6, station: G.stations.stove }]),
  fireEv('hair_fire', 'Customer\'s Hair Is On Fire', '👩‍🦰', 'They leaned too close to the candle. There is no candle.', () => {
    const c = pick(seated()); if (!c) return null;
    c.npc.gesture = 'panic'; c.say('MY HAIR!!! IS IT BAD?!', 'surprised', 3);
    return [{ pos: c.npc.headWorld(V()), I: 0.4, follow: (p) => { if (c.dead) return; c.npc.headWorld(p); p.y += 0.05; } }];
  }, { needsCustomer: true, success: 'Customer extinguished. They tipped you in gratitude (and foam).', reward: 15, news: 'Hairstyle "Inferno" trending at local diner' }),
  fireEv('menu_fire', 'The Menu Is On Fire', '📜', 'Prices are now "hot". Literally.', () => [{ pos: G.world.spots.fire.menu.clone(), I: 0.6 }], { minDay: 2 }),
  fireEv('birthday_inferno', 'Birthday Candle Situation', '🎂', 'Someone ordered 99 candles. On ONE cupcake.', () => { const c = pick(seated()); if (!c) return null; return [{ pos: c.table.servePos.clone().setY(0.85), I: 0.5 }]; }, { needsCustomer: true, minDay: 2 }),
  fireEv('jukebox_fire', 'Hot Track', '🎵', 'The jukebox played a song so fire it caught fire.', () => [{ pos: G.world.spots.fire.jukebox.clone(), I: 0.55 }], { minDay: 2, rarity: 'uncommon' }),
  fireEv('ice_fire', 'The Ice Machine Is On Fire', '🧊', 'Scientists say this is impossible. The ice machine disagrees.', () => [{ pos: G.world.spots.fire.soda.clone(), I: 0.6, station: G.stations.soda }], { rarity: 'rare', minDay: 3, news: 'Ice catches fire; physics department baffled' }),
  fireEv('dragon_burp', 'Dragon Burp', '🐉', 'A tiny dragon wandered in, burped, and wandered out. Three fires remain.', () => [0, 1, 2].map(() => ({ pos: randFloor().setY(0.05), I: 0.4 })), { rarity: 'rare', minDay: 4, hard: true }),
  fireEv('flambe', 'Flambé Gone Wrong', '🥘', 'Fancy cooking technique. Not on the menu. Not intentional.', () => [{ pos: G.world.spots.fire.island.clone(), I: 0.6 }], { minDay: 3 }),
  fireEv('electrical_fire', 'Electrical Fire', '⚡', 'The outlet is sparking like it\'s auditioning for a fireworks show.', () => [{ pos: G.world.spots.fire.outlet.clone(), I: 0.5 }], { minDay: 3, onStart: () => { G.audio.play('zap'); G.fx.burst('spark', G.world.spots.fire.outlet, 30, { spread: 0.2 }); } }),
  fireEv('coffee_flames', 'Coffee Too Hot', '☕', 'The barista mode was set to "volcanic".', () => [{ pos: G.world.spots.fire.coffee.clone(), I: 0.6, station: G.stations.coffee }], { minDay: 4 }),

  // ---------- MESSES (15) ----------
  messEv('soda_flood', 'Soda Tsunami', '🥤', 'A customer shook a soda. And then another. And then all of them.', 'soda', 3, 'dining', { news: 'Sticky situation at local diner' }),
  messEv('ketchup_kaboom', 'Ketchup Kaboom', '🍅', 'The ketchup bottle was under too much pressure. Emotionally.', 'ketchup', 3, 'dining'),
  messEv('glitter_bomb', 'Glitter Bomb', '✨', 'Glitter is forever. You will find it in 2045.', 'glitter', 2, 'dining', { particle: 'glitter', rarity: 'uncommon' }),
  messEv('alien_slime', 'Alien Slime Trail', '🟢', 'It glows. It hums. It\'s definitely not from Earth.', 'slime', 3, 'trail', { rarity: 'uncommon', minDay: 2 }),
  messEv('banana_peels', 'Banana Peel Delivery', '🍌', 'A crate of bananas exploded. The peels are VERY slippery.', 'banana', 4, 'dining', { news: 'Banana-related injuries up 400%' }),
  messEv('pillow_fight', 'Pillow Fight Aftermath', '🪶', 'Two customers settled their differences with pillows. Where did they get pillows?', 'feathers', 2, 'dining', { particle: 'feather', pcolor: [1, 1, 1], minDay: 2 }),
  messEv('soap_overflow', 'Dish Soap Overflow', '🫧', 'Someone used the whole bottle. The kitchen is now a bubble bath.', 'foam', 3, 'kitchen', { particle: 'bubble', pcolor: [0.9, 0.95, 1] }),
  messEv('mud_tracks', 'Muddy Footprints', '👣', 'Someone walked in from a swamp. A big swamp.', 'mud', 4, 'trail'),
  messEv('popcorn', 'Popcorn Avalanche', '🍿', 'We don\'t even SELL popcorn.', 'popcorn', 2, 'dining', { particle: 'crumb', pcolor: [1, 0.95, 0.7], rarity: 'uncommon' }),
  messEv('jelly_beans', 'Jelly Bean Bag Burst', '🍬', 'A customer\'s 50lb bag of jelly beans gave up.', 'jelly', 2, 'dining', { particle: 'confetti', minDay: 2 }),
  messEv('spaghetti', 'The Spaghetti Incident', '🍝', 'Nobody knows where it came from. We don\'t serve spaghetti.', 'spaghetti', 2, 'dining', { rarity: 'rare', minDay: 3, news: '"We don\'t even serve spaghetti," says chef' }),
  messEv('confetti_cannon', 'Accidental Confetti Cannon', '🎉', 'Party supplies + clumsy elbow = celebration nobody asked for.', 'confetti', 2, 'dining', { particle: 'confetti', rarity: 'uncommon' }),
  messEv('oil_slick', 'Oil Slick', '🛢️', 'The fryer leaked. The floor is now an ice rink.', 'oil', 2, 'kitchen', { pcolor: [0.1, 0.07, 0.03], minDay: 3 }),
  messEv('milk_mishap', 'Milk Mishap', '🥛', 'Crying over spilled milk is allowed here.', 'milk', 2, 'kitchen'),
  messEv('yolk_storm', 'Egg Yolk Storm', '🥚', 'A carton of eggs went airborne. Gravity won.', 'yolk', 3, 'kitchen', { minDay: 2 }),

  // ---------- CRITTERS (16) ----------
  critterEv('rat', 'Rat Race', '🐀', 'A rat came in for a job interview. Please escort it out.', 'rat', 1, { news: 'Rat applies for line cook position' }),
  critterEv('raccoon', 'Trash Panda Heist', '🦝', 'A raccoon is stealing food. It has a tiny mask, so it\'s legally a burglar.', 'raccoon', 1, { from: 'back' }),
  critterEv('pigeons', 'Pigeon Squad', '🐦', 'Three pigeons walked in like they own the place. They might.', 'pigeon', 3, { plural: 'Pigeons', from: 'door' }),
  critterEv('chicken', 'Chicken Run', '🐔', 'Which came first: the chicken or the health code violation?', 'chicken', 1),
  critterEv('goat', 'GOAT Visit', '🐐', 'A goat is eating everything. Including, possibly, your sense of order.', 'goat', 1, { minDay: 2, from: 'door', news: 'Goat banned from diner for the 7th time' }),
  critterEv('penguin', 'Lost Penguin', '🐧', 'A penguin waddled in from... somewhere cold. Very confused. Very cute.', 'penguin', 1, { rarity: 'uncommon', from: 'door' }),
  critterEv('crab_rave', 'Crab Rave', '🦀', 'Five crabs. One beat. Absolute chaos.', 'crab', 5, { plural: 'Crabs', rarity: 'uncommon', minDay: 3, from: 'door', hard: true, mods: (m) => { m.music = 'rave'; } }),
  critterEv('frog_rain', 'Frog Rain', '🐸', 'It\'s raining frogs. Indoors. Don\'t ask.', 'frog', 4, { plural: 'Frogs', drop: true, rarity: 'uncommon', minDay: 3, onStart: () => G.audio.play('boing') }),
  critterEv('duck_parade', 'Duck Parade', '🦆', 'A mother duck and her ducklings are touring the restaurant.', 'duck', 4, { plural: 'Ducks', babies: 'duckling', line: true, from: 'door', rarity: 'uncommon' }),
  critterEv('stray_cat', 'Stray Cat', '🐈', 'A cat is knocking things off the counters. As cats do.', 'cat', 1, { from: 'back' }),
  critterEv('cockroach', 'GIANT Cockroach', '🪳', 'It\'s the size of a small dog. The health inspector must never know.', 'roach', 1, { minDay: 3, news: 'Witnesses report cockroach "the size of a corgi"' }),
  critterEv('snail', 'Speed Demon Snail', '🐌', 'It\'s slow. It leaves slime. It will not be stopped (it will, you just click it).', 'snail', 1, { rarity: 'uncommon' }),
  critterEv('squirrel', 'Squirrel Burglar', '🐿️', 'It wants your buns. All of them.', 'squirrel', 2, { plural: 'Squirrels', from: 'door', minDay: 2 }),
  critterEv('lobster', 'Lobster Escape', '🦞', 'We don\'t serve lobster. So where did it escape FROM?', 'lobster', 1, { rarity: 'rare', minDay: 2 }),
  critterEv('piglets', 'Piglet Stampede', '🐷', 'Three tiny piglets. Zero manners.', 'pig', 3, { plural: 'Piglets', from: 'door', minDay: 4 }),
  critterEv('tiny_trex', 'Tiny T-Rex', '🦖', 'A pocket-sized T-Rex. Its arms are too short to steal food. It tries anyway.', 'dino', 1, { rarity: 'rare', minDay: 4, news: 'Dinosaurs not extinct, just small and hungry' }),
  critterEv('pocket_dragon', 'Pocket Dragon', '🐉', 'Adorable. Flies. Sets things on fire. Catch it fast!', 'dragon', 1, { rarity: 'rare', minDay: 5, hard: true }),

  // ---------- SPECIAL VISITORS (32) ----------
  visitorEv('alien', 'An Alien Walks In', '👽', 'Zorp from Kepler-22b. Pays 4x in "space bucks" (they work).', {
    look: 'alien', npcName: 'Zorp', payMul: 4, tipMul: 1.5,
    lines: { greet: ['GREETINGS EARTHLING. I REQUIRE NUTRIENTS.', 'Take me to your... cook.'], order: ['ZORP DESIRES:'], happy: ['THIS IS ACCEPTABLE. 5 STARS. 5 SUNS.', 'Zorp will tell the hive mind!'], angry: ['ZORP WILL REMEMBER THIS.'] },
    onSpawn: (c) => { G.audio.play('theremin', { pos: c.pos }); },
    onUpdate: (c, dt) => { if (Math.random() < dt * 0.3) G.audio.play('theremin', { pos: c.pos }); if (Math.random() < dt * 3) G.fx.spawn('glow', c.npc.headWorld(tv), { color: [0.5, 1, 0.3], size: 0.5 }); },
    onPaid: () => { G.prog.unlockAch('alien_friend'); }
  }, { objective: '👽 Serve Zorp the alien!', news: 'ALIEN SPOTTED EATING A CHEESEBURGER', reward: 0, success: 'Zorp is pleased. Earth is safe. For now.' }),
  visitorEv('ghost', 'Ghost Customer', '👻', 'A ghost wants to eat. Ghosts can\'t eat. Serve it an EMPTY plate.', {
    look: 'ghost', npcName: 'Boo-rian', payMul: 2.5, patienceMul: 0.6,
    order: () => [{ kind: 'empty', fills: [] }],
    lines: { greet: ['Ooooooo...', 'Table for... one... soul...'], order: ['I\'ll have... nothing. I\'m dead. On a PLATE, please.'], happy: ['Delicious... nothingness...', 'Ooooo-kay!'] },
    onUpdate: (c, dt) => { if (Math.random() < dt * 0.15) G.audio.play('ghost', { pos: c.pos }); }
  }, { objective: '👻 Serve the ghost an EMPTY plate', rarity: 'uncommon', minDay: 2, success: 'The ghost is at peace. With your food.' }),
  visitorEv('inspector', 'Health Inspector', '📋', 'Keep the place CLEAN while they inspect. No fires, messes, critters or floor food!', {
    look: 'inspector', npcName: 'Inspector Grimsby', noTable: true, speed: 0.9,
    onSpawn: (c) => {
      c.state = 'inspect';
      c.path = [V(-1.2, 0, 8.5), V(0, 0, 8.4), V(0, 0, 6.2), V(0, 0, 2.5), V(-6.2, 0, 2.5), V(-6.2, 0, -0.6), V(-6.2, 0, -3.0), V(-4, 0, -5.4), V(0, 0, -5.4), V(4, 0, -5.4), V(4.2, 0, -3.0), V(0.0, 0, -3.0)];
      c.onArrive = () => { c.inspectDone = true; };
      c.say('Health inspection. Act natural.', 'neutral', 3);
      G.audio.music.setStyle('tense');
    },
    prompt: (c) => ({ text: '📋 The Health Inspector is watching you...', info: true }),
    interact: () => false,
    onUpdate: (c, dt) => {
      c.npc.gesture = 'hold';
      if (c.state === 'inspect') {
        const dirt = G.hazards.messes.length + G.hazards.fires.length * 2 + G.hazards.critters.length + G.items.floorFoodCount();
        c.demerits = (c.demerits || 0) + dirt * dt;
        if (dirt && Math.random() < dt * 0.6) c.say(pick(['*scribbles furiously*', 'Hmmmm.', 'Is that a... nope. Writing it down.', 'Disgusting.']), 'angry', 1.5);
        if (c.inspectDone) {
          const pass = (c.demerits || 0) < 4;
          c.state = 'leaving'; c.leaveT = 2.0;
          if (pass) { c.say('Grade A! Clean as a whistle.', 'happy', 3); G.day.rep(14); G.day.bonus(50, 'Health inspection passed!'); G.prog.unlockAch('inspector_pass'); G.audio.play('fanfare'); }
          else { c.say('Grade F. FINED.', 'angry', 3); G.day.rep(-14); G.day.bonus(-40, 'Health code fine'); c.special.ev.data.failed = true; G.audio.play('stinger_bad'); }
        }
      }
    }
  }, { objective: '📋 Keep everything CLEAN during the inspection!', minDay: 2, rarity: 'uncommon', hard: true, success: 'Inspection survived!', fail: 'Failed inspection...', news: 'Health inspector visits; leaves "speechless"' }),
  visitorEv('critic', 'Food Critic', '🧐', 'Monsieur Snoot. Serve a PERFECT order for a huge reputation boost.', {
    look: 'critic', npcName: 'Monsieur Snoot', patienceMul: 1.25,
    order: () => orders.generate().slice(0, 2),
    lines: { greet: ['I have eaten in 400 restaurants. All disappointing.'], order: ['Impress me:'], happy: ['Magnifique! *chef\'s kiss*'] },
    onPaid: (c, q) => { if (q >= 0.85) { G.day.rep(20); G.ui.toast('🧐 "A TRIUMPH!" — The critic gave you 5 stars! +REP', 'good'); G.prog.unlockAch('critic_love'); G.prog.addSpatulas(8, 'critic'); } else { G.day.rep(-10); c.say('Mediocre. 2 stars.', 'angry'); c.special.ev.data.failed = true; } }
  }, { objective: '🧐 Serve the critic a PERFECT meal', minDay: 3, rarity: 'uncommon', success: 'The critic is impressed!', fail: 'The critic was NOT impressed.', news: 'Famous critic visits local diner' }),
  visitorEv('celebrity', 'Celebrity Sighting', '🌟', 'A famous pop star! Tips 3x. Paparazzi flashes included.', {
    look: 'celebrity', npcName: 'DJ Jiggles', payMul: 2, tipMul: 3,
    lines: { greet: ['No photos please! ...okay one photo.'], happy: ['This is going on my story!'] },
    onUpdate: (c, dt) => { if (Math.random() < dt * 0.8) { G.post.doFlash(0.25); G.audio.play('flashbulb', { pos: V(rand(-6, 6), 0, 7.5) }); } },
    onPaid: () => { G.events.trigger('viral_rush', { silent: true }); G.ui.toast('🌟 The celebrity posted about you! Customers incoming!', 'good'); }
  }, { minDay: 2, good: true, news: 'Pop star DJ Jiggles spotted eating fries' }),
  visitorEv('robot', 'Robot Customer', '🤖', 'Beep boop. Orders "oil" (cola). Pays in crypto: could be worthless... or a fortune.', {
    look: 'robot', npcName: 'B33P-0', order: () => [{ kind: 'soda', flavor: 'cola', fills: [] }],
    lines: { greet: ['GREETINGS. I AM HUNGRY. ERROR: I CANNOT BE HUNGRY.'], order: ['REQUEST: OIL. (COLA IS ACCEPTABLE.)'], happy: ['BEEP. SATISFACTION 100%.'] },
    onSpawn: (c) => { c.special.payMul = chance(0.5) ? 0.1 : 8; },
    onPaid: (c) => G.ui.toast(c.special.payMul > 1 ? '📈 Robot paid in crypto... IT MOONED!' : '📉 Robot paid in crypto... it crashed. Oops.', c.special.payMul > 1 ? 'good' : 'bad')
  }, { minDay: 2 }),
  visitorEv('pirate', 'Pirate Captain', '🏴‍☠️', 'Arr! Pays in gold doubloons. Smells like the sea (and rum).', {
    look: 'pirate', npcName: 'Captain Jellybeard', payMul: 3,
    lines: { greet: ['ARRR! Where be the grub?!', 'Ahoy, landlubber!'], order: ['I be wantin\':'], happy: ['Shiver me timbers, that be TASTY!'], angry: ['Walk the plank, ye scallywag!'] },
    onUpdate: (c, dt) => { if (Math.random() < dt * 0.2) G.audio.play('squeakAnimal', { pos: c.pos }); }
  }, { minDay: 2 }),
  visitorEv('wizard', 'Wandering Wizard', '🧙', 'Serve the wizard and he\'ll cast a random spell. Could be great. Could be weird.', {
    look: 'wizard', npcName: 'Merlin the Medium-Rare',
    lines: { greet: ['I foresaw this meal.', 'By my beard, I\'m famished!'], happy: ['ABRACADABRA! A gift!'] },
    onUpdate: (c, dt) => { if (Math.random() < dt * 4) G.fx.spawn('magic', c.npc.headWorld(tv), {}); },
    onPaid: () => { const spell = pick(['tiny', 'bighead', 'low_gravity', 'bullet_time', 'happy_hour', 'disco']); G.audio.play('magic'); G.post.doFlash(0.5, [0.7, 0.4, 1]); G.events.trigger(spell); }
  }, { minDay: 3, rarity: 'uncommon', news: 'Wizard casts spell at diner; results "inconclusive"' }),
  visitorEv('clown_car', 'Clown Car', '🤡', 'A tiny car parked outside. Four clowns came out. All of them want fries.', {}, {
    multi: (ev) => { ev.data.cs = []; for (let i = 0; i < 4; i++) { const c = G.customers.spawn({ special: { look: 'clown', ev, order: () => [orders.makeItem(G.prog.isUnlocked('fries') ? 'fries' : 'soda')], lines: { greet: ['HONK HONK!'], happy: ['*happy honk*'] }, onSpawn: (cc) => G.audio.play('honk', { pos: cc.pos }), onUpdate: (cc, dt) => { if (Math.random() < dt * 0.15) G.audio.play('honk', { pos: cc.pos }); } } }); if (c) ev.data.cs.push(c); } },
    objective: '🤡 Serve all the clowns!', minDay: 3, rarity: 'uncommon', news: 'Clown car parks at diner; "it just kept going"'
  }),
  visitorEv('knight', 'Lost Knight', '⚔️', 'A knight in shining armor. Wants a FEAST. Pays like royalty.', {
    look: 'knight', npcName: 'Sir Clanksalot', payMul: 2.2,
    order: () => orders.generate().concat([orders.makeItem('soda')]).slice(0, 3),
    lines: { greet: ['Hark! A tavern!', 'I seek... the burger of legend.'], happy: ['HUZZAH!'] },
    onUpdate: (c, dt) => { if (c.npc.walking && Math.random() < dt * 4) G.audio.play('clang', { pos: c.pos, pitch: 2 }); }
  }, { minDay: 3 }),
  visitorEv('astronaut', 'Astronaut', '🧑‍🚀', 'Just got back from orbit. Floats around a bit. Pays 2x.', { look: 'astronaut', npcName: 'Major Tom-ato', payMul: 2, lines: { greet: ['Houston, I\'m hungry.'], happy: ['One small bite for man!'] } }, { minDay: 2, rarity: 'uncommon' }),
  visitorEv('caveman', 'Caveman', '🦴', 'MEAT. Serve him a plate with JUST a patty. No bun. No veggies. MEAT.', {
    look: 'caveman', npcName: 'Grug', payMul: 2.5, order: () => [{ kind: 'meat', fills: ['patty'] }],
    lines: { greet: ['GRUG HUNGRY.', 'UGH.'], order: ['MEAT. ONLY MEAT.'], happy: ['GRUG HAPPY!'], angry: ['GRUG SMASH!'] }
  }, { objective: '🦴 Serve Grug a plate of JUST MEAT', minDay: 2, rarity: 'uncommon' }),
  visitorEv('time_traveler', 'Time Traveler', '⏳', 'Pays BEFORE ordering. Warns you about something that hasn\'t happened yet...', {
    look: 'timetraveler', npcName: 'Doc Wobble',
    onSpawn: (c) => { G.post.doFlash(0.6, [0.6, 0.9, 1]); G.audio.play('zap'); },
    onTakeOrder: (c) => { G.day.bonus(25, 'paid in advance (from the future)'); c.say('Something is coming... in 20 seconds...', 'neutral', 3); setTimeout(() => { if (G.state === 'playing' && G.day.phase === 'open') { const d = G.events.pickDef(); if (d) G.events.trigger(d); } }, 20000); },
    lines: { greet: ['What year is it?! Never mind.'], happy: ['Same as I remember!'] }
  }, { minDay: 3, rarity: 'rare' }),
  visitorEv('vampire', 'Vampire', '🧛', 'Wants something red. Cherry Bomb soda will do. Dims the lights.', {
    look: 'vampire', npcName: 'Count Snackula', payMul: 2, order: () => [{ kind: 'soda', flavor: 'cherry', fills: [] }],
    lines: { greet: ['I vant... a snack.'], order: ['Something RED. Cherry, darling.'], happy: ['Bleh! Delicious, bleh!'] }
  }, { minDay: 3, rarity: 'uncommon', mods: (m) => { m.lights *= 0.6; m.music = 'spooky'; } }),
  visitorEv('bigfoot', 'Bigfoot', '🦶', 'He\'s real! Orders a LOT. Why is everything so blurry?', {
    look: 'bigfoot', npcName: 'Big Gary', payMul: 3, order: () => [orders.makeItem('burger'), orders.makeItem('burger'), orders.makeItem('soda')],
    lines: { greet: ['*grunts politely*'], happy: ['*happy grunt*'] }
  }, { minDay: 4, rarity: 'rare', mods: (m) => { m.grade.blur = 0.35; }, news: 'Blurry photo shows Bigfoot ordering burgers' }),
  visitorEv('mime', 'Mime', '🎭', 'Orders silently. Click them twice to decode the charades.', {
    look: 'mime', npcName: '...', lines: { greet: ['...'], order: ['*mimes an order*'], happy: ['*silent applause*'] },
    interact: (c, ctx) => { if (c.state === 'waitFood' && !ctx.held && !c.decoded) { c.mimeClicks = (c.mimeClicks || 0) + 1; c.npc.gesture = 'arms_out'; if (c.mimeClicks >= 2) { c.decoded = true; G.ui.updateTicket(c); G.ui.toast('🎭 You decoded the mime! (check the ticket)', 'small'); } return true; } }
  }, { minDay: 2 }),
  visitorEv('cowboy', 'Cowboy', '🤠', 'Yeehaw! A tumbleweed followed him in.', {
    look: 'cowboy', npcName: 'Tex Wobbleton', payMul: 1.5,
    lines: { greet: ['Howdy, partner!'], happy: ['YEEHAW!'] },
    onSpawn: () => { const tw = D.tumbleweed(); entity({ group: tw, pos: V(0, 0, 6.5), tick: (e, dt) => { e.group.position.z -= dt * 1.5; e.group.position.x = Math.sin(e.t) * 2; e.group.rotation.x -= dt * 4; if (e.t > 8) e.dispose(); } }); }
  }, { minDay: 2 }),
  visitorEv('trenchcoat', 'Three Kids in a Trench Coat', '🧥', 'Definitely one normal adult. Definitely.', {
    look: () => Object.assign(presetLook('mystery'), { H: 1.25, eyes: 2, hat: 'cowboy' }), npcName: 'Totally An Adult',
    lines: { greet: ['Hello. I am a regular adult man.'], happy: ['*three tiny voices* YAAAY!'] },
    onPaid: (c) => { c.say('Uh oh.', 'surprised'); for (let i = 0; i < 3; i++) { const k = extraNPC(presetLook('kid'), c.pos.clone().add(V(rand(-0.3, 0.3), 0, rand(-0.3, 0.3))), { speed: 2.5 }); k.npc.ragdoll(V(rand(-2, 2), 3, rand(-2, 2))); setTimeout(() => { k.path = [V(0, 0, 6.2), V(0, 0, 9)]; k.onArrive = (e) => e.dispose(); }, 2500); } c.npc.setVisible(false); }
  }, { minDay: 3, rarity: 'rare', news: 'Local man revealed to be three children' }),
  visitorEv('grandma', 'Sweet Grandma', '👵', 'Very patient. Tips HUGE. Leaves a 5-star review on Facebook.', {
    look: 'grandma', npcName: 'Grandma Gloop', patienceMul: 0.4, tipMul: 4, speed: 0.7,
    lines: { greet: ['Oh, what a lovely place, dear!'], happy: ['Here\'s a little something, sweetie.'] },
    onPaid: () => { G.day.rep(8); G.ui.toast('👵 Grandma left a 5-star review! +REP', 'good'); }
  }, { good: true }),
  visitorEv('influencer', 'Influencer', '🤳', 'Serve them well and you go VIRAL (rush of customers). Mess it up and you\'re cancelled.', {
    look: 'influencer', npcName: '@JellyVibes', patienceMul: 1.4,
    lines: { greet: ['Hey besties! Rating this place LIVE!'], happy: ['OMG this is SO aesthetic!'] },
    onUpdate: (c, dt) => { c.npc.gesture = c.npc.gesture || 'phone'; if (Math.random() < dt * 0.6) G.audio.play('flashbulb', { pos: c.pos }); },
    onPaid: (c, q) => { if (q >= 0.8) { G.events.trigger('viral_rush', { silent: true }); G.ui.toast('📱 YOU WENT VIRAL! Customers incoming!', 'good'); } else { G.day.rep(-8); G.ui.toast('📱 You got cancelled online... -REP', 'bad'); } }
  }, { minDay: 2, objective: '🤳 Impress the influencer!' }),
  visitorEv('speedrunner', 'Speedrunner', '⏱️', 'Any% burger. Very impatient. Pays 3x if you\'re fast.', {
    look: 'speedrunner', npcName: 'xX_FastBoi_Xx', patienceMul: 3, payMul: 3, speed: 2.4,
    order: () => [orders.makeItem('burger')],
    lines: { greet: ['GO GO GO! Timer started!'], order: ['BURGER. NOW. WORLD RECORD PACE!'], happy: ['NEW PB!!!'], angry: ['RESET! RESET!'] }
  }, { objective: '⏱️ Serve the speedrunner FAST!', minDay: 2 }),
  visitorEv('king', 'The King', '👑', 'His Majesty demands a royal feast. Pays 5x.', {
    look: 'king', npcName: 'King Wobbleton III', payMul: 5, patienceMul: 1.2,
    order: () => [orders.makeItem('burger'), orders.makeItem(G.prog.isUnlocked('fries') ? 'fries' : 'soda'), orders.makeItem('soda')],
    lines: { greet: ['BEHOLD! Your king hungers!'], happy: ['You shall be KNIGHTED! (not really)'], angry: ['OFF WITH YOUR HEAD!'] },
    onSpawn: (c) => { G.audio.play('fanfare'); }
  }, { objective: '👑 Serve the King\'s feast!', minDay: 4, rarity: 'rare', news: 'Royalty dines at humble diner' }),
  visitorEv('superhero', 'Superhero', '🦸', 'Flew in through the door (it was open). Saves the day, orders a burger.', {
    look: 'superhero', npcName: 'Captain Wobble', payMul: 2,
    lines: { greet: ['Never fear! I\'m here to EAT!'], happy: ['Up, up and a-YUM!'] },
    onSpawn: () => { G.fx.addShake(0.4); G.audio.play('whoosh'); }
  }, { minDay: 3, rarity: 'uncommon' }),
  visitorEv('ninja', 'Ninja', '🥷', 'Appears from nowhere. Seated before you noticed. Pays in shuriken (they\'re coins).', {
    look: 'ninja', npcName: '???', payMul: 2, instantSeat: true,
    onSpawn: (c) => { G.fx.burst('poof', c.pos.clone().setY(0.7), 14, { size: 1.5, color: [0.3, 0.3, 0.35] }); G.audio.play('whoosh', { pos: c.pos }); },
    onUpdate: (c) => { c.npc.mat.opacity = 1; }
  }, { minDay: 3 }),
  visitorEv('zombie', 'Zombie', '🧟', 'Slow. Groans. Orders "BRAAAINS" (any burger will do).', {
    look: 'zombie', npcName: 'Greg (deceased)', speed: 0.55, order: () => [{ kind: 'anyburger', fills: [] }],
    lines: { greet: ['Braaaains...'], order: ['BRAAAAINS. (burger)'], happy: ['Mmmm... braaaains...'] },
    onUpdate: (c, dt) => { if (c.npc.walking) c.npc.gesture = 'zombie'; if (Math.random() < dt * 0.3) G.audio.babble({ pitch: 0.4, n: 3, pos: c.pos, mood: 'angry' }); }
  }, { minDay: 2 }),
  visitorEv('sumo', 'Sumo Wrestler', '🍙', 'Orders FOUR things. The chair is scared.', {
    look: 'sumo', npcName: 'Big Bun', payMul: 2.5,
    order: () => [orders.makeItem('burger'), orders.makeItem('burger'), orders.makeItem('breakfast'), orders.makeItem('soda')],
    onSpawn: () => {}, lines: { greet: ['*THUD*'], happy: ['MORE!'] }
  }, { minDay: 5, rarity: 'uncommon' }),
  visitorEv('dog_suit', 'Dog in a Business Suit', '🐕', 'He\'s a good boy. He\'s also a CFO.', { look: 'dog', npcName: 'Mr. Barkley', payMul: 2, lines: { greet: ['Woof. I mean: good afternoon.'], happy: ['*tail wagging intensifies*'] } }, { minDay: 2, rarity: 'uncommon' }),
  visitorEv('sleepy', 'Sleepy Customer', '😴', 'Fell asleep at the table. Click to wake them up so they can order.', {
    look: 'sleepy', npcName: 'Dozy Dave',
    onUpdate: (c, dt) => { if (c.state === 'wantOrder' && !c.awake) { c.npc.mood = 'sleepy'; c.patience += dt / 40; if (Math.random() < dt * 0.8) c.npc.emote('zzz'); if (Math.random() < dt * 0.25) G.audio.play('snore', { pos: c.pos }); } },
    prompt: (c, ctx) => (c.state === 'wantOrder' && !c.awake ? { text: 'Wake up the sleepy customer 😴', hot: true } : undefined),
    interact: (c) => { if (c.state === 'wantOrder' && !c.awake) { c.awake = true; c.npc.squashV = 5; c.say('WHA-?! Oh. Food. Yes.', 'surprised'); return true; } }
  }, {}),
  visitorEv('karen', 'Manager Demander', '💇', 'Wants to speak to the manager. That\'s you. Click her 4 times to calm her down.', {
    look: 'karen', npcName: 'Karen', patienceMul: 1.4,
    onTakeOrder: (c) => { c.complaining = 4; c.say('I want to speak to the MANAGER!', 'angry', 3); },
    prompt: (c, ctx) => (c.complaining > 0 && !ctx.held ? { text: `Apologize profusely 🙇 (${c.complaining} more)`, hot: true } : undefined),
    interact: (c, ctx) => { if (c.complaining > 0 && !ctx.held) { c.complaining--; c.say(pick(['And ANOTHER thing...', 'Hmph.', 'I\'ve been coming here for YEARS (first time).', 'Fine. FINE.']), c.complaining ? 'angry' : 'neutral'); c.patience = Math.min(1, c.patience + 0.15); G.audio.play('squish'); return true; } },
    onUpdate: (c, dt) => { if (c.complaining > 0) { c.patience -= dt * 0.012; c.npc.gesture = 'angry'; } }
  }, { objective: '💇 Calm down the Manager Demander', minDay: 2 }),
  visitorEv('dine_dash', 'Dine & Dasher', '🏃', 'Eats and RUNS without paying. Catch or bonk them before they reach the door!', {
    look: 'dasher', npcName: 'Sneaky Pete', skipPay: true,
    onUpdate: (c, dt) => {
      if (c.state === 'leaving' && !c.dashing) { c.dashing = true; c.state = 'exit'; c.clearDishes(); if (c.table) c.table.occupant = null; c.path = c.pathOut(); c.speed = 3.2; c.say('SEE YA, SUCKER!', 'happy'); G.ui.toast('🏃 DINE & DASH! Click or throw something at them!', 'warn'); c.npc.pose = 'stand'; }
      if (c.dashing && !c.caught && c.pos.z > 6.6) { c.caught = true; G.day.bonus(-15, 'unpaid bill'); c.special.ev.data.failed = true; }
    },
    prompt: (c, ctx) => (c.dashing && !c.caught ? { text: 'CATCH THE DASHER! 🫳', hot: true } : undefined),
    interact: (c) => { if (c.dashing && !c.caught) { c.caught = true; c.npc.ragdoll(V(0, 3, -2)); G.day.bonus(30, 'caught the dasher (paid double)', c.pos.clone().setY(1.5)); G.audio.play('fanfare'); return true; } },
    onHit: (c, item, vel) => { if (c.dashing && !c.caught) { c.caught = true; c.npc.ragdoll(vel.clone().multiplyScalar(0.4).add(V(0, 3, 0))); G.audio.play('bonk'); G.day.bonus(30, 'bonked the dasher!', c.pos.clone().setY(1.5)); return true; } }
  }, { minDay: 3, success: 'Justice served (with fries).', fail: 'They got away...' }),
  visitorEv('tourist_bus', 'Tourist Bus', '🚌', 'A whole bus of tourists! Busy, but they tip well.', {}, {
    multi: (ev) => { ev.data.cs = []; const n = Math.min(5, G.customers.freeTables().length); for (let i = 0; i < n; i++) { const c = G.customers.spawn({ special: { look: 'tourist', tipMul: 1.6, ev, lines: { greet: ['Ooh! So authentic!', '*click click*'], happy: ['Wunderbar!', 'Magnifico!'] }, onUpdate: (cc, dt) => { if (Math.random() < dt * 0.3) G.audio.play('flashbulb', { pos: cc.pos }); } } }); if (c) ev.data.cs.push(c); } G.audio.play('honk'); },
    minDay: 3, news: 'Tour bus stops at diner; "best vacation ever"'
  }),
  visitorEv('golden', 'Golden Customer', '💛', 'A shimmering golden jelly. Pays 10x. Don\'t mess this up.', {
    look: 'golden', npcName: 'Mr. Midas', payMul: 10, tipMul: 2,
    onUpdate: (c, dt) => { if (Math.random() < dt * 6) G.fx.spawn('sparkle', c.npc.headWorld(tv).add(V(rand(-0.3, 0.3), rand(-0.6, 0), rand(-0.3, 0.3))), { color: [1, 0.85, 0.3] }); }
  }, { rarity: 'rare', good: true, objective: '💛 Serve the Golden Customer!', news: 'Golden man tips in gold bars' }),
  visitorEv('mystery_stranger', 'Mysterious Stranger', '🕵️', 'Whispers cryptic things. Leaves a briefcase on the table...', {
    look: 'mystery', npcName: '???', lines: { greet: ['*whispers* The fries know.'], happy: ['*whispers* Keep the case.'] },
    onPaid: (c) => { const it = G.items.spawn('briefcase', {}, c.table.servePos.clone()); it.def = { ...it.def, special: 'open' }; G.ui.toast('💼 The stranger left a briefcase... open it?', 'small'); }
  }, { minDay: 2, rarity: 'uncommon' }),
  visitorEv('opera', 'Opera Singer', '🎤', 'Sings while waiting. Everyone is mesmerized: patience frozen, tips up!', {
    look: 'opera', npcName: 'La Gelatina',
    onUpdate: (c, dt) => { if (c.state === 'waitFood' || c.state === 'wantOrder') { if (Math.random() < dt * 2) { G.audio.tone(rand(500, 1100), 0.6, { type: 'sine', gain: 0.08, pos: c.pos, attack: 0.1, reverb: 0.6 }); c.npc.emote('note'); } c.npc.talk(0.2); } }
  }, { minDay: 2, good: true, mods: (m) => { m.tipMul *= 1.4; } }),
  visitorEv('twins', 'Identical Twins', '👯', 'Two of them. Same face. Same order. Same tip.', {}, {
    multi: (ev) => { ev.data.cs = []; const look = randomLook(); const order = orders.generate(); for (let i = 0; i < 2; i++) { const c = G.customers.spawn({ look: { ...look }, special: { ev, order: () => order.map((o) => ({ ...o })), lines: { greet: ['We\'re twins!', 'We\'re twins!'] } } }); if (c) ev.data.cs.push(c); } },
    minDay: 3, rarity: 'uncommon'
  }),
  visitorEv('rival_chef', 'Rival Chef Challenge', '👨‍🍳', 'Chef Pierre challenges you: cook 3 PERFECT items in 60 seconds!', {
    look: 'chef', npcName: 'Chef Pierre', noTable: true,
    onSpawn: (c) => { c.state = 'challenge'; c.path = [V(-1, 0, 8.5), V(0, 0, 8.4), V(0, 0, 6.2), V(0, 0, -0.6)]; c.onArrive = () => { c.say('Three PERFECT dishes in 60 seconds! Allez!', 'neutral', 3); c.ready = true; c.start = G.day.today.perfect || 0; c.t0 = c.t; }; },
    prompt: (c) => ({ text: 'Chef Pierre is judging you 👨‍🍳', info: true }), interact: () => false,
    onUpdate: (c, dt) => {
      c.npc.gesture = 'point';
      if (!c.ready || c.judged) return;
      const got = (G.day.today.perfect || 0) - c.start;
      c.special.ev.progress = got;
      if (got >= 3) { c.judged = true; c.say('Sacré bleu! You win!', 'surprised', 3); G.day.bonus(40, 'beat the rival chef'); G.prog.addSpatulas(10, 'rival'); c.leaveSoon(2); }
      else if (c.t - c.t0 > 60) { c.judged = true; c.say('Pathetique! Hon hon hon!', 'happy', 3); G.day.rep(-5); c.special.ev.data.failed = true; c.leaveSoon(2); }
    }
  }, { objective: '👨‍🍳 Cook 3 PERFECT items in 60s!', minDay: 3, rarity: 'uncommon', success: 'You beat the rival chef!', fail: 'The rival chef laughs at you.' }),

  // ---------- MODIFIERS (25) ----------
  modEv('power_outage', 'Power Outage', '🔦', 'The lights went out! Your flashlight still works. Customers\' eyes glow. Why?', 25, (m) => { m.lights = 0.06; m.flashlight = true; m.eyeGlow = true; m.music = 'spooky'; m.grade.brightness = -0.02; }, { news: 'Blackout hits diner; eyes glow in dark' }),
  modEv('earthquake', 'Earthquake!', '🌋', 'Everything is shaking. Including your soul.', 10, (m) => { m.camShake = 0.7; }, { update: (ev, dt) => { if (Math.random() < dt * 3) { const it = pick(G.items.list.filter((i) => i.state === 'slot')); if (it) { it.slot.item = null; it.slot = null; it.state = 'world'; it.asleep = false; it.vel.set(rand(-1, 1), 2, rand(-1, 1)); it.spin.set(rand(-5, 5), 0, rand(-5, 5)); } } if (Math.random() < dt * 2) G.audio.play('rumble'); for (const c of G.customers.all) if (Math.random() < dt) c.npc.jigV.x += rand(-4, 4); }, minDay: 2, hard: true }),
  modEv('low_gravity', 'Gravity Glitch', '🪐', 'Gravity took a coffee break. Things float. Jumping is AMAZING.', 25, (m) => { m.gravity = 0.25; }, { group: 'grav' }),
  modEv('disco', 'Disco Fever', '🪩', 'The 70s are back. Everyone must dance. Customers are happier.', 25, (m) => { m.dance = true; m.discoLights = true; m.music = 'disco'; m.grade.saturation = 1.4; m.grade.contrast = 1.08; m.lights = 0.55; m.patienceMul *= 0.7; }, { good: true, news: 'Spontaneous disco breaks out at diner', start: (ev) => { if (!G.world.decor.disco) { const b = D.discoBall(); b.position.set(0, 3.6, 2.4); G.world.dyn.add(b); ev.data.ball = b; } G.fx.burst('confetti', V(0, 3, 2.4), 80, { spread: 1.5 }); }, update: (ev, dt) => { if (ev.data.ball) ev.data.ball.userData.update(G.time); if (Math.random() < dt * 4) G.fx.spawn('sparkle', V(rand(-7, 7), rand(0.5, 3), rand(-1, 6.5)), { color: [Math.random(), Math.random(), 1] }); }, end: (ev) => { ev.data.ball && ev.data.ball.parent && ev.data.ball.parent.remove(ev.data.ball); } }),
  modEv('silent_film', 'Silent Film Hour', '🎞️', 'Everything is black & white and slightly sped up. Ragtime piano plays.', 25, (m) => { m.grade.bw = 1; m.grade.grain = 0.14; m.grade.vignette = 0.6; m.music = 'silent'; m.npcSpeed = 1.3; m.chipmunk = true; }, { group: 'grade' }),
  modEv('vaporwave', 'A E S T H E T I C', '🌴', 'Ｖａｐｏｒｗａｖｅ  ｍｏｄｅ  ａｃｔｉｖａｔｅｄ.', 25, (m) => { m.grade.hue = 0.9; m.grade.saturation = 1.5; m.grade.tint = [1.1, 0.9, 1.15]; m.music = 'vapor'; m.timeScale = 0.85; }, { group: 'grade', rarity: 'rare' }),
  modEv('fog', 'Fog Machine Malfunction', '🌫️', 'Someone left the party fog machine on. You can\'t see a thing.', 25, (m) => { m.fog = 0.22; }, { minDay: 2 }),
  modEv('indoor_rain', 'Leaky Roof', '🌧️', 'It\'s raining INSIDE. Puddles are forming. Mop duty!', 25, (m) => { m.music = m.music || 'calm'; }, { update: (ev, dt) => { for (let i = 0; i < dt * 120; i++) G.fx.spawn('rain', V(rand(-8.5, 8.5), 3.5, rand(-1, 6.8)), {}); if (Math.random() < dt * 0.2) G.hazards.spawnMess('water', randDining(), { r: 0.45 }); G.audio.setLoop('rain', 0.2); }, end: () => G.audio.setLoop('rain', 0), minDay: 2 }),
  modEv('snow_inside', 'Indoor Blizzard', '❄️', 'The AC broke the other way. It\'s snowing. Floors are icy!', 25, (m) => { m.slippery = 1; m.grade.tint = [0.92, 0.97, 1.1]; m.music = 'calm'; }, { update: (ev, dt) => { for (let i = 0; i < dt * 90; i++) G.fx.spawn('snow', V(rand(-8.5, 8.5), 3.5, rand(-6.5, 6.8)), {}); G.audio.setLoop('wind', 0.15); }, end: () => G.audio.setLoop('wind', 0), minDay: 3, rarity: 'uncommon' }),
  modEv('heatwave', 'Heatwave', '🥵', 'It\'s 110°F. Everyone only wants DRINKS. Sweat everywhere.', 30, (m) => { m.drinksOnly = true; m.grade.tint = [1.12, 0.98, 0.85]; m.grade.saturation = 1.15; m.grade.chroma = 0.004; }, { update: (ev, dt) => { for (const c of G.customers.all) if (Math.random() < dt * 0.4) c.npc.emote('sweat'); }, minDay: 2 }),
  modEv('bullet_time', 'Bullet Time', '⏱️', 'Time slows down for everyone... except you. Use it!', 14, (m) => { m.timeScale = 0.4; m.music = 'slowmo'; m.grade.tint = [0.9, 0.95, 1.1]; m.grade.chroma = 0.006; m.grade.vignette = 0.55; }, { good: true, rarity: 'uncommon', news: 'Time itself slows at local diner' }),
  modEv('espresso_overdose', 'Espresso Overdose', '⚡', 'Everybody had 9 espressos. Customers move 2x fast and talk like chipmunks.', 22, (m) => { m.npcSpeed = 2; m.chipmunk = true; m.patienceMul *= 1.5; m.music = 'rush'; }, { minDay: 3, hard: true }),
  modEv('tiny', 'Shrink Ray Mishap', '🔬', 'A science kid zapped everyone. Customers are tiny now.', 25, (m) => { m.npcScale = 0.45; }, { group: 'size' }),
  modEv('bighead', 'Big Head Mode', '🗿', 'Cheat code activated. BIG HEADS.', 25, (m) => { m.headScale = 2.0; }, { group: 'size' }),
  modEv('mirror', 'Mirror Dimension', '🪞', 'Left is right. Right is left. Up is still up, thankfully.', 15, (m) => { m.grade.mirror = 1; }, { group: 'grade', minDay: 3, rarity: 'uncommon', hard: true }),
  modEv('comic', 'Comic Book Day', '💥', 'POW! BAM! The world is now a comic book.', 25, (m) => { m.grade.posterize = 6; m.grade.halftone = 1; m.grade.saturation = 1.4; m.grade.contrast = 1.15; }, { group: 'grade' }),
  modEv('pixel', '8-Bit Glitch', '👾', 'Reality\'s graphics card is overheating.', 18, (m) => { m.grade.pixelate = 7; m.grade.posterize = 10; }, { group: 'grade', rarity: 'uncommon' }),
  modEv('fisheye', 'Fisheye Lens', '🐟', 'Someone put a fisheye lens on your eyeballs.', 18, (m) => { m.grade.fisheye = 0.55; }, { group: 'grade', rarity: 'uncommon' }),
  modEv('opposite_day', 'Opposite Day', '🔄', 'Customers want their food BURNT today. The more charcoal the better!', 35, (m) => { m.burntPreferred = true; }, { minDay: 3, rarity: 'rare' }),
  modEv('eclipse', 'Solar Eclipse', '🌑', 'Everyone stops to stare out the window. Patience frozen!', 15, (m) => { m.patienceFrozen = true; m.lights = 0.7; m.grade.brightness = -0.05; }, { good: true, start: () => { G.world._eclipse = true; }, end: () => { G.world._eclipse = false; }, update: () => { for (const c of G.customers.all) c.npc.lookTarget = V(c.pos.x, 2, 12); } }),
  modEv('zombie_shift', 'Zombie Shift', '🧟', 'Everyone is acting like zombies today. Slow. Green. Groany.', 22, (m) => { m.zombieTint = true; m.npcSpeed = 0.55; m.grade.tint = [0.95, 1.08, 0.92]; m.music = 'spooky'; }, { minDay: 3 }),
  modEv('happy_hour', 'Happy Hour', '🍻', 'Tips are DOUBLED for a while! Serve fast!', 35, (m) => { m.tipMul *= 2; }, { good: true }),
  modEv('rich_tourists', 'Rich Tourist Season', '💸', 'Customers pay DOUBLE. Something about the exchange rate.', 30, (m) => { m.payMul *= 2; }, { good: true, rarity: 'uncommon' }),
  modEv('floor_wax', 'Floor Wax Fiasco', '🧽', 'Someone waxed the floor. It\'s an ice rink. Careful running!', 20, (m) => { m.slippery = 1; }, { minDay: 2 }),
  modEv('turbo_grill', 'Turbo Grill', '🚀', 'The grill is in TURBO mode. Everything cooks 3x faster. Don\'t burn it!', 30, (m) => { m.cookMul.grill = 3; m.cookMul.pan = 2; }, { minDay: 2 }),
  modEv('power_surge', 'Power Surge', '⚡', 'Every machine is overclocked! Fryer, coffee, blender: 2x speed.', 25, (m) => { m.cookMul.fryer = 2; m.cookMul.coffee = 2; m.cookMul.grill = 1.6; m.fanSpeed = 20; }, { good: true }),
  modEv('deep_freeze', 'Deep Freeze', '🧊', 'The cold well is TOO cold. Patties come out frozen and take longer.', 35, (m) => { m.frozenMeat = true; }, { minDay: 3 }),
  modEv('viral_rush', 'Viral Rush', '📈', 'You\'re trending! Customers are flooding in.', 40, (m) => { m.spawnMul *= 2.2; m.tipMul *= 1.2; }, { weight: 0, good: true }),
  modEv('lucky_streak', 'Lucky Streak', '🍀', 'That lucky penny is working. Tips +50%!', 50, (m) => { m.tipMul *= 1.5; }, { weight: 0, good: true }),
  modEv('noir', 'Film Noir Minute', '🕵️', 'It was a dark and stormy shift. The dame wanted a burger. Medium-rare.', 22, (m) => { m.grade.bw = 0.9; m.grade.contrast = 1.35; m.grade.vignette = 0.75; m.lights = 0.6; m.music = 'diner'; }, { group: 'grade', rarity: 'rare', update: (ev, dt) => { for (let i = 0; i < dt * 60; i++) G.fx.spawn('rain', V(rand(-12, 12), 4, rand(7.5, 12)), {}); } }),

  // ---------- MALFUNCTIONS (9) ----------
  breakEv('soda_geyser', 'Soda Fountain Geyser', '⛲', 'The soda machine is spewing everywhere! Bang on it to fix it!', () => G.stations.soda, 6, { update: (ev, dt) => { const p = V(1.65, 1.5, -6.2); for (let i = 0; i < dt * 40; i++) G.fx.spawn('splash', p, { color: [0.3, 0.15, 0.05], speed: 2, dir: V(0, 2, 2) }); if (Math.random() < dt * 0.25) G.hazards.spawnMess('soda', V(rand(0.5, 3), 0, rand(-5.8, -4.9))); } }),
  breakEv('espresso_singularity', 'Espresso Singularity', '☢️', 'The coffee machine is overpressurized! Fix it before it EXPLODES!', () => G.stations.coffee, 7, {
    countdown: 25, failText: 'BOOM! Coffee everywhere.', failRep: 5, minDay: 2, hard: true,
    update: (ev, dt) => { const g = G.world.equip.coffee; g.position.x = 3.65 + Math.sin(G.time * 50) * 0.01 * (ev.t / 10); if (Math.random() < dt * 10) G.fx.spawn('steam', V(3.65, 1.5, -6.4), { speed: 2, size: 1.5 }); if (Math.random() < dt * 2) G.audio.play('alarm', { pos: g.position }); },
    boom: () => { const p = V(3.65, 1.2, -6.2); G.audio.play('explosion', { pos: p }); G.fx.addShake(1); G.post.doFlash(0.8, [1, 0.8, 0.5]); G.fx.burst('darksmoke', p, 30, { spread: 0.5 }); for (let i = 0; i < 3; i++) G.hazards.spawnMess('coffee', V(rand(2.5, 5), 0, rand(-5.8, -3.5))); },
    end: () => { G.world.equip.coffee.position.x = 3.65; }
  }),
  breakEv('jukebox_polka', 'Jukebox Possessed', '🪗', 'The jukebox only plays polka now. LOUD polka. Bang on it!', () => G.stations.byName('Jukebox'), 5, { mods: (m) => { m.music = 'polka'; m.patienceMul *= 1.15; }, update: (ev, dt) => { if (Math.random() < dt * 2) G.fx.spawn('note', V(-8.3, 1.8, 5.5), {}); } }),
  breakEv('grill_possessed', 'Haunted Grill', '👹', 'The grill is possessed and won\'t cook. It just laughs. Bang on it!', () => G.stations.grill, 6, { minDay: 3, update: (ev, dt) => { if (Math.random() < dt * 4) G.fx.spawn('magic', V(-4.7, 1.2, -6.5), { color: [0.6, 1, 0.3] }); if (Math.random() < dt * 0.4) G.audio.play('ghost', { pos: V(-4.7, 1, -6.5) }); } }),
  breakEv('fryer_hiccups', 'Fryer Hiccups', '🫧', 'The fryer has the hiccups and is spitting oil. Fix it!', () => G.stations.fryer, 5, { minDay: 2, update: (ev, dt) => { if (Math.random() < dt * 1) { G.audio.play('hiccup', { pos: V(-0.8, 1, -6.5) }); G.fx.burst('splash', V(-0.8, 1.1, -6.5), 8, { color: [0.9, 0.7, 0.2], speed: 2 }); } if (Math.random() < dt * 0.1) G.hazards.spawnMess('oil', V(rand(-1.5, 0), 0, rand(-5.8, -5))); } }),
  breakEv('blender_rebellion', 'Blender Rebellion', '🌪️', 'The blender is blending AIR at max speed. It refuses to stop. Bang on it!', () => G.stations.blender, 4, { minDay: 3, update: (ev, dt) => { const j = G.world.equip.blender.userData.jar; j.position.x = Math.sin(G.time * 80) * 0.01; if (Math.random() < dt * 0.8) G.audio.play('blend', { pos: V(5.15, 1, -6.5) }); }, end: () => { G.world.equip.blender.userData.jar.position.x = 0; } }),
  breakEv('sentient_fridge', 'Sentient Cold Well', '🧊', 'The Cold Well became self-aware and won\'t open until you compliment it.', () => G.stations.list.find((s) => s.kind === 'patty'), 1, {
    rarity: 'uncommon', minDay: 2,
    dialog: (ev) => G.ui.dialog({ speaker: 'THE COLD WELL', portrait: '🧊', text: 'I AM COLD. I AM ALIVE. I REQUIRE VALIDATION. Tell me I am beautiful.', options: [
      { label: '"You\'re the coolest fridge I know."', fn: () => { G.ui.toast('🧊 "...I\'m blushing. You may have meat."', 'good'); ev.resolve(true); } },
      { label: '"You\'re just a fridge."', fn: () => { G.ui.toast('🧊 "HOW DARE YOU." (Still locked. Try again.)', 'bad'); } },
      { label: '"I\'ll unplug you."', fn: () => { G.ui.toast('🧊 "...fine. FINE. Take your meat." (It\'s sulking.)', 'small'); ev.resolve(true); } }
    ] }),
    start: () => { G.ui.toast('🧊 The Cold Well is ALIVE and LOCKED! Click it to talk.', 'warn'); }
  }),
  {
    id: 'smoke_alarm', name: 'Smoke Alarm Meltdown', icon: '🚨', cat: 'malfunction', rarity: 'common', minDay: 1, desc: 'The smoke alarm won\'t stop beeping. Customers are going insane. Smack it!',
    objective: (ev) => `🚨 Smack the smoke alarm! (${ev.data.hits || 0}/3)`, xp: 12, reward: 5,
    start(ev) {
      const g = new THREE.Group();
      mesh(cachedGeo('alarm', () => new THREE.CylinderGeometry(0.12, 0.14, 0.05, 20)), mat('#f1f3f5', { rough: 0.4 }), 0, 0, 0, { parent: g });
      const led = mesh(sphere(0.02, 8, 6), mat('#ff2020', { emissive: '#ff0000', ei: 3 }), 0, -0.03, 0.05, { parent: g });
      ev.data.e = entity({ group: g, pos: V(-1.5, 3.55, -2.6), hb: [0.5, 0.3, 0.5], hbY: -0.1, prompt: () => ({ text: '🚨 SMACK the smoke alarm!', hot: true }), click: (e) => { ev.data.hits = (ev.data.hits || 0) + 1; G.audio.play('clang', { pitch: 1.5 }); G.fx.burst('spark', e.group.position, 8); e.group.rotation.z = rand(-0.3, 0.3); if (ev.data.hits >= 3) ev.resolve(true); return true; }, tick: (e, dt) => { led.visible = Math.sin(e.t * 12) > 0; if ((e.data.b = (e.data.b || 0) - dt) <= 0) { e.data.b = 0.6; G.audio.play('alarm', { pos: e.group.position }); } } });
    },
    end(ev) { ev.data.e && ev.data.e.dispose(); },
    mods: (m) => { m.patienceMul *= 1.5; }
  },
  {
    id: 'pipe_burst', name: 'Pipe Burst', icon: '🚰', cat: 'malfunction', rarity: 'uncommon', minDay: 2, desc: 'A pipe burst in the ceiling. Water everywhere! Click the leak 6 times to fix it.',
    objective: (ev) => `🚰 Fix the leaking pipe! (${ev.data.hits || 0}/6)`, xp: 15, reward: 8,
    start(ev) {
      const pos = V(rand(-4, 4), 3.45, rand(0, 4));
      const g = new THREE.Group();
      mesh(cachedGeo('pipe', () => new THREE.CylinderGeometry(0.06, 0.06, 2.0, 12)), mat('#9aa1a8', { metal: 0.8, rough: 0.3 }), 0, 0, 0, { parent: g, rz: Math.PI / 2 });
      ev.data.e = entity({ group: g, pos, hb: [0.6, 0.4, 0.6], prompt: () => ({ text: '🔧 Tighten the pipe!', hot: true }), click: (e) => { ev.data.hits = (ev.data.hits || 0) + 1; G.audio.play('clang', { pitch: 1.2 }); if (ev.data.hits >= 6) ev.resolve(true); return true; },
        tick: (e, dt) => { for (let i = 0; i < dt * 80; i++) G.fx.spawn('water', pos.clone().add(V(rand(-0.05, 0.05), -0.1, rand(-0.05, 0.05))), { speed: 1.5 }); if ((e.data.p = (e.data.p || 0) - dt) <= 0) { e.data.p = 7; G.hazards.spawnMess('water', V(pos.x + rand(-0.4, 0.4), 0, pos.z + rand(-0.4, 0.4))); } } });
    },
    end(ev) { ev.data.e && ev.data.e.dispose(); }
  },

  // ---------- PHONE CALLS (12) ----------
  phoneEv('prank_call', 'Prank Call', 'Is your refrigerator running? (It is. It\'s sentient now.)', () => ({ caller: 'Unknown Number', text: '*giggling* Is your refrigerator running?', options: [
    { label: 'Yes, it is.', fn: () => '"Then you better go catch it! HAHAHA" *click*. You feel personally attacked.' },
    { label: 'Who is this?!', fn: () => '"It\'s... uh... the GOVERNMENT." *giggles* *click*' },
    { label: 'Prank them back', fn: () => { G.prog.addXP(10); return 'You blow a whistle into the phone. Victory. +10 XP'; } }
  ] })),
  phoneEv('warranty', 'Extended Warranty', 'We\'ve been trying to reach you about your grill\'s extended warranty.', () => ({ caller: 'Warranty Dept.', text: 'We\'ve been trying to reach you about your GRILL\'S EXTENDED WARRANTY.', options: [
    { label: 'Buy it ($20)', fn: () => { G.day.bonus(-20, 'grill warranty'); if (chance(0.5)) { G.day.run.upgrades.insurance = 1; return 'Surprisingly, it\'s real! You got Chaos Insurance for this run!'; } return 'You paid $20 for a coupon to a car wash. Classic.'; } },
    { label: 'Hang up', fn: () => 'They will call again. They always call again.' }
  ] })),
  phoneEv('mom', 'Mom Calls', 'Your mom wants to know if you\'re eating well. You own a restaurant, mom.', () => ({ caller: 'Mom ❤️', portrait: '👩', text: 'Hi sweetie! Are you eating well? Are you wearing a jacket? I left a review of your restaurant!', options: [
    { label: 'Love you mom!', fn: () => { G.day.rep(6); return 'Mom left a glowing 5-star review. +REP'; } },
    { label: 'I\'m busy mom!', fn: () => 'Mom: "Okay, okay." You feel the guilt in your bones.' }
  ] }), { good: true }),
  phoneEv('catering', 'Catering Request', 'Someone wants a big order... but it\'s probably a trap.', () => ({ caller: 'Mysterious Client', text: 'I need lunch for my office. I\'ll pay $40 upfront... if you also send me a "lucky" fry. Deal?', options: [
    { label: 'Deal!', fn: () => { G.day.bonus(40, 'catering deposit'); if (chance(0.3)) { setTimeout(() => G.events.trigger('raccoon'), 3000); return 'They paid! ...but a raccoon was hiding in the payment envelope?!'; } return 'Easy money! (The lucky fry was imaginary.)'; } },
    { label: 'No thanks', fn: () => 'You hang up. Probably for the best.' }
  ] })),
  phoneEv('alien_signal', 'Signal from Space', 'BEEP BOOP BEEP. Is this... a call from space?', () => ({ caller: '??? (Andromeda)', portrait: '👽', text: 'BEEP. BOOP. BEEEEEP. *static* ...hungry...', options: [
    { label: 'Beep back', fn: () => { if (chance(0.5)) { G.prog.addSpatulas(8, 'space friends'); return 'The aliens sent you 8 golden spatulas as thanks! 🥄'; } setTimeout(() => G.events.trigger('alien', { silent: false }), 4000); return 'They\'re coming for dinner...'; } },
    { label: 'Hang up (scared)', fn: () => 'Probably wise.' }
  ] }), { rarity: 'uncommon' }),
  phoneEv('lottery', 'You Won! (Maybe)', 'Congratulations! You\'ve won! Just pay a small $20 fee...', () => ({ caller: 'Totally Legit Lottery', text: 'CONGRATULATIONS! You won $200! Just pay a $20 processing fee!', options: [
    { label: 'Pay the $20', fn: () => { G.day.bonus(-20, 'lottery fee'); if (chance(0.3)) { G.day.bonus(200, 'LOTTERY WIN?!'); return 'IT WAS REAL! +$200!!!'; } return 'It was a scam. Obviously. You knew that.'; } },
    { label: 'Nice try, scammer', fn: () => { G.prog.addXP(5); return 'You saved $20 and gained wisdom. +5 XP'; } }
  ] })),
  phoneEv('radio_trivia', 'Radio Trivia', 'You\'re live on air! Answer correctly to win $40!', () => {
    const Q = pick([
      { q: 'What do you call a sad strawberry?', a: ['A blueberry', 'A sadberry', 'Jam'], c: 0 },
      { q: 'Which came first?', a: ['The chicken', 'The egg', 'The health inspector'], c: 2 },
      { q: 'How many patties is too many patties?', a: ['3', '7', 'There is no such thing'], c: 2 },
      { q: 'What is a jelly person\'s favorite dance?', a: ['The wobble', 'The tango', 'The robot'], c: 0 },
      { q: 'What do aliens put on their burgers?', a: ['Space ketchup', 'Cheese (from the moon)', 'Earthlings'], c: 1 }
    ]);
    return { caller: 'Radio KCHAOS 101.5', portrait: '📻', text: `TRIVIA TIME! ${Q.q}`, options: Q.a.map((a, i) => ({ label: a, fn: () => { if (i === Q.c) { G.day.bonus(40, 'radio trivia'); return 'CORRECT! +$40'; } return 'WRONG! *buzzer noise*'; } })) };
  }, { good: true }),
  phoneEv('wrong_number', 'Wrong Number', 'They\'re looking for Pizza Palace. You are not Pizza Palace.', () => ({ caller: 'Hungry Stranger', text: 'Hi, is this Pizza Palace? I want a large pepperoni.', options: [
    { label: 'Yes! (lie)', fn: () => { setTimeout(() => G.customers.spawn({ special: { look: () => randomLook(), npcName: 'Pizza Guy', order: () => [{ kind: 'anyburger', fills: [] }], lines: { greet: ['Where\'s my PIZZA?!'], order: ['...fine, a burger is a round pizza.'] } } }), 5000); return 'They\'re coming over. Better serve them a "round pizza" (any burger).'; } },
    { label: 'Wrong number', fn: () => 'They hang up. Pizza Palace wins this round.' }
  ] })),
  phoneEv('ghost_call', 'Call from Beyond', 'Static... then a familiar voice: Uncle Sal, from the other side.', () => ({ caller: 'Uncle Sal 👻', portrait: '👻', text: 'Kid! It\'s Sal! The afterlife has terrible food. Anyway, I\'m proud of ya. Here\'s a little something.', options: [
    { label: 'Thanks Sal!', fn: () => { G.prog.addSpatulas(5, 'Uncle Sal'); return 'Sal sent you 5 golden spatulas from beyond! 🥄'; } },
    { label: 'Sal, you\'re a ghost!', fn: () => { G.prog.addSpatulas(5, 'Uncle Sal'); return '"Yeah yeah. Take the spatulas." 🥄'; } }
  ] }), { rarity: 'uncommon', good: true }),
  phoneEv('reservation', 'Royal Reservation', 'Someone wants to make a reservation for "The Queen of Mars".', () => ({ caller: 'Royal Secretary', text: 'Her Majesty the Queen of Mars requests a table. Immediately.', options: [
    { label: 'Of course!', fn: () => { setTimeout(() => G.events.trigger('alien'), 6000); return 'A royal(?) alien is on their way!'; } },
    { label: 'We\'re fully booked', fn: () => 'The secretary gasps in Martian.' }
  ] }), { minDay: 2 }),
  phoneEv('supplier', 'Shady Supplier', 'A guy offers "premium meat" for cheap. Very cheap. Suspiciously cheap.', () => ({ caller: 'Tony "The Meat" Macaroni', text: 'Psst. Wanna buy 50 pounds of mystery meat for $10? No questions.', options: [
    { label: 'Buy it', fn: () => { G.day.bonus(-10, 'mystery meat'); G.day.today.ingredients = 0; G.day.freeIngredients = true; if (chance(0.5)) setTimeout(() => G.events.trigger('rat'), 5000); return 'Ingredients are FREE today! (Something in the box squeaked.)'; } },
    { label: 'No way', fn: () => 'Tony is disappointed but understanding.' }
  ] }), { minDay: 2 }),
  phoneEv('landlord', 'The Landlord', 'Your landlord is calling. That\'s never good.', () => ({ caller: 'Landlord Larry', portrait: '🏢', text: 'Hey. So. About the rent. I heard there was a goat. And a fire. And a UFO.', options: [
    { label: 'Beg for mercy', fn: () => { if (chance(0.6)) { G.day.today.ingredients = Math.max(0, G.day.today.ingredients - 20); return 'Larry takes pity. $20 discount today.'; } G.day.today.damages += 15; return 'Larry: "Begging costs $15." What.'; } },
    { label: 'Offer free burgers', fn: () => { G.day.today.damages = Math.max(0, G.day.today.damages - 10); return 'Larry loves burgers. Damages reduced!'; } }
  ] }), { minDay: 2 }),

  // ---------- SCRIPTED SET PIECES ----------
  {
    id: 'ufo', name: 'UFO Abduction!', icon: '🛸', cat: 'scripted', rarity: 'rare', minDay: 2, needsCustomer: true, news: 'CUSTOMER ABDUCTED, RETURNED "SLIGHTLY DIFFERENT"',
    desc: 'A UFO hovers outside and beams up a customer. They\'ll be back. Probably.',
    start(ev) {
      const c = pick(seated().filter((x) => x.state !== 'eat')); if (!c) return cancel(ev);
      ev.data.c = c; ev.data.prev = c.state; c.state = 'abducted'; G.ui.removeTicket(c);
      const u = D.ufo(); u.position.set(0, 14, 16); G.world.dyn.add(u); ev.data.u = u;
      G.audio.play('theremin'); G.audio.play('zap');
    },
    update(ev, dt) {
      const u = ev.data.u, c = ev.data.c, t = ev.t;
      u.position.y = t < 2 ? 14 - t * 3.5 : 7; u.rotation.y += dt * 2;
      u.userData.lights.forEach((l, i) => { l.material.emissiveIntensity = Math.sin(t * 10 + i) > 0 ? 4 : 0.5; });
      u.userData.beam.visible = t > 2 && t < 6;
      if (c.dead) { if (t > 8) ev.resolve(true); return; }
      const n = c.npc;
      if (t > 2.2 && t < 6) { n.pose = 'float'; n.gesture = 'panic'; n.root.position.y += dt * 1.1; n.root.rotation.y += dt * 4; if (Math.random() < dt * 30) G.fx.spawn('sparkle', n.root.position.clone().setY(n.root.position.y + 0.8), { color: [0.6, 1, 0.8] }); }
      if (t >= 6 && !ev.data.hidden) { ev.data.hidden = true; n.setVisible(false); G.audio.play('zap'); }
      if (t > 8 && u.position.y < 30) u.position.y += dt * 12;
      if (t > 16 && !ev.data.back) {
        ev.data.back = true;
        n.setVisible(true); n.root.position.set(0, 0, 6.3); n.pose = 'stand'; n.gesture = null; n.dizzy = 5; n.mood = 'dizzy';
        c.path = c.pathToTable(c.table); c.state = 'returning';
        c.onArrive = () => { c.npc.pose = 'sit'; c.npc.root.rotation.y = Math.PI; c.state = ev.data.prev; c.patience = 1; if (c.order) G.ui.addTicket(c); c.say('I... have seen things. Anyway, my order?', 'surprised', 3); ev.resolve(true); };
        G.world.doorSwing();
      }
      if (t > 40) ev.resolve(true);
    },
    end(ev) { ev.data.u && ev.data.u.parent && ev.data.u.parent.remove(ev.data.u); const c = ev.data.c; if (c && !c.dead && c.state === 'abducted') { c.npc.setVisible(true); c.state = ev.data.prev; } }
  },
  {
    id: 'kaiju', name: 'Kaiju Stroll', icon: '🦖', cat: 'scripted', rarity: 'rare', minDay: 3, desc: 'A giant monster is walking past outside. Everyone hides under the table. It\'s fine. It\'s FINE.', news: 'GIANT MONSTER STROLLS DOWNTOWN, STOPS FOR NOTHING',
    start(ev) { const k = D.kaiju(); k.position.set(-70, 0, 42); k.rotation.y = Math.PI / 2; G.world.dyn.add(k); ev.data.k = k; },
    update(ev, dt) {
      const k = ev.data.k; k.position.x += dt * 5;
      k.userData.legs.forEach((l, i) => (l.rotation.x = Math.sin(ev.t * 2 + i * Math.PI) * 0.5));
      if ((ev.data.step = (ev.data.step || 0) - dt) <= 0) { ev.data.step = 1.5; G.fx.addShake(0.5); G.audio.play('thud'); G.audio.play('rumble'); }
      if (Math.random() < dt * 0.2) G.audio.play('roar');
      if (k.position.x > 70) ev.resolve(true);
    },
    mods: (m) => { m.cower = true; m.patienceFrozen = true; },
    end(ev) { ev.data.k && ev.data.k.parent && ev.data.k.parent.remove(ev.data.k); }
  },
  {
    id: 'meteor', name: 'Meteor Shower', icon: '☄️', cat: 'scripted', rarity: 'uncommon', minDay: 2, desc: 'Pretty meteors streak across the sky... and one lands INSIDE.',
    start(ev) { ev.data.n = 0; },
    update(ev, dt) {
      if (ev.t < 10 && Math.random() < dt * 2) { const s = V(rand(-30, 30), 25, 40); const d = V(rand(5, 15), -8, -5).normalize().multiplyScalar(30); for (let i = 0; i < 20; i++) G.fx.spawn('ember', s.clone().addScaledVector(d, -i * 0.01), { dir: d, speed: 1, size: 8, gravity: 0, lifeMul: 1.5 }); G.audio.play('meteor'); }
      if (ev.t > 8 && !ev.data.hit) { ev.data.hit = true; const p = randDining(); G.audio.play('explosion', { pos: p }); G.fx.addShake(1); G.post.doFlash(0.7, [1, 0.8, 0.5]); G.fx.burst('spark', p.clone().setY(0.3), 40, { spread: 0.3 }); G.hazards.spawnFire(p.clone().setY(0.05), 0.6); G.hazards.spawnMess('scorch', p, { r: 0.6 }); G.ui.toast('☄️ A METEOR CRASHED THROUGH THE ROOF!', 'bad'); }
      if (ev.t > 12) ev.resolve(true);
    }
  },
  {
    id: 'tornado', name: 'Indoor Tornado', icon: '🌪️', cat: 'scripted', rarity: 'rare', minDay: 4, hard: true, desc: 'A small but VERY determined tornado is touring the dining room.',
    start(ev) { const t = D.tornadoMesh(); t.position.copy(randDining()); G.world.dyn.add(t); ev.data.t = t; ev.data.target = randDining(); G.audio.setLoop('wind', 0.4); },
    update(ev, dt) {
      const t = ev.data.t; const p = t.position;
      if (p.distanceTo(ev.data.target) < 0.4) ev.data.target = randDining();
      p.add(ev.data.target.clone().sub(p).setY(0).normalize().multiplyScalar(dt * 1.6));
      t.userData.layers.forEach((l, i) => { l.rotation.y += dt * (6 + i); l.position.x = Math.sin(ev.t * 3 + i * 0.5) * 0.05 * i; });
      if (Math.random() < dt * 30) G.fx.spawn('smoke', p.clone().setY(rand(0.2, 2.5)), { speed: 2, color: [0.6, 0.6, 0.6] });
      for (const c of G.customers.all) if (!c.npc.rag && c.pos.distanceTo(p) < 0.9 && !c._tor) { c._tor = 1; setTimeout(() => (c._tor = 0), 3000); c.npc.ragdoll(V(rand(-3, 3), 5, rand(-3, 3)), 4); c.say('WHEEEEE!', 'surprised'); }
      for (const it of G.items.list) if ((it.state === 'world' || it.state === 'slot') && it.group.position.distanceTo(p) < 1.0 && !it.def.tool) { if (it.slot) { it.slot.item = null; it.slot = null; } it.state = 'world'; it.asleep = false; it.vel.set(rand(-4, 4), 5, rand(-4, 4)); it.spin.set(10, 10, 10); }
      const pp = G.player.pos; if (Math.hypot(pp.x - p.x, pp.z - p.z) < 0.8) { G.player.vel.add(V(rand(-6, 6), 0, rand(-6, 6))); G.fx.addShake(0.3); }
      if (ev.t > 16) { G.hazards.spawnMess('feathers', p.clone()); G.hazards.spawnMess('mud', randDining()); ev.resolve(true); }
    },
    end(ev) { ev.data.t && ev.data.t.parent && ev.data.t.parent.remove(ev.data.t); G.audio.setLoop('wind', 0); }
  },
  {
    id: 'fan_liftoff', name: 'Ceiling Fan Liftoff', icon: '🚁', cat: 'scripted', rarity: 'rare', minDay: 3, desc: 'One of the ceiling fans unscrewed itself and is now a drone. Duck!',
    start(ev) { const f = pick(G.world.fans); ev.data.f = f; ev.data.home = f.position.clone(); G.audio.play('clang'); },
    update(ev, dt) {
      const f = ev.data.f, t = ev.t;
      f.userData.blades.rotation.y += dt * 25;
      if (t < 15) { f.position.set(Math.cos(t * 0.8) * 4.5, 2.6 + Math.sin(t * 2) * 0.4, 2.4 + Math.sin(t * 1.1) * 2.5); f.rotation.z = Math.sin(t * 3) * 0.3; if (Math.random() < dt * 4) G.audio.play('whoosh', { pos: f.position }); for (const c of G.customers.all) if (!c.npc.rag && c.npc.headWorld(V()).distanceTo(f.position.clone().setY(f.position.y - 0.5)) < 1 && !c._fan) { c._fan = 1; setTimeout(() => (c._fan = 0), 3000); c.npc.ragdoll(V(rand(-3, 3), 2, rand(-3, 3))); G.audio.play('bonk', { pos: c.pos }); } }
      else { f.position.lerp(ev.data.home, dt * 3); f.rotation.z *= 0.9; if (f.position.distanceTo(ev.data.home) < 0.05) ev.resolve(true); }
    },
    end(ev) { if (ev.data.f) { ev.data.f.position.copy(ev.data.home); ev.data.f.rotation.z = 0; } },
    mods: (m) => { m.cower = true; }
  },
  {
    id: 'food_fight', name: 'FOOD FIGHT!', icon: '🍅', cat: 'scripted', rarity: 'uncommon', minDay: 3, desc: 'The customers started throwing food at each other. Nobody knows who started it (it was Kevin).', news: 'Food fight erupts; Kevin blamed',
    canStart: () => seated().length >= 2,
    update(ev, dt) {
      if (ev.t < 12 && (ev.data.cd = (ev.data.cd || 0) - dt) <= 0) {
        ev.data.cd = 0.45;
        const S = seated(); if (S.length < 2) return;
        const a = pick(S), b = pick(S.filter((x) => x !== a));
        const from = a.npc.headWorld(V()); const to = b.npc.headWorld(V());
        const it = G.items.spawn(pick(['tomato', 'bun', 'lettuce', 'cheese', 'bread']));
        it.npcThrown = true;
        const dir = to.clone().sub(from); const dist = dir.length(); dir.normalize();
        G.items.throwItem(it, from.addScaledVector(dir, 0.4), dir, Math.min(9, 3 + dist * 1.4));
        a.npc.gesture = 'cheer'; G.audio.play('whoosh', { pos: a.pos });
        setTimeout(() => { if (!it.dead && it.state !== 'gone') G.items.remove(it); }, 6000);
      }
      if (ev.t > 13) { for (let i = 0; i < 3; i++) G.hazards.spawnMess(pick(['ketchup', 'mud', 'popcorn']), randDining()); ev.resolve(true); }
    }
  },
  modEv('flash_mob', 'Flash Mob', '🕺', 'Everyone stands up and dances in perfect sync. Including people who just walked in.', 18, (m) => { m.dance = true; m.patienceFrozen = true; m.music = 'disco'; m.discoLights = true; m.tipMul *= 1.3; }, { good: true, rarity: 'uncommon', start: (ev) => { ev.data.d = []; for (let i = 0; i < 4; i++) { const e = extraNPC(randomLook(), V(rand(-1.5, 1.5), 0, rand(1.8, 3.2))); e.npc.gesture = 'dance'; ev.data.d.push(e); } G.fx.burst('confetti', V(0, 2.5, 2.5), 60, { spread: 1 }); }, end: (ev) => { ev.data.d && ev.data.d.forEach((e) => e.poof()); } }),
  {
    id: 'proposal', name: 'Marriage Proposal', icon: '💍', cat: 'scripted', rarity: 'uncommon', minDay: 2, needsCustomer: true, desc: 'Someone is proposing! Bring the cake from the counter to their table before the moment passes!',
    objective: (ev) => `💍 Bring the cake to table ${ev.data.c ? ev.data.c.table.id : '?'}! ⏳${Math.max(0, Math.ceil(45 - ev.t))}s`, xp: 25, reward: 0, duration: 45, successText: 'SHE SAID YES! (because of the cake)', failText: 'No cake... she said "let me think about it" 💔', failRep: 3,
    start(ev) {
      const c = pick(seated().filter((x) => x.state !== 'eat')); if (!c) return cancel(ev);
      ev.data.c = c;
      const p = extraNPC(randomLook(), c.table.chair.clone().add(V(0.7, 0, 0.3)));
      p.npc.gesture = 'kneel'; p.npc.root.rotation.y = -Math.PI / 2 - 0.3; ev.data.p = p;
      const cake = G.items.spawn('cake'); const sl = G.surfaces.find((s) => s.name === 'counterR').slots.find((s) => !s.item) || G.surfaces[0].slots[0]; G.items.placeInSlot(cake, G.surfaces.find((s) => s.name === 'counterR'), sl); ev.data.cake = cake;
      c.say('Oh my gosh!!!', 'surprised', 3);
      const orig = c.special;
      c.special = { ev, prompt: (cc, ctx) => (ctx.held === ev.data.cake ? { text: '💍 Present the cake!', hot: true } : undefined), interact: (cc, ctx) => { if (ctx.held === ev.data.cake) { G.player.release(); G.items.remove(ev.data.cake); G.audio.play('applause'); G.fx.burst('confetti', cc.npc.headWorld(V()), 80, { spread: 0.5 }); G.fx.burst('heart', cc.npc.headWorld(V()), 20, { spread: 0.4 }); cc.say('YES!!! A THOUSAND TIMES YES!', 'happy', 3); G.day.bonus(40, 'proposal tip 💍', cc.npc.headWorld(V())); ev.data.p.npc.gesture = 'cheer'; ev.resolve(true); return true; } } };
      ev.data.orig = orig;
    },
    update(ev) { if (ev.data.c && ev.data.c.dead) ev.resolve(false); },
    end(ev, ok) { if (ev.data.c && !ev.data.c.dead) ev.data.c.special = ev.data.orig; if (!ok) { G.audio.play('sadtrombone'); } ev.data.p && setTimeout(() => ev.data.p.poof(), ok ? 3000 : 500); if (ev.data.cake && ev.data.cake.state !== 'gone') G.items.remove(ev.data.cake); }
  },
  {
    id: 'birthday', name: 'Birthday Party', icon: '🎂', cat: 'scripted', rarity: 'common', minDay: 1, needsCustomer: true, desc: 'It\'s a customer\'s birthday! Bring them the cake from the counter for a big tip.',
    objective: (ev) => `🎂 Bring the birthday cake to table ${ev.data.c ? ev.data.c.table.id : '?'}! ⏳${Math.max(0, Math.ceil(50 - ev.t))}s`, xp: 20, duration: 50, successText: 'Happy birthday! Everyone sang (badly).', failText: 'No cake. Saddest birthday ever.', failRep: 2,
    start(ev) {
      const c = pick(seated().filter((x) => x.state !== 'eat')); if (!c) return cancel(ev);
      ev.data.c = c;
      const surf = G.surfaces.find((s) => s.name === 'counterL');
      const sl = surf.slots.find((s) => !s.item); if (!sl) return cancel(ev);
      const cake = G.items.spawn('cake'); G.items.placeInSlot(cake, surf, sl); ev.data.cake = cake;
      c.say('It\'s my BIRTHDAY today!', 'happy', 3);
      ev.data.orig = c.special;
      c.special = { ev, prompt: (cc, ctx) => (ctx.held === ev.data.cake ? { text: '🎂 Give the birthday cake!', hot: true } : undefined), interact: (cc, ctx) => { if (ctx.held === ev.data.cake) { G.player.release(); G.items.remove(ev.data.cake); for (const o of G.customers.all) { o.npc.gesture = 'cheer'; G.audio.babble({ pitch: o.npc.look.voice, n: 8, pos: o.pos, mood: 'happy' }); } G.fx.burst('confetti', cc.npc.headWorld(V()), 80, { spread: 0.5 }); G.day.bonus(30, 'birthday tip 🎂', cc.npc.headWorld(V())); ev.resolve(true); return true; } } };
    },
    update(ev) { if (ev.data.c && ev.data.c.dead) ev.resolve(false); },
    end(ev, ok) { if (ev.data.c && !ev.data.c.dead) ev.data.c.special = ev.data.orig; if (ev.data.cake && ev.data.cake.state !== 'gone') G.items.remove(ev.data.cake); }
  },
  {
    id: 'gnome_invasion', name: 'Garden Gnome Invasion', icon: '🍄', cat: 'scripted', rarity: 'uncommon', minDay: 2, desc: 'Gnomes appeared everywhere. They move when you\'re not looking. Collect them ($5 each)!',
    objective: (ev) => fmtObj('🍄 Collect the gnomes!', ev.data.got || 0, 6), duration: 60, xp: 20, timeoutSuccess: true, successText: 'Gnomes collected! They\'re... watching from the trash now.',
    start(ev) { ev.data.g = []; for (let i = 0; i < 6; i++) { const p = randFloor(); ev.data.g.push(G.items.spawn('gnome', {}, p)); } G.audio.play('magic'); },
    on: { gnomeCollected: (ev) => { ev.data.got = (ev.data.got || 0) + 1; if (ev.data.got >= 6) ev.resolve(true); } },
    update(ev, dt) {
      const cam = G.camera; const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      for (const g of ev.data.g) { if (g.state === 'gone' || g.state === 'held') continue; const p = g.group.position; if (!fr.containsPoint(p) && Math.random() < dt * 2) { const d = G.player.pos.clone().sub(p).setY(0); if (d.length() > 1.5) { p.addScaledVector(d.normalize(), 0.4); g.group.rotation.y = Math.atan2(d.x, d.z); } } }
    },
    end(ev) { for (const g of ev.data.g) if (g.state !== 'gone') { G.fx.burst('poof', g.group.position, 4); G.items.remove(g); } }
  },
  {
    id: 'cursed_burger', name: 'Cursed Burger', icon: '😈', cat: 'scripted', rarity: 'rare', minDay: 3, hard: true, desc: 'A burnt burger came to life and it wants REVENGE. Click it 3 times (or bonk it) to exorcise.',
    objective: (ev) => fmtObj('😈 Exorcise the cursed burger!', ev.data.hits || 0, 3), xp: 25, reward: 20, successText: 'The curse is lifted! The burger is at peace.',
    start(ev) {
      const hit = (e) => { ev.data.hits = (ev.data.hits || 0) + 1; G.audio.play('magic'); G.fx.burst('magic', e.group.position, 15); e.data.knock = 1; if (ev.data.hits >= 3) ev.resolve(true); return true; };
      ev.data.e = entity({
        group: D.cursedBurger(), pos: V(0, 1.4, 5), hb: [0.5, 0.5, 0.5], hbY: 0.15, prompt: () => ({ text: '😈 EXORCISE the cursed burger!', hot: true }), click: (e) => hit(e),
        hitTest: (p, r) => p.distanceTo(ev.data.e.group.position) < 0.4 + r, onHit: () => hit(ev.data.e),
        tick: (e, dt) => {
          const p = e.group.position, pp = G.player.pos.clone().setY(1.4);
          const d = pp.clone().sub(p); const dist = d.length();
          if (e.data.knock) { e.data.knock = 0; p.addScaledVector(d.normalize(), -1.5); }
          p.addScaledVector(d.normalize(), dt * 1.3); p.y = 1.3 + Math.sin(e.t * 3) * 0.15;
          e.group.rotation.y = Math.atan2(d.x, d.z); e.group.rotation.z = Math.sin(e.t * 5) * 0.2;
          if (Math.random() < dt * 8) G.fx.spawn('darksmoke', p, { size: 0.4 });
          if (dist < 0.6 && !(e.data.cd > 0)) { e.data.cd = 2; G.post.hurt(0.7); G.fx.addShake(0.4); G.audio.play('roar'); if (G.player.held && !G.player.held.def.tool) G.player.throwHeld(0.3); G.day.rep(-1); p.addScaledVector(d, -2); }
          e.data.cd = (e.data.cd || 0) - dt;
        }
      });
      G.audio.play('roar');
    },
    end(ev) { if (ev.data.e) { G.fx.burst('poof', ev.data.e.group.position, 10); ev.data.e.dispose(); } }
  },
  {
    id: 'bowling', name: 'Rogue Bowling Ball', icon: '🎳', cat: 'scripted', rarity: 'uncommon', minDay: 2, desc: 'A bowling ball rolled in from the street. The customers are pins now.',
    start(ev) {
      ev.data.hits = 0;
      ev.data.e = entity({ group: D.bowlingBall(), pos: V(0, 0, 6.6), tick: (e, dt) => {
        const p = e.group.position; p.z -= dt * 4.5; p.x += Math.sin(e.t * 1.3) * dt * 3; e.group.rotation.x -= dt * 30;
        if (Math.random() < dt * 10) G.audio.play('rumble', { pos: p });
        for (const c of G.customers.all) if (!c.npc.rag && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 0.6 && !c._bowl) { c._bowl = 1; c.npc.ragdoll(V(rand(-2, 2), 3, -4), 3); G.audio.play('bonk', { pos: c.pos }); ev.data.hits++; if (ev.data.hits >= 2) G.ui.popupWorld(c.npc.headWorld(V()), 'STRIKE! 🎳', 'gold', 1.5); }
        if (p.z < -1.0) { G.audio.play('thud', { pos: p }); G.fx.burst('poof', p, 8); ev.resolve(true); }
      } });
      G.world.doorSwing();
    },
    end(ev) { ev.data.e && ev.data.e.dispose(); }
  },
  {
    id: 'money_rain', name: 'Money Rain', icon: '💸', cat: 'scripted', rarity: 'uncommon', good: true, desc: 'Money is falling from the ceiling! Run around and grab it!', news: 'Money falls from ceiling at diner; nobody asks questions',
    objective: (ev) => `💸 Grab the falling cash! (+$${ev.data.got || 0})`, duration: 14, timeoutSuccess: true, xp: 10,
    start(ev) { ev.data.got = 0; ev.data.bills = []; },
    update(ev, dt) {
      if (ev.t < 11 && Math.random() < dt * 6) {
        const pos = randFloor().setY(3.4);
        const bill = new THREE.Mesh(cachedGeo('billGeo', () => new THREE.PlaneGeometry(0.16, 0.08)), mat('#7fc96b', { side: THREE.DoubleSide, rough: 0.8 }));
        bill.position.copy(pos); G.world.dyn.add(bill);
        ev.data.bills.push({ m: bill, vy: -0.6, ph: rand(0, 6) });
      }
      const pp = G.player.pos;
      for (const b of ev.data.bills) {
        if (b.gone) continue;
        b.m.position.y = Math.max(0.02, b.m.position.y + b.vy * dt); b.m.position.x += Math.sin(G.time * 2 + b.ph) * dt * 0.3; b.m.rotation.set(Math.sin(G.time * 3 + b.ph), G.time + b.ph, Math.cos(G.time * 2 + b.ph) * 0.5);
        if (Math.hypot(b.m.position.x - pp.x, b.m.position.z - pp.z) < 0.9) { b.gone = true; b.m.parent.remove(b.m); const v = randInt(1, 4); ev.data.got += v; G.day.bonus(v, '', b.m.position.clone().setY(1.2)); G.audio.play('coin', { pitch: rand(0.9, 1.3) }); G.fx.burst('coin', b.m.position, 4); }
      }
    },
    end(ev) { for (const b of ev.data.bills) if (!b.gone && b.m.parent) b.m.parent.remove(b.m); }
  },
  {
    id: 'bubble_party', name: 'Bubble Machine', icon: '🫧', cat: 'scripted', rarity: 'common', good: true, desc: 'A bubble machine turned on by itself. Pop bubbles for spare change!',
    objective: (ev) => `🫧 Pop bubbles for cash! (${ev.data.popped || 0} popped)`, duration: 22, timeoutSuccess: true, xp: 10,
    start(ev) { ev.data.popped = 0; ev.data.list = []; },
    update(ev, dt) {
      if (ev.t < 18 && Math.random() < dt * 2.5 && ev.data.list.filter((e) => !e.dead).length < 14) {
        const g = new THREE.Group();
        mesh(sphere(0.18, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#e0f7ff', roughness: 0, transparent: true, opacity: 0.35, iridescence: 1, iridescenceIOR: 1.4, clearcoat: 1, depthWrite: false }), 0, 0, 0, { parent: g, cast: false });
        const e = entity({ group: g, pos: randFloor().setY(0.8), hb: [0.45, 0.45, 0.45], hbY: 0, prompt: () => ({ text: '🫧 POP!', hot: true }),
          click: (en) => { G.audio.play('pop', { pitch: rand(1, 1.6) }); G.fx.burst('bubble', en.group.position, 6, { size: 0.5 }); G.day.bonus(1, '', en.group.position.clone()); ev.data.popped++; en.dispose(); return true; },
          tick: (en, dt2) => { en.group.position.y += dt2 * 0.25; en.group.position.x += Math.sin(en.t + en.group.id) * dt2 * 0.3; if (en.group.position.y > 3.2) en.dispose(); } });
        ev.data.list.push(e);
      }
    },
    end(ev) { ev.data.list.forEach((e) => e.dispose()); }
  },
  {
    id: 'mystery_box', name: 'Mystery Delivery', icon: '📦', cat: 'scripted', rarity: 'common', good: true, desc: 'A package arrived at the door. No return address. Open it?',
    start(ev) { ev.data.it = G.items.spawn('package', {}, V(rand(-0.6, 0.6), 0, 6.0)); G.world.doorSwing(); G.ui.toast('📦 A mystery package was delivered at the front door!', 'small'); },
    on: { packageOpened: (ev) => ev.resolve(true) },
    update(ev) { if (ev.t > 60) ev.resolve(true); },
    end(ev) { if (ev.data.it && ev.data.it.state !== 'gone' && ev.t > 59) G.items.remove(ev.data.it); }
  },
  {
    id: 'back_delivery', name: 'Back Door Delivery', icon: '🚚', cat: 'scripted', rarity: 'common', good: true, desc: 'The delivery guy dropped a box at the back door and ran away screaming.',
    start(ev) { ev.data.it = G.items.spawn('package', {}, V(8.2, 0, -4.0)); G.audio.play('door'); G.ui.toast('🚚 A package appeared at the back door!', 'small'); },
    on: { packageOpened: (ev) => ev.resolve(true) },
    update(ev) { if (ev.t > 60) ev.resolve(true); }
  },
  {
    id: 'lucky_penny', name: 'Lucky Penny', icon: '🪙', cat: 'scripted', rarity: 'uncommon', good: true, desc: 'A shiny penny on the floor. Pick it up for luck (tips +50% for a while)!',
    start(ev) { ev.data.it = G.items.spawn('coins', { value: 1 }, randFloor()); G.ui.toast('🪙 You spot a lucky penny on the floor!', 'small'); },
    on: { coinCollected: (ev) => { G.events.trigger('lucky_streak'); ev.resolve(true); } },
    update(ev) { if (ev.t > 45) ev.resolve(true); },
    end(ev) { if (ev.data.it && ev.data.it.state !== 'gone') G.items.remove(ev.data.it); }
  },
  {
    id: 'haunted_register', name: 'Haunted Cash Register', icon: '💰', cat: 'scripted', rarity: 'uncommon', good: true, desc: 'The register is possessed and spitting coins everywhere. Free money!',
    start(ev) { ev.data.n = 0; G.audio.play('ghost'); },
    update(ev, dt) { if (ev.data.n < 10 && Math.random() < dt * 4) { ev.data.n++; const it = G.items.spawn('coins', { value: randInt(2, 5) }, V(-4.7, 1.3, -1.6)); it.vel.set(rand(-2, 2), 2.5, rand(0.5, 2.5)); it.asleep = false; G.audio.play('coin'); } if (ev.t > 30) ev.resolve(true); }
  },
  {
    id: 'helpful_stranger', name: 'Helpful Stranger', icon: '😇', cat: 'scripted', rarity: 'uncommon', good: true, desc: 'A mysterious hero walks in, cleans EVERYTHING, and leaves without a word.',
    start(ev) { const e = extraNPC(presetLook('chef'), V(0, 0, 6.3), { speed: 3 }); e.path = [V(0, 0, 3), V(-3, 0, 2.5), V(3, 0, 2.5), V(0, 0, 6.3), V(0, 0, 9)]; e.onArrive = (x) => x.poof(); ev.data.e = e; },
    update(ev, dt) { if (ev.t > 2 && !ev.data.done) { ev.data.done = true; for (const m of [...G.hazards.messes]) m.clean(); for (const f of [...G.hazards.fires]) f.extinguish(); G.ui.toast('😇 A stranger cleaned the whole place!', 'good'); } if (ev.t > 10) ev.resolve(true); }
  },
  {
    id: 'sneeze', name: 'Mega Sneeze', icon: '🤧', cat: 'scripted', rarity: 'common', needsCustomer: true, desc: 'A customer sneezed so hard they launched backwards.',
    start(ev) { const c = pick(seated()); if (!c) return cancel(ev); ev.data.c = c; c.npc.mood = 'surprised'; G.audio.play('sneeze', { pos: c.pos }); setTimeout(() => { if (c.dead) return; c.npc.ragdoll(V(0, 3, 4), 2); G.fx.burst('water', c.npc.headWorld(V()), 20, { speed: 2 }); G.hazards.spawnMess('slime', c.pos.clone().add(V(0, 0, -1)), { r: 0.3 }); for (const o of G.customers.all) if (o !== c && Math.random() < 0.6) o.say('Bless you!', 'happy', 1.5); }, 450); },
    update(ev) { if (ev.t > 3) ev.resolve(true); }
  },
  modEv('hiccups', 'Contagious Hiccups', '😵', 'Everyone has the hiccups. *HIC*', 20, () => {}, { update: (ev, dt) => { for (const c of G.customers.all) if (Math.random() < dt * 0.5) { G.audio.play('hiccup', { pos: c.pos }); c.npc.squashV += 4; G.fx.spawn('bubble', c.npc.headWorld(V()), { size: 0.5 }); } } }),
  modEv('yawn_chain', 'Yawn Chain', '🥱', 'One yawn started it. Now everyone is sleepy and VERY patient.', 20, (m) => { m.patienceMul *= 0.4; }, { good: true, update: (ev, dt) => { for (const c of G.customers.all) if (Math.random() < dt * 0.3) { c.npc.mood = 'sleepy'; c.npc.emote('zzz'); } } }),
  modEv('haunting', 'Haunting Hour', '👻', 'The lights flicker. Things float. Somebody laughs. Nobody is there.', 20, (m) => { m.lights = 0.4 + Math.random() * 0.6; m.music = 'spooky'; m.grade.tint = [0.9, 0.95, 1.1]; }, { rarity: 'uncommon', minDay: 2, update: (ev, dt) => { if (Math.random() < dt * 0.5) G.audio.play('ghost'); if (Math.random() < dt * 0.4) { const it = pick(G.items.list.filter((i) => i.state === 'slot' || (i.state === 'world' && i.asleep && !i.def.tool))); if (it) { if (it.slot) { it.slot.item = null; it.slot = null; } it.state = 'world'; it.asleep = false; it.vel.set(rand(-0.5, 0.5), 3, rand(-0.5, 0.5)); it.spin.set(rand(-3, 3), rand(-3, 3), 0); } } } }),
  {
    id: 'time_loop', name: 'Time Loop', icon: '🔁', cat: 'scripted', rarity: 'legendary', good: true, minDay: 3, desc: 'Déjà vu. The clock rewound two hours. More time to make money!', news: 'Diner caught in time loop; "it\'s Tuesday again"',
    start(ev) { G.day.clock = Math.max(0, G.day.clock - 0.17); G.post.doFlash(0.9, [0.7, 0.8, 1]); G.audio.play('magic'); G.ui.toast('🔁 Déjà vu... the clock went back 2 hours!', 'good'); },
    update(ev) { if (ev.t > 2) ev.resolve(true); }
  },
  {
    id: 'moon_visit', name: 'The Moon Visits', icon: '🌝', cat: 'scripted', rarity: 'legendary', good: true, minDay: 2, desc: 'The Moon came down to look through the window. It has googly eyes. It approves.', news: 'MOON VISITS DINER, GIVES THUMBS UP',
    start(ev) {
      const g = new THREE.Group();
      mesh(sphere(6, 32, 24), mat('#e9e4d4', { rough: 0.9, emissive: '#3a3830', ei: 0.4 }), 0, 0, 0, { parent: g });
      for (let i = 0; i < 8; i++) mesh(sphere(rand(0.4, 1.0), 12, 8), mat('#cfc8b4', { rough: 1 }), rand(-4, 4), rand(-4, 4), 5.3, { parent: g, s: [1, 1, 0.3] });
      for (const s of [-1, 1]) { mesh(sphere(1.3, 18, 14), mat('#ffffff', { physical: true, clearcoat: 1, rough: 0.2 }), s * 2, 1.2, 5.4, { parent: g, s: [1, 1, 0.5] }); mesh(new THREE.CircleGeometry(0.6, 16), new THREE.MeshBasicMaterial({ color: '#111' }), s * 2, 0.8, 6.06, { parent: g }); }
      mesh(new THREE.TorusGeometry(1.6, 0.18, 8, 24, Math.PI), mat('#5a5040'), 0, -1.5, 5.6, { parent: g, rz: Math.PI });
      g.position.set(0, -10, 34); G.world.dyn.add(g); ev.data.g = g;
      G.audio.play('magic');
    },
    update(ev, dt) { const g = ev.data.g; g.position.y = ev.t < 4 ? -10 + ev.t * 4 : ev.t > 16 ? 6 + (ev.t - 16) * 6 : 6 + Math.sin(ev.t) * 0.3; for (const c of G.customers.all) { c.npc.lookTarget = g.position; if (Math.random() < dt * 0.3) c.npc.gesture = 'wave'; } if (ev.t > 20) { G.prog.addSpatulas(5, 'the Moon'); ev.resolve(true); } },
    mods: (m) => { m.patienceFrozen = true; },
    end(ev) { ev.data.g && ev.data.g.parent && ev.data.g.parent.remove(ev.data.g); }
  },
  {
    id: 'free_ingredients', name: 'Supplier Mix-up', icon: '🚛', cat: 'scripted', rarity: 'uncommon', good: true, desc: 'The supplier sent double. All ingredients are FREE today!',
    start(ev) { G.day.today.ingredients = 0; G.day.freeIngredients = true; G.ui.toast('🚛 Ingredients are FREE today!', 'good'); },
    update(ev) { if (ev.t > 2) ev.resolve(true); }
  },
  {
    id: 'parade', name: 'Parade Outside', icon: '🎺', cat: 'scripted', rarity: 'uncommon', good: true, desc: 'A marching band is parading outside. Everyone is distracted (patience frozen).',
    start(ev) { ev.data.d = []; for (let i = 0; i < 6; i++) { const e = extraNPC(Object.assign(randomLook(), { hat: 'top', prop: 'balloon' }), V(-16 - i * 1.4, 0, 9.4 + (i % 2) * 0.6), { speed: 1.6 }); e.path = [V(18, 0, 9.4 + (i % 2) * 0.6)]; e.onArrive = (x) => x.dispose(); e.npc.gesture = 'cheer'; ev.data.d.push(e); } },
    update(ev, dt) { if (Math.random() < dt * 3) { G.audio.tone(pick([392, 440, 494, 523, 587]), 0.25, { type: 'square', gain: 0.05, pos: V(0, 0, 9.5) }); G.fx.spawn('confetti', V(rand(-8, 8), 3, 9.5), {}); } if (ev.t > 18) ev.resolve(true); },
    mods: (m) => { m.patienceFrozen = true; },
    end(ev) { ev.data.d.forEach((e) => e.dispose()); }
  }
];

// expose helper for other modules
export { entity, extraNPC };
