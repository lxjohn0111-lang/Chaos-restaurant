// Procedural critters with googly eyes and silly gaits.
import * as THREE from 'three';
import { sphere, cone, cyl, torus, rbox, tubeAlong, mesh, cachedGeo, capsule, lathe } from '../gfx/geom.js';
import { mat } from '../gfx/materials.js';
import { TAU, rand } from '../core/util.js';

const eyeW = () => mat('#ffffff', { physical: true, rough: 0.2, clearcoat: 1 });
const pupilM = new THREE.MeshBasicMaterial({ color: '#0b0b0d' });

function googly(parent, x, y, z, r, yaw = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  mesh(sphere(r, 14, 10), eyeW(), 0, 0, 0, { parent: g, s: [1, 1, 0.55], cast: false });
  const p = mesh(cachedGeo('cpupil', () => new THREE.CircleGeometry(1, 14)), pupilM, 0, -r * 0.3, r * 0.56, { parent: g, s: r * 0.5, cast: false });
  mesh(sphere(r * 1.02, 12, 8), mat('#ffffff', { physical: true, rough: 0, transparent: true, opacity: 0.2, clearcoat: 1 }), 0, 0, r * 0.1, { parent: g, s: [1, 1, 0.6], cast: false });
  parent.add(g);
  return { g, p, r };
}

