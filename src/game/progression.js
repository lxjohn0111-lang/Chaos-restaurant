// Meta progression: XP & chef levels, unlocks, achievements, daily goals, codex discoveries, spatulas.
import { G } from '../core/state.js';
import { pick, shuffle, clamp } from '../core/util.js';
import { MENU } from './orders.js';

export const TITLES = ['Dishwasher Dropout', 'Toast Apprentice', 'Grill Cadet', 'Patty Whisperer', 'Sauce Boss', 'Bun Baron', 'Egg Enthusiast', 'Fry Lord', 'Spatula Samurai', 'Captain Crispy', 'Duke of Diners', 'Burger Wizard', 'Grease Lightning', 'Chaos Chef', 'Kitchen Legend', 'Michelin Mayhem', 'Supreme Sizzler', 'Lord of the Fries', 'Grand Grillmaster', 'Culinary Overlord', 'The Patty Prophet', 'Emperor of Eggs', 'Cosmic Cook', 'Chef of the Multiverse', 'Literally Gordon (no)', 'Immortal Short-Order God'];
export const UNLOCKS = { egg: 1, sandwich: 1, tomato: 1, fries: 2, bacon: 3, coffee: 4, onion: 5, hotdog: 6, shake: 8 };
const UNLOCK_INFO = {
  fries: { icon: '🍟', name: 'FRIES', how: 'Grab raw fries from the freezer → drop them in the fryer → lift the basket when golden!' },
  bacon: { icon: '🥓', name: 'BACON', how: 'Bacon lives in the Cold Well. Grill it until crispy — goes on burgers, BLTs and breakfast!' },
  coffee: { icon: '☕', name: 'COFFEE', how: 'Grab a mug from the rack → put it in the espresso machine → wait for the ding!' },
  onion: { icon: '🧅', name: 'ONIONS', how: 'Chop onions on the cutting board into rings. Customers will cry tears of joy.' },
  hotdog: { icon: '🌭', name: 'HOT DOGS', how: 'Hot dog bun on a plate + grilled sausage + mustard or ketchup squiggle!' },
  shake: { icon: '🍨', name: 'MILKSHAKES', how: 'Hit a flavor button on the blender, wait for the BRRR, grab your shake!' }
};
export const COSMETIC_LEVELS = {
  floor: { checker: 1, cherry: 1, teal: 2, terrazzo: 3, wood: 5, hex: 7, galaxy: 12 },
  wall: { mint: 1, butter: 1, salmon: 1, sky: 1, lavender: 2, sage: 3, peach: 4, charcoal: 6, bubblegum: 8 },
  vinyl: { red: 1, teal: 1, yellow: 1, purple: 2, green: 3, black: 5, pink: 7 },
  tabletop: { wood: 1, red: 1, marble: 3, mint: 4, black: 9 },
  outfit: { white: 1, red: 1, black: 2, blue: 4, gold: 10, pink: 6 },
  mascot: { burger: 1, egg: 1, cola: 3, fries: 6, tomato: 9 },
  neon: { pink: 1, cyan: 1, yellow: 1, green: 1, orange: 2, purple: 2, red: 3, white: 5 }
};

