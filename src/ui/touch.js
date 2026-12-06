// Mobile / touch controls: floating joystick (left), drag-to-look + tap-to-use (right),
// long-press for hold actions, and big thumb buttons. Feeds the shared Input object.
import { G } from '../core/state.js';

const JOY_R = 56;          // joystick travel radius (px)
const TAP_MAX = 1200;      // safety cap on tap duration (ms)
const TAP_MOVE = 12;       // max finger travel for a tap (px)
const HOLD_MS = 320;       // still finger this long = long-press (hold action)

// pointer capture is a nice-to-have (keeps a dragging finger on its element); it can throw on some
// browsers/devices, and that must never break the touch handler
function capture(el, id) { try { el.setPointerCapture && el.setPointerCapture(id); } catch (e) { /* ignore */ } }

export function isTouchDevice() {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const fine = window.matchMedia && window.matchMedia('(any-pointer: fine)').matches;
  const ua = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ua || (coarse && !fine);
}

export function initTouch(input) {
  const ui = document.getElementById('ui');
  const layer = document.createElement('div');
  layer.id = 'touch';
  layer.innerHTML = `
    <div id="tzone"></div>
    <div id="joy"><div class="jbase"></div><div class="jknob"></div></div>
    <button class="tbtn run" id="tb-run" aria-label="Run">🏃</button>
    <button class="tbtn use" id="tb-use" aria-label="Use"><span>✋</span><small>USE</small></button>
    <button class="tbtn throw" id="tb-throw" aria-label="Throw"><span>🎯</span><small>THROW</small></button>
    <button class="tbtn jump" id="tb-jump" aria-label="Jump"><span>⤒</span></button>
    <button class="tbtn small pause" id="tb-pause" aria-label="Pause">⏸</button>
    <button class="tbtn small book" id="tb-book" aria-label="Recipes">📖</button>
    <div id="tap-ring"></div>`;
  ui.appendChild(layer);
  const zone = layer.querySelector('#tzone');
  const joy = layer.querySelector('#joy');
  const knob = joy.querySelector('.jknob');
  const ring = layer.querySelector('#tap-ring');
  const fingers = new Map();

  const setJoy = (f, x, y) => {
    let dx = x - f.ox, dy = y - f.oy;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.moveX = dx / JOY_R; input.moveY = dy / JOY_R;
  };

  zone.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    input.enableTouch();
    capture(zone, e.pointerId);
    const leftSide = e.clientX < window.innerWidth * 0.42;
    const joyBusy = [...fingers.values()].some((f) => f.kind === 'joy');
    const f = { id: e.pointerId, kind: leftSide && !joyBusy ? 'joy' : 'look', ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, hold: false };
    fingers.set(e.pointerId, f);
    if (f.kind === 'joy') {
      joy.style.left = `${f.ox}px`; joy.style.top = `${f.oy}px`;
      joy.classList.add('on');
      setJoy(f, f.x, f.y);
    } else {
      f.timer = setTimeout(() => {
        if (fingers.get(f.id) === f && f.moved < TAP_MOVE) { f.hold = true; input.touchHold = { x: f.x, y: f.y }; input.touchHoldStarted = true; showRing(f.x, f.y, true); }
      }, HOLD_MS);
    }
  }, { passive: false });

  zone.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    e.preventDefault();
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY;
    f.moved += Math.hypot(dx, dy);
    if (f.kind === 'joy') { setJoy(f, f.x, f.y); return; }
    if (f.hold) { input.touchHold = { x: f.x, y: f.y }; showRing(f.x, f.y, true); }
    if (f.moved >= TAP_MOVE || f.hold) {
      // drag to look (works while long-pressing too, so you can pour/spray and aim)
      const k = 1.9;
      input.mdx += dx * k; input.mdy += dy * k;
    }
  }, { passive: false });

  const end = (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    clearTimeout(f.timer);
    if (f.kind === 'joy') {
      joy.classList.remove('on');
      knob.style.transform = '';
      input.moveX = 0; input.moveY = 0;
      return;
    }
    if (f.hold) { input.touchHold = null; input.touchHoldEnded = true; hideRing(); return; }
    // any short, still touch that didn't turn into a long-press is a tap (no strict timing,
    // so a slow frame on a weak phone can't swallow it)
    if (e.type === 'pointerup' && f.moved < TAP_MOVE && performance.now() - f.t < TAP_MAX) {
      input.taps.push({ x: f.x, y: f.y });
      showRing(f.x, f.y, false);
      setTimeout(hideRing, 220);
    }
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);

  function showRing(x, y, hold) { ring.style.transform = `translate(${x}px, ${y}px)`; ring.className = hold ? 'show hold' : 'show'; }
  function hideRing() { ring.className = ''; }

  // buttons
  const btn = (id, down, up) => {
    const b = layer.querySelector(id);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); input.enableTouch(); b.classList.add('pressed'); capture(b, e.pointerId); down && down(); }, { passive: false });
    const u = (e) => { if (!b.classList.contains('pressed')) return; b.classList.remove('pressed'); up && up(); };
    b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  };
  btn('#tb-use', () => { input.down[0] = true; input.mPressed[0] = true; }, () => { input.down[0] = false; input.mReleased[0] = true; });
  btn('#tb-throw', () => { input.pressed.KeyQ = true; });
  btn('#tb-jump', () => { input.pressed.Space = true; });
  const runBtn = btn('#tb-run', () => { input.run = !input.run; runBtn.classList.toggle('active', input.run); });
  btn('#tb-pause', () => { if (G.state === 'playing') G.pause(); });
  const book = btn('#tb-book', () => { const open = !document.getElementById('recipes').classList.contains('hidden'); G.ui.showRecipes(!open); if (!open) { const r = document.getElementById('recipes'); r.onclick = () => { G.ui.showRecipes(false); r.onclick = null; }; } });
  book.title = 'Recipes';

  // keep iOS from zooming / scrolling
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (e.cancelable && e.target.closest && !e.target.closest('.scroll, .cpanel, .shop, .rbook, #screen')) e.preventDefault(); }, { passive: false });
  return layer;
}
