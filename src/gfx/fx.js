// GPU-instanced billboard particles (smoke, fire, sparks, confetti, hearts, coins...).
import * as THREE from 'three';
import { makeCanvas } from './textures.js';
import { rand, pick } from '../core/util.js';
import { G } from '../core/state.js';

function buildAtlas() {
  const T = 64, c = makeCanvas(T * 4, T * 4), ctx = c.getContext('2d');
  const cell = (i, fn) => { ctx.save(); ctx.translate((i % 4) * T + T / 2, Math.floor(i / 4) * T + T / 2); fn(ctx); ctx.restore(); };
  const radial = (r, stops) => { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
  cell(0, () => { ctx.fillStyle = radial(30, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.6)'], [1, 'rgba(255,255,255,0)']]); ctx.fillRect(-32, -32, 64, 64); });
  cell(1, () => { // flame
    ctx.fillStyle = radial(28, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]);
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.bezierCurveTo(18, -8, 22, 14, 0, 28); ctx.bezierCurveTo(-22, 14, -18, -8, 0, -30); ctx.fill();
  });
  cell(2, () => { const g = ctx.createLinearGradient(0, -30, 0, 30); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(-4, -30, 8, 60); });
  cell(3, () => { ctx.fillStyle = '#fff'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 11 : 27; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); });
  cell(4, () => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, 24); ctx.bezierCurveTo(-34, 0, -18, -30, 0, -12); ctx.bezierCurveTo(18, -30, 34, 0, 0, 24); ctx.fill(); });
  cell(5, () => { ctx.fillStyle = '#fff'; ctx.fillRect(-14, -9, 28, 18); });
  cell(6, () => { ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke(); });
  cell(7, () => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -26); ctx.bezierCurveTo(16, -4, 18, 22, 0, 24); ctx.bezierCurveTo(-18, 22, -16, -4, 0, -26); ctx.fill(); });
  cell(8, () => { ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#e8a417'; ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff3a0'; ctx.font = 'bold 30px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 2); });
  cell(9, () => { for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 10 + (i % 3) * 3; ctx.fillStyle = radial(18, [[0, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']]); ctx.save(); ctx.translate(Math.cos(a) * r, Math.sin(a) * r); ctx.fillRect(-20, -20, 40, 40); ctx.restore(); } });
  cell(10, () => { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-10, -10, 7, 4, -0.7, 0, Math.PI * 2); ctx.fill(); });
  cell(11, () => { ctx.fillStyle = radial(30, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]); ctx.fillRect(-3, -30, 6, 60); ctx.fillRect(-30, -3, 60, 6); ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill(); });
  cell(12, () => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-8, 16, 10, 7, -0.4, 0, 7); ctx.fill(); ctx.fillRect(-1, -24, 5, 40); ctx.beginPath(); ctx.moveTo(4, -24); ctx.quadraticCurveTo(22, -16, 16, 0); ctx.quadraticCurveTo(16, -12, 4, -14); ctx.fill(); });
  cell(13, () => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 26, 0.3, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-7, 22); ctx.lineTo(7, -22); ctx.stroke(); });
  cell(14, () => { ctx.fillStyle = '#fff'; ctx.font = 'bold 50px Arial Black, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Z', 0, 2); });
  cell(15, () => { ctx.fillStyle = '#7fc96b'; ctx.fillRect(-28, -14, 56, 28); ctx.strokeStyle = '#2f6b2a'; ctx.lineWidth = 3; ctx.strokeRect(-24, -10, 48, 20); ctx.fillStyle = '#2f6b2a'; ctx.font = 'bold 20px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 1); });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const TYPES = {
  smoke: { tile: 9, life: [1.6, 2.6], size: [0.12, 0.24], grow: 2.2, color: [0.55, 0.55, 0.55], alpha: 0.45, vel: [0.15, 0.5, 0.15], up: 0.5, gravity: -0.25, drag: 1.5, spin: 1 },
  darksmoke: { tile: 9, life: [1.8, 3], size: [0.18, 0.3], grow: 2.6, color: [0.12, 0.11, 0.1], alpha: 0.6, vel: [0.2, 0.6, 0.2], up: 0.7, gravity: -0.3, drag: 1.2, spin: 1 },
  steam: { tile: 0, life: [0.8, 1.5], size: [0.05, 0.1], grow: 2.5, color: [1, 1, 1], alpha: 0.28, vel: [0.05, 0.3, 0.05], up: 0.35, gravity: -0.15, drag: 1, spin: 0 },
  fire: { tile: 1, add: true, life: [0.4, 0.8], size: [0.12, 0.26], grow: -0.9, color: [1, 0.55, 0.15], color2: [1, 0.15, 0.02], alpha: 1, vel: [0.12, 0.6, 0.12], up: 1.2, gravity: -1.2, drag: 1, spin: 0.4 },
  ember: { tile: 0, add: true, life: [0.6, 1.4], size: [0.015, 0.03], grow: -0.5, color: [1, 0.6, 0.2], alpha: 1, vel: [0.5, 1.2, 0.5], up: 1.0, gravity: -0.6, drag: 0.5, spin: 0 },
  spark: { tile: 11, add: true, life: [0.2, 0.45], size: [0.03, 0.07], grow: -1, color: [1, 0.85, 0.4], alpha: 1, vel: [1.5, 1.5, 1.5], up: 0.8, gravity: 4, drag: 1, spin: 0 },
  foam: { tile: 0, life: [0.5, 1.0], size: [0.06, 0.12], grow: 1.2, color: [0.95, 0.97, 1], alpha: 0.9, vel: [0.2, 0.2, 0.2], up: 0, gravity: 2.5, drag: 1.5, spin: 0 },
  bubble: { tile: 10, life: [1.5, 3], size: [0.05, 0.12], grow: 0.2, color: [0.8, 0.95, 1], alpha: 0.85, vel: [0.25, 0.3, 0.25], up: 0.4, gravity: -0.15, drag: 0.6, spin: 0 },
  confetti: { tile: 5, life: [1.6, 3], size: [0.03, 0.05], grow: 0, color: 'rainbow', alpha: 1, vel: [2, 3, 2], up: 2.5, gravity: 3.5, drag: 1.6, spin: 8 },
  heart: { tile: 4, life: [0.9, 1.4], size: [0.07, 0.11], grow: 0.3, color: [1, 0.3, 0.45], alpha: 1, vel: [0.3, 0.6, 0.3], up: 0.8, gravity: -0.6, drag: 1, spin: 0.5 },
  star: { tile: 3, add: true, life: [0.6, 1.1], size: [0.04, 0.08], grow: -0.5, color: [1, 0.9, 0.3], alpha: 1, vel: [1.2, 1.2, 1.2], up: 1, gravity: 1.5, drag: 1.5, spin: 4 },
  sparkle: { tile: 11, add: true, life: [0.4, 0.8], size: [0.05, 0.12], grow: -0.8, color: [1, 1, 0.8], alpha: 1, vel: [0.4, 0.4, 0.4], up: 0.3, gravity: 0, drag: 2, spin: 2 },
  coin: { tile: 8, life: [0.8, 1.2], size: [0.06, 0.08], grow: 0, color: [1, 1, 1], alpha: 1, vel: [0.8, 1.5, 0.8], up: 2.2, gravity: 6, drag: 0.5, spin: 6 },
  bill: { tile: 15, life: [2.5, 4], size: [0.07, 0.09], grow: 0, color: [1, 1, 1], alpha: 1, vel: [0.5, 0.2, 0.5], up: 0, gravity: 0.8, drag: 2.5, spin: 3 },
  crumb: { tile: 0, life: [0.6, 1.0], size: [0.012, 0.022], grow: 0, color: [0.75, 0.5, 0.25], alpha: 1, vel: [0.6, 0.9, 0.6], up: 1, gravity: 6, drag: 0.5, spin: 0 },
  splash: { tile: 7, life: [0.4, 0.8], size: [0.02, 0.04], grow: 0, color: [0.4, 0.2, 0.1], alpha: 0.95, vel: [1, 1.5, 1], up: 1.5, gravity: 7, drag: 0.4, spin: 0 },
  glitter: { tile: 3, add: true, life: [0.8, 1.6], size: [0.02, 0.04], grow: 0, color: 'rainbow', alpha: 1, vel: [0.8, 1, 0.8], up: 0.6, gravity: 1, drag: 1.2, spin: 6 },
  note: { tile: 12, life: [1.2, 2], size: [0.06, 0.09], grow: 0, color: 'rainbow', alpha: 1, vel: [0.25, 0.4, 0.25], up: 0.7, gravity: -0.3, drag: 1, spin: 0.5 },
  zzz: { tile: 14, life: [1.4, 2], size: [0.05, 0.08], grow: 0.5, color: [0.7, 0.8, 1], alpha: 1, vel: [0.1, 0.25, 0.1], up: 0.4, gravity: -0.1, drag: 0.5, spin: 0.3 },
  feather: { tile: 13, life: [2, 3.5], size: [0.05, 0.08], grow: 0, color: [1, 1, 1], alpha: 1, vel: [0.8, 1.2, 0.8], up: 1.2, gravity: 0.6, drag: 2.5, spin: 2 },
  poof: { tile: 9, life: [0.5, 0.9], size: [0.2, 0.35], grow: 2.5, color: [1, 1, 1], alpha: 0.8, vel: [1.2, 0.8, 1.2], up: 0.3, gravity: -0.4, drag: 3, spin: 1 },
  magic: { tile: 3, add: true, life: [0.6, 1.2], size: [0.04, 0.09], grow: -0.5, color: [0.7, 0.4, 1], alpha: 1, vel: [0.8, 0.8, 0.8], up: 0.5, gravity: -0.5, drag: 1.5, spin: 3 },
  glow: { tile: 0, add: true, life: [0.3, 0.5], size: [0.2, 0.35], grow: 1, color: [1, 0.8, 0.4], alpha: 0.6, vel: [0, 0, 0], up: 0, gravity: 0, drag: 0, spin: 0 },
  water: { tile: 7, life: [0.5, 0.9], size: [0.015, 0.03], grow: 0, color: [0.6, 0.8, 1], alpha: 0.8, vel: [0.2, 0.2, 0.2], up: 0, gravity: 9, drag: 0, spin: 0 },
  snow: { tile: 0, life: [4, 6], size: [0.02, 0.04], grow: 0, color: [1, 1, 1], alpha: 0.95, vel: [0.3, 0.1, 0.3], up: 0, gravity: 0.35, drag: 1.5, spin: 0 },
  rain: { tile: 2, life: [0.6, 0.9], size: [0.03, 0.05], grow: 0, color: [0.7, 0.8, 1], alpha: 0.6, vel: [0.05, 0, 0.05], up: -5, gravity: 4, drag: 0, spin: 0 },
  ring: { tile: 6, add: true, life: [0.4, 0.6], size: [0.1, 0.12], grow: 5, color: [1, 1, 1], alpha: 0.8, vel: [0, 0, 0], up: 0, gravity: 0, drag: 0, spin: 0 },
  anger: { tile: 11, life: [0.4, 0.7], size: [0.05, 0.08], grow: 0.5, color: [1, 0.15, 0.1], alpha: 1, vel: [0.3, 0.6, 0.3], up: 0.5, gravity: 0, drag: 2, spin: 0 }
};

const RAINBOW = [[1, 0.3, 0.3], [1, 0.8, 0.2], [0.3, 0.9, 0.4], [0.3, 0.7, 1], [0.8, 0.4, 1], [1, 0.5, 0.8]];

class System {
  constructor(tex, additive, max) {
    this.max = max;
    this.parts = [];
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.aMisc = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); // size, rot, tile
    this.aPos.setUsage(THREE.DynamicDrawUsage); this.aCol.setUsage(THREE.DynamicDrawUsage); this.aMisc.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iCol', this.aCol); g.setAttribute('iMisc', this.aMisc);
    g.instanceCount = 0;
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex } },
      vertexShader: `
        attribute vec3 iPos; attribute vec4 iCol; attribute vec3 iMisc;
        varying vec2 vUv; varying vec4 vCol;
        void main(){
          vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
          float c = cos(iMisc.y), s = sin(iMisc.y);
          vec2 p = position.xy;
          mv.xy += vec2(p.x*c - p.y*s, p.x*s + p.y*c) * iMisc.x;
          gl_Position = projectionMatrix * mv;
          float col = mod(iMisc.z, 4.0), row = floor(iMisc.z / 4.0);
          vUv = vec2((col + p.x + 0.5) / 4.0, (3.0 - row + p.y + 0.5) / 4.0);
          vCol = iCol;
        }`,
      fragmentShader: `
        uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
        void main(){ vec4 t = texture2D(map, vUv); vec4 c = t * vCol; if (c.a < 0.01) discard; gl_FragColor = c; }`,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 20 : 10;
  }
  add(p) { if (this.parts.length < this.max) this.parts.push(p); }
  update(dt) {
    const P = this.parts;
    let n = 0;
    const pos = this.aPos.array, col = this.aCol.array, misc = this.aMisc.array;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.age += dt;
      if (p.age >= p.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
    }
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      const k = p.age / p.life;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.vy -= p.gravity * dt * (G.mods ? G.mods.gravity : 1);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor && p.y < 0.01) { p.y = 0.01; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      p.rot += p.spin * dt;
      const size = p.size * Math.max(0.05, 1 + p.grow * k);
      pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
      let r = p.r, g = p.g, b = p.b;
      if (p.c2) { r += (p.c2[0] - r) * k; g += (p.c2[1] - g) * k; b += (p.c2[2] - b) * k; }
      const fadeIn = Math.min(1, p.age / 0.08);
      const a = p.alpha * fadeIn * (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
      col[n * 4] = r; col[n * 4 + 1] = g; col[n * 4 + 2] = b; col[n * 4 + 3] = a;
      misc[n * 3] = size; misc[n * 3 + 1] = p.rot; misc[n * 3 + 2] = p.tile;
      n++;
    }
    this.geo.instanceCount = n;
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aMisc.needsUpdate = true;
  }
}

