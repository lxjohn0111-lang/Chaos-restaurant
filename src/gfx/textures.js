// Procedural canvas textures: no image files needed, everything is painted at load.
import * as THREE from 'three';
import { seeded, noise2 } from '../core/util.js';
import { G } from '../core/state.js';

const cache = new Map();

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function toTex(canvas, { repeat = null, srgb = true, wrap = true, aniso = 8, flipY = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = Math.min(aniso, G.renderer ? G.renderer.capabilities.getMaxAnisotropy() : 4);
  t.flipY = flipY;
  t.needsUpdate = true;
  return t;
}

function cached(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

// Convert a grayscale height canvas into a tangent-space normal map.
export function heightToNormal(src, strength = 2) {
  const w = src.width, h = src.height;
  const sctx = src.getContext('2d');
  const sd = sctx.getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const d = img.data;
  const H = (x, y) => sd[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      let nx = -dx, ny = dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * w + x) * 4;
      d[i] = (nx / l * 0.5 + 0.5) * 255;
      d[i + 1] = (ny / l * 0.5 + 0.5) * 255;
      d[i + 2] = (nz / l * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function speckle(ctx, w, h, n, colors, rmin, rmax, rnd, alpha = 1) {
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = alpha * (0.4 + rnd() * 0.6);
    ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
    const r = rmin + rnd() * (rmax - rmin);
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function grime(ctx, w, h, rnd, amount = 0.08, color = '0,0,0') {
  for (let i = 0; i < 40; i++) {
    const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * w * 0.25;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${color},${amount * rnd()})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

// ---------- Floors ----------
export const FLOOR_STYLES = {
  checker: { name: 'Classic Checker', a: '#f4efe4', b: '#232326' },
  cherry: { name: 'Cherry Soda', a: '#f6efe6', b: '#c8312b' },
  teal: { name: 'Teal Dream', a: '#e9f3ef', b: '#2b8a83' },
  terrazzo: { name: 'Terrazzo', a: '#eee6d8', b: '#000' },
  wood: { name: 'Oak Planks', a: '#a8703f', b: '#7a4a25' },
  hex: { name: 'Honeycomb', a: '#f3d36b', b: '#2d2a26' },
  galaxy: { name: 'Galaxy', a: '#1a1440', b: '#34206b' },
  quarry: { name: 'Quarry', a: '#b5523b', b: '#9a4330', hidden: true }
};

export function floorTextures(style) {
  return cached('floor_' + style, () => {
    const S = G.lite ? 512 : 1024, rnd = seeded(77);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const hc = makeCanvas(S, S), hx = hc.getContext('2d');
    const st = FLOOR_STYLES[style] || FLOOR_STYLES.checker;
    hx.fillStyle = '#fff'; hx.fillRect(0, 0, S, S);
    if (style === 'terrazzo') {
      ctx.fillStyle = st.a; ctx.fillRect(0, 0, S, S);
      const chips = ['#d9544d', '#2f6f8f', '#f0b43c', '#6aa86a', '#ffffff', '#3b3b3b', '#e48aa0'];
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = chips[Math.floor(rnd() * chips.length)];
        ctx.beginPath();
        const x = rnd() * S, y = rnd() * S, r = 2 + rnd() * 9;
        const n = 4 + Math.floor(rnd() * 4);
        for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; const rr = r * (0.6 + rnd() * 0.6); ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
        ctx.fill();
      }
      hx.fillStyle = '#ddd';
      for (let i = 0; i <= 2; i++) { hx.fillRect(0, i * S / 2 - 2, S, 4); hx.fillRect(i * S / 2 - 2, 0, 4, S); }
    } else if (style === 'wood') {
      const planks = 8;
      const ph = S / planks;
      for (let p = 0; p < planks; p++) {
        const off = rnd() * S;
        for (let seg = -1; seg < 2; seg++) {
          const x0 = off + seg * S;
          const base = 0.85 + rnd() * 0.3;
          ctx.fillStyle = `rgb(${168 * base | 0},${112 * base | 0},${63 * base | 0})`;
          ctx.fillRect(x0, p * ph, S, ph);
          for (let g = 0; g < 26; g++) {
            ctx.strokeStyle = `rgba(80,45,20,${0.08 + rnd() * 0.15})`;
            ctx.lineWidth = 1 + rnd() * 2;
            ctx.beginPath();
            const yy = p * ph + rnd() * ph;
            ctx.moveTo(x0, yy);
            for (let x = 0; x <= S; x += 32) ctx.lineTo(x0 + x, yy + Math.sin(x * 0.01 + g) * 3 + (rnd() - 0.5) * 2);
            ctx.stroke();
          }
          hx.fillStyle = '#777'; hx.fillRect(x0 - 2, p * ph, 4, ph);
        }
        ctx.fillStyle = 'rgba(40,20,8,0.7)'; ctx.fillRect(0, p * ph - 1, S, 3);
        hx.fillStyle = '#666'; hx.fillRect(0, p * ph - 2, S, 4);
      }
    } else if (style === 'hex') {
      ctx.fillStyle = st.b; ctx.fillRect(0, 0, S, S);
      hx.fillStyle = '#555'; hx.fillRect(0, 0, S, S);
      const r = S / 8;
      const hh = Math.sqrt(3) * r;
      for (let row = -1; row < 6; row++) {
        for (let col = -1; col < 7; col++) {
          const x = col * r * 1.5, y = row * hh + (col & 1 ? hh / 2 : 0);
          const shade = 0.9 + rnd() * 0.15;
          for (const [cx, cy] of [[x, y], [x + S, y], [x, y + S], [x + S, y + S]]) {
            ctx.beginPath(); hx.beginPath();
            for (let k = 0; k < 6; k++) {
              const a = k * Math.PI / 3;
              ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
              hx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
            }
            ctx.fillStyle = `rgb(${243 * shade | 0},${211 * shade | 0},${107 * shade | 0})`;
            ctx.fill(); hx.fillStyle = '#fff'; hx.fill();
          }
        }
      }
    } else {
      // checker-like tile floors
      const n = 4; // tiles per texture (texture covers ~2.4m)
      const ts = S / n;
      const isGalaxy = style === 'galaxy';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const dark = (x + y) % 2 === 1;
        const base = new THREE.Color(dark ? st.b : st.a);
        const v = 0.94 + rnd() * 0.1;
        ctx.fillStyle = `rgb(${base.r * 255 * v | 0},${base.g * 255 * v | 0},${base.b * 255 * v | 0})`;
        ctx.fillRect(x * ts, y * ts, ts, ts);
        if (isGalaxy) speckle(ctx, ts, ts, 0, [], 0, 0, rnd);
        // subtle per tile gradient for a polished look
        const g = ctx.createLinearGradient(x * ts, y * ts, x * ts + ts, y * ts + ts);
        g.addColorStop(0, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0.06)');
        ctx.fillStyle = g; ctx.fillRect(x * ts, y * ts, ts, ts);
      }
      if (isGalaxy) {
        for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(255,255,255,${rnd()})`; ctx.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); }
        for (let i = 0; i < 18; i++) { const x = rnd() * S, y = rnd() * S, r = 30 + rnd() * 90; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `hsla(${260 + rnd() * 80},80%,60%,0.25)`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
      }
      // grout
      ctx.fillStyle = 'rgba(60,55,50,0.55)';
      hx.fillStyle = '#5a5a5a';
      for (let i = 0; i <= n; i++) {
        ctx.fillRect(i * ts - 3, 0, 6, S); ctx.fillRect(0, i * ts - 3, S, 6);
        hx.fillRect(i * ts - 4, 0, 8, S); hx.fillRect(0, i * ts - 4, S, 8);
      }
    }
    grime(ctx, S, S, rnd, style === 'wood' ? 0.1 : 0.07);
    speckle(ctx, S, S, 500, ['#000', '#5a4a3a'], 0.5, 2, rnd, 0.15);
    // roughness map: grout rougher, random worn shiny patches
    const rc = makeCanvas(256, 256), rx = rc.getContext('2d');
    rx.fillStyle = '#b8b8b8'; rx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 60; i++) { const x = rnd() * 256, y = rnd() * 256, r = 10 + rnd() * 50; const g = rx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rnd() > 0.5 ? '120,120,120' : '230,230,230'},0.35)`); g.addColorStop(1, 'rgba(0,0,0,0)'); rx.fillStyle = g; rx.fillRect(x - r, y - r, r * 2, r * 2); }
    const map = toTex(c);
    const normalMap = G.lite ? null : toTex(heightToNormal(hc, 3), { srgb: false });
    const roughnessMap = G.lite ? null : toTex(rc, { srgb: false });
    return { map, normalMap, roughnessMap };
  });
}

export function subwayTile(color = '#f3f1ea', key = 'w') {
  return cached('subway_' + color + key, () => {
    const S = G.lite ? 256 : 512, rnd = seeded(12);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const hc = makeCanvas(S, S), hx = hc.getContext('2d');
    ctx.fillStyle = '#b9b3a8'; ctx.fillRect(0, 0, S, S);
    hx.fillStyle = '#000'; hx.fillRect(0, 0, S, S);
    const tw = S / 4, th = S / 8;
    const base = new THREE.Color(color);
    for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) {
      const x = k * tw + (r % 2 ? tw / 2 : 0), y = r * th;
      const v = 0.95 + rnd() * 0.07;
      ctx.fillStyle = `rgb(${base.r * 255 * v | 0},${base.g * 255 * v | 0},${base.b * 255 * v | 0})`;
      ctx.beginPath(); ctx.roundRect(x + 3, y + 3, tw - 6, th - 6, 6); ctx.fill();
      const g = ctx.createLinearGradient(x, y, x, y + th);
      g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.3, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x + 3, y + 3, tw - 6, th - 6, 6); ctx.fill();
      const hg = hx.createLinearGradient(x, y, x, y + th);
      hg.addColorStop(0, '#888'); hg.addColorStop(0.15, '#fff'); hg.addColorStop(0.85, '#fff'); hg.addColorStop(1, '#888');
      hx.fillStyle = hg; hx.beginPath(); hx.roundRect(x + 3, y + 3, tw - 6, th - 6, 6); hx.fill();
    }
    grime(ctx, S, S, rnd, 0.05);
    return { map: toTex(c), normalMap: G.lite ? null : toTex(heightToNormal(hc, 2.5), { srgb: false }) };
  });
}

export function wallPaint(color) {
  return cached('paint_' + color, () => {
    const S = 256, rnd = seeded(5);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0, 0, S, S);
    // roller texture
    const img = ctx.getImageData(0, 0, S, S), d = img.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = noise2(x * 0.08, y * 0.02) * 6 + (rnd() - 0.5) * 6;
      const i = (y * S + x) * 4;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
    return toTex(c);
  });
}

export function woodTex(base = '#9a6236', key = 'a', planks = false) {
  return cached('wood_' + base + key + planks, () => {
    const S = 512, rnd = seeded(key.charCodeAt(0) * 7);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const col = new THREE.Color(base);
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    for (let g = 0; g < 90; g++) {
      const dark = rnd() > 0.5;
      ctx.strokeStyle = dark ? `rgba(${col.r * 120 | 0},${col.g * 90 | 0},${col.b * 60 | 0},${0.15 + rnd() * 0.25})` : `rgba(255,230,190,${0.05 + rnd() * 0.08})`;
      ctx.lineWidth = 0.5 + rnd() * 2.5;
      ctx.beginPath();
      const y0 = rnd() * S, amp = 2 + rnd() * 8, f = 0.004 + rnd() * 0.01, ph = rnd() * 10;
      for (let x = 0; x <= S; x += 8) ctx.lineTo(x, y0 + Math.sin(x * f + ph) * amp + noise2(x * 0.02, y0) * 4);
      ctx.stroke();
    }
    for (let k = 0; k < 3; k++) {
      const x = rnd() * S, y = rnd() * S;
      for (let r = 2; r < 18; r += 3) { ctx.strokeStyle = `rgba(60,30,10,${0.3 - r * 0.012})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, y, r * 2.2, r, 0, 0, Math.PI * 2); ctx.stroke(); }
    }
    if (planks) { ctx.fillStyle = 'rgba(30,15,5,0.6)'; for (let i = 0; i < 4; i++) ctx.fillRect(0, i * S / 4, S, 3); }
    return toTex(c);
  });
}

export function brushedMetal(tint = '#c9ccd1') {
  // subtle, fine, evenly spread brush lines. (The old version had strong 1px streaks that turned into
  // flickering bands when stretched across long counters or viewed at a shallow angle.)
  return cached('metal2_' + tint, () => {
    const S = 256, rnd = seeded(3);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = tint; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${0.015 + rnd() * 0.035})` : `rgba(0,0,0,${0.015 + rnd() * 0.03})`;
      ctx.fillRect(0, Math.floor(rnd() * S), S, 1);
    }
    // a few soft wide sheens so it doesn't look flat
    for (let i = 0; i < 6; i++) { const y = rnd() * S, h = 20 + rnd() * 50; const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${0.02 + rnd() * 0.03})`); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, y, S, h); }
    return toTex(c, { aniso: 16 });
  });
}

export function griddleTex() {
  return cached('griddle', () => {
    const S = 512, rnd = seeded(9);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#2a2a2c'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) { const x = rnd() * S, y = rnd() * S, r = 20 + rnd() * 60; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rnd() > 0.5 ? '90,60,30' : '10,10,10'},${0.25 * rnd()})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 300; i++) { ctx.strokeStyle = `rgba(200,200,200,${rnd() * 0.07})`; ctx.beginPath(); const x = rnd() * S, y = rnd() * S, a = rnd() * 6; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30); ctx.stroke(); }
    return toTex(c);
  });
}

export function diamondPlate() {
  return cached('diamond', () => {
    const S = 256;
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const hc = makeCanvas(S, S), hx = hc.getContext('2d');
    ctx.fillStyle = '#9ea3a8'; ctx.fillRect(0, 0, S, S);
    hx.fillStyle = '#000'; hx.fillRect(0, 0, S, S);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const cx = x * 32 + (y % 2) * 16, cy = y * 32;
      for (const ctxx of [ctx, hx]) {
        ctxx.save(); ctxx.translate(cx, cy); ctxx.rotate((x + y) % 2 ? 0.7 : -0.7);
        ctxx.fillStyle = ctxx === ctx ? '#b9bec3' : '#fff';
        ctxx.beginPath(); ctxx.ellipse(0, 0, 11, 3, 0, 0, Math.PI * 2); ctxx.fill(); ctxx.restore();
      }
    }
    return { map: toTex(c), normalMap: G.lite ? null : toTex(heightToNormal(hc, 4), { srgb: false }) };
  });
}

export function brickTex() {
  return cached('brick', () => {
    const S = 512, rnd = seeded(21);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const hc = makeCanvas(S, S), hx = hc.getContext('2d');
    ctx.fillStyle = '#cfc3b0'; ctx.fillRect(0, 0, S, S);
    hx.fillStyle = '#000'; hx.fillRect(0, 0, S, S);
    const bw = S / 4, bh = S / 12;
    for (let r = 0; r < 12; r++) for (let k = -1; k < 5; k++) {
      const x = k * bw + (r % 2 ? bw / 2 : 0), y = r * bh;
      const v = 0.75 + rnd() * 0.35;
      ctx.fillStyle = `rgb(${168 * v | 0},${70 * v | 0},${52 * v | 0})`;
      ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      hx.fillStyle = '#fff'; hx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      speckle(ctx, 0, 0, 0, [], 0, 0, rnd);
    }
    speckle(ctx, S, S, 900, ['#5a2a1a', '#e0b090', '#3a1a10'], 0.5, 2, rnd, 0.4);
    grime(ctx, S, S, rnd, 0.15);
    return { map: toTex(c), normalMap: G.lite ? null : toTex(heightToNormal(hc, 3), { srgb: false }) };
  });
}

export function concreteTex(seed = 4, slabs = true) {
  return cached('concrete' + seed + slabs, () => {
    const S = 512, rnd = seeded(seed);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#a9a7a2'; ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, S, 3000, ['#8a8883', '#c4c2bc', '#77756f'], 0.5, 2, rnd, 0.6);
    grime(ctx, S, S, rnd, 0.12);
    if (slabs) { ctx.fillStyle = 'rgba(50,50,50,0.5)'; ctx.fillRect(0, 0, S, 4); ctx.fillRect(0, 0, 4, S); }
    return toTex(c);
  });
}

export function asphaltTex() {
  return cached('asphalt', () => {
    const S = 512, rnd = seeded(8);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#3a3b3e'; ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, S, 5000, ['#2a2a2c', '#55565a', '#4a4b4f'], 0.5, 1.6, rnd, 0.7);
    grime(ctx, S, S, rnd, 0.2);
    ctx.fillStyle = '#e8d24a';
    ctx.fillRect(0, S / 2 - 6, S * 0.45, 12);
    return toTex(c);
  });
}

export function vinylTex(color = '#c8312b') {
  return cached('vinyl_' + color, () => {
    const S = 256;
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const hc = makeCanvas(S, S), hx = hc.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0, 0, S, S);
    hx.fillStyle = '#fff'; hx.fillRect(0, 0, S, S);
    const step = 64;
    for (let y = 0; y <= S; y += step) for (let x = 0; x <= S; x += step) {
      for (const [ox, oy] of [[0, 0], [step / 2, step / 2]]) {
        const cx = x + ox, cy = y + oy;
        const g = hx.createRadialGradient(cx, cy, 0, cx, cy, step * 0.55);
        g.addColorStop(0, '#000'); g.addColorStop(0.25, '#888'); g.addColorStop(1, 'rgba(255,255,255,0)');
        hx.fillStyle = g; hx.fillRect(cx - step, cy - step, step * 2, step * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(cx - 1, cy - 1, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    return { map: toTex(c), normalMap: G.lite ? null : toTex(heightToNormal(hc, 5), { srgb: false }) };
  });
}

// ---------- Food textures ----------
export function meatTex() {
  // R: grill marks, G: fat flecks, B: surface variation
  return cached('meat', () => {
    const S = 256, rnd = seeded(31);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S), d = img.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const u = x / S, v = y / S;
      const diag = (u + v) * 7.0;
      const mark = Math.pow(Math.max(0, Math.cos(diag * Math.PI)), 18) * (0.7 + noise2(x * 0.05, y * 0.05) * 0.3);
      const fat = Math.max(0, noise2(x * 0.18, y * 0.18) * 1.6 + noise2(x * 0.5, y * 0.5) * 0.6 - 0.6);
      const bump = 0.5 + noise2(x * 0.09, y * 0.09) * 0.3 + (rnd() - 0.5) * 0.25;
      d[i] = Math.min(255, mark * 255);
      d[i + 1] = Math.min(255, fat * 255);
      d[i + 2] = Math.max(0, Math.min(255, bump * 255));
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return toTex(c, { srgb: false });
  });
}

export function crumbTex(base = '#f1dfb0') {
  return cached('crumb' + base, () => {
    const S = 256, rnd = seeded(41);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(150,110,50,${0.15 + rnd() * 0.3})`;
      ctx.beginPath(); ctx.ellipse(rnd() * S, rnd() * S, 1 + rnd() * 4, 1 + rnd() * 3, rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 300; i++) { ctx.fillStyle = `rgba(255,250,230,${rnd() * 0.5})`; ctx.fillRect(rnd() * S, rnd() * S, 2, 2); }
    return toTex(c);
  });
}

export function breadSliceTex() {
  return cached('breadslice', () => {
    const S = 256, rnd = seeded(43);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#f4e3b8'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = `rgba(190,150,80,${0.2 + rnd() * 0.35})`;
      ctx.beginPath(); ctx.ellipse(rnd() * S, rnd() * S, 1 + rnd() * 5, 1 + rnd() * 3, rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
    return toTex(c);
  });
}

export function tomatoSliceTex() {
  return cached('tomslice', () => {
    const S = 256, rnd = seeded(51);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const cx = S / 2, cy = S / 2, R = S / 2 - 2;
    ctx.fillStyle = '#c4161c'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8322b'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.9, 0, Math.PI * 2); ctx.fill();
    // locules
    const n = 5;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + 0.3;
      ctx.save(); ctx.translate(cx + Math.cos(a) * R * 0.48, cy + Math.sin(a) * R * 0.48); ctx.rotate(a);
      ctx.fillStyle = '#f86a4c'; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.3, R * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,190,120,0.8)';
      for (let s = 0; s < 7; s++) { ctx.beginPath(); ctx.ellipse((rnd() - 0.5) * R * 0.35, (rnd() - 0.5) * R * 0.25, 3.5, 2, rnd() * 3, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    ctx.fillStyle = '#ff8e7a'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,150,0.6)'; ctx.lineWidth = 3;
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + 0.3 + Math.PI / n; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R * 0.88, cy + Math.sin(a) * R * 0.88); ctx.stroke(); }
    return toTex(c, { wrap: false });
  });
}

export function lettuceTex() {
  return cached('lettuce', () => {
    const S = 256, rnd = seeded(61);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, '#dff7a8'); g.addColorStop(0.5, '#8fd457'); g.addColorStop(1, '#3f9a2c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(240,255,210,0.8)';
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(S / 2, S / 2);
      ctx.quadraticCurveTo(S / 2 + Math.cos(a + 0.2) * S * 0.25, S / 2 + Math.sin(a + 0.2) * S * 0.25, S / 2 + Math.cos(a) * S * 0.5, S / 2 + Math.sin(a) * S * 0.5);
      ctx.stroke();
      ctx.lineWidth = 1;
      for (let b = 0; b < 4; b++) {
        const t = 0.2 + b * 0.17;
        const px = S / 2 + Math.cos(a) * S * 0.5 * t, py = S / 2 + Math.sin(a) * S * 0.5 * t;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a + 0.7) * 22, py + Math.sin(a + 0.7) * 22); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a - 0.7) * 22, py + Math.sin(a - 0.7) * 22); ctx.stroke();
      }
    }
    speckle(ctx, S, S, 200, ['#ffffff', '#2f7a20'], 0.5, 2, rnd, 0.2);
    return toTex(c, { wrap: false });
  });
}