function quad(o) {
  const root = new THREE.Group();
  const bodyM = mat(o.color, { physical: true, rough: o.rough ?? 0.7, sheen: o.fuzzy ? 1 : 0.2, sheenColor: '#ffffff' });
  const body = new THREE.Group(); root.add(body);
  body.position.y = o.legH + o.bodyR * 0.8;
  mesh(sphere(o.bodyR, 18, 14), bodyM, 0, 0, 0, { parent: body, s: [o.bodyW ?? 0.9, 0.8, o.bodyL ?? 1.4] });
  if (o.belly) mesh(sphere(o.bodyR * 0.85, 14, 10), mat(o.belly, { rough: 0.8 }), 0, -o.bodyR * 0.2, 0.02, { parent: body, s: [0.8, 0.7, 1.25] });
  const head = new THREE.Group(); body.add(head);
  head.position.set(0, o.bodyR * 0.45, o.bodyR * (o.bodyL ?? 1.4) * 0.85);
  mesh(sphere(o.headR, 16, 12), bodyM, 0, 0, 0, { parent: head, s: [1, 0.92, 1] });
  if (o.snout) {
    mesh(sphere(o.headR * 0.6, 12, 10), o.snoutM ? mat(o.snoutM, { rough: 0.7 }) : bodyM, 0, -o.headR * 0.2, o.headR * 0.8, { parent: head, s: [0.8, 0.7, o.snout] });
    mesh(sphere(o.headR * 0.18, 10, 8), mat(o.noseC || '#ff7a9c', { physical: true, rough: 0.2, clearcoat: 1 }), 0, -o.headR * 0.12, o.headR * (0.8 + o.snout * 0.55), { parent: head });
  }
  if (o.mask) mesh(sphere(o.headR * 1.01, 16, 10), mat(o.mask, { rough: 0.7 }), 0, o.headR * 0.12, o.headR * 0.12, { parent: head, s: [1.02, 0.35, 0.98] });
  const eyes = [googly(head, -o.headR * 0.42, o.headR * 0.35, o.headR * 0.72, o.headR * (o.eyeS ?? 0.38), -0.35), googly(head, o.headR * 0.42, o.headR * 0.35, o.headR * 0.72, o.headR * (o.eyeS ?? 0.38) * (o.mismatch ?? 1), 0.35)];
  if (o.ears === 'round') for (const s of [-1, 1]) { mesh(sphere(o.headR * 0.45, 12, 10), bodyM, s * o.headR * 0.65, o.headR * 0.75, -o.headR * 0.1, { parent: head, s: [1, 1, 0.3] }); mesh(sphere(o.headR * 0.3, 10, 8), mat('#ff9ab0', { rough: 0.7 }), s * o.headR * 0.65, o.headR * 0.75, -o.headR * 0.03, { parent: head, s: [1, 1, 0.2] }); }
  if (o.ears === 'pointy') for (const s of [-1, 1]) { mesh(cone(o.headR * 0.38, o.headR * 0.8, 4), bodyM, s * o.headR * 0.55, o.headR * 0.85, -o.headR * 0.05, { parent: head, rz: -s * 0.3 }); mesh(cone(o.headR * 0.22, o.headR * 0.5, 4), mat('#ffb0c0'), s * o.headR * 0.55, o.headR * 0.82, o.headR * 0.08, { parent: head, rz: -s * 0.3 }); }
  if (o.ears === 'floppy') for (const s of [-1, 1]) mesh(sphere(o.headR * 0.4, 10, 8), bodyM, s * o.headR * 0.9, o.headR * 0.1, -o.headR * 0.1, { parent: head, s: [0.35, 1.3, 0.8], rz: s * 0.5 });
  if (o.horns) for (const s of [-1, 1]) mesh(tubeAlong([[0, 0, 0], [s * 0.03, 0.08, -0.04], [s * 0.06, 0.1, -0.12], [s * 0.05, 0.05, -0.16]], 0.018, 12, 6), mat('#e9dcc2', { rough: 0.5 }), s * o.headR * 0.35, o.headR * 0.7, 0, { parent: head });
  if (o.beard) mesh(cone(o.headR * 0.22, o.headR * 0.6, 8), mat('#f1f3f5', { rough: 0.9 }), 0, -o.headR * 0.85, o.headR * 0.6, { parent: head, rx: Math.PI });
  if (o.whiskers) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) mesh(cyl(0.0015, 0.0015, o.headR * 1.4, 3), mat('#222'), s * o.headR * 0.55, -o.headR * 0.15 + k * 0.012, o.headR * 1.05, { parent: head, rz: Math.PI / 2 + s * (k - 1) * 0.15, cast: false });
  if (o.teeth) mesh(rbox(o.headR * 0.3, o.headR * 0.25, 0.01, 0.004), mat('#fff'), 0, -o.headR * 0.45, o.headR * (0.8 + (o.snout || 0) * 0.5), { parent: head });
  // legs
  const legs = [];
  const lx = o.bodyR * 0.55 * (o.bodyW ?? 0.9), lz = o.bodyR * (o.bodyL ?? 1.4) * 0.55;
  for (const [x, z] of [[-lx, lz], [lx, lz], [-lx, -lz], [lx, -lz]]) {
    const leg = new THREE.Group(); leg.position.set(x, o.legH + o.bodyR * 0.3, z); root.add(leg);
    mesh(cyl(o.legR, o.legR * 0.8, o.legH + o.bodyR * 0.3, 8), bodyM, 0, -(o.legH + o.bodyR * 0.3) / 2, 0, { parent: leg });
    mesh(sphere(o.legR * 1.3, 8, 6), o.hoof ? mat('#3a2a1a') : bodyM, 0, -(o.legH + o.bodyR * 0.3), o.legR * 0.4, { parent: leg, s: [1, 0.6, 1.4] });
    legs.push(leg);
  }
  // tail
  let tail = null;
  if (o.tail) {
    tail = new THREE.Group(); tail.position.set(0, o.bodyR * 0.2, -o.bodyR * (o.bodyL ?? 1.4) * 0.9); body.add(tail);
    if (o.tail === 'thin') mesh(tubeAlong([[0, 0, 0], [0, 0.02, -0.08], [0.02, 0.06, -0.16], [0.05, 0.1, -0.2]], o.legR * 0.5, 16, 5), mat('#ff9ab0', { rough: 0.6 }), 0, 0, 0, { parent: tail });
    if (o.tail === 'bushy') for (let i = 0; i < 6; i++) mesh(sphere(o.bodyR * 0.32, 10, 8), mat(i % 2 ? o.color : (o.tailC || '#222'), { physical: true, rough: 0.8, sheen: 1 }), 0, i * 0.03, -i * 0.05, { parent: tail });
    if (o.tail === 'up') mesh(tubeAlong([[0, 0, 0], [0, 0.08, -0.06], [0, 0.18, -0.06], [0.03, 0.24, -0.02]], o.legR * 0.8, 16, 6), bodyM, 0, 0, 0, { parent: tail });
    if (o.tail === 'stub') mesh(sphere(o.bodyR * 0.25, 8, 6), bodyM, 0, 0.02, 0, { parent: tail });
    if (o.tail === 'curly') mesh(tubeAlong([[0, 0, 0], [0, 0.03, -0.04], [0.03, 0.05, -0.03], [0.02, 0.02, -0.02], [0, 0.03, -0.05]], o.legR * 0.6, 16, 5), mat('#ff9ab0'), 0, 0, 0, { parent: tail });
  }
  return { root, body, head, legs, tail, eyes, gait: 'quad' };
}

