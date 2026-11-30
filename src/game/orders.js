// Menu, order generation and dish evaluation.
import { G } from '../core/state.js';
import { pick, chance, randInt, shuffle } from '../core/util.js';
import { FLAVORS, SHAKES } from '../models/food.js';

export const MENU = {
  burger: { name: 'Burger', icon: '🍔', price: 8, unlock: null },
  breakfast: { name: 'Eggs', icon: '🍳', price: 6, unlock: 'egg' },
  sandwich: { name: 'Sandwich', icon: '🥪', price: 7, unlock: 'sandwich' },
  fries: { name: 'Fries', icon: '🍟', price: 4, unlock: 'fries' },
  hotdog: { name: 'Hot Dog', icon: '🌭', price: 6, unlock: 'hotdog' },
  soda: { name: 'Soda', icon: '🥤', price: 3, unlock: null },
  coffee: { name: 'Coffee', icon: '☕', price: 3, unlock: 'coffee' },
  shake: { name: 'Milkshake', icon: '🍨', price: 5, unlock: 'shake' }
};
export const FILL_ICON = { patty: '🥩', cheese: '🧀', lettuce_chopped: '🥬', tomato_sliced: '🍅', onion_rings: '🧅', bacon: '🥓', ham: '🍖', fried_egg: '🍳', sausage: '🌭', ketchup_layer: '🔴', mustard_layer: '🟡' };
export const FILL_NAME = { patty: 'patty', cheese: 'cheese', lettuce_chopped: 'lettuce', tomato_sliced: 'tomato', onion_rings: 'onion', bacon: 'bacon', ham: 'ham', fried_egg: 'egg', sausage: 'sausage', ketchup_layer: 'ketchup', mustard_layer: 'mustard' };
export const FLAVOR_ICON = { cola: '🟤', orange: '🟠', lime: '🟢', cherry: '🔴', vanilla: '⚪', chocolate: '🟤', strawberry: '🩷' };

const q = (c) => (c < 0.35 ? 0.1 : c < 0.85 ? 0.7 : c <= 1.3 ? 1 : c <= 1.75 ? 0.6 : 0.25);

