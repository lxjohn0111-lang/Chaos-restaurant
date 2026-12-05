// DOM UI: HUD, tickets, prompts, world-anchored tags/bubbles/gauges, banners, dialogs and all menu screens.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { fmtMoney, fmtClock, clamp, escapeHtml, pick, rand } from '../core/util.js';
import { orders, FILL_ICON, FLAVOR_ICON } from '../game/orders.js';
import { FLAVORS, SHAKES } from '../models/food.js';
import { ACHIEVEMENTS, COSMETIC_LEVELS, UNLOCKS } from '../game/progression.js';
import { UPGRADES } from '../game/day.js';
import { DECOR, WALL_COLORS } from '../world/world.js';
import { FLOOR_STYLES, NEON_COLORS } from '../gfx/textures.js';
import { VINYL, TABLETOPS, MASCOTS } from '../models/decor.js';
import { music } from '../core/audio.js';

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const tv = new THREE.Vector3();

const OUTFITS = { white: '#f8f9fa', red: '#e03131', black: '#2b2b2e', blue: '#1c7ed6', pink: '#f783ac', gold: '#ffcc33' };
const NAME_A = ['The Greasy', 'Burger', 'Chaos', 'The Wobbly', 'Sizzle', 'The Jolly', 'Patty', 'Mega', 'The Golden', 'Lucky', 'Cosmic', 'The Crispy', 'Big', 'The Sloppy', 'Uncle Sal\'s'];
const NAME_B = ['Spoon', 'Bonanza', 'Kitchen', 'Diner', 'Shack', 'Grill', 'Palace', 'Bistro', 'Fork', 'Café', 'Junction', 'Lounge', 'Hut', 'Emporium', 'Joint'];
const SONGS = [['diner', 'Diner Swing'], ['disco', 'Disco Inferno-ish'], ['calm', 'Lo-Fi Fries to Chill To'], ['rush', 'Rush Hour Jazz'], ['silent', 'Ragtime Rumble'], ['vapor', 'Ｖａｐｏｒ  Ｂｕｒｇｅｒ'], ['rave', 'Crab Rave (Unofficial)'], ['polka', 'Polka Nightmare']];

