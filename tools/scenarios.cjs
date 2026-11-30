const helpers = `
window.__T = {
  aim(x, y, z) { const P = __G.player; const c = { x: P.pos.x, y: P.pos.y + P.eye, z: P.pos.z }; const dx = x - c.x, dy = y - c.y, dz = z - c.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); },
  go(x, z) { __G.player.pos.set(x, 0, z); __G.player.vel.set(0,0,0); },
  st() { const P = __G.player; return { step: __G.tutorial.step, held: P.held ? P.held.type + (P.held.fill ? ':' + P.held.fill.toFixed(2) : '') : null, hover: P.hover ? (P.hover.prompt.text || '').replace(/<[^>]+>/g, '') : null, state: __G.state }; },
  pos(fn) { const v = fn(); return [v.x, v.y, v.z]; }
};`;
async function click(page) { await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up(); await page.waitForTimeout(500); }
async function at(page, ev, gx, gz, tx, ty, tz) { await ev(([a, b, c, d, e]) => { __T.go(a, b); __T.aim(c, d, e); }, [gx, gz, tx, ty, tz]); await page.waitForTimeout(700); }
module.exports = {
  helpersSrc: null,
  tutorial: async (page, shot, ev) => {
    await ev(helpers);
    const log = async (tag) => console.log(tag, JSON.stringify(await ev(() => __T.st())));
    await log('start');
    await ev(() => { __G.player.lookAccum = 2000; });
    await page.waitForTimeout(1500); await log('after look');
    // take Kevin's order (table 1 chair at -2.8, 1.62)
    await at(page, ev, -2.8, 0.1, -2.8, 1.25, 1.62); await log('aim kevin'); await click(page); await log('took order');
    await shot('03_order');
    // plate
    const plateBin = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'plate').hbs[0].position));
    await at(page, ev, plateBin[0], -3.2, plateBin[0], plateBin[1], plateBin[2]); await log('aim plate'); await click(page); await log('got plate');
    await at(page, ev, -1.2, -3.2, -1.25, 0.96, -4.08); await log('aim island'); await click(page); await log('placed plate');
    const bun = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'bun').hbs[0].position));
    await at(page, ev, bun[0], -3.2, bun[0], bun[1], bun[2]); await click(page); await log('got bun');
    const plate = await ev(() => __T.pos(() => __G.items.list.find(i => i.type === 'plate').group.position));
    await at(page, ev, plate[0], -3.3, plate[0], plate[1] + 0.03, plate[2]); await log('aim plate w bun'); await click(page); await log('bun on plate');
    // patty
    const patty = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'patty').hbs[0].position));
    await at(page, ev, patty[0], -5.4, patty[0], patty[1], patty[2]); await log('aim patty'); await click(page); await log('got patty');
    const grill = await ev(() => __T.pos(() => __G.stations.grill.slots[3].pos));
    await at(page, ev, grill[0], -5.3, grill[0], grill[1] + 0.02, grill[2]); await log('aim grill'); await click(page); await log('on grill');
    await page.waitForTimeout(1500);
    await ev(() => { const s = __G.stations.grill.slots.find(s => s.item); s.item.cookB = 0.95; });
    await page.waitForTimeout(1500);
    await shot('04_grill');
    await log('ready to flip'); await click(page); await page.waitForTimeout(1500); await log('flipped');
    await ev(() => { const s = __G.stations.grill.slots.find(s => s.item); s.item.cookA = 1.0; s.item.cookB = Math.max(s.item.cookB, 1.0); });
    await page.waitForTimeout(800);
    await click(page); await log('took patty');
    await at(page, ev, plate[0], -3.3, plate[0], plate[1] + 0.05, plate[2]); await click(page); await log('patty on plate');
    const cheese = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'cheese').hbs[0].position));
    await at(page, ev, cheese[0], -5.4, cheese[0], cheese[1], cheese[2]); await click(page); await log('got cheese');
    await at(page, ev, plate[0], -3.3, plate[0], plate[1] + 0.08, plate[2]); await click(page); await log('cheese on plate');
    const let_ = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'lettuce').hbs[0].position));
    await at(page, ev, let_[0], -3.3, let_[0], let_[1], let_[2]); await click(page); await log('got lettuce');
    const board = await ev(() => __T.pos(() => __G.stations.boards[0].hbs[0].position));
    await at(page, ev, board[0], -3.3, board[0], board[1], board[2]); await click(page); await log('lettuce on board');
    for (let i = 0; i < 4; i++) await click(page);
    await log('chopped'); await click(page); await log('took lettuce');
    await at(page, ev, plate[0], -3.3, plate[0], plate[1] + 0.1, plate[2]); await click(page); await log('lettuce on plate');
    await shot('05_burger');
    await at(page, ev, plate[0], -3.4, plate[0], plate[1] + 0.05, plate[2]); await click(page); await log('holding burger');
    await shot('05b_holding');
    await at(page, ev, -2.8, 0.1, -2.8, 1.2, 1.62); await click(page); await log('served burger');
    await page.waitForTimeout(1000);
    await shot('06_served');
    // cola
    const cup = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'cup').hbs[0].position));
    await at(page, ev, cup[0], -5.4, cup[0], cup[1], cup[2]); await click(page); await log('got cup');
    const noz = await ev(() => __T.pos(() => __G.stations.soda.hbs[0].position));
    await at(page, ev, noz[0], -5.4, noz[0], noz[1] - 0.1, noz[2]); await click(page); await log('cup placed');
    await page.mouse.down(); await page.waitForTimeout(6000); await page.mouse.up(); await page.waitForTimeout(400);
    await log('poured'); await shot('07_pour');
    await ev(() => { const n = __G.stations.soda.noz[0]; if (n.cup) { n.cup.fill = 0.9; } });
    await click(page); await log('took cola');
    await at(page, ev, -2.8, 0.1, -2.8, 1.2, 1.62); await click(page); await log('served cola');
    await page.waitForTimeout(3000); await shot('08_eating'); await log('kevin eating');
  }
};
module.exports.debug = async (page, shot, ev) => {
  await ev(require('./scenarios.cjs').helpersSrc || '0');
  const st = () => ev(() => ({ locked: __G.input.locked, fb: __G.input.fallback, yaw: __G.player.yaw.toFixed(3), pitch: __G.player.pitch.toFixed(3), pos: __G.player.pos.toArray().map(v => v.toFixed(2)).join(','), frozen: __G.player.frozen, state: __G.state }));
  console.log('init', JSON.stringify(await st()));
  await ev(() => { __G.player.yaw = 0.5; __G.player.pitch = -0.4; });
  console.log('set', JSON.stringify(await st()));
  await page.waitForTimeout(1500);
  console.log('after 1.5s', JSON.stringify(await st()));
  await page.mouse.move(640, 360); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up();
  await page.waitForTimeout(800);
  console.log('after click', JSON.stringify(await st()));
};

