// Day cycle, economy, reputation, run upgrades and game over.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { clamp, rand, pick, chance, fmtMoney } from '../core/util.js';
import { DECOR } from '../world/world.js';

export const UPGRADES = {
  turbo_grill: { name: 'Turbo Grill', icon: '🔥', cost: 110, desc: 'Grill cooks 45% faster.' },
  nonstick: { name: 'Non-Stick Pans', icon: '🍳', cost: 70, desc: 'Eggs cook 30% faster.' },
  sneakers: { name: 'Grippy Sneakers', icon: '👟', cost: 85, desc: 'No more slipping + 10% speed.' },
  skates: { name: 'Roller Skates', icon: '🛼', cost: 180, desc: '+25% movement speed. WHEEE.', req: 'sneakers' },
  wifi: { name: 'Free WiFi', icon: '📶', cost: 140, desc: 'Customers are 20% more patient.' },
  tipjar: { name: 'Fancy Tip Jar', icon: '🫙', cost: 90, desc: '+15% tips forever (this run).' },
  sprinklers: { name: 'Fire Sprinklers', icon: '🚿', cost: 210, desc: 'Fires older than 5s get sprinkled.' },
  big_fryer: { name: 'Mega Fryer', icon: '🍟', cost: 80, desc: 'Fries cook 40% faster.' },
  turbo_mop: { name: 'Turbo Mop 3000', icon: '🧹', cost: 75, desc: 'Mop messes twice as fast.' },
  espresso: { name: 'Espresso Overclock', icon: '☕', cost: 70, desc: 'Coffee brews 3x faster.' },
  extra_table: { name: 'Extra Table', icon: '🪑', cost: 160, desc: 'One more table = more customers & money.', stack: 2 },
  neon_ads: { name: 'Neon Billboard', icon: '📣', cost: 190, desc: '+25% more customers.' },
  insurance: { name: 'Chaos Insurance', icon: '📄', cost: 150, desc: 'Damage costs halved, fires grow slower.' },
  lucky: { name: 'Lucky Horseshoe', icon: '🍀', cost: 130, desc: 'More good events, fewer bad ones.' }
};