export const ACHIEVEMENTS = [
  { id: 'first_serve', name: 'First Customer', desc: 'Serve your very first customer', icon: '🍽️', stat: 'served', n: 1, sp: 5 },
  { id: 'serve_50', name: 'Regular Business', desc: 'Serve 50 customers', icon: '🧾', stat: 'served', n: 50, sp: 15 },
  { id: 'serve_250', name: 'Fast Food Machine', desc: 'Serve 250 customers', icon: '🏭', stat: 'served', n: 250, sp: 40 },
  { id: 'serve_1000', name: 'Billions Served (almost)', desc: 'Serve 1000 customers', icon: '🌍', stat: 'served', n: 1000, sp: 100 },
  { id: 'perfect_10', name: 'Perfectionist', desc: 'Cook 10 perfect items', icon: '✨', stat: 'perfect', n: 10, sp: 10 },
  { id: 'perfect_200', name: 'Michelin Material', desc: 'Cook 200 perfect items', icon: '⭐', stat: 'perfect', n: 200, sp: 50 },
  { id: 'flip_100', name: 'Flip Master', desc: 'Flip 100 patties', icon: '🥩', stat: 'flips', n: 100, sp: 20 },
  { id: 'fire_1', name: 'Firefighter', desc: 'Put out a fire', icon: '🧯', stat: 'firesOut', n: 1, sp: 5 },
  { id: 'fire_30', name: 'Smokey the Chef', desc: 'Put out 30 fires', icon: '🚒', stat: 'firesOut', n: 30, sp: 30 },
  { id: 'critter_1', name: 'Pest Control', desc: 'Catch a critter', icon: '🐀', stat: 'critters', n: 1, sp: 5 },
  { id: 'critter_30', name: 'Animal Wrangler', desc: 'Catch 30 critters', icon: '🤠', stat: 'critters', n: 30, sp: 30 },
  { id: 'mess_1', name: 'Mop Life', desc: 'Clean a mess', icon: '🧹', stat: 'messes', n: 1, sp: 5 },
  { id: 'mess_50', name: 'Spotless', desc: 'Clean 50 messes', icon: '🫧', stat: 'messes', n: 50, sp: 30 },
  { id: 'day_3', name: 'Still Open!', desc: 'Survive 3 days in one run', icon: '📅', stat: 'bestDay', n: 3, sp: 10 },
  { id: 'day_7', name: 'One Whole Week', desc: 'Survive 7 days in one run', icon: '🗓️', stat: 'bestDay', n: 7, sp: 25 },
  { id: 'day_15', name: 'Local Legend', desc: 'Survive 15 days in one run', icon: '🏅', stat: 'bestDay', n: 15, sp: 60 },
  { id: 'day_30', name: 'Unkillable', desc: 'Survive 30 days in one run', icon: '👑', stat: 'bestDay', n: 30, sp: 150 },
  { id: 'combo_5', name: 'On Fire (Good Kind)', desc: 'Reach a x5 combo', icon: '🔥', stat: 'maxCombo', n: 5, sp: 10 },
  { id: 'combo_12', name: 'Unstoppable', desc: 'Reach a x12 combo', icon: '⚡', stat: 'maxCombo', n: 12, sp: 40 },
  { id: 'rich', name: 'Money Bags', desc: 'Have $1000 at once', icon: '💰', stat: 'maxCash', n: 1000, sp: 30 },
  { id: 'discover_25', name: 'Weird Collector', desc: 'Discover 25 chaos events', icon: '📖', stat: 'discovered', n: 25, sp: 20 },
  { id: 'discover_60', name: 'Weirdologist', desc: 'Discover 60 chaos events', icon: '🔬', stat: 'discovered', n: 60, sp: 50 },
  { id: 'discover_all', name: 'Seen It All', desc: 'Discover 110 chaos events', icon: '🌌', stat: 'discovered', n: 110, sp: 200 },
  { id: 'level_10', name: 'Big Shot', desc: 'Reach Chef Level 10', icon: '🎖️', stat: 'level', n: 10, sp: 30 },
  { id: 'decor_5', name: 'Interior Designer', desc: 'Own 5 decorations', icon: '🛋️', stat: 'decor', n: 5, sp: 15 },
  { id: 'decor_all', name: 'Dream Diner', desc: 'Own every decoration', icon: '🏰', stat: 'decor', n: 21, sp: 100 },
  { id: 'trickshot', name: 'Nothing But Bin', desc: 'Throw something into the trash from afar', icon: '🏀', stat: 'trickshots', n: 1, sp: 10 },
  { id: 'bonk', name: 'Customer Service', desc: 'Bonk a customer with food', icon: '🤕', manual: true, sp: 5 },
  { id: 'yeet', name: 'YEET', desc: 'Throw food across the room', icon: '🚀', manual: true, sp: 5 },
  { id: 'five_second', name: '5 Second Rule', desc: 'Pick up food from the floor in time', icon: '⏱️', manual: true, sp: 5 },
  { id: 'foamed', name: 'Not On Fire', desc: 'Spray a customer with the extinguisher', icon: '🫧', manual: true, sp: 5 },
  { id: 'slip_10', name: 'Banana Enthusiast', desc: 'Slip 10 times', icon: '🍌', stat: 'slips', n: 10, sp: 10 },
  { id: 'alien_friend', name: 'Galactic Ambassador', desc: 'Serve an alien', icon: '👽', manual: true, sp: 15 },
  { id: 'critic_love', name: 'Critic\'s Choice', desc: 'Impress the food critic', icon: '🧐', manual: true, sp: 25 },
  { id: 'inspector_pass', name: 'Grade A', desc: 'Pass a health inspection', icon: '📋', manual: true, sp: 20 },
  { id: 'no_angry', name: 'Customer Whisperer', desc: 'Finish a busy day with zero angry customers', icon: '😇', manual: true, sp: 20 }
];

