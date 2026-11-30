// Geometry helpers: lathes, wobbly discs, noodle limbs, static mesh baking.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise2, seeded } from '../core/util.js';

export const geoCache = new Map();
export function cachedGeo(key, fn) {
  if (!geoCache.has(key)) geoCache.set(key, fn());
  return geoCache.get(key);
}

export function rbox(w, h, d, r = 0.02, seg = 3) {
  return cachedGeo(`rbox${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}_${r}_${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)));
}
export function box(w, h, d) { return cachedGeo(`box${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d)); }
export function cyl(rt, rb, h, seg = 24, open = false) { return cachedGeo(`cyl${rt}_${rb}_${h}_${seg}_${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)); }
export function sphere(r, ws = 20, hs = 14) { return cachedGeo(`sph${r}_${ws}_${hs}`, () => new THREE.SphereGeometry(r, ws, hs)); }
export function torus(r, t, rs = 10, ts = 28, arc = Math.PI * 2) { return cachedGeo(`tor${r}_${t}_${rs}_${ts}_${arc.toFixed(3)}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc)); }
export function cone(r, h, seg = 20) { return cachedGeo(`cone${r}_${h}_${seg}`, () => new THREE.ConeGeometry(r, h, seg)); }
export function capsule(r, len, cs = 6, rs = 12) { return cachedGeo(`cap${r}_${len}_${cs}_${rs}`, () => new THREE.CapsuleGeometry(r, len, cs, rs)); }

// Lathe from [r, y] pairs with optional smoothing (Catmull-Rom resample).
export function lathe(points, segs = 32, smoothN = 0, key = null) {
  const build = () => {
    let pts = points.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y));
    if (smoothN > 0) {
      const curve = new THREE.SplineCurve(pts);
      pts = curve.getPoints(smoothN).map((p) => new THREE.Vector2(Math.max(0.0001, p.x), p.y));
    }
    const g = new THREE.LatheGeometry(pts, segs);
    g.computeVertexNormals();
    return g;
  };
  return key ? cachedGeo('lathe_' + key, build) : build();
}

// Irregular disc with thickness (patty, egg white, puddles). radiusFn(theta) -> r
export function blobDisc({ radius = 0.1, thickness = 0.02, seg = 48, rings = 6, roundness = 0.6, wobble = 0.08, wobbleFreq = 3, bump = 0, seed = 1, topOnly = false }) {
  const r0 = seeded(seed)() * 100;
  const rad = (a) => radius * (1 + wobble * noise2(Math.cos(a) * wobbleFreq + r0, Math.sin(a) * wobbleFreq + r0) + wobble * 0.4 * noise2(Math.cos(a) * wobbleFreq * 3 + r0, Math.sin(a) * wobbleFreq * 3));
  // profile around the edge: from top center out to edge, around rounded side, to bottom center
  const prof = [];
  const edgeN = 8;
  for (let i = 0; i <= rings; i++) prof.push({ t: i / rings * (1 - roundness * 0.3), y: thickness / 2, side: 0 });
  for (let i = 1; i < edgeN; i++) {
    const a = (i / edgeN) * Math.PI;
    prof.push({ t: 1 - roundness * 0.3 + Math.sin(a) * roundness * 0.3, y: Math.cos(a) * thickness / 2, side: 1 });
  }
  if (!topOnly) for (let i = rings; i >= 0; i--) prof.push({ t: i / rings * (1 - roundness * 0.3), y: -thickness / 2, side: 2 });
  const pos = [], uv = [], idx = [];
  const cols = seg + 1;
  for (let p = 0; p < prof.length; p++) {
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const R = rad(a) * prof[p].t;
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      let y = prof[p].y;
      if (bump && prof[p].side !== 1) y += Math.sign(y) * bump * (noise2(x * 60 + r0, z * 60) * 0.5 + 0.5) * (1 - prof[p].t * 0.5);
      pos.push(x, y, z);
      uv.push(0.5 + x / (radius * 2.4), 0.5 + z / (radius * 2.4));
    }
  }
  for (let p = 0; p < prof.length - 1; p++) for (let s = 0; s < seg; s++) {
    const a = p * cols + s, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Ruffled leaf/ham disc: flat with wavy edge
export function ruffleDisc({ radius = 0.12, seg = 40, rings = 8, amp = 0.015, freq = 9, seed = 1, cup = 0.01, squashX = 1 }) {
  const rnd = seeded(seed);
  const ph = rnd() * 10;
  const pos = [], uv = [], idx = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const R = radius * t * (1 + 0.12 * noise2(Math.cos(a) * 2 + ph, Math.sin(a) * 2));
      const x = Math.cos(a) * R * squashX, z = Math.sin(a) * R;
      const y = Math.sin(a * freq + ph) * amp * t * t + cup * t * t + noise2(x * 30, z * 30) * amp * 0.3 * t;
      pos.push(x, y, z);
      uv.push(0.5 + Math.cos(a) * t * 0.5, 0.5 + Math.sin(a) * t * 0.5);
    }
  }
  const cols = seg + 1;
  for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) {
    const a = r * cols + s, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Wavy strip (bacon)
export function wavyStrip({ length = 0.22, width = 0.05, thickness = 0.006, segL = 30, amp = 0.008, freq = 3, seed = 1 }) {
  const g = new THREE.BoxGeometry(length, thickness, width, segL, 1, 3);
  const p = g.attributes.position;
  const ph = seeded(seed)() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, p.getY(i) + Math.sin((x / length) * Math.PI * 2 * freq + ph) * amp + Math.sin(z * 60 + x * 20) * amp * 0.25);
    p.setZ(i, z * (1 + 0.15 * Math.sin(x * 40 + ph)));
  }
  g.computeVertexNormals();
  return g;
}