export const day = {
  day: 1, phase: 'idle', clock: 0, length: 180, spawnT: 0, combo: 0, today: {}, goals: [], closingT: 0,
  get run() { return G.save.data.run; },
  get cash() { return this.run ? this.run.cash : 0; },
  has(id) { return !!(this.run && this.run.upgrades && this.run.upgrades[id]); },
  cozy() { let c = 0; for (const id of Object.keys(G.save.data.decor)) if (DECOR[id]) c += DECOR[id].cozy; return c; },

  newRun() {
    G.save.data.run = { day: 1, cash: 50, rep: 60, upgrades: {}, secondChanceUsed: false, earnedTotal: 0 };
    G.save.data.meta.runs++;
    G.save.write();
  },

  startDay(opts = {}) {
    if (!this.run) this.newRun();
    const R = this.run;
    this.day = R.day;
    this.phase = 'intro';
    this.freeIngredients = false;
    this.introT = opts.skipIntro ? 0.01 : 3.0;
    this.clock = 0;
    this.length = 170 + Math.min(this.day, 10) * 4;
    this.spawnT = 2.5;
    this.combo = 0;
    this.closingT = 0;
    this.today = { served: 0, angry: 0, revenue: 0, tips: 0, ingredients: 0, damages: 0, perfect: 0, xp: 0, events: 0, repStart: R.rep, earned: 0, spawned: 0, eventsList: [] };
    this.goals = G.prog.makeGoals(this.day);
    // reset the restaurant
    G.items.clearAll(true);
    for (const t of G.stations.tools) if (t.state !== 'held') G.stations.returnHome(t);
    if (G.player.held && !G.player.held.def.tool) { const it = G.player.release(); G.items.remove(it); }
    G.hazards.clearAll();
    G.customers.clearAll();
    G.events.reset();
    for (const s of G.stations.list) { s.broken = null; s.onFire = false; }
    G.stations.grill.slots.forEach((s) => (s.item = null));
    G.stations.stove.pans.forEach((p) => (p.item = null));
    G.stations.fryer.vats.forEach((v) => { if (v.visual) v.content.remove(v.visual.root); v.visual = null; v.cooking = null; v.lift = 1; });
    G.stations.boards.forEach((b) => (b.item = null));
    G.stations.soda.noz.forEach((n) => (n.cup = null));
    G.stations.coffee.mug = null; G.stations.coffee.brewT = 0;
    G.stations.blender.out = null; G.stations.blender.blendT = 0;
    for (const s of G.surfaces) for (const sl of s.slots) sl.item = null;
    // upgrades
    const tables = R.upgrades.extra_table || 0;
    if (tables >= 1) G.world.unlockTable(7);
    if (tables >= 2) G.world.unlockTable(8);
    G.world.setTimeOfDay(0);
    G.world.redrawMenu();
    G.ui.dayIntro(this.day, pick(['Forecast: 80% chance of chaos.', 'Today\'s special: survival.', 'Something smells weird. It\'s probably fine.', 'The goat has been seen nearby.', 'Remember: the fire extinguisher is your friend.', 'Aliens are customers too.', 'You got this. Probably.', 'Stay hydrated. Stay crispy.']));
    G.ui.updateGoals(true);
    G.ui.updateHUD(true);
    G.audio.play('bell');
    G.audio.music && G.audio.music.setStyle && G.audio.music.setStyle('diner');
    G.save.write();
  },

  prepTutorial() {
    if (!this.run) this.newRun();
    this.day = 1; this.phase = 'tutorial'; this.clock = 0; this.combo = 0;
    this.today = { served: 0, angry: 0, revenue: 0, tips: 0, ingredients: 0, damages: 0, perfect: 0, xp: 0, events: 0, repStart: this.run.rep, earned: 0, spawned: 0, eventsList: [] };
    this.goals = [];
    G.world.setTimeOfDay(0.03);
    G.ui.updateGoals(true); G.ui.updateHUD(true);
  },

  update(dt) {
    if (this.phase === 'tutorial') return;
    if (this.phase === 'intro') {
      this.introT -= dt;
      if (this.introT <= 0) { this.phase = 'open'; G.ui.toast(`☀️ Day ${this.day} — Doors are OPEN!`, 'good'); }
      return;
    }
    if (this.phase === 'open') {
      this.clock += dt / this.length;
      G.world.setTimeOfDay(Math.min(1, this.clock));
      // spawning
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const repF = 0.65 + (this.run.rep / 100) * 0.7;
        let interval = Math.max(5, 22 - this.day * 2.2) / (repF * G.mods.spawnMul * (this.has('neon_ads') ? 1.25 : 1));
        this.spawnT = interval * rand(0.75, 1.25);
        const cap = Math.max(3, 2 + this.day) + (G.mods.spawnMul > 1.5 ? 2 : 0);
        if (G.customers.activeCount() < cap && G.customers.spawn()) this.today.spawned++;
      }
      if (this.clock >= 1) {
        this.phase = 'closing'; this.closingT = 0;
        G.ui.toast('🌙 CLOSING TIME! Finish the last orders!', 'warn');
        G.audio.play('bell');
        G.world.openSign.material.color.setRGB(0.3, 0.3, 0.3);
      }
    } else if (this.phase === 'closing') {
      this.closingT += dt;
      const active = G.customers.all.filter((c) => c.state !== 'exit');
      if (this.closingT > 40) for (const c of active) { if (c.state === 'wantOrder' || c.state === 'waitFood') { G.ui.removeTicket(c); c.say('Oh, you\'re closing? Bye!', 'neutral'); c.startLeave(false); } }
      if (!G.customers.all.length || (this.closingT > 48)) this.endDay();
    }
    G.world.openSign.material.color.setScalar(this.phase === 'closing' ? 0.3 : 5);
  },

  hours() { return 9 + Math.min(1, this.clock) * 12; },

  // ------- economy -------
  spendIngredient(c) { if (this.freeIngredients) return; this.today.ingredients = Math.max(0, (this.today.ingredients || 0) + c); },
  damage(c) { this.today.damages += c * (this.has('insurance') ? 0.5 : 1); },
  rep(delta, why = '') {
    const R = this.run; if (!R) return;
    if (G.tutorial && G.tutorial.active) return;
    R.rep = clamp(R.rep + delta, 0, 100);
    if (R.rep <= 0 && G.state === 'playing') this.gameOver('reputation');
  },
  patienceDrainMul() {
    let m = (this.day <= 1 ? 0.85 : 1) + Math.min(0.85, (this.day - 1) * 0.07);
    if (this.has('wifi')) m *= 0.8;
    m *= 1 - Math.min(0.25, this.cozy() * 0.004);
    if (G.world.decor.arcade) m *= 0.95;
    if (G.world.decor.bookshelf) m *= 0.97;
    return m;
  },
  tipMul() { return (this.has('tipjar') ? 1.15 : 1) * (1 + Math.min(0.3, this.cozy() * 0.006)) * (G.world.decor.golden ? 1.1 : 1); },
  perfectCook(it) { G.prog.stat('perfect', 1); G.prog.addXP(3); },

  customerPaid({ c, base, avgQ, patience, extras, burnt, payMul, tipMul }) {
    const R = this.run;
    const great = avgQ >= 0.85 && patience > 0.3;
    if (great) this.combo++; else this.combo = 0;
    G.prog.setMax('maxCombo', this.combo);
    const comboMul = 1 + Math.min(this.combo, 10) * 0.08;
    let tipRate = (0.05 + 0.3 * clamp(patience)) * (avgQ >= 0.95 ? 1.2 : 1) * (extras ? 0.75 : 1) * (burnt && !G.mods.burntPreferred ? 0.4 : 1);
    const pay = base * payMul * G.mods.payMul;
    const tip = Math.max(0, base * tipRate * comboMul * G.mods.tipMul * tipMul * this.tipMul());
    const total = Math.round((pay + tip) * 100) / 100;
    R.cash += total;
    R.earnedTotal = (R.earnedTotal || 0) + total;
    this.today.revenue += pay; this.today.tips += tip; this.today.earned += total; this.today.served++;
    // today.served/earned/tips were updated just above, so only bump the lifetime stats here
    G.prog.stat('served', 1, false);
    G.prog.stat('earned', Math.round(total), false);
    G.prog.stat('tips', Math.round(tip), false);
    G.prog.setMax('maxCash', Math.round(R.cash));
    G.save.data.meta.totalEarned += total;
    const repGain = avgQ >= 0.85 ? 2.2 + patience * 1.5 : avgQ >= 0.5 ? 0.8 : -1.5;
    this.rep(repGain);
    G.prog.addXP(8 + c.order.length * 4 + Math.min(this.combo, 10));
    // juicy feedback
    const p = c.npc.headWorld(new THREE.Vector3());
    G.ui.popupWorld(p, `+${fmtMoney(total)}`, 'money', 1.3);
    if (tip > 0.5) setTimeout(() => G.ui.popupWorld(p.clone().setY(p.y + 0.25), `tip +${fmtMoney(Math.round(tip * 100) / 100)}`, 'tip'), 250);
    if (this.combo >= 2) { setTimeout(() => G.ui.combo(this.combo), 150); G.audio.play('perfect', { pitch: 1 + Math.min(this.combo, 12) * 0.06 }); }
    G.fx.burst('coin', p, 8 + Math.min(20, Math.round(total)), { spread: 0.1 });
    G.audio.play('cash');
    G.ui.coinsToHud(p, Math.min(12, 3 + Math.round(total / 3)));
    G.ui.updateHUD();
    if (!c.special) G.save.soon();
  },
  customerAngry(c) {
    this.combo = 0;
    this.today.angry++;
    this.rep(-7);
    G.ui.popupWorld(c.npc.headWorld(new THREE.Vector3()), '😡 -REP', 'bad', 1.2);
    G.ui.comboBreak();
  },
  bonus(amount, why, pos = null) {
    const R = this.run; if (!R) return;
    R.cash += amount;
    this.today.earned += Math.max(0, amount);
    if (amount > 0) this.today.revenue += amount; else this.today.damages += -amount;
    if (pos) G.ui.popupWorld(pos, `${amount >= 0 ? '+' : ''}${fmtMoney(amount)} ${why}`, amount >= 0 ? 'money' : 'bad');
    else G.ui.toast(`${amount >= 0 ? '💰 +' : '💸 '}${fmtMoney(amount)} — ${why}`, amount >= 0 ? 'good' : 'bad');
    if (amount > 0) G.audio.play('cash');
    G.ui.updateHUD();
  },

  rentFor(d) { return 40 + (d - 1) * 18; },

  endDay() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    const R = this.run, T = this.today;
    // unresolved chaos costs money
    const fires = G.hazards.fires.length, messes = G.hazards.messes.length;
    if (fires) T.damages += fires * 15;
    if (messes) T.damages += messes * 3;
    const rent = this.rentFor(this.day);
    const ingredients = Math.round(T.ingredients * 100) / 100;
    const damages = Math.round(T.damages * 100) / 100;
    const cashBefore = R.cash;
    R.cash = Math.round((R.cash - rent - ingredients - damages) * 100) / 100;
    const goalsDone = this.goals.filter((g) => g.done).length;
    const spDay = 3 + this.day;
    G.prog.addSpatulas(spDay);
    if (T.angry === 0 && T.served >= 6) G.prog.unlockAch('no_angry');
    const meta = G.save.data.meta;
    const survived = R.cash >= 0;
    if (survived) {
      if (this.day > meta.bestDay) { meta.bestDay = this.day; }
      G.prog.check('bestDay', meta.bestDay);
    }
    const summary = {
      day: this.day, served: T.served, angry: T.angry, revenue: T.revenue, tips: T.tips, ingredients, rent, damages,
      cashBefore, cashAfter: R.cash, rep: R.rep, repDelta: R.rep - T.repStart, goals: this.goals, goalsDone, spDay, xp: T.xp || 0,
      events: T.eventsList.slice(), survived, best: meta.bestDay, newRecord: survived && this.day === meta.bestDay && this.day > 1
    };
    this.lastSummary = summary;
    G.customers.clearAll();
    G.hazards.clearAll();
    G.events.reset();
    G.audio.stopAllLoops();
    if (!survived) { this.gameOver('bankrupt', summary); return; }
    R.day++;
    G.save.write();
    G.setState('dayEnd');
    G.ui.showDayEnd(summary);
    G.sdk.happytime();
  },

  gameOver(reason, summary = null) {
    if (G.state === 'gameOver') return;
    const meta = G.save.data.meta;
    const R = this.run;
    const daysSurvived = Math.max(0, this.day - 1);
    if (daysSurvived > meta.bestDay) meta.bestDay = daysSurvived;
    this.gameOverInfo = { reason, day: this.day, daysSurvived, best: meta.bestDay, canRevive: !R.secondChanceUsed, summary };
    G.audio.play('sadtrombone');
    G.setState('gameOver');
    G.ui.showGameOver(this.gameOverInfo);
    G.save.write();
  },
  async secondChance() {
    const ok = await G.sdk.requestAd('rewarded');
    if (!ok) { G.ui.toast('Ad unavailable — no second chance this time 😢', 'bad'); return false; }
    const R = this.run;
    R.secondChanceUsed = true;
    const info = this.gameOverInfo;
    if (info.reason === 'bankrupt') { R.cash = 60; R.day++; G.save.write(); G.ui.hideGameOver(); G.setState('dayEnd'); G.ui.showDayEnd({ ...info.summary, cashAfter: R.cash, survived: true, revived: true }); }
    else { R.rep = 55; G.ui.hideGameOver(); G.setState('playing'); G.ui.toast('💖 SECOND CHANCE! Reputation restored!', 'good'); }
    G.save.write();
    return true;
  },
  async reopen() {
    G.ui.hideGameOver();
    await G.sdk.requestAd('midgame');
    this.newRun();
    G.setState('playing');
    this.startDay();
  }
};