const GOALS = [
  { id: 'serve', text: (n) => `Serve ${n} customers`, n: (d) => Math.round(4 + d * 1.6), stat: 'served', sp: 6 },
  { id: 'burgers', text: (n) => `Serve ${n} burgers`, n: (d) => Math.round(2 + d * 0.9), stat: 'kind_burger', sp: 5 },
  { id: 'perfect', text: (n) => `Cook ${n} PERFECT items`, n: (d) => Math.round(3 + d * 1.1), stat: 'perfect', sp: 6 },
  { id: 'earn', text: (n) => `Earn $${n}`, n: (d) => Math.round((50 + d * 35) / 10) * 10, stat: 'earned', sp: 6 },
  { id: 'fires', text: (n) => `Put out ${n} fire${n > 1 ? 's' : ''}`, n: (d) => (d < 4 ? 1 : 2), stat: 'firesOut', sp: 6 },
  { id: 'critters', text: (n) => `Catch ${n} critter${n > 1 ? 's' : ''}`, n: (d) => (d < 5 ? 1 : 2), stat: 'critters', sp: 6 },
  { id: 'clean', text: (n) => `Mop ${n} mess${n > 1 ? 'es' : ''}`, n: (d) => (d < 3 ? 1 : 2), stat: 'messes', sp: 5 },
  { id: 'combo', text: (n) => `Reach a x${n} combo`, n: (d) => Math.min(10, 3 + Math.floor(d / 2)), stat: 'maxCombo', max: true, sp: 7 },
  { id: 'drinks', text: (n) => `Serve ${n} drinks`, n: (d) => Math.round(2 + d * 0.8), stat: 'drinks', sp: 5 },
  { id: 'tips', text: (n) => `Earn $${n} in tips`, n: (d) => Math.round((10 + d * 8) / 5) * 5, stat: 'tips', sp: 6 },
  { id: 'events', text: (n) => `Survive ${n} chaos events`, n: (d) => Math.round(3 + d * 0.8), stat: 'events', sp: 5 }
];