// Tube along points
export function tubeAlong(points, radius = 0.01, tubSeg = 32, radSeg = 8, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), closed);
  return new THREE.TubeGeometry(curve, tubSeg, radius, radSeg, closed);
}

// Sauce squiggle (zig-zag across a disc of radius r)
export function squiggle(r = 0.08, n = 5, thick = 0.006, seed = 1) {
  const rnd = seeded(seed);
  const pts = [];
  for (let i = 0; i <= n * 6; i++) {
    const t = i / (n * 6);
    const x = (t - 0.5) * r * 1.6;
    const z = Math.sin(t * Math.PI * n) * r * 0.55 * Math.sqrt(Math.max(0, 1 - (x / r) * (x / r)));
    pts.push(new THREE.Vector3(x, Math.sin(t * 40) * 0.001 + rnd() * 0.0015, z));
  }
  return tubeAlong(pts, thick, 120, 6);
}

// ---------- Dynamic noodle limb ----------
// A tube whose centerline is a quadratic bezier, rebuilt every frame cheaply.
export class Noodle {
  constructor(material, radius = 0.035, rings = 10, radial = 8, taper = 0.8) {
    this.rings = rings; this.radial = radial; this.radius = radius; this.taper = taper;
    const vCount = (rings + 1) * (radial + 1);
    this.pos = new Float32Array(vCount * 3);
    this.nrm = new Float32Array(vCount * 3);
    const idx = [];
    for (let r = 0; r < rings; r++) for (let s = 0; s < radial; s++) {
      const a = r * (radial + 1) + s, b = a + 1, c = a + radial + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3));
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this._p = new THREE.Vector3(); this._t = new THREE.Vector3(); this._n = new THREE.Vector3(); this._b = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this.endPoint = new THREE.Vector3(); this.endTangent = new THREE.Vector3();
  }
  // a, c, b in the mesh parent's local space
  update(a, c, b) {
    const { rings, radial, radius, pos, nrm } = this;
    const P = this._p, T = this._t, N = this._n, B = this._b;
    for (let r = 0; r <= rings; r++) {
      const t = r / rings, it = 1 - t;
      P.set(it * it * a.x + 2 * it * t * c.x + t * t * b.x, it * it * a.y + 2 * it * t * c.y + t * t * b.y, it * it * a.z + 2 * it * t * c.z + t * t * b.z);
      T.set(2 * it * (c.x - a.x) + 2 * t * (b.x - c.x), 2 * it * (c.y - a.y) + 2 * t * (b.y - c.y), 2 * it * (c.z - a.z) + 2 * t * (b.z - c.z)).normalize();
      const ref = Math.abs(T.y) > 0.9 ? N.set(1, 0, 0) : N.set(0, 1, 0);
      B.crossVectors(T, ref).normalize();
      N.crossVectors(B, T).normalize();
      const rr = radius * (1 - (1 - this.taper) * t) * (1 + 0.15 * Math.sin(t * Math.PI));
      for (let s = 0; s <= radial; s++) {
        const ang = (s / radial) * Math.PI * 2;
        const cx = Math.cos(ang), sx = Math.sin(ang);
        const nx = N.x * cx + B.x * sx, ny = N.y * cx + B.y * sx, nz = N.z * cx + B.z * sx;
        const i = (r * (radial + 1) + s) * 3;
        pos[i] = P.x + nx * rr; pos[i + 1] = P.y + ny * rr; pos[i + 2] = P.z + nz * rr;
        nrm[i] = nx; nrm[i + 1] = ny; nrm[i + 2] = nz;
      }
      if (r === rings) { this.endPoint.copy(P); this.endTangent.copy(T); }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
  }
}