export function baconTex() {
  return cached('bacon', () => {
    const S = 256, rnd = seeded(71);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    // stripes along length (u axis)
    const bands = [['#f3d3c3', 0.12], ['#c9474a', 0.2], ['#f5ddd0', 0.1], ['#b63a40', 0.25], ['#f1cfc0', 0.12], ['#c24448', 0.21]];
    let y = 0;
    for (const [col, h] of bands) {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, y * S);
      for (let x = 0; x <= S; x += 16) ctx.lineTo(x, y * S + Math.sin(x * 0.05 + y * 9) * 4);
      for (let x = S; x >= 0; x -= 16) ctx.lineTo(x, (y + h) * S + Math.sin(x * 0.05 + (y + h) * 9) * 4 + 2);
      ctx.fill(); y += h;
    }
    speckle(ctx, S, S, 300, ['#ffffff', '#8a2a2a'], 0.5, 2, rnd, 0.25);
    return toTex(c);
  });
}

export function hamTex() {
  return cached('ham', () => {
    const S = 256, rnd = seeded(73);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#f2a6ad'; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e88b95'; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 12, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(255,220,220,${rnd() * 0.5})`; ctx.beginPath(); ctx.ellipse(rnd() * S, rnd() * S, 4 + rnd() * 14, 2 + rnd() * 5, rnd() * 3, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = '#fbe2de'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 5, 0, Math.PI * 2); ctx.stroke();
    return toTex(c, { wrap: false });
  });
}

