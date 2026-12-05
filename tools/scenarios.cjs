const helpers = `
window.__T = {
  aim(x, y, z) { const P = __G.player; const c = { x: P.pos.x, y: P.pos.y + P.eye, z: P.pos.z }; const dx = x - c.x, dy = y - c.y, dz = z - c.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); },
  go(x, z) { __G.player.pos.set(x, 0, z); __G.player.vel.set(0,0,0); },
  st() { const P = __G.player; return { step: __G.tutorial.step, held: P.held ? P.held.type + (P.held.fill ? ':' + P.held.fill.toFixed(2) : '') : null, hover: P.hover ? (P.hover.prompt.text || '').replace(/<[^>]+>/g, '') : null, state: __G.state }; },
  pos(fn) { const v = fn(); return [v.x, v.y, v.z]; }
};`;
const MOBILE = !!process.env.MOBILE;
async function click(page) {
  if (MOBILE) { const v = page.viewportSize(); await page.touchscreen.tap(Math.round(v.width / 2), Math.round(v.height / 2)); await page.waitForTimeout(500); return; }
  await page.mouse.down(); await frames(page, 1); await page.mouse.up(); await frames(page, 2); await page.waitForTimeout(200);
}
// long hold: mouse button on desktop, long-press on the screen centre on touch
async function hold(page, ms) {
  if (MOBILE) {
    const v = page.viewportSize(); const cdp = await page.context().newCDPSession(page);
    const pt = [{ x: Math.round(v.width / 2), y: Math.round(v.height / 2), id: 7 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
    await page.waitForTimeout(ms); await frames(page, Math.ceil(ms / 50));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400); return;
  }
  // slow software rendering caps game time per frame, so hold for enough FRAMES too
  await page.mouse.down(); await page.waitForTimeout(ms); await frames(page, Math.ceil(ms / 50)); await page.mouse.up(); await page.waitForTimeout(400);
}
const frames = (page, n = 2) => page.evaluate((k) => new Promise((r) => { const f = () => (--k <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
async function at(page, ev, gx, gz, tx, ty, tz) { await ev(([a, b, c, d, e]) => { __T.go(a, b); __T.aim(c, d, e); }, [gx, gz, tx, ty, tz]); await page.waitForTimeout(300); await frames(page, 2); }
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
    await hold(page, 6000);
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
  async function at(gx, gz, tx, ty, tz) { await ev(([a, b, c, d, e]) => { __T.go(a, b); __T.aim(c, d, e); }, [gx, gz, tx, ty, tz]); await page.waitForTimeout(300); await frames(page, 2); }
  const waitStep = async (n, max = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { const st = await ev(() => __G.tutorial.step); if (st >= n || !(await ev(() => __G.tutorial.active))) return; await page.waitForTimeout(500); } console.log('waitStep timeout', n); };
  await waitStep(15); await log('after kevin');
  // Brenda at table 2 (2.8, 1.62)
  await at(2.8, 0.1, 2.8, 1.2, 1.62); await click(page); await log('brenda order');
  const egg = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'egg').hbs[0].position));
  await at(egg[0], -5.4, egg[0], egg[1], egg[2]); await click(page); await log('got egg');
  const pan = await ev(() => __T.pos(() => __G.stations.stove.pans[0].pos));
  await at(pan[0], -5.4, pan[0], pan[1] + 0.03, pan[2]); await click(page); await log('cracked');
  for (let i = 0; i < 40; i++) { const ok = await ev(() => { const p = __G.stations.stove.pans.find(p => p.item); if (p) { p.item.cook = 1.0; return true; } return false; }); if (ok) break; await page.waitForTimeout(500); }
  await page.waitForTimeout(800); await shot('09_egg');
  const pb = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'plate').hbs[0].position));
  await at(pb[0], -3.3, pb[0], pb[1], pb[2]); await click(page); await log('plate2');
  await at(pan[0], -5.4, pan[0], pan[1] + 0.03, pan[2]); await click(page); await log('scooped egg');
  await at(2.8, 0.1, 2.8, 1.2, 1.62); await click(page); await log('served brenda');
  await waitStep(19); await page.waitForTimeout(1000); await log('fire step');
  // fire: grab extinguisher at left wall
  const ext = await ev(() => __T.pos(() => __G.stations.tools.find(t => t.type === 'extinguisher').group.position));
  await at(ext[0] + 1.0, ext[2], ext[0], ext[1] + 0.2, ext[2]); await click(page); await log('got extinguisher');
  const fire = await ev(() => { const f = __G.hazards.fires[0]; return f ? f.pos.toArray() : null; });
  console.log('fire at', fire);
  if (fire) { await at(fire[0] - 1.6, fire[2] + 0.6, fire[0], fire[1], fire[2]); await shot('10_fire'); await hold(page, 5000); await shot('11_spray'); }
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
module.exports.boot = async (page, shot, ev) => {
  console.log(await ev(() => window.__bootTimes.join('\n')));
};
module.exports.programs = async (page, shot, ev) => {
  await page.waitForTimeout(3000);
  console.log(await ev(() => {
    const ps = __G.renderer.info.programs;
    const rows = ps.map((p) => { const k = p.cacheKey; const parts = k.split(','); return p.name + ' | ' + (k.length > 0 ? k.slice(0, 60).replace(/\n/g, ' ') : ''); });
    // summarize materials by type and features
    const mats = new Map();
    __G.scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { const key = [m.type, m.map ? 'map' : '', m.normalMap ? 'nrm' : '', m.roughnessMap ? 'rgh' : '', m.emissiveMap ? 'em' : '', m.alphaMap ? 'alpha' : '', m.vertexColors ? 'vc' : '', m.clearcoat > 0 ? 'cc' : '', m.sheen > 0 ? 'sh' : '', m.iridescence > 0 ? 'ir' : '', m.side === 2 ? 'ds' : '', m.transparent ? 'tr' : '', m.alphaTest ? 'at' : '', m.flatShading ? 'flat' : '', m.onBeforeCompile && m.onBeforeCompile.toString().length > 30 ? 'obc' : ''].filter(Boolean).join('+'); mats.set(key, (mats.get(key) || 0) + 1); } });
    return 'PROGRAMS ' + ps.length + '\n' + ps.map((p) => p.name).sort().join(', ') + '\n\nMATERIAL VARIANTS ' + mats.size + '\n' + [...mats.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => v + '  ' + k).join('\n');
  }));
};
// Mobile: joystick, look-drag, tap-to-use, pause button (run with MOBILE=1)
module.exports.mobile = async (page, shot, ev) => {
  const cdp = await page.context().newCDPSession(page);
  const V = page.viewportSize(); const W = V.width, H = V.height;
  const JX = Math.round(W * 0.18), JY = Math.round(H * 0.72), LX = Math.round(W * 0.7), LY = Math.round(H * 0.4);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: p[2] ?? i })) });
  console.log('boot', await ev(() => window.__bootTimes.join(' | ')));
  console.log('state', await ev(() => ({ touch: __G.input.touch, cls: document.body.className, st: document.body.dataset.state, q: __G.quality, lite: __G.lite, progs: __G.renderer.info.programs.length, pr: __G.renderer.getPixelRatio() })));
  await shot('03_tutorial');
  const p0 = await ev(() => __G.player.pos.toArray().map((v) => +v.toFixed(2)));
  // joystick forward for ~1.2s
  await touch('touchStart', [[JX, JY, 1]]);
  for (let i = 0; i < 12; i++) { await touch('touchMove', [[JX, JY - i * 6, 1]]); await page.waitForTimeout(100); }
  await shot('04_joystick');
  await touch('touchEnd', []);
  const p1 = await ev(() => __G.player.pos.toArray().map((v) => +v.toFixed(2)));
  console.log('joystick moved', p0, '->', p1);
  // look drag on the right
  const y0 = await ev(() => __G.player.yaw);
  await touch('touchStart', [[LX, LY, 2]]);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [[LX - i * 15, LY, 2]]); await page.waitForTimeout(30); }
  await touch('touchEnd', []);
  console.log('yaw', y0.toFixed(2), '->', (await ev(() => __G.player.yaw)).toFixed(2));
  // simultaneous: joystick + look
  await touch('touchStart', [[JX, JY, 3], [LX, LY, 4]]);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [[JX + i * 8, JY, 3], [LX + i * 10, LY, 4]]); await page.waitForTimeout(50); }
  await touch('touchEnd', []);
  console.log('multi ok', await ev(() => [__G.player.pos.toArray().map((v) => +v.toFixed(2)), __G.player.yaw.toFixed(2)]));
  // tap at the screen centre (use whatever is there)
  await page.touchscreen.tap(Math.round(W / 2), Math.round(H / 2));
  await page.waitForTimeout(400);
  await shot('05_tap');
  console.log('held', await ev(() => (__G.player.held ? __G.player.held.type : null)), 'prompt', await ev(() => document.getElementById('prompt') && document.getElementById('prompt').innerText));
  // pause via the button
  const b = await page.$('#tb-pause'); const bb = await b.boundingBox();
  await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(600);
  console.log('after pause state', await ev(() => __G.state));
  await shot('06_pause');
};
module.exports.tapdbg = async (page, shot, ev) => {
  await ev(helpers);
  await ev(() => { __G.player.lookAccum = 2000; });
  await page.waitForTimeout(1500);
  await at(page, ev, -2.8, 0.1, -2.8, 1.25, 1.62); await click(page);
  const plateBin = await ev(() => __T.pos(() => __G.stations.list.find(s => s.kind === 'plate').hbs[0].position));
  await at(page, ev, plateBin[0], -3.2, plateBin[0], plateBin[1], plateBin[2]); await click(page);
  console.log(JSON.stringify(await ev(() => __T.st())));
  await shot('dbg0');
  await at(page, ev, -1.2, -3.2, -1.25, 0.96, -4.08);
  console.log(JSON.stringify(await ev(() => __T.st())));
  await ev(() => { window.__dbgI = []; const P = __G.player; const od = P.doInteract.bind(P); P.doInteract = (h) => { const r = od(h); window.__dbgI.push([h.ia.constructor.name, h.prompt && h.prompt.text, !!P.held]); return r; }; });
  await click(page);
  console.log(JSON.stringify(await ev(() => [__T.st(), window.__dbgI, __G.input.taps.length])));
  console.log(await ev(() => { const e = document.elementFromPoint(422, 195); return e && (e.id || e.className) + ' / ' + (e.parentElement && (e.parentElement.id || e.parentElement.className)); }));
  await shot('dbg');
};
// how many NEW shader programs appear during play (each one = a hitch on mobile)
module.exports.newprogs = async (page, shot, ev) => {
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(2000);
  await ev(() => document.getElementById('c-done') && document.getElementById('c-done').click());
  await page.waitForTimeout(2000);
  const n0 = await ev(() => __G.renderer.info.programs.length);
  const names = 0;
  await ev(() => { __G.day.phase = 'open'; __G.events.schedT = 9999; for (let i = 0; i < 6; i++) { const c = __G.customers.spawn({ instantSeat: true }); if (c) c.takeOrder(); } });
  await page.waitForTimeout(3000);
  const n1 = await ev(() => __G.renderer.info.programs.length);
  console.log('programs after load', n0, 'after customers', n1, 'defs', names);
  const t = await ev(() => { const types = ['patty','bun','cheese','egg','fried_egg','fries','cup','plate','coffee','pancake','sausage','bacon','lettuce','tomato','onion','ham','bread','extinguisher','mop']; const made = []; for (const ty of types) { try { const it = __G.items.spawn(ty); it.group.position.set(0, 1, -3); made.push(it); } catch (e) {} } return types.length; });
  await page.waitForTimeout(3000);
  console.log('item types', t, 'programs after all items', await ev(() => __G.renderer.info.programs.length));
  const evs = await ev(() => { const ids = __G.events.defs ? __G.events.defs.map((d) => d.id) : []; return ids.length; });
  console.log('events', evs);
};
module.exports.fps = async (page, shot, ev) => {
  await page.waitForTimeout(2000);
  console.log(await ev(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res({ fps: (n / 4).toFixed(1), q: __G.quality, lite: __G.lite, pr: __G.renderer.getPixelRatio(), w: __G.renderer.domElement.width, h: __G.renderer.domElement.height, calls: __G.renderer.info.render.calls, autoQ: __G.autoQuality }); }; requestAnimationFrame(f); })));
};
// Logic-level tutorial runs with different serve styles; reports where the tutorial gets stuck.
module.exports.tutfuzz = async (page, shot, ev) => {
  await ev(helpers);
  await ev(() => {
    const G = __G;
    window.__F = {
      step() { return G.tutorial.step; },
      act(gx, gz, tx, ty, tz) {
        __T.go(gx, gz); __T.aim(tx, ty, tz);
        G.simStep(2, 0.02); G.camera.updateMatrixWorld();
        const h = G.player.pick(0, 0);
        if (!h) return 'NOHIT';
        const txt = (h.prompt.text || '').replace(/<[^>]+>/g, '');
        if (!h.prompt.info) G.player.doInteract(h);
        G.simStep(3, 0.02);
        return txt;
      },
      pos(fn) { const v = fn(); return [v.x, v.y, v.z]; },
      // build a complete cheeseburger with lettuce on the island and return the plate
      burger() {
        const S = G.stations;
        const it = G.items;
        const plate = it.spawn('plate'); S.list.find((s) => s.kind === 'plate');
        const surf = G.world.islandSurface; const sl = surf.slots.find((x) => !x.item);
        it.placeInSlot(plate, surf, sl);
        const add = (type, data) => { const f = it.spawn(type, data); G.player.held = null; G.player.take(f); const pp = plate.group.position; G.player.doInteract({ ia: plate, ctx: { held: f, point: pp.clone(), dist: 1 } }); };
        add('bun'); add('patty', { cookA: 1, cookB: 1 }); add('cheese'); add('lettuce_chopped');
        return plate;
      },
      cola() { const c = G.items.spawn('cup', { flavor: 'cola', fill: 0.92 }); return c; },
      hold(item) { if (G.player.held) G.player.release(); G.player.take(item); },
      kevin() { const K = G.tutorial.kevin; return { st: K.state, done: K.order && K.order.map((o) => o.done), step: G.tutorial.step, obj: document.querySelector('#dialog .dobj') && document.querySelector('#dialog .dobj').innerText }; }
    };
  });
  const K = await ev(() => { const k = __G.tutorial.kevin; return [k.pos.x, k.pos.y, k.pos.z, __G.tutorial.kevin.table.x, __G.tutorial.kevin.table.z]; });
  console.log('kevin at', K);
  await ev(() => { __G.player.lookAccum = 2000; __G.simStep(20, 0.05); });
  console.log('take order:', await ev(([x, z]) => __F.act(x, z + 1.1, x, 1.2, z), [K[0], K[2]]), JSON.stringify(await ev(() => __F.kevin())));
  const mode = process.env.MODE || 'kevin';
  await ev(() => __G.simStep(20, 0.05));
  if (mode === 'colafirst') {
    await ev(() => __F.hold(__F.cola()));
    console.log('serve cola:', await ev(([x, z]) => __F.act(x, z + 1.1, x, 1.2, z), [K[0], K[2]]), JSON.stringify(await ev(() => { __G.simStep(30, 0.05); return __F.kevin(); })));
  }
  await ev(() => { const p = __F.burger(); __F.hold(p); __G.simStep(30, 0.05); });
  console.log('holding', JSON.stringify(await ev(() => [__T.st(), __F.kevin()])));
  let r;
  if (mode === 'kevin' || mode === 'colafirst') r = await ev(([x, z]) => __F.act(x, z + 1.1, x, 1.2, z), [K[0], K[2]]);
  else if (mode === 'table') r = await ev(([x, z, tx, tz]) => __F.act(tx, tz + 1.4, tx, 0.78, tz), K.slice(0, 3).concat(K.slice(3)).filter((_, i) => i !== 1));
  else if (mode === 'far') r = await ev(([x, z]) => __F.act(x + 0.3, z + 2.4, x, 1.1, z), [K[0], K[2]]);
  else if (mode === 'throw') r = await ev(([x, z]) => { __T.go(x, z + 2.2); __T.aim(x, 1.0, z); __G.simStep(2, 0.02); __G.player.throwHeld(1); __G.simStep(60, 0.02); return 'thrown'; }, [K[0], K[2]]);
  else if (mode === 'drop') r = await ev(([x, z, tx, tz]) => { __T.go(tx, tz + 0.9); __T.aim(tx, 0.8, tz); __G.simStep(2, 0.02); __G.player.throwHeld(0.25); __G.simStep(80, 0.02); return 'dropped'; }, [K[0], K[2], K[3], K[4]]);
  console.log('serve burger (' + mode + '):', r);
  await ev(() => __G.simStep(40, 0.05));
  console.log('after', JSON.stringify(await ev(() => [__T.st(), __F.kevin()])));
  console.log('kevin prompt now:', await ev(([x, z]) => { __T.go(x, z + 1.1); __T.aim(x, 1.2, z); __G.simStep(2, 0.02); __G.camera.updateMatrixWorld(); const h = __G.player.pick(0, 0); return h && h.prompt.text.replace(/<[^>]+>/g, ''); }, [K[0], K[2]]));
};
module.exports.savecheck = async (page, shot, ev) => {
  console.log('meta.served after load:', JSON.stringify(await ev(() => [__G.save.data.meta.served, __G.save.data.meta.servedKinds])));
  await module.exports.tutorial2(page, shot, ev);
  console.log('meta after tutorial:', JSON.stringify(await ev(() => [__G.save.data.meta.served, __G.save.data.meta.servedKinds, __G.day.today.served, Object.keys(__G.save.data.meta.achievements)])));
  console.log('errors:', JSON.stringify(await ev(() => window.__errs.slice(0, 5))));
};
// close-ups of the kitchen counters (texture / z-fighting check)
module.exports.counters = async (page, shot, ev) => {
  await ev(helpers);
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(1500);
  await ev(() => document.getElementById('c-done') && document.getElementById('c-done').click());
  await page.waitForTimeout(1500);
  const views = [
    ['c1_island', [0.3, -3.2], [0.0, 0.95, -4.3]],
    ['c2_island_low', [-1.5, -3.5], [-2.2, 0.9, -4.3]],
    ['c3_coldwell', [-3.0, -4.9], [-3.6, 0.9, -6.3]],
    ['c4_grill', [-0.5, -5.0], [-1.0, 0.9, -6.4]],
    ['c5_service', [0.0, -2.6], [-2.5, 1.0, -1.65]],
    ['c6_long', [3.5, -3.3], [-3.0, 0.9, -4.3]]
  ];
  for (const [n, [gx, gz], [tx, ty, tz]] of views) {
    await ev(([a, b, c, d, e]) => { __G.day.phase = 'tutorial'; __T.go(a, b); __T.aim(c, d, e); }, [gx, gz, tx, ty, tz]);
    await page.waitForTimeout(400); await frames(page, 3);
    await shot(n);
  }
  console.log(await ev(() => ({ q: __G.quality, lite: __G.lite, pr: __G.renderer.getPixelRatio(), calls: __G.renderer.info.render.calls, tris: __G.renderer.info.render.triangles })));
};
// where do draw calls / triangles / JS time go during a busy shift?
module.exports.drawstats = async (page, shot, ev) => {
  await ev(helpers);
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(1500);
  await ev(() => document.getElementById('c-done') && document.getElementById('c-done').click());
  await page.waitForTimeout(1500);
  await ev(() => { __G.day.phase = 'open'; __G.events.schedT = 9999; for (let i = 0; i < 6; i++) { const c = __G.customers.spawn({ instantSeat: true }); if (c && i < 5) c.takeOrder(); } __T.go(0, -3.2); __T.aim(0, 1.0, 2.0); });
  await page.waitForTimeout(1500); await frames(page, 3);
  console.log(await ev(() => {
    const G = __G, cam = G.camera; cam.updateMatrixWorld();
    const fr = new (G.camera.constructor.__proto__.__proto__.constructor === Object ? Object : Object)();
    const THREE = { Frustum: G.scene.constructor };
    const proj = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
    // manual frustum via renderer.info on a single render of subsets is hard; count visible meshes by top-level group
    const groups = new Map(); let total = 0, tris = 0;
    const top = (o) => { let p = o; const chain = []; while (p.parent && p.parent !== G.scene) { chain.push(p.name || p.type); p = p.parent; } return (p.name || p.type) + '>' + (chain.length > 1 ? chain[chain.length - 2] : ''); };
    G.scene.traverseVisible((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      if (o.material && (o.material.visible === false)) return;
      const k = top(o).slice(0, 50);
      const t = o.geometry && o.geometry.index ? o.geometry.index.count / 3 : (o.geometry && o.geometry.attributes.position ? o.geometry.attributes.position.count / 3 : 0);
      const inst = o.isInstancedMesh ? o.count : 1;
      const g = groups.get(k) || { n: 0, tris: 0, cast: 0 }; g.n++; g.tris += t * inst; if (o.castShadow) g.cast++; groups.set(k, g); total++; tris += t * inst;
    });
    const rows = [...groups.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 25).map(([k, g]) => `${String(g.n).padStart(4)} meshes ${String(Math.round(g.tris / 1000)).padStart(5)}k tris  cast ${String(g.cast).padStart(4)}  ${k}`);
    const byTris = [...groups.entries()].sort((a, b) => b[1].tris - a[1].tris).slice(0, 12).map(([k, g]) => `${String(Math.round(g.tris / 1000)).padStart(5)}k tris ${String(g.n).padStart(4)} meshes  ${k}`);
    let casters = 0; G.scene.traverseVisible((o) => { if (o.isMesh && o.castShadow) casters++; });
    const lights = []; G.scene.traverse((o) => { if (o.isLight) lights.push(o.type + (o.castShadow ? '(sh)' : '')); });
    return `visible renderables ${total}, tris ${Math.round(tris / 1000)}k, shadow casters ${casters}\nrender.calls ${G.renderer.info.render.calls}, render.tris ${Math.round(G.renderer.info.render.triangles / 1000)}k, programs ${G.renderer.info.programs.length}, textures ${G.renderer.info.memory.textures}, geometries ${G.renderer.info.memory.geometries}\nlights: ${lights.join(', ')}\n--- by count\n${rows.join('\n')}\n--- by tris\n${byTris.join('\n')}`;
  }));
  // JS CPU profile of ~8s of play
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start');
  const t0 = Date.now(); const nf = await ev(() => new Promise((res) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 8000) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }));
  const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map((n) => [n.id, n])); const self = new Map(); const dt = profile.timeDeltas;
  profile.samples.forEach((id, i) => { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) || 0) + (dt[i] || 0)); });
  const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const incl = new Map();
  profile.samples.forEach((id, i) => { const seen = new Set(); let cur = id; while (cur !== undefined) { const n = byId.get(cur); const k = n.callFrame.functionName || '(anon)'; if (!seen.has(k)) { incl.set(k, (incl.get(k) || 0) + (dt[i] || 0)); seen.add(k); } cur = parent.get(cur); } });
  console.log(`frames in 8s: ${nf}`);
  console.log('--- self ms per frame'); for (const [k, t] of [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22)) console.log((t / 1000 / nf).toFixed(2).padStart(7) + '  ' + k);
  const want = ['loop', 'simUpdate', 'render', 'renderBufferDirect', 'projectObject', 'update', 'updateInteract', 'intersectObjects', 'updateHUD', 'project', 'tick', 'updateTags'];
  console.log('--- inclusive ms per frame'); for (const [k, t] of [...incl.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log((t / 1000 / nf).toFixed(2).padStart(7) + '  ' + k);
};
module.exports.meshowners = async (page, shot, ev) => {
  await ev(helpers);
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(1500);
  await ev(() => document.getElementById('c-done') && document.getElementById('c-done').click());
  await page.waitForTimeout(1500);
  await ev(() => { __G.day.phase = 'open'; __G.events.schedT = 9999; for (let i = 0; i < 6; i++) { const c = __G.customers.spawn({ instantSeat: true }); if (c && i < 5) c.takeOrder(); } __T.go(0, -3.2); __T.aim(0, 1.0, 2.0); });
  await page.waitForTimeout(1500); await frames(page, 2);
  console.log(await ev(() => {
    const G = __G;
    const equipOf = new Map(); for (const [k, g] of Object.entries(G.world.equip)) equipOf.set(g, 'equip:' + k);
    const cls = (o) => {
      if (o.userData.baked && o.parent === G.world.staticRoot) return 'world-baked';
      let p = o;
      while (p) {
        if (p.userData && p.userData.item) return 'item:' + p.userData.item.type + ':' + p.userData.item.state;
        if (p.userData && p.userData.npc) return 'npc';
        if (equipOf.has(p)) return equipOf.get(p) + (o.userData.baked ? '(baked)' : '(live)');
        if (p === G.world.dyn) return 'dyn-other:' + (o.parent && o.parent.type);
        if (p.isCamera) return 'camera(hands/held)';
        p = p.parent;
      }
      return 'other';
    };
    const m = new Map(); let n = 0;
    G.scene.traverseVisible((o) => {
      if (!(o.isMesh || o.isPoints || o.isSprite || o.isLine)) return; if (o.material && o.material.visible === false) return;
      const k0 = cls(o); const k = k0.startsWith('item:') ? 'item:' + k0.split(':')[2] : k0;
      const t = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
      const e = m.get(k) || { n: 0, tris: 0, cast: 0, mats: new Set() }; e.n++; e.tris += t * (o.isInstancedMesh ? o.count : 1); if (o.castShadow) e.cast++; e.mats.add(o.material.uuid); m.set(k, e); n++;
    });
    const items = new Map(); for (const it of G.items.list) items.set(it.state, (items.get(it.state) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, e]) => `${String(e.n).padStart(4)} meshes ${String(Math.round(e.tris / 1000)).padStart(4)}k tris cast ${String(e.cast).padStart(3)} mats ${String(e.mats.size).padStart(3)}  ${k}`).join('\n') + `\nTOTAL ${n}\nitems by state: ${JSON.stringify([...items])}\ncustomers ${G.customers.all.length}`;
  }));
};
module.exports.mergewhy = async (page, shot, ev) => {
  console.log(await ev(() => {
    const G = __G; const why = new Map(); const ex = new Map();
    const add = (k, m) => { why.set(k, (why.get(k) || 0) + 1); if (!ex.has(k)) ex.set(k, []); if (ex.get(k).length < 6) ex.get(k).push(m.name + (m.map ? '[map:' + (m.map.image && m.map.image.width) + ']' : '')); };
    const roots = [G.world.staticRoot, ...Object.values(G.world.equip)];
    const seen = new Set();
    for (const r of roots) r.traverse((o) => {
      if (!o.isMesh || !o.userData.baked || seen.has(o.material)) return; seen.add(o.material);
      const m = o.material;
      if (m.userData.merged) return add('MERGED', m);
      if (!m.isMeshStandardMaterial) return add('type:' + m.type, m);
      if (m.transparent) return add('transparent', m);
      if ((m.emissive.r + m.emissive.g + m.emissive.b) > 0.001) return add('emissive', m);
      for (const k in m) { const v = m[k]; if (v && v.isTexture) return add('texture:' + k, m); }
      if (m.userData.noMerge) return add('noMerge', m);
      if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) return add('custom shader', m);
      add('other', m);
    });
    return [...why.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${String(n).padStart(4)} ${k}  e.g. ${ex.get(k).join(', ')}`).join('\n');
  }));
};
module.exports.otherwhat = async (page, shot, ev) => {
  console.log(await ev(() => {
    const G = __G, W = G.world; const out = new Map();
    const label = (c) => { for (const [k, v] of Object.entries(W)) { if (v === c) return 'W.' + k; if (Array.isArray(v) && v.includes(c)) return 'W.' + k + '[]'; } for (const t of W.tables) { if (t.group === c) return 'table.group'; if (t.chairGroup === c) return 'table.chairGroup'; } return (c.name || c.type) + '#' + c.children.length; };
    for (const c of W.root.children) {
      let n = 0, mats = new Set(); c.traverseVisible((o) => { if (o.isMesh && o.material.visible !== false) { n++; mats.add(o.material.uuid); } });
      if (!n) continue; const k = label(c); const e = out.get(k) || { n: 0, m: 0, cnt: 0 }; e.n += n; e.m += mats.size; e.cnt++; out.set(k, e);
    }
    const sc = []; for (const c of G.scene.children) if (c !== W.root && c !== W.staticRoot && c !== W.dyn) { let n = 0; c.traverseVisible((o) => { if (o.isMesh) n++; }); if (n) sc.push((c.name || c.type) + ':' + n); }
    return [...out.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, e]) => `${String(e.n).padStart(4)} meshes in ${e.cnt} objs  ${k}`).join('\n') + '\nscene-level: ' + sc.join(', ');
  }));
};
module.exports.rootkids = async (page, shot, ev) => {
  console.log(await ev(() => {
    const W = __G.world; const rows = [];
    for (const c of W.root.children) {
      let n = 0, anim = 0, ud = new Set(); c.traverse((o) => { if (o.isMesh && o.visible) n++; if (o.userData && typeof o.userData.update === 'function') anim++; for (const k of Object.keys(o.userData || {})) ud.add(k); });
      if (n < 3) continue;
      const tbl = W.tables.find((t) => t.group === c || t.chairGroup === c);
      rows.push(`${String(n).padStart(3)} meshes pos(${c.position.x.toFixed(1)},${c.position.y.toFixed(1)},${c.position.z.toFixed(1)}) anim:${anim} ${tbl ? 'TABLE' : ''} ud:[${[...ud].join(',')}] noBake:${!!c.userData.noBake}`);
    }
    return rows.join('\n');
  }));
};
module.exports.atlascand = async (page, shot, ev) => {
  console.log(await ev(() => {
    const G = __G, W = G.world; const rows = new Map(); let cand = 0, total = 0;
    const roots = [W.staticRoot, ...Object.values(W.equip), W.jukebox, W.clock];
    const seen = new Set();
    for (const r of roots) r.traverse((o) => {
      if (!o.isMesh || !o.userData.baked || seen.has(o)) return; seen.add(o); total++;
      const m = o.material; if (!m.map) return;
      const t = m.map, img = t.image;
      const uv = o.geometry.attributes.uv; let mn = 1e9, mx = -1e9; for (let i = 0; i < uv.count * 2; i++) { const v = uv.array[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      const others = ['normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap', 'metalnessMap', 'aoMap'].filter((k) => m[k]);
      const reason = !img || !img.width ? 'noimg' : img.width > 512 || img.height > 512 ? 'big ' + img.width + 'x' + img.height : t.repeat.x !== 1 || t.repeat.y !== 1 ? 'repeat' : (mn < -0.01 || mx > 1.01) ? 'uv ' + mn.toFixed(1) + '..' + mx.toFixed(1) : others.length ? 'maps:' + others.join('+') : m.transparent ? 'transparent' : !m.isMeshStandardMaterial ? m.type : 'CANDIDATE ' + img.width + 'x' + img.height;
      if (reason.startsWith('CANDIDATE')) cand++;
      const k = reason.replace(/ \d+x\d+$/, '');
      rows.set(k, (rows.get(k) || 0) + 1);
    });
    return `baked meshes ${total}, atlas candidates ${cand}\n` + [...rows.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => String(n).padStart(4) + ' ' + k).join('\n');
  }));
};
module.exports.npcshot = async (page, shot, ev) => {
  await ev(helpers);
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(1500);
  await ev(() => document.getElementById('c-done') && document.getElementById('c-done').click());
  await page.waitForTimeout(1500);
  await ev(() => { __G.day.phase = 'open'; __G.events.schedT = 9999; for (let i = 0; i < 6; i++) { const c = __G.customers.spawn({ instantSeat: true }); if (c) c.takeOrder(); } });
  // stand close to two tables and look at the customers
  const tabs = await ev(() => __G.customers.all.filter((c) => c.table).slice(0, 3).map((c) => [c.pos.x, c.pos.z]));
  let i = 0;
  for (const [x, z] of tabs) { await ev(([a, b]) => { __T.go(a + 0.2, b - 1.4); __T.aim(a, 1.05, b); }, [x, z]); await page.waitForTimeout(500); await frames(page, 3); await shot('npc' + (i++)); }
  await ev(() => { __T.go(0, -2.6); __T.aim(0, 1.0, 3.0); }); await page.waitForTimeout(500); await frames(page, 3); await shot('npc_room');
  console.log(await ev(() => { let n = 0; for (const c of __G.customers.all) c.npc.root.traverseVisible((o) => { if (o.isMesh && o.material.visible !== false) n++; }); return 'customers ' + __G.customers.all.length + ', NPC meshes ' + n + ', per NPC ' + (n / __G.customers.all.length).toFixed(1) + ', calls ' + __G.renderer.info.render.calls; }));
};
// which events compile NEW shaders mid-game (each = a hitch)? runs every event via the sim stepper (fast)
module.exports.evprogs = async (page, shot, ev) => {
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(1500);
  await ev(() => { document.querySelector('#c-done') && document.querySelector('#c-done').click(); });
  await page.waitForTimeout(2000);
  await ev(() => { __G.day.phase = 'open'; __G.day.introT = 0; __G.events.schedT = 9999; for (let i = 0; i < 3; i++) __G.customers.spawn({ instantSeat: true }); });
  await frames(page, 3);
  const base = await ev(() => __G.renderer.info.programs.length);
  console.log('programs at start of shift', base);
  const ids = await ev(() => __G.events.defs.map((d) => d.id));
  const hits = [];
  for (const id of ids) {
    const before = await ev(() => __G.renderer.info.programs.length);
    await ev((id) => { try { __G.events.trigger(id); } catch (e) {} __G.simStep(10, 0.05); }, id);
    await frames(page, 2);
    const after = await ev(() => __G.renderer.info.programs.length);
    if (after > before) hits.push(`${id}: +${after - before}`);
    await ev(() => { __G.events.reset(); __G.hazards.clearAll(); __G.mods = (window.__dm || (() => __G.mods))(); });
  }
  console.log('events that compiled new shaders:', hits.length ? hits.join(', ') : 'none');
  console.log('programs at end', await ev(() => __G.renderer.info.programs.length));
};
module.exports.progdiff = async (page, shot, ev) => {
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(1500);
  await ev(() => { document.querySelector('#c-done') && document.querySelector('#c-done').click(); });
  await page.waitForTimeout(2000);
  await ev(() => { __G.day.phase = 'open'; __G.day.introT = 0; __G.events.schedT = 9999; for (let i = 0; i < 3; i++) __G.customers.spawn({ instantSeat: true }); });
  await frames(page, 3);
  for (const id of (process.env.EVS || 'ghost,disco,soda_flood').split(',')) {
    const before = await ev(() => __G.renderer.info.programs.map((p) => p.cacheKey));
    await ev((id) => { __G.events.trigger(id); __G.simStep(10, 0.05); }, id);
    await frames(page, 2);
    const diff = await ev((b) => { const set = new Set(b); return __G.renderer.info.programs.filter((p) => !set.has(p.cacheKey)).map((p) => { const k = p.cacheKey; const mats = []; __G.scene.traverse((o) => { if (o.material && !Array.isArray(o.material) && __G.renderer.properties.get(o.material).currentProgram === p) mats.push(o.material.type + ':' + (o.material.name || '') + (o.material.transparent ? ':tr' : '') + (o.material.vertexColors ? ':vc' : '') + (o.material.map ? ':map' : '') + '@' + (o.parent && (o.parent.type + ':' + (o.parent.userData && Object.keys(o.parent.userData).join('|'))))); }); return p.name + ' <- ' + [...new Set(mats)].slice(0, 4).join(' ; '); }); }, before);
    console.log(id, '=>', JSON.stringify(diff));
    await ev(() => { __G.events.reset(); __G.hazards.clearAll(); __G.mods = (window.__dm || (() => __G.mods))(); });
  }
};
module.exports.keydiff = async (page, shot, ev) => {
  await ev(() => { __G.tutorial.finish(true); });
  await page.waitForTimeout(1500);
  await ev(() => { document.querySelector('#c-done') && document.querySelector('#c-done').click(); });
  await page.waitForTimeout(2000);
  await ev(() => { __G.day.phase = 'open'; __G.events.schedT = 9999; });
  await frames(page, 3);
  const id = process.env.EV || 'ghost';
  const before = await ev(() => __G.renderer.info.programs.map((p) => p.cacheKey));
  await ev((id) => { __G.events.trigger(id); __G.simStep(10, 0.05); }, id);
  await frames(page, 2);
  console.log(await ev(([b, same]) => {
    const set = new Set(b); const out = [];
    for (const p of __G.renderer.info.programs) {
      if (set.has(p.cacheKey)) continue;
      const nk = p.cacheKey.split(',');
      let best = null, bd = 1e9;
      for (const k of b) { const ok = k.split(','); if (ok.length !== nk.length || (same && ok[52] !== nk[52])) continue; let d = 0; for (let i = 0; i < ok.length; i++) if (ok[i] !== nk[i]) d++; if (d < bd) { bd = d; best = ok; } }
      const diffs = []; if (best) for (let i = 0; i < nk.length; i++) if (best[i] !== nk[i]) diffs.push(i + ': ' + String(best[i]).slice(0, 40) + ' -> ' + String(nk[i]).slice(0, 40));
      out.push('NEW (' + bd + ' diffs): ' + diffs.join(' | '));
    }
    return out.join('\n');
  }, [before, !!process.env.SAMEOPQ]));
};
module.exports.transp = async (page, shot, ev) => {
  const cnt = () => ev(() => { const ps = __G.renderer.info.programs; return ps.length + ' programs, non-opaque: ' + ps.filter((p) => { const k = p.cacheKey.split(','); return k[52] !== undefined && !(+k[52] & (1 << 17)); }).length; });
  console.log('after boot', await cnt());
  await ev(() => { __G.tutorial.finish(true); }); await page.waitForTimeout(1500);
  console.log('after tutorial.finish', await cnt());
  await ev(() => { document.querySelector('#c-done') && document.querySelector('#c-done').click(); }); await page.waitForTimeout(2000);
  console.log('after customize done', await cnt());
};