export const ui = {
  root: null, tags: new Map(), bubbles: new Map(), gauges: new Map(), gaugeUsed: new Set(), popups: [], tickets: new Map(), songIdx: 0, toasts: [],
  init() {
    this.root = $('#ui');
    this.root.innerHTML = `
      <div id="hud" class="hidden">
        <div class="hud-left panel">
          <div class="dayrow"><span class="daybadge">DAY <b id="h-day">1</b></span><span class="clock" id="h-clock">9:00 AM</span></div>
          <div class="daybar"><div id="h-daybar"></div><span class="sun">☀️</span></div>
          <div class="cashrow"><span class="cash" id="h-cash">$0</span><span class="today" id="h-today"></span></div>
          <div class="reprow"><span class="stars" id="h-stars"></span><span class="replabel">reputation</span></div>
        </div>
        <div class="hud-right panel">
          <div class="lvlrow"><span class="lvl" id="h-lvl">1</span><div class="lvlinfo"><div class="title" id="h-title">Chef</div><div class="xpbar"><div id="h-xp"></div></div></div><span class="spat" id="h-spat">🥄 0</span></div>
          <div class="goals" id="h-goals"></div>
        </div>
        <div id="tickets"></div>
        <div id="objectives"></div>
        <div id="crosshair"><div class="dot"></div></div>
        <div id="prompt"></div>
        <div id="held"></div>
        <div id="combo"></div>
        <div id="hint">WASD move · Mouse look · <b>Click</b> interact · <b>Q</b> throw · <b>Shift</b> run · <b>Tab</b> recipes · <b>Esc</b> pause</div>
      </div>
      <div id="world-layer"></div>
      <div id="banner"></div>
      <div id="toasts"></div>
      <div id="dialog" class="hidden"></div>
      <div id="center-msg"></div>
      <div id="flyers"></div>
      <div id="screen"></div>
      <div id="recipes" class="hidden"></div>
    `;
    this.world = $('#world-layer');
    this.h = { day: $('#h-day'), clock: $('#h-clock'), daybar: $('#h-daybar'), cash: $('#h-cash'), today: $('#h-today'), stars: $('#h-stars'), lvl: $('#h-lvl'), title: $('#h-title'), xp: $('#h-xp'), spat: $('#h-spat'), goals: $('#h-goals'), prompt: $('#prompt'), held: $('#held'), cross: $('#crosshair'), combo: $('#combo'), obj: $('#objectives'), tickets: $('#tickets'), hint: $('#hint') };
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') { e.preventDefault(); if (G.state === 'playing') this.showRecipes(true); }
      if (this.dialogOpts && /^Digit[1-4]$/.test(e.code)) { const i = +e.code.slice(5) - 1; if (this.dialogOpts[i]) this.pickDialog(i); }
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'Tab') this.showRecipes(false); });
    this.root.addEventListener('mouseover', (e) => { if (e.target.closest && e.target.closest('button')) G.audio.play('uihover'); });
    setTimeout(() => this.h.hint.classList.add('fade'), 25000);
    this.layout();
    window.addEventListener('resize', () => this.layout());
    window.addEventListener('orientationchange', () => setTimeout(() => this.layout(), 300));
  },

  // ---------- responsive / touch ----------
  layout() {
    const w = window.innerWidth, h = window.innerHeight;
    const compact = h < 600 || w < 900;
    document.body.classList.toggle('compact', compact);
    document.body.classList.toggle('portrait', h > w);
    const z = compact ? Math.max(0.5, Math.min(0.85, Math.min(h / 640, w / 1100))) : 1;
    const mz = compact ? Math.max(0.55, Math.min(1, Math.min(h / 720, w / 900))) : 1;
    document.documentElement.style.setProperty('--z', z.toFixed(3));
    document.documentElement.style.setProperty('--mz', mz.toFixed(3));
  },
  onTouchMode() {
    this.touch = true;
    this.h.hint.innerHTML = 'Left thumb: <b>move</b> · Right thumb: <b>look</b> · <b>Tap</b> things to use them · <b>Hold</b> to pour/spray/chop';
    this.h.hint.classList.remove('fade');
    clearTimeout(this._hintT); this._hintT = setTimeout(() => this.h.hint.classList.add('fade'), 15000);
  },
  // swap mouse/keyboard wording for touch wording
  ctrl(t) {
    if (!this.touch || typeof t !== 'string') return t;
    return t.replace(/\(move the mouse\)/g, '(drag on the right side of the screen)')
      .replace(/with <b>WASD<\/b>/g, 'with the <b>left thumb joystick</b>')
      .replace(/<b>HOLD click<\/b>/gi, '<b>hold ✋ USE</b> (or press &amp; hold on it)')
      .replace(/HOLD CLICK/g, 'HOLD USE').replace(/HOLD click/gi, 'hold USE')
      .replace(/Press <b>TAB<\/b>/g, 'Tap <b>📖</b>').replace(/press TAB/gi, 'tap 📖')
      .replace(/\bclick\b/g, 'tap').replace(/\bClick\b/g, 'Tap').replace(/\bCLICK\b/g, 'TAP').replace(/\bclicking\b/g, 'tapping');
  },
  tapHint(x, y, text, bad = false) {
    const d = el('div', 'taphint' + (bad ? ' bad' : ''), text ? this.ctrl(text) : '');
    if (!text) { d.classList.add('dot'); }
    d.style.left = `${x}px`; d.style.top = `${y}px`;
    this.root.appendChild(d);
    setTimeout(() => d.remove(), text ? 1600 : 400);
  },

  // ---------- generic helpers ----------
  project(pos, out = {}) {
    tv.copy(pos).project(G.camera);
    const w = window.innerWidth, h = window.innerHeight;
    out.x = (tv.x * 0.5 + 0.5) * w; out.y = (-tv.y * 0.5 + 0.5) * h;
    out.vis = tv.z < 1 && tv.z > -1 && out.x > -100 && out.x < w + 100 && out.y > -100 && out.y < h + 100;
    return out;
  },
  showHUD(v) { $('#hud').classList.toggle('hidden', !v); this.world.classList.toggle('hidden', !v); },

  toast(html, cls = '', dur = 3.2) {
    const box = $('#toasts');
    const t = el('div', 'toast ' + cls, this.ctrl(html));
    box.appendChild(t);
    while (box.children.length > 5) box.firstChild.remove();
    setTimeout(() => t.classList.add('out'), dur * 1000);
    setTimeout(() => t.remove(), dur * 1000 + 500);
  },
  popupWorld(pos, text, cls = '', scale = 1) {
    const d = el('div', 'wpop ' + cls, text);
    d.style.setProperty('--s', scale);
    this.world.appendChild(d);
    this.popups.push({ d, pos: pos.clone(), t: 0 });
    if (this.popups.length > 30) { const p = this.popups.shift(); p.d.remove(); }
  },
  centerMsg(html, cls = '', dur = 2) {
    const c = $('#center-msg');
    c.innerHTML = `<div class="cm ${cls}">${html}</div>`;
    clearTimeout(this._cmT);
    this._cmT = setTimeout(() => (c.innerHTML = ''), dur * 1000);
  },

  // ---------- HUD ----------
  updateHUD(force) {
    const R = G.day.run; if (!R) return;
    const D = G.day;
    this.h.day.textContent = D.day;
    this.h.clock.textContent = D.phase === 'closing' ? 'CLOSING' : fmtClock(D.hours());
    this.h.daybar.style.width = `${Math.min(1, D.clock) * 100}%`;
    const cashTxt = fmtMoney(Math.round(R.cash * 100) / 100);
    if (this.h.cash.textContent !== cashTxt) { this.h.cash.textContent = cashTxt; if (!force) { this.h.cash.classList.remove('pulse'); void this.h.cash.offsetWidth; this.h.cash.classList.add('pulse'); } }
    this.h.today.textContent = D.today.earned ? `today +${fmtMoney(Math.round(D.today.earned))}` : '';
    const stars = R.rep / 20;
    let s = '';
    for (let i = 0; i < 5; i++) { const f = clamp(stars - i, 0, 1); s += `<span class="star"><span class="fill" style="width:${f * 100}%">★</span>★</span>`; }
    if (this._stars !== s) { this.h.stars.innerHTML = s; this._stars = s; }
    this.h.stars.classList.toggle('danger', R.rep < 25);
  },
  updateXP(leveled) {
    const m = G.save.data.meta;
    this.h.lvl.textContent = m.level;
    this.h.title.textContent = G.prog.title();
    this.h.xp.style.width = `${(m.xp / G.prog.xpFor(m.level)) * 100}%`;
    this.h.spat.textContent = `🥄 ${m.spatulas}`;
  },
  updateSpatulas(n, why) { this.h.spat.textContent = `🥄 ${G.save.data.meta.spatulas}`; if (n > 0) { this.h.spat.classList.remove('pulse'); void this.h.spat.offsetWidth; this.h.spat.classList.add('pulse'); this.toast(`🥄 +${n} Golden Spatulas${why ? ' — ' + why : ''}`, 'gold', 2.5); } },
  updateGoals(force) {
    const goals = G.day.goals || [];
    const html = goals.map((g) => `<div class="goal ${g.done ? 'done' : ''}"><span class="chk">${g.done ? '✔' : ''}</span><span class="gt">${g.text}</span><span class="gp">${g.done ? `+${g.sp}🥄` : `${Math.floor(g.progress)}/${g.target}`}</span></div>`).join('');
    if (html !== this._goalsHtml) { this.h.goals.innerHTML = `<div class="gh">TODAY'S GOALS</div>` + html; this._goalsHtml = html; }
  },
  goalDone(g) { this.toast(`🎯 Goal complete: <b>${g.text}</b> <span class="gold">+${g.sp}🥄 +20 XP</span>`, 'good', 3.5); },

  setPrompt(p, held) {
    const c = this.h.cross;
    if (p) {
      const keyHint = p.info ? '' : p.hold ? `<span class="key">HOLD</span>` : `<span class="key">${this.touch ? 'TAP' : 'CLICK'}</span>`;
      this.h.prompt.innerHTML = `${keyHint}<span class="${p.bad ? 'bad' : p.hot ? 'hot' : p.info ? 'info' : ''}">${this.ctrl(p.hold && !p.text.includes('HOLD') ? p.hold : p.text)}</span>`;
      this.h.prompt.classList.add('show');
      c.classList.add('active'); c.classList.toggle('bad', !!p.bad);
    } else { this.h.prompt.classList.remove('show'); c.classList.remove('active', 'bad'); }
    const hk = held ? held.id + held.name + (held.fill || 0).toFixed(1) : '';
    if (hk !== this._heldKey) {
      this._heldKey = hk;
      if (held) {
        const tool = held.def.tool;
        const tips = tool === 'spray' ? '<b>HOLD CLICK</b> spray · <b>E</b> interact' : tool === 'mop' ? '<b>HOLD CLICK</b> on a mess to mop' : tool === 'sauce' ? '<b>CLICK</b> a plate to squirt' : '<b>Q</b> throw · <b>F</b> drop';
        this.h.held.innerHTML = `<div class="hi">${held.def.icon || '✋'}</div><div><div class="hn">${held.name}</div><div class="ht">${tips}</div></div>`;
        this.h.held.classList.add('show');
      } else this.h.held.classList.remove('show');
    }
  },

  // ---------- tickets ----------
  ticketHtml(c) {
    const items = c.order.map((o) => {
      const fl = o.fills.filter((f) => f !== 'patty' || c.order).map((f) => FILL_ICON[f] || '').join('');
      const fv = o.flavor ? FLAVOR_ICON[o.flavor] || '' : '';
      const hidden = c.special && c.special.npcName === '...' && !c.decoded;
      return `<div class="ti ${o.done ? 'done' : ''}"><span class="tic">${hidden ? '❓' : orders.icon(o)}</span><span class="tn">${hidden ? '??? (click the mime)' : orders.label(o)}</span>${!hidden && (fl || fv) ? `<span class="tf">${fl}${fv}</span>` : ''}</div>`;
    }).join('');
    return `<div class="th"><span class="tt">T${c.table ? c.table.id : '?'}</span><span class="tnm">${escapeHtml(c.name)}</span></div>${items}<div class="tpat"><div></div></div>`;
  },
  addTicket(c) {
    if (this.tickets.has(c)) { this.updateTicket(c); return; }
    const d = el('div', 'ticket new', this.ticketHtml(c));
    if (c.special) d.classList.add('special');
    this.h.tickets.appendChild(d);
    this.tickets.set(c, d);
    setTimeout(() => d.classList.remove('new'), 400);
  },
  updateTicket(c) { const d = this.tickets.get(c); if (d) d.innerHTML = this.ticketHtml(c); },
  removeTicket(c) { const d = this.tickets.get(c); if (!d) return; this.tickets.delete(c); d.classList.add('gone'); setTimeout(() => d.remove(), 350); },

  // ---------- NPC tags & bubbles ----------
  createTag(c) { const d = el('div', 'ntag'); this.world.appendChild(d); this.tags.set(c, { d, key: '' }); return d; },
  removeTag(c) { const t = this.tags.get(c); if (t) { t.d.remove(); this.tags.delete(c); } const b = this.bubbles.get(c); if (b) { b.d.remove(); this.bubbles.delete(c); } },
  say(c, text, dur = 2.5) {
    let b = this.bubbles.get(c);
    if (!b) { b = { d: el('div', 'bubble'), t: 0 }; this.world.appendChild(b.d); this.bubbles.set(c, b); }
    b.d.innerHTML = escapeHtml(text).replace(/(\p{Extended_Pictographic})/gu, '<span class="emo">$1</span>');
    b.t = dur; b.d.classList.remove('pop'); void b.d.offsetWidth; b.d.classList.add('pop');
  },

  // ---------- gauges ----------
  gauge(key, pos, v, opts = {}) {
    let g = this.gauges.get(key);
    if (!g) {
      g = el('div', 'gauge ' + (opts.type || 'cook'));
      if (opts.type === 'fill') g.innerHTML = '<div class="gz"></div><div class="gf"></div><div class="gl"></div>';
      else if (opts.type === 'progress') g.innerHTML = '<div class="gf"></div>';
      else g.innerHTML = '<div class="zones"><i class="z1"></i><i class="z2"></i><i class="z3"></i><i class="z4"></i></div><div class="mk"></div><div class="lb"></div>';
      this.world.appendChild(g);
      this.gauges.set(key, g);
    }
    this.gaugeUsed.add(key);
    const P = this.project(pos);
    g.style.display = P.vis ? '' : 'none';
    g.style.transform = `translate(${P.x}px, ${P.y}px) translate(-50%, -100%)`;
    if (opts.type === 'fill') { g.querySelector('.gf').style.height = `${clamp(v / 1.1) * 100}%`; g.classList.toggle('ok', v >= 0.8 && v <= 1.0); g.classList.toggle('over', v > 1.0); }
    else if (opts.type === 'progress') g.querySelector('.gf').style.width = `${clamp(v) * 100}%`;
    else {
      g.querySelector('.mk').style.left = `${clamp(v / 2.2) * 100}%`;
      const lb = g.querySelector('.lb');
      const word = opts.flip ? 'FLIP!' : v < 0.85 ? 'cooking' : v <= 1.3 ? 'PERFECT' : v <= 1.75 ? 'well done' : 'BURNING';
      if (lb.textContent !== word) lb.textContent = word;
      g.classList.toggle('perfect', v >= 0.85 && v <= 1.3 && !opts.flip);
      g.classList.toggle('flip', !!opts.flip);
      g.classList.toggle('burn', v > 1.75);
    }
  },

  // ---------- per-frame ----------
  update(dt) {
    // world popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.t += dt;
      const P = this.project(p.pos);
      p.d.style.transform = `translate(${P.x}px, ${P.y - p.t * 60}px) translate(-50%,-50%) scale(var(--s))`;
      p.d.style.opacity = P.vis ? Math.min(1, (1.6 - p.t) * 2) : 0;
      if (p.t > 1.6) { p.d.remove(); this.popups.splice(i, 1); }
    }
    // tags
    const cam = G.camera.position;
    for (const [c, t] of this.tags) {
      const n = c.npc;
      const hp = n.headWorld(tv).clone(); hp.y += 0.35 * n.root.scale.y;
      const P = this.project(hp);
      const dist = hp.distanceTo(cam);
      let key = '', html = '';
      if (c.state === 'wantOrder') { key = 'want' + (c.awake === false ? 'z' : ''); html = '<div class="excl">!</div>'; }
      else if (c.state === 'waitFood' && c.order) { key = 'wait' + c.order.map((o) => o.done ? 1 : 0).join(''); html = `<div class="ord">${c.order.filter((o) => !o.done).map((o) => `<span>${orders.icon(o)}</span>`).join('')}</div>`; }
      else if (c.state === 'eat') { key = 'eat'; html = '<div class="eat">😋</div>'; }
      else if (c.state === 'exit' && c.wasAngry) { key = 'angry'; html = '<div class="eat">💢</div>'; }
      const showPat = c.state === 'wantOrder' || c.state === 'waitFood';
      if (key !== t.key) { t.key = key; t.d.innerHTML = html + (showPat ? '<div class="pat"></div>' : ''); t.pat = t.d.querySelector('.pat'); t.patV = -1; }
      // only touch the DOM when something visibly changed (style writes every frame force restyle/layout/paint)
      const vis = !!(P.vis && key && dist < 16);
      if (vis !== t.vis) { t.vis = vis; t.d.style.display = vis ? '' : 'none'; }
      if (vis) {
        const sc = clamp(6 / Math.max(2, dist), 0.55, 1.25);
        t.d.style.transform = `translate(${P.x.toFixed(1)}px, ${P.y.toFixed(1)}px) translate(-50%, -100%) scale(${sc.toFixed(3)})`;
        if (showPat && t.pat) { const v = Math.round(clamp(c.patience) * 100) / 100; if (v !== t.patV) { t.patV = v; t.pat.style.background = `conic-gradient(${v > 0.6 ? '#5fd068' : v > 0.3 ? '#ffc93c' : '#ff4d3d'} ${v * 360}deg, rgba(0,0,0,0.35) 0)`; } }
      }
      const tk = this.tickets.get(c);
      if (tk) {
        if (!tk._bar || !tk._bar.isConnected) { tk._bar = tk.querySelector('.tpat > div'); tk._v = -1; }
        const v = Math.round(clamp(c.patience) * 100) / 100;
        if (tk._bar && v !== tk._v) { tk._v = v; tk._bar.style.width = `${v * 100}%`; tk._bar.style.background = v > 0.6 ? '#5fd068' : v > 0.3 ? '#ffc93c' : '#ff4d3d'; }
        const urgent = c.patience < 0.3; if (urgent !== tk._urgent) { tk._urgent = urgent; tk.classList.toggle('urgent', urgent); }
      }
    }
    for (const [c, b] of this.bubbles) {
      b.t -= dt;
      if (b.t <= 0 || c.dead) { b.d.classList.add('hide'); if (b.t < -0.4 || c.dead) { b.d.remove(); this.bubbles.delete(c); } continue; }
      const hp = c.npc.headWorld(tv).clone(); hp.y += 0.7 * c.npc.root.scale.y;
      const P = this.project(hp);
      const dist = hp.distanceTo(cam);
      const bv = !!(P.vis && dist < 14);
      if (bv !== b.vis) { b.vis = bv; b.d.style.display = bv ? '' : 'none'; }
      if (bv) b.d.style.transform = `translate(${P.x.toFixed(1)}px, ${P.y.toFixed(1)}px) translate(-50%, -100%) scale(${clamp(5 / Math.max(2, dist), 0.6, 1.1).toFixed(3)})`;
    }
    // gauges: hide unused
    for (const [k, g] of this.gauges) if (!this.gaugeUsed.has(k)) g.style.display = 'none';
    this.gaugeUsed.clear();
    // HUD tick
    this._hudT = (this._hudT || 0) - dt;
    if (this._hudT <= 0) { this._hudT = 0.25; this.updateHUD(); }
  },

  // ---------- objectives / banners ----------
  updateObjectives(active) {
    const rows = [];
    for (const ev of active) {
      const d = ev.def;
      if (d.objective) rows.push(`<div class="obj ${d.good ? 'good' : ''}"><span class="oi">${d.icon}</span><span>${typeof d.objective === 'function' ? d.objective(ev) : d.objective}</span></div>`);
      else if (d.cat === 'modifier' && d.duration) rows.push(`<div class="obj mod ${d.good ? 'good' : ''}"><span class="oi">${d.icon}</span><span>${d.name} <b>${Math.max(0, Math.ceil(d.duration - ev.t))}s</b></span></div>`);
    }
    if (G.events.phoneRinging) rows.push('<div class="obj hot"><span class="oi">📞</span><span>Answer the phone! (left kitchen wall)</span></div>');
    const html = rows.join('');
    if (html !== this._objHtml) { this.h.obj.innerHTML = html; this._objHtml = html; }
  },
  eventBanner(def) {
    const b = $('#banner');
    const isNew = G.save.data.meta.discovered[def.id] && !this._seenBanner?.[def.id] && Object.keys(G.save.data.meta.discovered).length && G.save.data.meta._lastDiscovered === def.id;
    b.innerHTML = `<div class="ban ${def.rarity || 'common'} ${def.good ? 'goodev' : ''}"><div class="bi">${def.icon}</div><div class="bt"><div class="bl">${def.good ? 'LUCKY EVENT' : 'CHAOS EVENT'} · <span class="rar">${(def.rarity || 'common').toUpperCase()}</span>${isNew ? ' <span class="newb">NEW!</span>' : ''}</div><div class="bn">${def.name}</div><div class="bd">${def.desc}</div></div></div>`;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this._banT);
    this._banT = setTimeout(() => b.classList.remove('show'), 4200);
    G.fx.addShake(def.good ? 0.05 : 0.15);
  },
  discovery(ev, n, sp) { G.save.data.meta._lastDiscovered = ev.id; setTimeout(() => this.toast(`📖 <b>NEW in the Weirdpedia!</b> ${ev.icon} ${ev.name} <span class="gold">+${sp}🥄</span> <span class="dim">(${n}/${G.events.defs.length})</span>`, 'discover', 4), 600); },
  achievement(a) { this.toast(`<div class="ach"><span class="ai">${a.icon}</span><div><div class="al">ACHIEVEMENT UNLOCKED</div><div class="an">${a.name}</div><div class="ad">${a.desc} · <span class="gold">+${a.sp}🥄</span></div></div></div>`, 'achtoast', 4.5); },
  levelUp(L, title, recipes, cos, sp) {
    const d = el('div', 'levelup', `<div class="lu-l">LEVEL UP!</div><div class="lu-n">${L}</div><div class="lu-t">${title}</div>${recipes.map((r) => `<div class="lu-r">${r.icon} NEW RECIPE: <b>${r.name}</b><div class="lu-how">${r.how}</div></div>`).join('')}${cos.length ? `<div class="lu-c">🎨 New styles: ${cos.join(', ')}</div>` : ''}<div class="lu-s">+${sp} 🥄</div>`);
    document.body.appendChild(d);
    setTimeout(() => d.classList.add('out'), recipes.length ? 7000 : 3800);
    setTimeout(() => d.remove(), recipes.length ? 7600 : 4400);
    G.fx.burst('confetti', G.camera.position.clone().add(new THREE.Vector3(0, 0.5, 0).add(new THREE.Vector3(0, 0, -1.5).applyQuaternion(G.camera.quaternion))), 60, { spread: 0.6 });
    this.updateXP();
  },
  combo(n) {
    const c = this.h.combo;
    c.innerHTML = `<div class="cb">COMBO <b>x${n}</b>${n >= 5 ? ' 🔥' : ''}${n >= 10 ? '🔥' : ''}</div><div class="cm2">tips +${Math.min(n, 10) * 8}%</div>`;
    c.classList.remove('show'); void c.offsetWidth; c.classList.add('show');
    clearTimeout(this._cbT); this._cbT = setTimeout(() => c.classList.remove('show'), 2600);
  },
  comboBreak() { if (G.day.combo === 0 && this.h.combo.classList.contains('show')) { this.h.combo.innerHTML = '<div class="cb broke">COMBO BROKEN 💔</div>'; } },
  coinsToHud(pos, n) {
    const P = this.project(pos);
    const target = this.h.cash.getBoundingClientRect();
    const box = $('#flyers');
    for (let i = 0; i < n; i++) {
      const c = el('div', 'flycoin', '🪙');
      c.style.left = `${P.x + rand(-30, 30)}px`; c.style.top = `${P.y + rand(-20, 20)}px`;
      box.appendChild(c);
      setTimeout(() => { c.style.transition = `transform ${0.5 + i * 0.04}s cubic-bezier(.5,-0.3,.7,1), opacity .2s ${0.45 + i * 0.04}s`; c.style.transform = `translate(${target.left + 20 - (P.x)}px, ${target.top + 10 - P.y}px) scale(0.6)`; c.style.opacity = '0'; }, 30 + i * 30);
      setTimeout(() => { c.remove(); if (i === n - 1) { G.audio.play('coin', { pitch: 1.2 }); } }, 800 + i * 60);
    }
  },
  dayIntro(day, tag) { this.centerMsg(`<div class="di-day">DAY ${day}</div><div class="di-tag">${tag}</div>`, 'dayintro', 3); },

  // ---------- dialog ----------
  dialog({ speaker, portrait = '💬', text, options = null, tutorial = false, objective = '' }) {
    const d = $('#dialog');
    d.classList.remove('hidden');
    d.className = tutorial ? 'tut' : '';
    d.innerHTML = `<div class="dp">${portrait}</div><div class="dbody"><div class="ds">${speaker}</div><div class="dt"></div>${objective ? `<div class="dobj">${this.ctrl(objective)}</div>` : ''}<div class="dopts"></div></div>`;
    const tEl = d.querySelector('.dt');
    clearInterval(this._typeI);
    let i = 0;
    const full = this.ctrl(text);
    this._typeI = setInterval(() => { i += 2; tEl.innerHTML = full.slice(0, i); if (i % 6 === 0) G.audio.babble({ pitch: speaker.includes('Sal') ? 0.75 : 1.2, n: 1, mood: 'happy' }); if (i >= full.length) clearInterval(this._typeI); }, 22);
    this.dialogOpts = options;
    const oBox = d.querySelector('.dopts');
    if (options) {
      options.forEach((o, k) => { const b = el('button', 'dopt', `<span class="k">${k + 1}</span>${o.label}`); b.onclick = () => this.pickDialog(k); oBox.appendChild(b); });
      if (!this.touch) oBox.insertAdjacentHTML('beforeend', '<div class="dhint">press 1-' + options.length + '</div>');
    }
    this.dialogOpen = true;
  },
  pickDialog(i) { const o = this.dialogOpts && this.dialogOpts[i]; if (!o) return; this.dialogOpts = null; G.audio.play('ui'); this.closeDialog(); o.fn(); },
  closeDialog() { clearInterval(this._typeI); $('#dialog').classList.add('hidden'); this.dialogOpen = false; this.dialogOpts = null; },

  // ---------- recipe book ----------
  showRecipes(on) {
    const r = $('#recipes');
    if (on && r.classList.contains('hidden')) {
      const U = (k) => G.prog.isUnlocked(k);
      const card = (icon, name, steps, unlock) => `<div class="rc ${unlock && !U(unlock) ? 'locked' : ''}"><div class="ri">${icon}</div><div class="rn">${name}${unlock && !U(unlock) ? ` <span class="lock">🔒 Lv ${G.prog.unlockLevel(unlock)}</span>` : ''}</div><ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol></div>`;
      r.innerHTML = `<div class="rbook"><div class="rh">📖 RECIPE BOOK <span>${this.touch ? '(tap anywhere to close)' : '(hold Tab)'}</span></div><div class="rgrid">
        ${card('🍔', 'Burger', ['Plate → island', 'Add a 🍔 bun', 'Grill a 🥩 patty, FLIP it, take it when green', 'Add toppings the ticket asks for (chop 🥬🍅🧅 first!)'])}
        ${card('🍳', 'Eggs', ['Grab an 🥚 egg', 'Crack it into a pan on the stove', 'Scoop it onto a plate when PERFECT'], 'egg')}
        ${card('🥪', 'Sandwich', ['Plate + 🍞 bread', 'Add 🍖 ham / 🧀 cheese / veggies as ordered'], 'sandwich')}
        ${card('🥤', 'Soda', ['Grab a cup', 'Place it under the right flavor nozzle', 'HOLD to pour, stop in the green zone', 'Click to take (lid pops on)'])}
        ${card('🍟', 'Fries', ['Raw fries from the freezer', 'Drop in the fryer', 'Lift the basket when golden'], 'fries')}
        ${card('☕', 'Coffee', ['Mug from the rack', 'Put it in the espresso machine', 'Wait for the ding, take it'], 'coffee')}
        ${card('🌭', 'Hot Dog', ['Plate + hot dog bun', 'Grill a sausage', 'Add 🟡 mustard or 🔴 ketchup squiggle'], 'hotdog')}
        ${card('🍨', 'Milkshake', ['Click a flavor button on the blender', 'Wait for BRRRR', 'Grab & serve'], 'shake')}
        ${card('🧯', 'Chaos 101', ['🔥 Fire: grab extinguisher, HOLD click', '🧹 Mess: grab the mop, HOLD on the puddle', '🐀 Critters: click them (or throw stuff!)', '🔧 Broken machine: click it to bang on it'])}
      </div></div>`;
      r.classList.remove('hidden');
    } else if (!on) r.classList.add('hidden');
  },

  // ---------- jukebox ----------
  nextSong() {
    this.songIdx = (this.songIdx + 1) % SONGS.length;
    const [s, n] = SONGS[this.songIdx];
    this.jukeboxStyle = s;
    this.toast(`🎵 Now playing: <b>${n}</b>`, 'small');
    G.audio.play('scratch');
  },

  // ---------- screens ----------
  screen(html, cls = '') {
    const s = $('#screen');
    s.className = 'show ' + cls;
    s.innerHTML = html;
    s.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => G.audio.play('ui')));
    return s;
  },
  closeScreen() { const s = $('#screen'); s.className = ''; s.innerHTML = ''; },

  showLoading(p, text = 'Preheating the grill...') {
    let l = $('#loading');
    if (!l) return;
    l.querySelector('.lb-fill').style.width = `${Math.round(p * 100)}%`;
    l.querySelector('.lt').textContent = text;
  },
  hideLoading() { const l = $('#loading'); if (l) { l.classList.add('done'); setTimeout(() => l.remove(), 700); } },

  showClickStart(text = 'CLICK TO CLOCK IN') {
    const t = this.touch;
    const s = this.screen(`<div class="clickstart"><div class="cs-logo">CHAOS<br><span>COOKING SIMULATOR</span></div><div class="cs-btn">${t ? '👆' : '🖱️'} ${this.ctrl(text)}</div><div class="cs-sub">${t ? 'Best in landscape · sound on 🔊' : 'WASD + Mouse · works best with headphones 🎧'}</div></div>`, 'clear');
    s.onclick = () => { s.onclick = null; G.begin(); };
  },

  showPause() {
    const tut = G.tutorial && G.tutorial.active;
    const s = this.screen(`<div class="menu pause"><div class="mtitle">PAUSED</div><div class="msub">${escapeHtml(G.save.data.profile.name)} · Day ${G.day.day} · Best: Day ${G.save.data.meta.bestDay}</div>
      <button class="big" id="p-resume">▶ Resume Shift</button>
      <div class="mrow"><button id="p-recipes">📖 Recipes</button><button id="p-codex">👽 Weirdpedia <small>${G.prog.discoveredCount()}/${G.events.defs.length}</small></button></div>
      <div class="mrow"><button id="p-ach">🏆 Achievements</button><button id="p-custom">🎨 Customize</button></div>
      <div class="mrow"><button id="p-settings">⚙️ Settings</button>${tut ? '<button id="p-skip">⏭ Skip Tutorial</button>' : '<button id="p-restart" class="danger">🔄 Restart Run</button>'}</div>
    </div>`, 'dim');
    $('#p-resume').onclick = () => G.resume();
    $('#p-settings').onclick = () => this.showSettings(() => this.showPause());
    $('#p-codex').onclick = () => this.showCodex(() => this.showPause());
    $('#p-ach').onclick = () => this.showAchievements(() => this.showPause());
    $('#p-recipes').onclick = () => { this.showRecipes(true); const r = $('#recipes'); r.onclick = () => { this.showRecipes(false); r.onclick = null; }; };
    $('#p-custom').onclick = () => this.showCustomize(false, () => this.showPause());
    if (tut) $('#p-skip').onclick = () => { this.closeScreen(); G.tutorial.skip(); };
    else $('#p-restart').onclick = () => this.confirm('Restart from Day 1?', 'Your decorations, chef level and Golden Spatulas are kept.', () => { G.day.newRun(); this.closeScreen(); G.setState('playing'); G.day.startDay(); G.input.requestLock(); }, () => this.showPause());
  },

  confirm(title, text, yes, no) {
    this.screen(`<div class="menu"><div class="mtitle">${title}</div><div class="msub">${text}</div><div class="mrow"><button class="big" id="cf-no">✖ Nope</button><button class="big go" id="cf-yes">✔ Yes</button></div></div>`, 'dim');
    $('#cf-yes').onclick = yes; $('#cf-no').onclick = no;
  },

  showSettings(back) {
    const S = G.save.data.settings;
    const s = this.screen(`<div class="menu settings"><div class="mtitle">SETTINGS</div>
      <label>🎵 Music <input type="range" id="s-music" min="0" max="1" step="0.05" value="${S.music}"></label>
      <label>🔊 Sound FX <input type="range" id="s-sfx" min="0" max="1" step="0.05" value="${S.sfx}"></label>
      <label>🖱️ Mouse Sensitivity <input type="range" id="s-sens" min="0.2" max="3" step="0.05" value="${S.sens}"></label>
      <label>👁️ Field of View <input type="range" id="s-fov" min="60" max="100" step="1" value="${S.fov}"></label>
      <label class="chk"><input type="checkbox" id="s-inv" ${S.invertY ? 'checked' : ''}> Invert mouse Y</label>
      <label>✨ Graphics <select id="s-q"><option value="auto">Auto</option><option value="low">Low (fast)</option><option value="medium">Medium</option><option value="high">High (pretty)</option></select></label>
      <button class="big" id="s-back">✔ Done</button></div>`, 'dim');
    $('#s-q').value = S.quality;
    const upd = () => { S.music = +$('#s-music').value; S.sfx = +$('#s-sfx').value; S.sens = +$('#s-sens').value; S.fov = +$('#s-fov').value; S.invertY = $('#s-inv').checked; G.audio.setVolumes(S.music, S.sfx); G.save.soon(); };
    s.querySelectorAll('input').forEach((i) => i.addEventListener('input', upd));
    $('#s-q').onchange = () => { S.quality = $('#s-q').value; G.save.soon(); G.applyQuality(S.quality === 'auto' ? G.autoQuality : S.quality); };
    $('#s-back').onclick = () => { upd(); G.save.write(); back(); };
  },

  showCodex(back) {
    const disc = G.save.data.meta.discovered;
    const defs = G.events.defs.filter((d) => d.weight !== 0);
    const cats = { fire: '🔥 Fires', mess: '🧹 Messes', critter: '🐀 Critters', visitor: '👽 Visitors', modifier: '🌀 Weirdness', malfunction: '🔧 Malfunctions', phone: '📞 Phone Calls', scripted: '🎬 Set Pieces' };
    let html = '';
    for (const [k, nm] of Object.entries(cats)) {
      const list = defs.filter((d) => d.cat === k);
      html += `<div class="cxcat">${nm} <small>${list.filter((d) => disc[d.id]).length}/${list.length}</small></div><div class="cxgrid">`;
      html += list.map((d) => disc[d.id] ? `<div class="cx ${d.rarity}"><div class="cxi">${d.icon}</div><div class="cxn">${d.name}</div><div class="cxd">${d.desc}</div><div class="cxr">${d.rarity}</div></div>` : `<div class="cx locked ${d.rarity}"><div class="cxi">❓</div><div class="cxn">???</div><div class="cxd">Not discovered yet. Keep surviving!</div><div class="cxr">${d.rarity}</div></div>`).join('');
      html += '</div>';
    }
    const n = defs.filter((d) => disc[d.id]).length;
    const s = this.screen(`<div class="menu wide codex"><div class="mtitle">👽 THE WEIRDPEDIA</div><div class="msub">Discovered <b>${n}</b> / ${defs.length} kinds of chaos · <div class="cxbar"><div style="width:${n / defs.length * 100}%"></div></div></div><div class="scroll">${html}</div><button class="big" id="cx-back">◀ Back</button></div>`, 'dim');
    $('#cx-back').onclick = back;
  },

  showAchievements(back) {
    const A = G.save.data.meta.achievements;
    const s = this.screen(`<div class="menu wide"><div class="mtitle">🏆 ACHIEVEMENTS</div><div class="msub">${Object.keys(A).length}/${ACHIEVEMENTS.length} unlocked</div><div class="scroll"><div class="achgrid">${ACHIEVEMENTS.map((a) => `<div class="achc ${A[a.id] ? 'got' : ''}"><div class="ai">${A[a.id] ? a.icon : '🔒'}</div><div><div class="an">${a.name}</div><div class="ad">${a.desc}</div><div class="asp">+${a.sp}🥄</div></div></div>`).join('')}</div></div><button class="big" id="a-back">◀ Back</button></div>`, 'dim');
    $('#a-back').onclick = back;
  },

  showCustomize(fromTutorial, done) {
    const P = G.save.data.profile;
    const lv = (cat, id) => COSMETIC_LEVELS[cat]?.[id] || 1;
    const row = (cat, label, entries, swatchFn) => `<div class="crow"><div class="cl">${label}</div><div class="sw">${entries.map(([id, nm]) => { const locked = !G.prog.cosmeticUnlocked(cat, id); return `<button class="swb ${P[cat === 'neon' ? 'neon' : cat] === id ? 'sel' : ''} ${locked ? 'locked' : ''}" data-cat="${cat}" data-id="${id}" title="${nm}${locked ? ' (Lv ' + lv(cat, id) + ')' : ''}">${swatchFn(id)}${locked ? `<span class="lk">🔒${lv(cat, id)}</span>` : ''}</button>`; }).join('')}</div></div>`;
    const s = this.screen(`<div class="custom"><div class="cpanel">
      <div class="mtitle">${fromTutorial ? 'MAKE IT YOURS!' : 'CUSTOMIZE'}</div>
      <div class="msub">${fromTutorial ? 'Uncle Sal left you the keys. Make this place feel like home.' : 'Changes save automatically.'}</div>
      <div class="crow"><div class="cl">🏷️ Restaurant name</div><div class="namebox"><input id="c-name" maxlength="22" value="${escapeHtml(P.name)}"><button id="c-dice" title="random name">🎲</button></div></div>
      ${row('neon', '💡 Neon sign', Object.keys(COSMETIC_LEVELS.neon).map((k) => [k, k]), (id) => `<span class="dotc" style="background:${NEON_COLORS[id]};box-shadow:0 0 10px ${NEON_COLORS[id]}"></span>`)}
      ${row('wall', '🎨 Wall paint', Object.keys(COSMETIC_LEVELS.wall).map((k) => [k, k]), (id) => `<span class="dotc" style="background:${WALL_COLORS[id]}"></span>`)}
      ${row('floor', '🏁 Floor', Object.keys(COSMETIC_LEVELS.floor).map((k) => [k, FLOOR_STYLES[k].name]), (id) => `<span class="dotc floor" style="background:linear-gradient(45deg, ${FLOOR_STYLES[id].a} 50%, ${id === 'terrazzo' ? '#d9544d' : FLOOR_STYLES[id].b} 50%)"></span>`)}
      ${row('vinyl', '🪑 Seats', Object.keys(COSMETIC_LEVELS.vinyl).map((k) => [k, k]), (id) => `<span class="dotc" style="background:${VINYL[id]}"></span>`)}
      ${row('tabletop', '🍽️ Tables', Object.keys(COSMETIC_LEVELS.tabletop).map((k) => [k, TABLETOPS[k]]), (id) => `<span class="dotc" style="background:${{ wood: '#7a4a25', marble: '#eeeae4', red: '#d9433b', mint: '#8fe3c8', black: '#26262a' }[id]}"></span>`)}
      ${row('outfit', '🧑‍🍳 Chef sleeves', Object.keys(COSMETIC_LEVELS.outfit).map((k) => [k, k]), (id) => `<span class="dotc" style="background:${OUTFITS[id]}"></span>`)}
      ${row('mascot', '🗿 Counter mascot', Object.keys(COSMETIC_LEVELS.mascot).map((k) => [k, MASCOTS[k].name]), (id) => `<span class="emo">${{ burger: '🍔', egg: '🥚', cola: '🥤', fries: '🍟', tomato: '🍅' }[id]}</span>`)}
      <button class="big go" id="c-done">${fromTutorial ? '🔔 OPEN FOR BUSINESS!' : '✔ Done'}</button>
    </div></div>`, 'side');
    const apply = () => { G.world.applyProfile(P); G.player.setOutfit(OUTFITS[P.outfit] || '#f8f9fa'); G.save.soon(); };
    s.querySelectorAll('.swb').forEach((b) => b.addEventListener('click', () => {
      if (b.classList.contains('locked')) { this.toast(`🔒 Unlocks at Chef Level ${lv(b.dataset.cat, b.dataset.id)}`, 'bad'); G.audio.play('error'); return; }
      P[b.dataset.cat] = b.dataset.id;
      s.querySelectorAll(`.swb[data-cat="${b.dataset.cat}"]`).forEach((x) => x.classList.toggle('sel', x === b));
      apply(); G.audio.play('pop');
    }));
    const nameIn = $('#c-name');
    nameIn.addEventListener('input', () => { P.name = nameIn.value.trim() || 'My Restaurant'; apply(); });
    nameIn.addEventListener('keydown', (e) => e.stopPropagation());
    $('#c-dice').onclick = () => { P.name = `${pick(NAME_A)} ${pick(NAME_B)}`; nameIn.value = P.name; apply(); G.audio.play('boing'); };
    $('#c-done').onclick = () => { apply(); G.save.write(); G.showcase = false; done(); };
    G.showcase = true;
  },

  showDayEnd(S) {
    const line = (l, v, cls = '') => `<div class="rl ${cls}"><span>${l}</span><span>${v}</span></div>`;
    const ach = Object.keys(G.save.data.meta.achievements).length;
    const nu = G.prog.nextUnlock();
    const m = G.save.data.meta;
    const s = this.screen(`<div class="dayend">
      <div class="receipt"><div class="rtitle">${escapeHtml(G.save.data.profile.name)}</div><div class="rsub">DAY ${S.day} RECEIPT ${S.revived ? '· 💖 REVIVED' : ''}</div><div class="rlines">
        ${line('Customers served', S.served)}${line('Angry walkouts', S.angry, S.angry ? 'neg' : '')}
        ${line('Food sales', '+' + fmtMoney(Math.round(S.revenue)))}${line('Tips', '+' + fmtMoney(Math.round(S.tips)))}
        ${line('Ingredients', '-' + fmtMoney(Math.round(S.ingredients)), 'neg')}${line('Rent', '-' + fmtMoney(S.rent), 'neg')}${S.damages > 0.5 ? line('Chaos damages', '-' + fmtMoney(Math.round(S.damages)), 'neg') : ''}
        <div class="rsep"></div>${line('CASH', fmtMoney(Math.round(S.cashAfter)), 'total')}
        ${line('Reputation', `${(S.rep / 20).toFixed(1)}★ <small>(${S.repDelta >= 0 ? '+' : ''}${(S.repDelta / 20).toFixed(1)})</small>`)}
        <div class="rsep"></div><div class="revents">Chaos survived: ${S.events.length ? S.events.join(' ') : 'none (suspicious)'}</div>
        <div class="rbar">*** THANK YOU, COME AGAIN ***</div></div></div>
      <div class="deright">
        <div class="mtitle">${S.newRecord ? '🏆 NEW RECORD!' : `DAY ${S.day} SURVIVED!`}</div>
        <div class="msub">Best: Day ${m.bestDay} · Chef Lv ${m.level} ${G.prog.title()} · 🥄 ${m.spatulas}</div>
        <div class="degoals">${S.goals.map((g) => `<div class="goal ${g.done ? 'done' : ''}"><span class="chk">${g.done ? '✔' : '✗'}</span><span class="gt">${g.text}</span><span class="gp">${g.done ? '+' + g.sp + '🥄' : ''}</span></div>`).join('')}</div>
        <div class="derew">🥄 +${S.spDay} for surviving the day</div>
        ${nu ? `<div class="nextun">Next unlock at <b>Lv ${nu.lv}</b>: ${nu.icon || '🎁'} ${nu.name} <div class="xpbar big"><div style="width:${m.xp / G.prog.xpFor(m.level) * 100}%"></div></div></div>` : ''}
        <div class="tabs"><button class="tab sel" data-t="up">🛠️ Upgrades ($)</button><button class="tab" data-t="decor">🛋️ Decor (🥄)</button></div>
        <div class="shop" id="shop"></div>
        <div class="debtns"><button class="ad" id="de-ad">📺 Double today's tips (+${fmtMoney(Math.round(S.tips))})</button><button class="big go" id="de-next">NEXT DAY ▶</button></div>
        <div class="dim tiny">Rent tomorrow: ${fmtMoney(G.day.rentFor(S.day + 1))}</div>
      </div></div>`, 'dim');
    const shop = $('#shop');
    const renderShop = (tab) => {
      const R = G.day.run;
      if (tab === 'up') {
        shop.innerHTML = Object.entries(UPGRADES).map(([id, u]) => {
          const owned = R.upgrades[id] || 0; const max = u.stack || 1;
          const cost = u.cost + (u.stack ? owned * 80 : 0);
          const reqOk = !u.req || R.upgrades[u.req];
          const can = owned < max && R.cash >= cost && reqOk;
          return `<div class="sc ${owned >= max ? 'owned' : ''}"><div class="si">${u.icon}</div><div class="sn">${u.name}${u.stack ? ` <small>${owned}/${max}</small>` : ''}</div><div class="sd">${u.desc}${!reqOk ? ' <i>(needs ' + UPGRADES[u.req].name + ')</i>' : ''}</div><button class="buy" data-id="${id}" ${can ? '' : 'disabled'}>${owned >= max ? 'OWNED' : fmtMoney(cost)}</button></div>`;
        }).join('');
        shop.querySelectorAll('.buy').forEach((b) => b.onclick = () => { const id = b.dataset.id, u = UPGRADES[id]; const owned = R.upgrades[id] || 0; const cost = u.cost + (u.stack ? owned * 80 : 0); if (R.cash < cost) return; R.cash -= cost; R.upgrades[id] = owned + 1; G.audio.play('cash'); this.toast(`${u.icon} Bought <b>${u.name}</b>!`, 'good'); G.save.write(); renderShop('up'); this.updateHUD(); refreshCash(); });
      } else {
        const owned = G.save.data.decor;
        shop.innerHTML = Object.entries(DECOR).map(([id, d]) => {
          const has = owned[id]; const can = !has && m.spatulas >= d.cost;
          return `<div class="sc ${has ? 'owned' : ''}"><div class="si">${d.icon}</div><div class="sn">${d.name}</div><div class="sd">${d.desc} <i>+${d.cozy} cozy</i></div><button class="buy" data-id="${id}" ${can ? '' : 'disabled'}>${has ? 'PLACED ✔' : d.cost + ' 🥄'}</button></div>`;
        }).join('') + `<div class="cozy">Coziness: <b>${G.day.cozy()}</b> → tips +${Math.round(Math.min(0.3, G.day.cozy() * 0.006) * 100)}%, patience +${Math.round(Math.min(0.25, G.day.cozy() * 0.004) * 100)}%</div>`;
        shop.querySelectorAll('.buy').forEach((b) => b.onclick = () => { const id = b.dataset.id, d = DECOR[id]; if (m.spatulas < d.cost || owned[id]) return; m.spatulas -= d.cost; owned[id] = 1; G.world.setDecor(id, true); G.audio.play('fanfare'); this.toast(`${d.icon} <b>${d.name}</b> placed in your restaurant!`, 'gold'); G.prog.check('decor', Object.keys(owned).length); G.save.write(); renderShop('decor'); refreshCash(); });
      }
    };
    const refreshCash = () => { $('.receipt .rl.total span:last-child').textContent = fmtMoney(Math.round(G.day.run.cash)); $('.deright .msub').innerHTML = `Best: Day ${m.bestDay} · Chef Lv ${m.level} ${G.prog.title()} · 🥄 ${m.spatulas}`; };
    s.querySelectorAll('.tab').forEach((t) => t.onclick = () => { s.querySelectorAll('.tab').forEach((x) => x.classList.toggle('sel', x === t)); renderShop(t.dataset.t); });
    renderShop('up');
    const adBtn = $('#de-ad');
    if (S.tips < 2 || S.revived) adBtn.style.display = 'none';
    adBtn.onclick = async () => { adBtn.disabled = true; const ok = await G.sdk.requestAd('rewarded'); if (ok) { G.day.run.cash += Math.round(S.tips * 100) / 100; this.toast(`📺 Thanks! +${fmtMoney(Math.round(S.tips))}`, 'good'); G.audio.play('cash'); G.save.write(); refreshCash(); adBtn.textContent = '✔ Tips doubled!'; } else { adBtn.disabled = false; this.toast('Ad not available right now', 'bad'); } };
    $('#de-next').onclick = () => G.nextDay();
    // printing animation
    s.querySelectorAll('.rl').forEach((r, i) => { r.style.animationDelay = `${0.15 + i * 0.12}s`; setTimeout(() => G.audio.play('tick'), 150 + i * 120); });
  },

  showGameOver(info) {
    const pn = G.save.data.profile.name;
    const heads = info.reason === 'bankrupt'
      ? [`${pn.toUpperCase()} GOES BANKRUPT; CHEF NOW OWES BANK 37 BURGERS`, `LOCAL DINER CLOSES AFTER RENT EATS ALL PROFITS`, `"WHERE DID THE MONEY GO?" ASKS CHEF, HOLDING SPATULA`]
      : [`${pn.toUpperCase()} SHUT DOWN AFTER 1-STAR AVALANCHE`, `CUSTOMERS FLEE DINER; "THE GOAT WAS THE LAST STRAW"`, `REVIEWS BRUTAL: "I WAS ON FIRE AND NOBODY CAME"`, `ALIEN CRITIC: "ZERO STARS. ZERO SUNS."`];
    const m = G.save.data.meta;
    const s = this.screen(`<div class="gameover"><div class="paper">
      <div class="np-top"><span>THE DAILY CHAOS</span><span>Day ${info.day} Edition · 25¢</span></div>
      <div class="np-head">${pick(heads)}</div>
      <div class="np-cols"><div class="np-pic">${info.reason === 'bankrupt' ? '💸' : '⭐'}<div class="np-cap">Artist's impression of the ${info.reason === 'bankrupt' ? 'bank account' : 'reviews'}</div></div>
      <div class="np-text"><p><b>${escapeHtml(pn)}</b> survived <b>${info.daysSurvived}</b> day${info.daysSurvived === 1 ? '' : 's'} of fires, aliens, goats and general nonsense before closing its doors.</p>
      <p>${info.daysSurvived >= m.bestDay && info.daysSurvived > 0 ? '🏆 A NEW PERSONAL RECORD!' : `Personal best: Day ${m.bestDay}.`}</p>
      <p>The chef keeps all their decorations, levels and Golden Spatulas, and is reportedly "already planning a comeback".</p></div></div></div>
      <div class="gobtns">${info.canRevive ? '<button class="ad big" id="go-revive">📺 SECOND CHANCE (watch ad)</button>' : ''}<button class="big go" id="go-again">🔁 REOPEN RESTAURANT</button></div></div>`, 'dim');
    if (info.canRevive) $('#go-revive').onclick = async () => { $('#go-revive').disabled = true; const ok = await G.day.secondChance(); if (!ok) $('#go-revive').disabled = false; else if (G.state === 'playing') G.input.requestLock(); };
    $('#go-again').onclick = () => { G.day.reopen().then(() => G.input.requestLock()); };
  },
  hideGameOver() { this.closeScreen(); }
};

export default ui;