// ---------- Static baking (merge by material to cut draw calls) ----------
function normalizeGeo(g, needColor) {
  let geo = g.index ? g.clone() : g.clone();
  if (!geo.index) {
    const n = geo.attributes.position.count;
    const ix = new (n > 65535 ? Uint32Array : Uint16Array)(n);
    for (let i = 0; i < n; i++) ix[i] = i;
    geo.setIndex(new THREE.BufferAttribute(ix, 1));
  }
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  if (needColor && !geo.attributes.color) {
    const c = new Float32Array(geo.attributes.position.count * 3).fill(1);
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  }
  if (!needColor && geo.attributes.color) geo.deleteAttribute('color');
  geo.morphAttributes = {};
  geo.clearGroups();
  return geo;
}

export function bakeStatic(root, parent, relativeTo = null) {
  root.updateMatrixWorld(true);
  const inv = relativeTo ? new THREE.Matrix4().copy(relativeTo.matrixWorld).invert() : null;
  const rel = new THREE.Matrix4();
  const groups = new Map();
  const remove = [];
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noBake || o.isInstancedMesh || o.isSkinnedMesh) return;
    let p = o.parent, skip = false;
    while (p && p !== root) { if (p.userData && p.userData.noBake) { skip = true; break; } p = p.parent; }
    if (skip) return;
    if (Array.isArray(o.material)) return;
    if (!o.visible || !o.material.visible) { remove.push(o); return; }
    const key = o.material.uuid + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0);
    if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [] });
    const geo = normalizeGeo(o.geometry, !!o.material.vertexColors);
    if (inv) rel.multiplyMatrices(inv, o.matrixWorld); else rel.copy(o.matrixWorld);
    geo.applyMatrix4(rel);
    groups.get(key).geos.push(geo);
    remove.push(o);
  });
  for (const o of remove) o.parent && o.parent.remove(o);
  const out = [];
  for (const g of groups.values()) {
    // chunk to keep index ranges sane
    const merged = mergeGeometries(g.geos, false);
    if (!merged) { console.warn('merge failed for', g.mat.name); continue; }
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, g.mat);
    m.castShadow = g.cast; m.receiveShadow = g.recv;
    m.matrixAutoUpdate = false;
    m.userData.baked = true;
    parent.add(m);
    out.push(m);
    g.geos.forEach((x) => x.dispose());
  }
  return out;
}

// Helper to build a mesh quickly
export function mesh(geo, mat, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  if (opts.s !== undefined) { if (typeof opts.s === 'number') m.scale.setScalar(opts.s); else m.scale.set(...opts.s); }
  m.castShadow = opts.cast !== undefined ? opts.cast : true;
  m.receiveShadow = opts.recv !== undefined ? opts.recv : true;
  if (opts.parent) opts.parent.add(m);
  return m;
}

// Merge a group's static meshes in its own local space (animated children flagged userData.noBake survive).
export function bakeLocal(group) {
  return bakeStatic(group, group, group);
}
export function noBake(o) { o.userData.noBake = true; return o; }