function bird(o) {
  const root = new THREE.Group();
  const bodyM = mat(o.color, { physical: true, rough: 0.75, sheen: 0.8, sheenColor: '#ffffff' });
  const body = new THREE.Group(); root.add(body);
  body.position.y = o.legH + o.bodyR * 0.75;
  mesh(sphere(o.bodyR, 18, 14), bodyM, 0, 0, 0, { parent: body, s: [0.9, 0.85, 1.25] });
  if (o.belly) mesh(sphere(o.bodyR * 0.9, 14, 10), mat(o.belly, { rough: 0.8 }), 0, -o.bodyR * 0.1, o.bodyR * 0.2, { parent: body, s: [0.8, 0.85, 1.1] });
  const head = new THREE.Group(); body.add(head);
  head.position.set(0, o.bodyR * 0.85, o.bodyR * 0.75);
  mesh(sphere(o.headR, 16, 12), o.headC ? mat(o.headC, { physical: true, rough: 0.6, sheen: 0.6 }) : bodyM, 0, 0, 0, { parent: head });
  mesh(cone(o.headR * 0.35, o.headR * (o.beakL ?? 0.9), 8), mat(o.beak || '#ffa94d', { rough: 0.4 }), 0, -o.headR * 0.05, o.headR * 1.25, { parent: head, rx: Math.PI / 2, s: [o.flatBeak ? 1.6 : 1, 1, o.flatBeak ? 0.5 : 1] });
  if (o.comb) for (let i = 0; i < 3; i++) mesh(sphere(o.headR * 0.28, 8, 6), mat('#e03131', { physical: true, rough: 0.3 }), 0, o.headR * (0.9 + (i === 1 ? 0.15 : 0)), (i - 1) * o.headR * 0.32, { parent: head, s: [0.5, 1, 1] });
  if (o.comb) mesh(sphere(o.headR * 0.22, 8, 6), mat('#e03131'), 0, -o.headR * 0.55, o.headR * 0.9, { parent: head, s: [0.6, 1.3, 0.6] });
  const eyes = [googly(head, -o.headR * 0.55, o.headR * 0.25, o.headR * 0.6, o.headR * 0.38, -0.7), googly(head, o.headR * 0.55, o.headR * 0.25, o.headR * 0.6, o.headR * 0.38, 0.7)];
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(s * o.bodyR * 0.8, o.bodyR * 0.2, 0); body.add(w);
    mesh(sphere(o.bodyR * 0.75, 12, 8), o.wingC ? mat(o.wingC, { rough: 0.7 }) : bodyM, s * o.bodyR * 0.15, -o.bodyR * 0.15, -o.bodyR * 0.1, { parent: w, s: [0.25, 0.7, 1.2] });
    wings.push(w);
  }
  mesh(cone(o.bodyR * 0.5, o.bodyR * 0.8, 6), o.tailC ? mat(o.tailC) : bodyM, 0, o.bodyR * 0.15, -o.bodyR * 1.3, { parent: body, rx: -Math.PI / 2 - 0.4, s: [1.4, 1, 0.4] });
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * o.bodyR * 0.35, o.legH, 0); root.add(leg);
    mesh(cyl(o.legR, o.legR, o.legH, 6), mat(o.legC || '#ffa94d'), 0, -o.legH / 2, 0, { parent: leg });
    for (let k = -1; k <= 1; k++) mesh(cyl(o.legR * 0.8, o.legR * 0.6, o.legH * 0.5, 4), mat(o.legC || '#ffa94d'), Math.sin(k * 0.5) * o.legH * 0.2, -o.legH, Math.cos(k * 0.5) * o.legH * 0.2, { parent: leg, rx: Math.PI / 2 - 0.1, rz: -k * 0.5 });
    legs.push(leg);
  }
  return { root, body, head, legs, wings, eyes, gait: 'bird' };
}

