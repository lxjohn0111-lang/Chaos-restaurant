// Chaos event manager: schedules random events, tracks objectives, applies global modifiers.
import * as THREE from 'three';
import { G, defaultMods } from '../core/state.js';
import { rand, pick, chance, weightedPick, clamp, fmtMoney } from '../core/util.js';
import { EVENT_DEFS } from './eventdefs.js';

const RARITY_W = { common: 1, uncommon: 0.6, rare: 0.32, legendary: 0.09 };

export const events = {
  active: [], listeners: {}, schedT: 12, recent: [], headline: '', tickerText: '', phoneRinging: null, count: 0, forcedQueue: [],
  get defs() { return EVENT_DEFS; },
  byId(id) { return EVENT_DEFS.find((d) => d.id === id); },
  on(name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); },
  emit(name, data = {}) {
    (this.listeners[name] || []).forEach((f) => f(data));
    for (const ev of this.active) { const h = ev.def.on && ev.def.on[name]; if (h) h(ev, data); }
    G.tutorial && G.tutorial.onEvent && G.tutorial.onEvent(name, data);
  },
  reset() {
    for (const ev of [...this.active]) this.end(ev, null, true);
    this.active = [];
    this.schedT = (G.day.day <= 1 ? 14 : rand(9, 14));
    this.phoneRinging = null;
    G.mods = defaultMods();
    G.ui && G.ui.updateObjectives([]);
  },

  maxObjectives() { const d = G.day.day; return d <= 2 ? 1 : d <= 5 ? 2 : 3; },
  objectiveCount() { return this.active.filter((e) => e.def.objective).length; },
  modCount() { return this.active.filter((e) => e.def.cat === 'modifier').length; },

  pickDef() {
    const d = G.day.day;
    const disc = G.save.data.meta.discovered;
    const lucky = G.day.has('lucky') || !!G.world.decor.luckycat;
    // curated hook for brand new players
    if (d === 1 && this.count === 0 && !disc.alien) return this.byId('alien');
    if (this.forcedQueue.length) return this.byId(this.forcedQueue.shift());
    const objFull = this.objectiveCount() >= this.maxObjectives();
    const modFull = this.modCount() >= (d >= 8 ? 2 : 1);
    const cands = EVENT_DEFS.filter((e) => {
      if ((e.minDay || 1) > d) return false;
      if (this.active.some((a) => a.def.id === e.id || (e.group && a.def.group === e.group))) return false;
      if (this.recent.includes(e.id)) return false;
      if (e.objective && objFull) return false;
      if (e.cat === 'modifier' && modFull) return false;
      if (e.cat === 'phone' && this.phoneRinging) return false;
      if (e.needsCustomer && !G.customers.all.some((c) => c.state === 'waitFood' || c.state === 'wantOrder')) return false;
      if (e.needsTable && !G.customers.freeTables().length) return false;
      if (e.canStart && !e.canStart()) return false;
      return true;
    });
    return weightedPick(cands, (e) => {
      let w = (e.weight ?? 1) * RARITY_W[e.rarity || 'common'];
      if (!disc[e.id]) w *= 1.7;
      if (lucky) w *= e.good ? 1.5 : 0.85;
      if (d <= 2 && e.hard) w *= 0.3;
      return w;
    });
  },

  update(dt) {
    // schedule
    if (G.day.phase === 'open' && !(G.tutorial && G.tutorial.active)) {
      this.schedT -= dt;
      if (this.schedT <= 0) {
        const d = G.day.day;
        const base = Math.max(9, 22 - d * 1.2);
        this.schedT = rand(base * 0.7, base * 1.25);
        const def = this.pickDef();
        if (def) this.trigger(def);
      }
    }
    // active
    for (const ev of [...this.active]) {
      ev.t += dt;
      try { ev.def.update && ev.def.update(ev, dt); } catch (e) { console.error('event update error', ev.def.id, e); this.end(ev, false, true); continue; }
      if (ev.def.duration && ev.t >= ev.def.duration && !ev.ended) this.end(ev, ev.def.objective ? (ev.def.timeoutSuccess ?? false) : true);
    }
    // phone ringing
    if (this.phoneRinging) {
      const pr = this.phoneRinging;
      pr.t += dt;
      if (pr.t > pr.next) { pr.next = pr.t + 1.6; G.audio.play('phone', { pos: G.world.equip.phone.position }); const hs = G.world.equip.phone.userData.handset; hs.rotation.z = 0.2; setTimeout(() => (hs.rotation.z = 0), 200); }
      if (pr.t > 22) { this.phoneRinging = null; G.ui.toast('📞 Missed call...', 'small'); this.end(pr.ev, false); }
    }
    // modifiers
    const m = defaultMods();
    for (const ev of this.active) if (ev.def.mods) ev.def.mods(m, ev);
    if (G.tutorial && G.tutorial.active) { /* calm */ }
    G.mods = m;
    G.ui.updateObjectives(this.active);
  },

  trigger(def, opts = {}) {
    if (typeof def === 'string') def = this.byId(def);
    if (!def) return null;
    const ev = { def, t: 0, data: {}, opts, ended: false, progress: 0, target: 0 };
    ev.resolve = (ok = true) => this.end(ev, ok);
    this.active.push(ev);
    this.count++;
    this.recent.push(def.id); if (this.recent.length > 8) this.recent.shift();
    try { def.start && def.start(ev); } catch (e) { console.error('event start error', def.id, e); this.end(ev, false, true); return null; }
    if (ev.ended) return ev;
    G.prog.discover(def);
    G.day.today.events = (G.day.today.events || 0) + 1;
    G.day.today.eventsList && G.day.today.eventsList.push(def.icon);
    G.prog.stat('events', 1);
    this.headline = def.news || `${def.name.replace(/!/g, '')} at ${G.save.data.profile.name}!`;
    this.tickerText = pick(['Witnesses describe it as "very weird".', 'Experts are baffled.', 'Local goat unavailable for comment.', 'More at 11.', 'Health inspector "concerned".', 'Burgers reportedly still delicious.']);
    if (!opts.silent) {
      G.ui.eventBanner(def);
      G.audio.play(def.good ? 'stinger_good' : def.cat === 'modifier' || def.rarity === 'legendary' ? 'stinger_weird' : 'stinger_weird');
    }
    return ev;
  },

  end(ev, success, silent = false) {
    if (ev.ended) return;
    ev.ended = true;
    this.active = this.active.filter((e) => e !== ev);
    try { ev.def.end && ev.def.end(ev, success); } catch (e) { console.error('event end error', ev.def.id, e); }
    if (silent || success === null) return;
    if (ev.def.objective) {
      if (success) {
        const xp = ev.def.xp ?? 15;
        G.prog.addXP(xp);
        const cash = ev.def.reward ?? 0;
        if (cash) G.day.bonus(cash, ev.def.name.replace(/!/g, ''));
        G.ui.toast(`✅ ${ev.def.successText || 'Chaos handled!'} <span class="xp">+${xp} XP</span>`, 'good');
        G.audio.play('stinger_good');
      } else if (success === false && ev.def.failText) {
        G.ui.toast(`❌ ${ev.def.failText}`, 'bad');
        if (ev.def.failRep) G.day.rep(-ev.def.failRep);
      }
    }
  },

  // ---------- phone ----------
  ring(ev) { this.phoneRinging = { ev, t: 0, next: 0 }; },
  answerPhone() {
    const pr = this.phoneRinging; if (!pr) return;
    this.phoneRinging = null;
    G.audio.play('pickup');
    const call = pr.ev.def.call(pr.ev);
    G.ui.dialog({ speaker: call.caller, portrait: call.portrait || '📞', text: call.text, options: call.options.map((o) => ({ label: o.label, fn: () => { const r = o.fn(pr.ev); if (r) G.ui.toast(r, 'small', 4); this.end(pr.ev, true); } })) });
  },

  // ---------- items with specials ----------
  openPackage(item) {
    const p = item.group.position.clone();
    G.items.remove(item);
    G.audio.play('pop', { pos: p });
    G.fx.burst('confetti', p.clone().setY(p.y + 0.3), 40, {});
    const roll = Math.random();
    const lucky = G.day.has('lucky') ? 0.15 : 0;
    if (roll < 0.3 + lucky) { const v = Math.round(rand(20, 60)); G.day.bonus(v, 'from the box!', p); }
    else if (roll < 0.5 + lucky) { const s = Math.round(rand(4, 12)); G.prog.addSpatulas(s, 'mystery box'); G.ui.popupWorld(p, `+${s} 🥄`, 'gold'); }
    else if (roll < 0.62) { G.ui.popupWorld(p, 'SNAKES?! no, it\'s FROGS!', 'bad'); for (let i = 0; i < 3; i++) G.hazards.spawnCritter('frog', p.clone().add(new THREE.Vector3(rand(-0.3, 0.3), 0, rand(-0.3, 0.3))), { life: 40 }); }
    else if (roll < 0.75) { G.ui.popupWorld(p, 'GLITTER BOMB! ✨', 'bad'); G.hazards.spawnMess('glitter', p); G.fx.burst('glitter', p, 80, { spread: 0.3, speed: 2 }); }
    else if (roll < 0.88) { G.ui.popupWorld(p, 'A coupon for happiness!', 'good'); this.trigger('happy_hour'); }
    else { G.ui.popupWorld(p, 'It\'s... a rubber duck. 🦆', 'gold'); G.prog.addXP(15); }
    this.emit('packageOpened', {});
  },
  collectItem(item) {
    const p = item.group.position.clone();
    if (item.type === 'gnome') { G.items.remove(item); G.audio.play('pop', { pos: p }); G.fx.burst('poof', p, 5); G.day.bonus(5, 'gnome', p); this.emit('gnomeCollected', {}); return; }
    if (item.type === 'coins') { G.items.remove(item); G.audio.play('coin'); G.fx.burst('coin', p, 10); G.day.bonus(item.value || 3, '', p); this.emit('coinCollected', {}); return; }
  }
};