export class FX {
  constructor(scene) {
    const tex = buildAtlas();
    this.norm = new System(tex, false, 1500);
    this.add = new System(tex, true, 1200);
    scene.add(this.norm.mesh, this.add.mesh);
    this.shake = 0;
  }
  // spawn(type, position, {count, color, spread, speed, size, dir})
  spawn(type, pos, o = {}) {
    const T = TYPES[type];
    if (!T) return;
    const count = o.count ?? 1;
    const sys = T.add ? this.add : this.norm;
    const spread = o.spread ?? 0.02;
    const sp = o.speed ?? 1;
    for (let i = 0; i < count; i++) {
      let c = o.color || T.color;
      if (c === 'rainbow') c = pick(RAINBOW);
      const dir = o.dir;
      sys.add({
        x: pos.x + rand(-spread, spread), y: pos.y + rand(-spread, spread) * (o.flatY ? 0.1 : 1), z: pos.z + rand(-spread, spread),
        vx: (rand(-T.vel[0], T.vel[0]) + (dir ? dir.x : 0)) * sp,
        vy: (rand(-T.vel[1], T.vel[1]) * 0.5 + T.up + (dir ? dir.y : 0)) * sp,
        vz: (rand(-T.vel[2], T.vel[2]) + (dir ? dir.z : 0)) * sp,
        age: 0, life: rand(T.life[0], T.life[1]) * (o.lifeMul ?? 1),
        size: rand(T.size[0], T.size[1]) * (o.size ?? 1), grow: T.grow,
        r: c[0], g: c[1], b: c[2], c2: o.color2 || T.color2 || null,
        alpha: (o.alpha ?? T.alpha), rot: rand(0, 6.28), spin: rand(-T.spin, T.spin),
        gravity: o.gravity ?? T.gravity, drag: T.drag, tile: T.tile, floor: o.floor ?? (T.gravity > 2)
      });
    }
  }
  burst(type, pos, count, o = {}) { this.spawn(type, pos, { ...o, count }); }
  addShake(v) { this.shake = Math.min(1.2, this.shake + v); }
  update(dt) {
    this.norm.update(dt);
    this.add.update(dt);
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }
  clear() { this.norm.parts.length = 0; this.add.parts.length = 0; }
}