export const prog = {
  get m() { return G.save.data.meta; },
  xpFor(L) { return Math.round(90 + 55 * Math.pow(L - 1, 1.3)); },
  title(L = this.m.level) { return TITLES[Math.min(TITLES.length - 1, L - 1)]; },
  isUnlocked(key) { return !key || (UNLOCKS[key] || 1) <= this.m.level; },
  unlockLevel(key) { return UNLOCKS[key] || 1; },
  cosmeticUnlocked(cat, id) { return (COSMETIC_LEVELS[cat]?.[id] || 1) <= this.m.level; },
  menuItems() {
    const out = [];
    for (const [k, m] of Object.entries(MENU)) if (!m.unlock || this.isUnlocked(m.unlock)) out.push({ name: m.name, price: m.price });
    out.push({ name: 'Mystery Meat', price: '??' });
    return out.slice(0, 10);
  },
  nextUnlock() {
    const L = this.m.level;
    let best = null;
    for (const [k, lv] of Object.entries(UNLOCKS)) if (lv > L && (!best || lv < best.lv)) best = { key: k, lv, ...UNLOCK_INFO[k] };
    for (const [cat, list] of Object.entries(COSMETIC_LEVELS)) for (const [id, lv] of Object.entries(list)) if (lv > L && (!best || lv < best.lv)) best = { key: id, lv, icon: '🎨', name: `${cat} style: ${id}` };
    return best;
  },
  addXP(n) {
    if (G.tutorial && G.tutorial.active && !G.tutorial.allowXP) n = Math.ceil(n * 0.5);
    const m = this.m;
    m.xp += Math.round(n);
    G.day && G.day.today && (G.day.today.xp = (G.day.today.xp || 0) + Math.round(n));
    let leveled = false;
    while (m.xp >= this.xpFor(m.level)) {
      m.xp -= this.xpFor(m.level);
      m.level++;
      leveled = true;
      this.onLevelUp(m.level);
    }
    G.ui && G.ui.updateXP(leveled);
    G.save.soon();
  },
  onLevelUp(L) {
    const newRecipes = Object.entries(UNLOCKS).filter(([k, lv]) => lv === L).map(([k]) => UNLOCK_INFO[k]).filter(Boolean);
    const cos = [];
    for (const [cat, list] of Object.entries(COSMETIC_LEVELS)) for (const [id, lv] of Object.entries(list)) if (lv === L) cos.push(`${cat}: ${id}`);
    const sp = 5 + L * 2;
    this.m.spatulas += sp;
    G.audio.play('levelup');
    G.fx.addShake(0.3);
    G.ui.levelUp(L, this.title(L), newRecipes, cos, sp);
    G.sdk.happytime();
    this.check('level', L);
    G.world && G.world.redrawMenu();
    G.save.soon();
  },
  addSpatulas(n, why = '') { this.m.spatulas += n; G.ui && G.ui.updateSpatulas(n, why); G.save.soon(); },

  // stats
  // addToday=false when the caller already updated G.day.today itself (avoids double counting)
  stat(name, n = 1, addToday = true) {
    const m = this.m;
    m[name] = (+m[name] || 0) + n;
    if (addToday && G.day && G.day.today) G.day.today[name] = (G.day.today[name] || 0) + n;
    this.checkGoals();
    this.check(name, m[name]);
  },
  setMax(name, v) {
    const m = this.m;
    if (v > (m[name] || 0)) m[name] = v;
    if (G.day && G.day.today && v > (G.day.today[name] || 0)) G.day.today[name] = v;
    this.checkGoals();
    this.check(name, m[name]);
  },
  recordServe(kind) {
    const k = this.m.servedKinds || (this.m.servedKinds = {}); // per-dish tally ("served" itself is the customer count)
    k[kind] = (k[kind] || 0) + 1;
    this.stat('kind_' + kind, 1);
    if (['soda', 'coffee', 'shake'].includes(kind)) this.stat('drinks', 1);
  },
  check(stat, value) {
    for (const a of ACHIEVEMENTS) if (a.stat === stat && value >= a.n) this.unlockAch(a.id);
  },
  unlockAch(id) {
    const A = this.m.achievements;
    if (A[id]) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    A[id] = Date.now();
    this.m.spatulas += a.sp;
    G.ui && G.ui.achievement(a);
    G.audio && G.audio.play('fanfare');
    G.save.soon();
  },

  // codex
  discover(ev) {
    const D = this.m.discovered;
    if (D[ev.id]) return false;
    D[ev.id] = 1;
    const n = Object.keys(D).length;
    const sp = ev.rarity === 'legendary' ? 15 : ev.rarity === 'rare' ? 6 : 2;
    this.m.spatulas += sp;
    G.ui.discovery(ev, n, sp);
    this.check('discovered', n);
    G.save.soon();
    return true;
  },
  discoveredCount() { return Object.keys(this.m.discovered).length; },

  // daily goals
  makeGoals(day) {
    const pool = shuffle(GOALS.filter((g) => !(g.id === 'critters' && day < 2) && !(g.id === 'drinks' && day < 1)));
    const chosen = pool.slice(0, 3);
    return chosen.map((g) => {
      const n = Math.max(1, g.n(day));
      return { id: g.id, text: g.text(n), target: n, stat: g.stat, max: !!g.max, sp: g.sp + Math.floor(day / 2), done: false, progress: 0 };
    });
  },
  checkGoals() {
    if (!G.day || !G.day.goals) return;
    for (const g of G.day.goals) {
      if (g.done) continue;
      g.progress = Math.min(g.target, G.day.today[g.stat] || 0);
      if (g.progress >= g.target) {
        g.done = true;
        this.m.spatulas += g.sp;
        this.addXP(20);
        G.ui.goalDone(g);
        G.audio.play('stinger_good');
        G.sdk.happytime();
      }
    }
    G.ui && G.ui.updateGoals();
  }
};