module.exports.helpersSrc = helpers;
module.exports.tutorial2 = async (page, shot, ev) => {
  await module.exports.tutorial(page, shot, ev);
  const log = async (tag) => console.log(tag, JSON.stringify(await ev(() => ({ ...__T.st(), kevin: __G.tutorial.kevin && __G.tutorial.kevin.state, brenda: __G.tutorial.brenda && __G.tutorial.brenda.state }))));
  async function click() { await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up(); await page.waitForTimeout(500); }
  async function at(gx, gz, tx, ty, tz) { await ev(([a, b, c, d, e]) => { __T.go(a, b); __T.aim(c, d, e); }, [gx, gz, tx, ty, tz]); await page.waitForTimeout(700); }
  const waitStep = async (n, max = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { const st = await ev(() => __G.tutorial.step); if (st >= n || !(await ev(() => __G.tutorial.active))) return; await page.waitForTimeout(500); } console.log('waitStep timeout', n); };
  await waitStep(15); await log('after kevin');
  // Brenda at table 2 (2.8, 1.62)
  await at(2.8, 0.1, 2.8, 1.2, 1.62); await click(); await log('brenda order');
  const egg = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'egg').hbs[0].position));
  await at(egg[0], -5.4, egg[0], egg[1], egg[2]); await click(); await log('got egg');
  const pan = await ev(() => __T.pos(() => __G.stations.stove.pans[0].pos));
  await at(pan[0], -5.4, pan[0], pan[1] + 0.03, pan[2]); await click(); await log('cracked');
  for (let i = 0; i < 40; i++) { const ok = await ev(() => { const p = __G.stations.stove.pans.find(p => p.item); if (p) { p.item.cook = 1.0; return true; } return false; }); if (ok) break; await page.waitForTimeout(500); }
  await page.waitForTimeout(800); await shot('09_egg');
  const pb = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'plate').hbs[0].position));
  await at(pb[0], -3.3, pb[0], pb[1], pb[2]); await click(); await log('plate2');
  await at(pan[0], -5.4, pan[0], pan[1] + 0.03, pan[2]); await click(); await log('scooped egg');
  await at(2.8, 0.1, 2.8, 1.2, 1.62); await click(); await log('served brenda');
  await waitStep(19); await page.waitForTimeout(1000); await log('fire step');
  // fire: grab extinguisher at left wall
  const ext = await ev(() => __T.pos(() => __G.stations.tools.find(t => t.type === 'extinguisher').group.position));
  await at(ext[0] + 1.0, ext[2], ext[0], ext[1] + 0.2, ext[2]); await click(); await log('got extinguisher');
  const fire = await ev(() => { const f = __G.hazards.fires[0]; return f ? f.pos.toArray() : null; });
  console.log('fire at', fire);
  if (fire) { await at(fire[0] - 1.6, fire[2] + 0.6, fire[0], fire[1], fire[2]); await shot('10_fire'); await page.mouse.down(); await page.waitForTimeout(5000); await shot('11_spray'); await page.mouse.up(); }
  await page.waitForTimeout(1000); await log('fire out?');
  await ev(() => { if (__G.tutorial.active) { __G.tutorial.stepT = 99; } });
  await page.waitForTimeout(3000); await log('t1');
  await ev(() => { if (__G.tutorial.active) { __G.tutorial.stepT = 99; } }); await page.waitForTimeout(2000); await shot('12_zorp');
  await ev(() => { if (__G.tutorial.active) { __G.tutorial.stepT = 99; } }); await page.waitForTimeout(3000);
  await ev(() => { if (__G.tutorial.active) { __G.tutorial.stepT = 99; } }); await page.waitForTimeout(3000);
  await log('after tutorial'); await shot('13_customize');
};
// trigger every chaos event in turn and report runtime errors per event
module.exports.events = async (page, shot, ev) => {
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(1500);
  await ev(() => { document.querySelector('#c-done') && document.querySelector('#c-done').click(); });
  await page.waitForTimeout(3000);
  await ev(() => { __G.day.phase = 'open'; __G.day.introT = 0; __G.events.schedT = 9999; });
  const ids = await ev(() => __G.events.defs.map((d) => d.id));
  console.log('event count', ids.length);
  let shotN = 0;
  const want = new Set(process.env.SHOTS === '0' ? [] : ['alien', 'ghost', 'ufo', 'disco', 'power_outage', 'kaiju', 'tornado', 'crab_rave', 'grill_fire', 'banana_peels', 'silent_film', 'comic', 'king', 'bigfoot', 'cursed_burger', 'moon_visit', 'flash_mob', 'smoke_alarm', 'gnome_invasion', 'proposal']);
  for (const id of ids) {
    await ev(() => { __G.customers.clearAll(); for (let i = 0; i < 3; i++) __G.customers.spawn({ instantSeat: true }); });
    const errBefore = await ev(() => (window.__errs || []).length);
    const r = await ev((id) => { try { const e = __G.events.trigger(id); return e ? (e.ended ? 'cancelled' : 'ok') : 'null'; } catch (e) { return 'THROW ' + e.message; } }, id);
    await ev(() => { __G.player.go = 1; });
    await page.waitForTimeout(want.has(id) ? 2500 : 700);
    if (want.has(id)) { await ev(() => { __G.player.pos.set(0, 0, -0.5); __G.player.yaw = Math.PI; __G.player.pitch = -0.08; }); await page.waitForTimeout(900); await shot('ev_' + id); }
    const errs = await ev(() => (window.__errs || []).slice());
    const active = await ev(() => __G.events.active.map((a) => a.def.id).join(','));
    console.log('EVENT', id, r, errs.slice(errBefore).filter((e) => !e.includes('Failed to load')).join(' | ').slice(0, 300));
    await ev(() => { __G.events.reset(); __G.hazards.clearAll(); __G.mods = (window.__dm || (() => __G.mods))(); });
  }
  console.log('done all events');
};
module.exports.screens = async (page, shot, ev) => {
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(2500);
  await shot('s1_customize');
  await ev(() => { document.querySelector('.swb[data-cat="neon"][data-id="cyan"]').click(); document.querySelector('.swb[data-cat="wall"][data-id="salmon"]').click(); document.querySelector('.swb[data-cat="floor"][data-id="cherry"]').click(); const n = document.getElementById('c-name'); n.value = 'Burger Bonanza'; n.dispatchEvent(new Event('input')); });
  await page.waitForTimeout(2500);
  await shot('s2_customized');
  await ev(() => document.getElementById('c-done').click());
  await page.waitForTimeout(3000);
  await shot('s3_dayintro');
  await ev(() => { __G.day.phase = 'open'; __G.events.schedT = 9999; for (let i = 0; i < 5; i++) { const c = __G.customers.spawn({ instantSeat: true }); if (c && i < 4) c.takeOrder(); } __G.player.pos.set(0, 0, -0.3); __G.player.yaw = Math.PI; __G.player.pitch = -0.12; });
  await page.keyboard.press('Backquote');
  await page.waitForTimeout(4000);
  await shot('s4_hud');
  console.log('stats', await ev(() => document.getElementById('dbg') && document.getElementById('dbg').textContent));
  await ev(() => { __G.player.pos.set(0, 0, -3.2); __G.player.yaw = 0; __G.player.pitch = -0.35; });
  await page.waitForTimeout(3000);
  console.log('stats kitchen', await ev(() => document.getElementById('dbg') && document.getElementById('dbg').textContent));
  await shot('s4b_kitchen');
  await ev(() => { __G.day.today.served = 7; __G.day.today.revenue = 64; __G.day.today.tips = 17.5; __G.day.today.ingredients = 9.2; __G.day.today.eventsList = ['🔥', '👽', '🐀', '🪩']; __G.day.goals[0].done = true; __G.day.endDay(); });
  await page.waitForTimeout(3500);
  await shot('s5_dayend');
  await ev(() => { __G.save.data.meta.spatulas = 120; document.querySelector('.tab[data-t="decor"]').click(); });
  await page.waitForTimeout(800);
  await ev(() => { const b = document.querySelector('.buy[data-id="aquarium"]'); b && b.click(); const c = document.querySelector('.buy[data-id="arcade"]'); c && c.click(); });
  await page.waitForTimeout(1500);
  await shot('s6_decor');
  await ev(() => document.getElementById('de-next').click());
  await page.waitForTimeout(3000);
  await ev(() => { __G.day.run.rep = 1; __G.day.rep(-5); });
  await page.waitForTimeout(3000);
  await shot('s7_gameover');
};
module.exports.perf = async (page, shot, ev) => {
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(1500);
  await ev(() => document.querySelector('#c-done') && document.querySelector('#c-done').click());
  await page.waitForTimeout(2000);
  const frameTime = async () => ev(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (n < 10) requestAnimationFrame(f); else r(((performance.now() - t0) / 10).toFixed(0) + 'ms/frame'); }; requestAnimationFrame(f); }));
  console.log('baseline', await frameTime());
  for (let k = 0; k < 3; k++) {
    const t = await ev(() => { const t0 = performance.now(); __G.customers.clearAll(); const t1 = performance.now(); for (let i = 0; i < 3; i++) __G.customers.spawn({ instantSeat: true }); return `clear ${(t1 - t0).toFixed(0)}ms spawn ${(performance.now() - t1).toFixed(0)}ms`; });
    console.log('iter', k, t, 'first frames:', await frameTime(), 'then', await frameTime());
  }
  const t2 = await ev(() => { const t0 = performance.now(); __G.events.trigger('rat'); return (performance.now() - t0).toFixed(0) + 'ms'; });
  console.log('trigger rat', t2, await frameTime());
  const t3 = await ev(() => { const t0 = performance.now(); __G.events.reset(); __G.hazards.clearAll(); return (performance.now() - t0).toFixed(0) + 'ms'; });
  console.log('reset', t3, await frameTime());
  console.log('programs', await ev(() => __G.renderer.info.programs.length));
};
module.exports.deep = async (page, shot, ev) => {
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(1500);
  await ev(() => document.querySelector('#c-done') && document.querySelector('#c-done').click());
  await page.waitForTimeout(1500);
  await ev(() => { __G.day.phase = 'open'; __G.events.schedT = 9999; });
  const ids = ['inspector', 'critic', 'dine_dash', 'karen', 'rival_chef', 'cursed_burger', 'bowling', 'money_rain', 'bubble_party', 'gnome_invasion', 'haunting', 'trenchcoat', 'time_traveler', 'clown_car', 'tourist_bus', 'espresso_singularity', 'soda_geyser', 'pipe_burst', 'smoke_alarm', 'sentient_fridge', 'moon_visit', 'time_loop', 'parade', 'flash_mob', 'helpful_stranger', 'sneeze', 'mystery_box', 'lucky_penny', 'haunted_register', 'wizard', 'celebrity', 'influencer', 'crab_rave', 'duck_parade', 'frog_rain', 'goat', 'pocket_dragon', 'hair_fire', 'dragon_burp', 'banana_peels', 'earthquake', 'indoor_rain'];
  for (const id of ids) {
    const r = await ev((id) => {
      const errs0 = window.__errs.length;
      __G.customers.clearAll(); __G.hazards.clearAll(); __G.events.reset();
      if (__G.state !== 'playing') { __G.ui.closeScreen(); __G.setState('playing'); }
      __G.day.phase = 'open'; __G.day.clock = 0.3; __G.day.length = 1e9; __G.day.run.rep = 60; __G.events.schedT = 1e9;
      for (let i = 0; i < 4; i++) { const c = __G.customers.spawn({ instantSeat: true }); if (c && i < 3) c.takeOrder(); }
      for (const c of __G.customers.all) c.patMul = 0.01;
      const e = __G.events.trigger(id);
      if (!e) return id + ': NO EVENT';
      let t = 0; const res = [];
      // auto-resolve helpers: extinguish fires, clean messes, catch critters, fix machines, answer phone
      while (t < 60 && !e.ended) {
        __G.simStep(20, 0.05); t += 1;
        if (t === 25) { __G.hazards.fires.forEach((f) => (f.I = -1)); __G.hazards.messes.forEach((m) => m.clean()); __G.hazards.critters.forEach((c) => c.catch()); __G.stations.list.forEach((s) => { if (s.broken) { s.broken.hits = 99; s.fixHit && s.broken.onFix && s.broken.onFix(); } }); if (__G.events.phoneRinging) __G.events.answerPhone(); if (__G.ui.dialogOpts) __G.ui.pickDialog(0); }
      }
      const errs = window.__errs.slice(errs0).filter((x) => !x.includes('Failed to load'));
      return `${id}: ended=${e.ended} t=${t}s customers=${__G.customers.all.length} fires=${__G.hazards.fires.length} ents=${__G.hazards.entities.length}${errs.length ? ' ERR: ' + errs.join(' | ').slice(0, 400) : ''}`;
    }, id);
    console.log(r);
  }
  // full-day simulation with an instant-serve bot
  const day = await ev(() => {
    const errs0 = window.__errs.length;
    __G.customers.clearAll(); __G.hazards.clearAll(); __G.events.reset();
    __G.ui.closeScreen(); __G.setState('playing'); __G.day.run.rep = 60; __G.day.run.cash = 50;
    __G.day.startDay({ skipIntro: true }); __G.events.schedT = 5;
    let t = 0, served = 0;
    while (__G.state === 'playing' && t < 400) {
      __G.simStep(20, 0.05); t++;
      for (const c of __G.customers.all) {
        if (c.state === 'wantOrder' && Math.random() < 0.3) c.takeOrder();
        if (c.state === 'waitFood' && Math.random() < 0.15) { c.order.forEach((o) => { o.done = true; o.quality = 1; }); c.startEating(); served++; }
      }
      __G.hazards.fires.forEach((f) => { if (Math.random() < 0.1) f.I = -1; });
      __G.hazards.messes.forEach((m) => { if (Math.random() < 0.05) m.clean(); });
      __G.hazards.critters.forEach((c) => { if (Math.random() < 0.05) c.catch(); });
      __G.stations.list.forEach((s) => { if (s.broken && Math.random() < 0.1 && !s.broken.dialog) { s.broken.hits = s.broken.need; s.broken.onFix && s.broken.onFix(); s.broken = null; } });
      if (__G.events.phoneRinging && Math.random() < 0.2) __G.events.answerPhone();
      if (__G.ui.dialogOpts && Math.random() < 0.3) __G.ui.pickDialog(0);
    }
    const errs = window.__errs.slice(errs0).filter((x) => !x.includes('Failed to load'));
    return `DAY SIM: t=${t}s state=${__G.state} served=${served} cash=${__G.day.run.cash.toFixed(0)} rep=${__G.day.run.rep.toFixed(0)} events=${__G.day.today.events} summary=${JSON.stringify(__G.day.lastSummary && { served: __G.day.lastSummary.served, angry: __G.day.lastSummary.angry, rev: Math.round(__G.day.lastSummary.revenue), tips: Math.round(__G.day.lastSummary.tips) })}${errs.length ? ' ERR: ' + errs.join(' | ').slice(0, 600) : ''}`;
  });
  console.log(day);
  await shot('deep_end');
};
module.exports.hq = async (page, shot, ev) => {
  await page.waitForTimeout(4000);
  await ev(() => { __G.day.phase = 'open'; __G.events.schedT = 9999; for (let i = 0; i < 5; i++) { const c = __G.customers.spawn({ instantSeat: true }); if (c && i < 3) c.takeOrder(); } __G.player.pos.set(1.0, 0, -0.6); __G.player.yaw = Math.PI - 0.25; __G.player.pitch = -0.1; __G.world.setTimeOfDay(0.55); });
  await ev(() => __G.simStep(60, 0.05));
  await page.waitForTimeout(3000);
  await shot('hq_dining');
  await ev(() => { __G.player.pos.set(-3.5, 0, -3.3); __G.player.yaw = 0.35; __G.player.pitch = -0.32; const it = __G.items.spawn('patty'); __G.stations.grill.put(it, __G.stations.grill.slots[4]); it.cookB = 0.9; const it2 = __G.items.spawn('bacon'); __G.stations.grill.put(it2, __G.stations.grill.slots[3]); it2.cook = 0.7; __G.simStep(40, 0.05); });
  await page.waitForTimeout(3000);
  await shot('hq_grill');
  await ev(() => { __G.events.trigger('grill_fire'); __G.simStep(40, 0.05); });
  await page.waitForTimeout(2500);
  await shot('hq_fire');
};