function crab(o) {
  const root = new THREE.Group();
  const m = mat(o.color, { physical: true, rough: 0.35, clearcoat: 0.8 });
  const body = new THREE.Group(); root.add(body); body.position.y = 0.09;
  mesh(sphere(o.r, 18, 12), m, 0, 0, 0, { parent: body, s: [1.4, 0.55, o.long ? 2.2 : 1] });
  const eyes = [];
  for (const s of [-1, 1]) {
    mesh(cyl(0.006, 0.006, 0.06, 5), m, s * o.r * 0.35, o.r * 0.5, o.r * (o.long ? 1.6 : 0.6), { parent: body });
    eyes.push(googly(body, s * o.r * 0.35, o.r * 0.5 + 0.04, o.r * (o.long ? 1.6 : 0.6) + 0.01, 0.022, 0));
  }
  const legs = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const leg = new THREE.Group(); leg.position.set(s * o.r * 1.2, 0, (i - 1) * o.r * 0.45 * (o.long ? 1.6 : 1)); body.add(leg);
    mesh(tubeAlong([[0, 0, 0], [s * 0.06, 0.03, 0], [s * 0.1, -0.08, 0]], 0.008, 8, 4), m, 0, 0, 0, { parent: leg });
    legs.push(leg);
  }
  const claws = [];
  for (const s of [-1, 1]) {
    const c = new THREE.Group(); c.position.set(s * o.r * 1.1, 0.02, o.r * (o.long ? 2.0 : 1.0)); body.add(c);
    mesh(sphere(o.r * 0.42, 12, 10), m, 0, 0, 0.03, { parent: c, s: [0.8, 0.7, 1.4] });
    const up = mesh(cone(o.r * 0.18, o.r * 0.6, 6), m, 0, 0.012, o.r * 0.55, { parent: c, rx: Math.PI / 2 });
    mesh(cone(o.r * 0.15, o.r * 0.5, 6), m, 0, -0.012, o.r * 0.5, { parent: c, rx: Math.PI / 2 });
    claws.push({ c, up });
  }
  if (o.long) mesh(sphere(o.r * 0.6, 12, 8), m, 0, 0, -o.r * 1.9, { parent: body, s: [1.3, 0.4, 1.2] });
  return { root, body, legs, eyes, claws, gait: 'crab' };
}

function frog() {
  const root = new THREE.Group();
  const m = mat('#5fd068', { physical: true, rough: 0.25, clearcoat: 1 });
  const body = new THREE.Group(); root.add(body); body.position.y = 0.06;
  mesh(sphere(0.09, 18, 14), m, 0, 0, 0, { parent: body, s: [1.2, 0.75, 1.1] });
  mesh(sphere(0.075, 14, 10), mat('#d8f5a2', { rough: 0.6 }), 0, -0.02, 0.03, { parent: body, s: [1.1, 0.6, 1] });
  const eyes = [googly(body, -0.05, 0.07, 0.04, 0.035, -0.3), googly(body, 0.05, 0.07, 0.04, 0.035, 0.3)];
  mesh(torus(0.06, 0.005, 6, 20, Math.PI), mat('#2b1d16'), 0, 0.0, 0.085, { parent: body, rz: Math.PI, rx: 0.3 });
  const legs = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group(); l.position.set(s * 0.08, -0.02, -0.04); body.add(l);
    mesh(sphere(0.045, 10, 8), m, 0, 0, 0, { parent: l, s: [0.6, 0.5, 1.3] });
    mesh(sphere(0.03, 8, 6), m, s * 0.02, -0.03, 0.05, { parent: l, s: [1.2, 0.3, 1] });
    legs.push(l);
  }
  return { root, body, legs, eyes, gait: 'hop' };
}

function snail() {
  const root = new THREE.Group();
  const bodyM = mat('#c8b89a', { physical: true, rough: 0.2, clearcoat: 1 });
  const body = new THREE.Group(); root.add(body);
  mesh(capsule(0.035, 0.16, 6, 10), bodyM, 0, 0.03, 0.02, { parent: body, rx: Math.PI / 2, s: [1.2, 1, 0.7] });
  const pts = [];
  for (let i = 0; i < 40; i++) { const a = i * 0.32, r = 0.07 * Math.exp(-i * 0.04); pts.push(new THREE.Vector3(0, 0.08 + Math.sin(a) * r, Math.cos(a) * r)); }
  mesh(cachedGeo('shell', () => tubeAlong(pts, 0.03, 80, 10)), mat('#b5651d', { physical: true, rough: 0.3, clearcoat: 1 }), 0, 0.03, -0.02, { parent: body });
  const eyes = [];
  for (const s of [-1, 1]) { mesh(cyl(0.006, 0.008, 0.08, 5), bodyM, s * 0.02, 0.08, 0.1, { parent: body, rz: -s * 0.25 }); eyes.push(googly(body, s * 0.032, 0.125, 0.1, 0.018, 0)); }
  return { root, body, legs: [], eyes, gait: 'slide' };
}