export function eggshellTex() {
  return cached('eggshell', () => {
    const S = 128, rnd = seeded(81);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#f3e4cf'; ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, S, 160, ['#c9a880', '#e0c7a5', '#b08a62'], 0.4, 1.6, rnd, 0.6);
    return toTex(c);
  });
}

export function cheeseTex() {
  return cached('cheese', () => {
    const S = 128, rnd = seeded(83);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#ffc43a'; ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, S, 120, ['#ffd86a', '#f0a920'], 1, 4, rnd, 0.35);
    return toTex(c);
  });
}

export function paperCupTex(name = 'CHAOS', stripe = '#ff4d3d') {
  return cached('cup_' + name + stripe, () => {
    const W = 512, H = 256;
    const c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#fbf8f1'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = stripe; ctx.fillRect(0, H * 0.12, W, H * 0.1); ctx.fillRect(0, H * 0.78, W, H * 0.1);
    ctx.fillStyle = '#ffc93c'; ctx.fillRect(0, H * 0.24, W, H * 0.03); ctx.fillRect(0, H * 0.73, W, H * 0.03);
    ctx.fillStyle = '#2b1d16'; ctx.font = 'bold 54px Lilita One, Arial Black, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const x of [W * 0.25, W * 0.75]) { ctx.save(); ctx.translate(x, H * 0.5); ctx.fillText(name.toUpperCase().slice(0, 10), 0, 0); ctx.restore(); }
    // little burger glyph
    ctx.fillStyle = stripe; ctx.beginPath(); ctx.arc(W * 0.5, H * 0.5, 22, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#6b3b1f'; ctx.fillRect(W * 0.5 - 22, H * 0.5 + 2, 44, 8);
    ctx.fillStyle = '#e0a050'; ctx.fillRect(W * 0.5 - 22, H * 0.5 + 12, 44, 8);
    return toTex(c);
  });
}

export function cartonTex() {
  return cached('carton', () => {
    const W = 256, H = 256;
    const c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#e2312a'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath(); ctx.arc(W / 2, H * 0.55, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e2312a'; ctx.font = 'bold 44px Lilita One, Arial Black'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('F', W / 2, H * 0.56);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    for (let i = 0; i < 8; i++) ctx.fillRect(i * 32, 0, 12, H);
    return toTex(c);
  });
}

export function coffeeTopTex() {
  return cached('coffeetop', () => {
    const S = 256;
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, '#c08a55'); g.addColorStop(0.7, '#9a6234'); g.addColorStop(1, '#5a3417');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    // latte heart
    ctx.fillStyle = '#f6e6cf';
    ctx.save(); ctx.translate(S / 2, S / 2 + 10); ctx.scale(1.6, 1.6);
    ctx.beginPath(); ctx.moveTo(0, 30);
    ctx.bezierCurveTo(-50, -5, -25, -45, 0, -18);
    ctx.bezierCurveTo(25, -45, 50, -5, 0, 30); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#9a6234'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(S / 2, S * 0.3); ctx.lineTo(S / 2, S * 0.85); ctx.stroke();
    return toTex(c, { wrap: false });
  });
}

