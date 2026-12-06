// Persistent save data (meta progression + the current run + settings).
import sdk from './sdk.js';
import { todayStr } from './util.js';

const KEY = 'chaosCookingSim_save_v1';

export function defaultSave() {
  return {
    v: 1,
    tutorialDone: false,
    profile: {
      name: 'The Greasy Spoon',
      neon: 'pink',
      wall: 'mint',
      floor: 'checker',
      vinyl: 'red',
      tabletop: 'wood',
      outfit: 'white',
      mascot: 'burger'
    },
    decor: {},              // id -> true (owned & placed)
    meta: {
      xp: 0, level: 1, spatulas: 0, bestDay: 0, runs: 0,
      totalServed: 0, totalEarned: 0, totalFires: 0, totalCritters: 0, totalMesses: 0,
      perfectCooks: 0, served: 0, servedKinds: {}, discovered: {}, achievements: {},
      loginStreak: 0, lastLogin: '', lastDayPlayed: 0, thrown: 0, slips: 0, ragdolls: 0
    },
    run: null,              // {day, cash, rep, upgrades:{}, secondChanceUsed}
    settings: { music: 0.6, sfx: 0.8, sens: 1, invertY: false, quality: 'auto', fov: 75 }
  };
}

function merge(def, obj) {
  if (!obj || typeof obj !== 'object') return def;
  for (const k of Object.keys(def)) {
    if (obj[k] === undefined) continue;
    if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k]) && obj[k] && typeof obj[k] === 'object') {
      // keep dictionaries (served/discovered/etc) fully
      if (Object.keys(def[k]).length === 0) def[k] = obj[k];
      else merge(def[k], obj[k]);
    } else def[k] = obj[k];
  }
  return def;
}

// Older builds used meta.served both as a per-dish dictionary AND as the customers-served
// counter, which turned it into the string "[object Object]111..." and broke serving.
// Repair it: count the appended 1s, move any dictionary over to servedKinds.
function repairMeta(m) {
  if (!m) return;
  const s = m.served;
  if (typeof s === 'number' && isFinite(s)) return;
  if (s && typeof s === 'object') { m.servedKinds = Object.assign({}, s, m.servedKinds || {}); m.served = 0; return; }
  if (typeof s === 'string') { const mm = s.match(/^\[object Object\](1*)$/); m.served = mm ? mm[1].length : (parseInt(s, 10) || 0); return; }
  m.served = 0;
}

export const save = {
  data: defaultSave(),
  _t: null,
  load() {
    try {
      const raw = sdk.getItem(KEY);
      if (raw) this.data = merge(defaultSave(), JSON.parse(raw));
      repairMeta(this.data.meta);
    } catch (e) { console.warn('save load failed', e); this.data = defaultSave(); }
    return this.data;
  },
  write() {
    clearTimeout(this._t); this._t = null;
    try { sdk.setItem(KEY, JSON.stringify(this.data)); } catch (e) { console.warn('save failed', e); }
  },
  // write now if a debounced save is still waiting (tab hidden / closed)
  flush() { if (this._t) this.write(); },
  // debounce writes during gameplay
  soon() {
    clearTimeout(this._t);
    this._t = setTimeout(() => this.write(), 800);
  },
  reset() { this.data = defaultSave(); this.write(); },

  // daily login reward bookkeeping; returns {streak, reward, isNew}
  checkLogin() {
    const m = this.data.meta;
    const today = todayStr();
    if (m.lastLogin === today) return { streak: m.loginStreak, reward: 0, isNew: false };
    const y = new Date(); y.setDate(y.getDate() - 1);
    const yesterday = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`;
    m.loginStreak = m.lastLogin === yesterday ? m.loginStreak + 1 : 1;
    m.lastLogin = today;
    const reward = Math.min(5 + m.loginStreak * 5, 50);
    m.spatulas += reward;
    this.write();
    return { streak: m.loginStreak, reward, isNew: true };
  }
};