function roach() {
  const root = new THREE.Group();
  const m = mat('#5a2d0c', { physical: true, rough: 0.2, clearcoat: 1 });
  const body = new THREE.Group(); root.add(body); body.position.y = 0.06;
  mesh(sphere(0.08, 16, 10), m, 0, 0, -0.02, { parent: body, s: [0.9, 0.4, 1.6] });
  mesh(sphere(0.05, 12, 8), m, 0, 0, 0.12, { parent: body, s: [1, 0.6, 0.8] });
  const eyes = [googly(body, -0.025, 0.03, 0.15, 0.02, -0.3), googly(body, 0.025, 0.03, 0.15, 0.02, 0.3)];
  for (const s of [-1, 1]) mesh(tubeAlong([[0, 0, 0], [s * 0.04, 0.06, 0.08], [s * 0.1, 0.08, 0.2]], 0.003, 10, 3), m, s * 0.015, 0.02, 0.15, { parent: body });
  const legs = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const l = new THREE.Group(); l.position.set(s * 0.05, -0.01, (i - 1) * 0.06); body.add(l);
    mesh(tubeAlong([[0, 0, 0], [s * 0.06, 0.03, 0], [s * 0.1, -0.05, (i - 1) * 0.03]], 0.005, 8, 3), m, 0, 0, 0, { parent: l });
    legs.push(l);
  }
  return { root, body, legs, eyes, gait: 'skitter' };
}

function penguin() {
  const root = new THREE.Group();
  const black = mat('#1d1f24', { physical: true, rough: 0.4, sheen: 0.5 });
  const body = new THREE.Group(); root.add(body); body.position.y = 0.03;
  mesh(lathe([[0.0001, 0], [0.12, 0.02], [0.14, 0.12], [0.1, 0.28], [0.0001, 0.34]], 24, 8), black, 0, 0, 0, { parent: body });
  mesh(sphere(0.11, 16, 12), mat('#ffffff', { rough: 0.6 }), 0, 0.13, 0.05, { parent: body, s: [0.95, 1.2, 0.75] });
  mesh(cone(0.025, 0.07, 8), mat('#ffa94d'), 0, 0.27, 0.12, { parent: body, rx: Math.PI / 2 });
  const eyes = [googly(body, -0.045, 0.3, 0.08, 0.03, -0.3), googly(body, 0.045, 0.3, 0.08, 0.03, 0.3)];
  const wings = [];
  for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.12, 0.2, 0); body.add(w); mesh(sphere(0.06, 10, 8), black, s * 0.02, -0.07, 0, { parent: w, s: [0.25, 1.4, 0.6] }); wings.push(w); }
  const legs = [];
  for (const s of [-1, 1]) { const l = new THREE.Group(); l.position.set(s * 0.05, 0.02, 0.04); root.add(l); mesh(sphere(0.04, 8, 6), mat('#ffa94d'), 0, -0.01, 0.02, { parent: l, s: [1, 0.3, 1.4] }); legs.push(l); }
  return { root, body, legs, wings, eyes, gait: 'waddle' };
}