// ---------- Signs & decor ----------
export const NEON_COLORS = {
  pink: '#ff4fa8', cyan: '#3ff0ff', yellow: '#ffe23f', green: '#58ff6a', orange: '#ff8a2a', purple: '#b56bff', red: '#ff3b3b', white: '#ffffff'
};

export function neonTextCanvas(text, color = '#ff4fa8', w = 1024, h = 256, font = 'Lilita One') {
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  let size = h * 0.62;
  ctx.font = `${size}px "${font}", "Arial Black", sans-serif`;
  while (ctx.measureText(text).width > w * 0.92 && size > 20) { size -= 4; ctx.font = `${size}px "${font}", "Arial Black", sans-serif`; }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = color; ctx.shadowBlur = h * 0.12;
  ctx.strokeStyle = color; ctx.lineWidth = h * 0.05; ctx.lineJoin = 'round';
  ctx.strokeText(text, w / 2, h / 2);
  ctx.shadowBlur = h * 0.04;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = h * 0.018;
  ctx.strokeText(text, w / 2, h / 2);
  return c;
}

export function textCanvas(lines, { w = 512, h = 256, bg = '#fff', color = '#222', font = 'Lilita One', size = 48, align = 'center', pad = 20 } = {}) {
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  const lh = size * 1.15;
  const y0 = h / 2 - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => {
    const s = typeof l === 'object' ? l.size || size : size;
    const t = typeof l === 'object' ? l.text : l;
    ctx.font = `${s}px "${font}", "Arial Black", sans-serif`;
    if (typeof l === 'object' && l.color) ctx.fillStyle = l.color; else ctx.fillStyle = color;
    ctx.fillText(t, align === 'center' ? w / 2 : pad, y0 + i * lh);
  });
  return c;
}