export const orders = {
  unlocked(key) { return !key || G.prog.isUnlocked(key); },

  generate(opts = {}) {
    const day = G.day.day || 1;
    const items = [];
    const mains = ['burger', 'burger', 'breakfast', 'sandwich', 'hotdog'].filter((k) => this.unlocked(MENU[k].unlock));
    const forced = opts.only;
    if (forced) { for (const k of forced) items.push(this.makeItem(k)); return items; }
    const r = Math.random();
    const wantMain = r < 0.85 || day <= 1;
    if (wantMain) items.push(this.makeItem(pick(mains)));
    const sideChance = Math.min(0.55, 0.15 + day * 0.06);
    if (this.unlocked('fries') && chance(sideChance)) items.push(this.makeItem('fries'));
    const drinkChance = items.length === 0 ? 1 : Math.min(0.7, 0.3 + day * 0.05);
    if (chance(drinkChance) || items.length === 0) {
      const drinks = ['soda', 'soda', 'coffee', 'shake'].filter((k) => this.unlocked(MENU[k].unlock));
      items.push(this.makeItem(pick(drinks)));
    }
    if (G.mods.drinksOnly) return [this.makeItem('soda')];
    return items.slice(0, day <= 1 ? 2 : 3);
  },

  makeItem(kind) {
    const day = G.day.day || 1;
    const U = (k) => G.prog.isUnlocked(k);
    const it = { kind, fills: [], flavor: null, done: false };
    const extraMax = Math.min(4, 1 + Math.floor(day / 2));
    if (kind === 'burger') {
      it.fills.push('patty');
      if (day >= 4 && chance(0.15)) it.fills.push('patty');
      const tops = ['cheese', 'lettuce_chopped'];
      if (U('tomato')) tops.push('tomato_sliced');
      if (U('onion')) tops.push('onion_rings');
      if (U('bacon')) tops.push('bacon');
      tops.push('ketchup_layer');
      shuffle(tops);
      const n = randInt(day <= 1 ? 1 : 0, Math.min(extraMax, tops.length));
      it.fills.push(...tops.slice(0, n));
    } else if (kind === 'sandwich') {
      const opts = [['ham', 'cheese'], ['ham', 'lettuce_chopped'], ['cheese', 'lettuce_chopped', 'tomato_sliced'].filter((f) => f !== 'tomato_sliced' || U('tomato'))];
      if (U('bacon')) opts.push(['bacon', 'lettuce_chopped', 'tomato_sliced']);
      if (U('egg')) opts.push(['fried_egg', 'cheese']);
      it.fills = pick(opts).slice();
    } else if (kind === 'hotdog') {
      it.fills = ['sausage', pick(['mustard_layer', 'ketchup_layer', 'mustard_layer'])];
      if (U('onion') && chance(0.35)) it.fills.push('onion_rings');
    } else if (kind === 'breakfast') {
      it.fills = ['fried_egg'];
      if (chance(0.3) && day >= 2) it.fills.push('fried_egg');
      if (U('bacon') && chance(0.5)) it.fills.push('bacon');
    } else if (kind === 'soda') {
      it.flavor = pick(Object.keys(FLAVORS));
    } else if (kind === 'shake') {
      it.flavor = pick(Object.keys(SHAKES));
    }
    return it;
  },

  label(it) {
    const m = MENU[it.kind] || { name: it.kind, icon: '❓' };
    if (it.kind === 'soda') return FLAVORS[it.flavor]?.name || 'Soda';
    if (it.kind === 'shake') return SHAKES[it.flavor]?.name || 'Milkshake';
    if (it.kind === 'burger') {
      const f = it.fills;
      const pat = f.filter((x) => x === 'patty').length;
      let n = (pat > 1 ? 'Double ' : '') + (f.includes('cheese') ? 'Cheeseburger' : 'Burger');
      if (f.includes('bacon')) n = 'Bacon ' + n;
      return n;
    }
    if (it.kind === 'sandwich') { const f = it.fills; if (f.includes('bacon') && f.includes('lettuce_chopped')) return 'BLT'; if (f.includes('fried_egg')) return 'Egg Sandwich'; if (f.includes('ham')) return 'Ham Sandwich'; return 'Veggie Sandwich'; }
    if (it.kind === 'breakfast') { const e = it.fills.filter((x) => x === 'fried_egg').length; return (e > 1 ? 'Two Eggs' : 'Fried Egg') + (it.fills.includes('bacon') ? ' & Bacon' : ''); }
    if (it.kind === 'empty') return 'Empty Plate (???)';
    if (it.kind === 'meat') return 'JUST MEAT';
    return m.name;
  },
  icon(it) { if (it.kind === 'soda') return '🥤'; if (it.kind === 'empty') return '🍽️'; if (it.kind === 'meat') return '🥩'; return (MENU[it.kind] || {}).icon || '❓'; },
  price(it) { return ((MENU[it.kind] || { price: 5 }).price + it.fills.length * 0.5); },

  // what did the player actually make?
  analyze(dish) {
    const A = { kind: 'junk', fills: [], quality: 1, raw: false, burnt: false, flavor: null, dirty: !!dish.dirty };
    const qs = [];
    const checkCook = (f) => {
      if (f.type === 'patty') { const lo = Math.min(f.cookA, f.cookB), hi = Math.max(f.cookA, f.cookB); qs.push(Math.min(q(lo), q(hi))); if (lo < 0.35) A.raw = true; if (hi > 1.75) A.burnt = true; }
      else if (f.type === 'bacon' || f.type === 'sausage' || f.type === 'fried_egg') { qs.push(q(f.cook)); if (f.cook < 0.3) A.raw = true; if (f.cook > 1.75) A.burnt = true; }
    };
    if (dish.type === 'plate') {
      const base = dish.base ? dish.base.type : null;
      A.fills = dish.fillings.map((f) => f.type);
      dish.fillings.forEach(checkCook);
      if (dish.fillings.some((f) => f.dirty) || (dish.base && dish.base.dirty)) A.dirty = true;
      const has = (t) => A.fills.includes(t);
      if (base === 'bun') A.kind = has('patty') ? 'burger' : 'bun';
      else if (base === 'bread') A.kind = 'sandwich';
      else if (base === 'hotdog_bun') A.kind = has('sausage') ? 'hotdog' : 'bun';
      else if (!A.fills.length) A.kind = 'empty';
      else if (has('fried_egg') && A.fills.every((f) => ['fried_egg', 'bacon', 'ketchup_layer'].includes(f))) A.kind = 'breakfast';
      else if (A.fills.every((f) => f === 'patty' || f === 'bacon' || f === 'sausage')) A.kind = 'meat';
      else A.kind = 'mess';
    } else if (dish.type === 'fries') { A.kind = 'fries'; qs.push(q(dish.cook)); if (dish.cook < 0.4) A.raw = true; if (dish.cook > 1.75) A.burnt = true; }
    else if (dish.type === 'cup') { A.kind = dish.fill > 0.05 ? 'soda' : 'emptycup'; A.flavor = dish.flavor; qs.push(dish.fill >= 0.8 ? 1 : dish.fill >= 0.55 ? 0.7 : 0.3); A.lowFill = dish.fill < 0.55; }
    else if (dish.type === 'mug') { A.kind = dish.fill > 0.9 ? 'coffee' : 'emptymug'; }
    else if (dish.type === 'shake') { A.kind = 'shake'; A.flavor = dish.flavor; }
    else if (dish.type === 'cake') A.kind = 'cake';
    A.quality = qs.length ? qs.reduce((a, b) => a + b, 0) / qs.length : 1;
    if (A.dirty) A.quality *= 0.6;
    return A;
  },

  // compare an analysis against an order item
  match(it, A) {
    const lbl = this.label(it);
    if (it.kind === 'any') return { ok: true, quality: A.quality, extras: [] };
    if (it.kind === 'anyburger' && A.kind === 'burger') return { ok: true, quality: A.quality, extras: [] };
    if (A.kind !== it.kind) {
      if (A.kind === 'emptycup') return { ok: false, reason: 'The cup is EMPTY. Bold move.' };
      return { ok: false, reason: pick([`That's not a ${lbl}!`, `I ordered a ${lbl}...`, `What IS this? I wanted a ${lbl}.`]) };
    }
    if ((it.kind === 'soda' || it.kind === 'shake') && it.flavor && A.flavor !== it.flavor) return { ok: false, reason: `Wrong flavor! I wanted ${lbl}.` };
    if (A.lowFill) return { ok: false, reason: 'Half empty? Or half full? Either way: NO.' };
    const need = [...it.fills];
    const have = [...A.fills];
    const missing = [];
    for (const f of need) { const i = have.indexOf(f); if (i >= 0) have.splice(i, 1); else missing.push(f); }
    if (missing.length) return { ok: false, reason: `Missing ${missing.map((m) => FILL_ICON[m] + ' ' + FILL_NAME[m]).join(', ')}!` };
    if (A.raw && !G.mods.rawOk) return { ok: false, reason: pick(['It\'s still RAW! 🐄', 'Did you even cook this?!', 'I can hear it mooing!']) };
    let quality = A.quality;
    if (A.burnt) quality = G.mods.burntPreferred ? 1.2 : Math.min(quality, 0.35);
    else if (G.mods.burntPreferred) quality *= 0.6;
    return { ok: true, quality, extras: have, burnt: A.burnt, dirty: A.dirty };
  }
};