function dino(o = {}) {
  const root = new THREE.Group();
  const m = mat(o.color || '#2f9e44', { physical: true, rough: 0.45, clearcoat: 0.4 });
  const body = new THREE.Group(); root.add(body); body.position.y = 0.3;
  mesh(sphere(0.16, 16, 12), m, 0, 0, 0, { parent: body, s: [0.85, 0.9, 1.3] });
  mesh(sphere(0.13, 14, 10), mat('#d8f5a2', { rough: 0.6 }), 0, -0.04, 0.06, { parent: body, s: [0.75, 0.85, 1.1] });
  const head = new THREE.Group(); head.position.set(0, 0.2, 0.18); body.add(head);
  mesh(sphere(0.12, 16, 12), m, 0, 0, 0.04, { parent: head, s: [0.9, 0.85, 1.35] });
  mesh(rbox(0.16, 0.025, 0.08, 0.01), mat('#fff'), 0, -0.05, 0.14, { parent: head });
  const eyes = [googly(head, -0.07, 0.06, 0.05, 0.04, -0.5), googly(head, 0.07, 0.06, 0.05, 0.05, 0.5)];
  for (const s of [-1, 1]) mesh(capsule(0.018, 0.05, 4, 6), m, s * 0.12, 0.0, 0.14, { parent: body, rx: 1.2 });
  mesh(tubeAlong([[0, 0, -0.15], [0, -0.05, -0.3], [0, -0.15, -0.45], [0, -0.22, -0.55]], 0.06, 16, 8), m, 0, 0, 0, { parent: body });
  for (let i = 0; i < 6; i++) mesh(cone(0.03, 0.07, 4), mat('#ffd43b'), 0, 0.16 - i * 0.04, 0.1 - i * 0.09, { parent: body, rx: -0.4 });
  const legs = [];
  for (const s of [-1, 1]) { const l = new THREE.Group(); l.position.set(s * 0.1, 0.25, -0.02); root.add(l); mesh(capsule(0.05, 0.12, 4, 8), m, 0, -0.12, 0, { parent: l }); mesh(sphere(0.05, 8, 6), m, 0, -0.24, 0.04, { parent: l, s: [1, 0.5, 1.5] }); legs.push(l); }
  if (o.wings) {
    const wm = mat('#ff6b6b', { rough: 0.6, side: THREE.DoubleSide });
    for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.12, 0.1, 0); body.add(w); const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.35, 0.15); sh.lineTo(0.3, -0.02); sh.lineTo(0.2, 0.02); sh.lineTo(0.12, -0.06); sh.closePath(); mesh(new THREE.ShapeGeometry(sh), wm, 0, 0, 0, { parent: w, s: [s, 1, 1], rx: -Math.PI / 2 }); (o.wingsOut = o.wingsOut || []).push(w); }
    return { root, body, head, legs, eyes, wings: o.wingsOut, gait: 'fly' };
  }
  return { root, body, head, legs, eyes, gait: 'biped' };
}

export const CRITTERS = {
  rat: { name: 'Rat', speed: 2.2, scale: 1, build: () => quad({ color: '#8d8d93', bodyR: 0.08, legH: 0.03, legR: 0.012, headR: 0.06, snout: 1.4, noseC: '#ff8fab', ears: 'round', tail: 'thin', whiskers: true, teeth: true, fuzzy: true }) },
  raccoon: { name: 'Raccoon', speed: 2.4, scale: 1, steals: true, build: () => quad({ color: '#7d7f86', bodyR: 0.14, legH: 0.07, legR: 0.025, headR: 0.1, snout: 1.0, noseC: '#111', ears: 'pointy', mask: '#222', tail: 'bushy', tailC: '#2a2a2a', belly: '#bfc2c8', fuzzy: true, whiskers: true }) },
  cat: { name: 'Cat', speed: 1.8, scale: 1, knocks: true, build: () => quad({ color: '#ff9f43', bodyR: 0.12, legH: 0.08, legR: 0.022, headR: 0.09, snout: 0.6, noseC: '#ff6b81', ears: 'pointy', tail: 'up', belly: '#fff3e0', whiskers: true, fuzzy: true }) },
  goat: { name: 'Goat', speed: 1.8, scale: 1, eats: true, build: () => quad({ color: '#f1f3f5', bodyR: 0.2, legH: 0.22, legR: 0.03, headR: 0.12, snout: 1.1, noseC: '#555', ears: 'floppy', horns: true, beard: true, tail: 'stub', hoof: true, bodyL: 1.5, mismatch: 0.7 }) },
  squirrel: { name: 'Squirrel', speed: 2.8, scale: 1, steals: true, build: () => quad({ color: '#b5651d', bodyR: 0.07, legH: 0.03, legR: 0.012, headR: 0.06, snout: 0.7, noseC: '#222', ears: 'pointy', tail: 'bushy', tailC: '#d08a4a', belly: '#f5deb3', fuzzy: true }) },
  pig: { name: 'Piglet', speed: 2.0, scale: 1, build: () => quad({ color: '#ffb3c7', bodyR: 0.14, legH: 0.06, legR: 0.025, headR: 0.1, snout: 0.5, noseC: '#ff8fab', ears: 'pointy', tail: 'curly', hoof: true }) },
  pigeon: { name: 'Pigeon', speed: 1.8, scale: 1, flies: true, build: () => bird({ color: '#8e9aaf', headC: '#5c677d', bodyR: 0.09, headR: 0.055, legH: 0.06, legR: 0.006, beak: '#ffd43b', beakL: 0.7, belly: '#a5b4cb', wingC: '#6c7a92', legC: '#ff8787' }) },
  chicken: { name: 'Chicken', speed: 2.2, scale: 1, build: () => bird({ color: '#ffffff', bodyR: 0.13, headR: 0.07, legH: 0.09, legR: 0.008, comb: true, beak: '#ffa94d' }) },
  duck: { name: 'Duck', speed: 1.5, scale: 1, build: () => bird({ color: '#ffffff', headC: '#2b8a3e', bodyR: 0.12, headR: 0.07, legH: 0.05, legR: 0.008, beak: '#ffa94d', flatBeak: true }) },
  duckling: { name: 'Duckling', speed: 1.5, scale: 0.55, build: () => bird({ color: '#ffe066', bodyR: 0.1, headR: 0.075, legH: 0.04, legR: 0.008, beak: '#ffa94d', flatBeak: true }) },
  penguin: { name: 'Penguin', speed: 1.2, scale: 1.2, build: penguin },
  crab: { name: 'Crab', speed: 1.6, scale: 1, sideways: true, build: () => crab({ color: '#ff5a36', r: 0.07 }) },
  lobster: { name: 'Lobster', speed: 1.4, scale: 1, build: () => crab({ color: '#d9480f', r: 0.06, long: true }) },
  frog: { name: 'Frog', speed: 2.5, scale: 1, hops: true, build: frog },
  snail: { name: 'Snail', speed: 0.25, scale: 1.4, slime: true, build: snail },
  roach: { name: 'Giant Cockroach', speed: 3.0, scale: 2.2, build: roach },
  dino: { name: 'Tiny T-Rex', speed: 2.0, scale: 1, build: () => dino({}) },
  dragon: { name: 'Pocket Dragon', speed: 2.2, scale: 0.8, flies: true, fire: true, build: () => dino({ color: '#e03131', wings: true }) }
};