export function clockFaceTex() {
  return cached('clock', () => {
    const S = 512;
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2b1d16'; ctx.lineWidth = 6;
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
      ctx.lineWidth = big ? 8 : 3;
      ctx.beginPath(); ctx.moveTo(S / 2 + Math.cos(a) * S * 0.46, S / 2 + Math.sin(a) * S * 0.46);
      ctx.lineTo(S / 2 + Math.cos(a) * S * (big ? 0.39 : 0.43), S / 2 + Math.sin(a) * S * (big ? 0.39 : 0.43)); ctx.stroke();
    }
    ctx.fillStyle = '#2b1d16'; ctx.font = '56px "Lilita One", Arial Black'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let h = 1; h <= 12; h++) { const a = (h / 12) * Math.PI * 2 - Math.PI / 2; ctx.fillText(String(h), S / 2 + Math.cos(a) * S * 0.32, S / 2 + Math.sin(a) * S * 0.32); }
    ctx.font = '26px "Lilita One", Arial Black'; ctx.fillStyle = '#c8312b'; ctx.fillText('CHAOS TIME', S / 2, S * 0.68);
    return toTex(c, { wrap: false });
  });
}

export function posterTex(kind) {
  return cached('poster_' + kind, () => {
    const W = 384, H = 512, rnd = seeded(kind.length * 13);
    const c = makeCanvas(W, H), ctx = c.getContext('2d');
    const P = {
      eggs: { bg: '#ffd84a', fg: '#2b1d16', t1: 'EAT MORE', t2: 'EGGS', sub: 'they can\'t stop us' },
      employee: { bg: '#4cc9f0', fg: '#1b1b3a', t1: 'EMPLOYEE', t2: 'OF THE MONTH', sub: 'YOU. (forever.)' },
      health: { bg: '#f5f0e6', fg: '#2b1d16', t1: 'HEALTH GRADE', t2: 'C+', sub: 'improving!' },
      wash: { bg: '#ff6b6b', fg: '#fff', t1: 'EMPLOYEES', t2: 'MUST WASH', sub: 'their feelings' },
      alien: { bg: '#2b2350', fg: '#9bff6a', t1: 'ALIENS', t2: 'WELCOME', sub: 'no probing at tables' },
      burger: { bg: '#ff8a2a', fg: '#2b1d16', t1: 'BURGER', t2: 'TIME', sub: 'it\'s always burger time' }
    }[kind] || { bg: '#eee', fg: '#222', t1: '???', t2: '???', sub: '' };
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
    // sunburst
    ctx.save(); ctx.translate(W / 2, H * 0.55);
    for (let i = 0; i < 24; i++) { ctx.rotate(Math.PI / 12); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-30, -500); ctx.lineTo(30, -500); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = P.fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '54px "Lilita One", Arial Black'; ctx.fillText(P.t1, W / 2, 70);
    ctx.font = (P.t2.length > 6 ? '58px' : '110px') + ' "Lilita One", Arial Black'; ctx.fillText(P.t2, W / 2, 150);
    // central icon: a googly-eyed food blob
    ctx.fillStyle = kind === 'eggs' ? '#fff' : kind === 'alien' ? '#74e05a' : '#e07b39';
    ctx.beginPath(); ctx.ellipse(W / 2, H * 0.6, 100, 80, 0, 0, Math.PI * 2); ctx.fill();
    if (kind === 'eggs') { ctx.fillStyle = '#ffb52e'; ctx.beginPath(); ctx.arc(W / 2, H * 0.6, 42, 0, Math.PI * 2); ctx.fill(); }
    for (const dx of [-30, 30]) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(W / 2 + dx, H * 0.56, 22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(W / 2 + dx + (rnd() - 0.5) * 12, H * 0.56 + 6, 10, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#222'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(W / 2, H * 0.63, 26, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.font = 'italic 30px Nunito, Arial'; ctx.fillStyle = P.fg; ctx.fillText(P.sub, W / 2, H - 50);
    // paper wear
    grime(ctx, W, H, rnd, 0.08);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 10; ctx.strokeRect(0, 0, W, H);
    return toTex(c, { wrap: false });
  });
}

export function buildingTex(seed, base = '#b65d4b', lit = false) {
  return cached('bld' + seed + base + lit, () => {
    const W = 256, H = 512, rnd = seeded(seed);
    const c = makeCanvas(W, H), ctx = c.getContext('2d');
    if (!lit) {
      ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
      speckle(ctx, W, H, 800, ['rgba(0,0,0,0.3)', 'rgba(255,255,255,0.2)'], 0.5, 1.5, rnd, 0.5);
    } else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
    const cols = 4, rows = 8;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const x = 18 + k * (W - 36) / cols, y = 20 + r * (H - 60) / rows;
      const ww = (W - 36) / cols - 18, hh = (H - 60) / rows - 22;
      if (!lit) {
        ctx.fillStyle = '#2a3340'; ctx.fillRect(x, y, ww, hh);
        const g = ctx.createLinearGradient(x, y, x + ww, y + hh); g.addColorStop(0, 'rgba(160,200,255,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(x, y, ww, hh);
        ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x - 3, y + hh, ww + 6, 4);
        if (rnd() > 0.6) { ctx.fillStyle = ['#d9a', '#9bd', '#dc9', '#aea'][Math.floor(rnd() * 4)]; ctx.fillRect(x, y, ww * 0.35, hh); ctx.fillRect(x + ww * 0.65, y, ww * 0.35, hh); }
      } else if (rnd() > 0.45) {
        ctx.fillStyle = ['#ffd27a', '#ffe9b0', '#a8d8ff', '#ffb36b'][Math.floor(rnd() * 4)];
        ctx.fillRect(x, y, ww, hh);
      }
    }
    return toTex(c, { wrap: false });
  });
}

export function cautionSignTex() {
  return cached('caution', () => {
    const W = 256, H = 384;
    const c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#ffd400'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#111'; ctx.font = '44px "Lilita One", Arial Black'; ctx.textAlign = 'center';
    ctx.fillText('CAUTION', W / 2, 60);
    ctx.font = '30px "Lilita One", Arial Black'; ctx.fillText('WET FLOOR', W / 2, 340);
    // slipping stick figure
    ctx.strokeStyle = '#111'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(150, 120, 18, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(140, 140); ctx.lineTo(110, 220); ctx.lineTo(160, 270); ctx.moveTo(110, 220); ctx.lineTo(70, 250);
    ctx.moveTo(130, 165); ctx.lineTo(180, 150); ctx.moveTo(130, 165); ctx.lineTo(90, 150); ctx.stroke();
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(50, 290); ctx.lineTo(210, 290); ctx.stroke();
    return toTex(c, { wrap: false });
  });
}

export function labelTex(text, bg, fg, w = 256, h = 128, size = 52) {
  return cached('label' + text + bg + fg + w + h, () => toTex(textCanvas([text], { w, h, bg, color: fg, size }), { wrap: false }));
}

export function skyGradientTex() {
  return cached('skystars', () => {
    const S = 512, rnd = seeded(99);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 700; i++) { ctx.fillStyle = `rgba(255,255,255,${rnd()})`; const s = rnd() > 0.95 ? 2 : 1; ctx.fillRect(rnd() * S, rnd() * S, s, s); }
    return toTex(c, { srgb: false });
  });
}

export function grateTex() {
  return cached('grate', () => {
    const S = 128;
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#222'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#b8bcc2';
    for (let i = 0; i < 8; i++) ctx.fillRect(i * 16, 0, 6, S);
    return toTex(c);
  });
}

export function fabricTex(color = '#2f6f8f') {
  return cached('fabric' + color, () => {
    const S = 128, rnd = seeded(7);
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 4) { ctx.fillStyle = `rgba(255,255,255,${0.04 + rnd() * 0.04})`; ctx.fillRect(i, 0, 1, S); ctx.fillStyle = `rgba(0,0,0,${0.04 + rnd() * 0.05})`; ctx.fillRect(0, i, S, 1); }
    return toTex(c);
  });
}

export function rugTex() {
  return cached('rug', () => {
    const W = 512, H = 320;
    const c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#8c2f39'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 10; ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.strokeStyle = '#2e4a62'; ctx.lineWidth = 6; ctx.strokeRect(40, 40, W - 80, H - 80);
    ctx.fillStyle = '#f2c14e';
    for (let i = 0; i < 5; i++) { ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(i * Math.PI / 5); ctx.fillRect(-120, -8, 240, 16); ctx.restore(); }
    ctx.fillStyle = '#2e4a62'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 50, 0, Math.PI * 2); ctx.fill();
    return toTex(c, { wrap: false });
  });
}