// Animate a critter model; moving = speed factor 0..1
export function animateCritter(c, t, dt, moving) {
  const ph = t * (c.gait === 'skitter' ? 30 : c.gait === 'crab' ? 18 : 14);
  if (c.legs) c.legs.forEach((l, i) => {
    const o = i % 2 ? Math.PI : 0;
    if (c.gait === 'quad' || c.gait === 'skitter' || c.gait === 'crab') l.rotation.x = Math.sin(ph + o + Math.floor(i / 2) * 1.3) * 0.7 * moving;
    if (c.gait === 'bird' || c.gait === 'biped' || c.gait === 'waddle') l.rotation.x = Math.sin(ph + o) * 0.6 * moving;
    if (c.gait === 'hop') l.rotation.x = -Math.abs(Math.sin(ph * 0.5)) * 1.2 * moving;
  });
  if (c.body) {
    if (c.gait === 'waddle') c.body.rotation.z = Math.sin(ph) * 0.18 * (0.3 + moving);
    if (c.gait === 'hop') c.body.position.y = 0.06 + Math.abs(Math.sin(ph * 0.5)) * 0.25 * moving;
    if (c.gait === 'bird') { c.body.rotation.x = Math.sin(ph) * 0.08 * moving; if (c.head) c.head.position.z = (c.head.userData.z0 ??= c.head.position.z) + Math.sin(ph * 2) * 0.02 * moving; }
    if (c.gait === 'quad') c.body.rotation.z = Math.sin(ph * 0.5) * 0.05 * moving;
    if (c.gait === 'fly') c.body.position.y = 0.6 + Math.sin(t * 3) * 0.1;
  }
  if (c.wings) c.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (c.gait === 'fly' || c.flying ? Math.sin(t * 22) * 0.9 : Math.sin(t * 4) * 0.08 + (moving > 0.5 ? Math.sin(t * 18) * 0.4 : 0)); });
  if (c.tail) c.tail.rotation.y = Math.sin(t * 6) * 0.4;
  if (c.claws) c.claws.forEach((cl, i) => { cl.up.rotation.x = Math.PI / 2 - Math.abs(Math.sin(t * 6 + i)) * 0.5; cl.c.rotation.z = Math.sin(t * 3 + i) * 0.3; });
  if (c.eyes) c.eyes.forEach((e, i) => { e.p.position.x = Math.sin(t * 11 + i * 2) * e.r * 0.35 * moving; e.p.position.y = -e.r * 0.3 + Math.cos(t * 9 + i) * e.r * 0.2 * moving; });
}
