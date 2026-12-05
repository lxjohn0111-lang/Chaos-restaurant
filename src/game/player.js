// Input, first-person controller, viewmodel hand and the look-to-interact system.
import * as THREE from 'three';
import { G } from '../core/state.js';
import { clamp, damp, lerp, rand, tween, ease } from '../core/util.js';
import { sphere, capsule, cyl, torus, mesh, cachedGeo } from '../gfx/geom.js';
import { PhysMat, mat, makeOutlineMaterial, setOutline } from '../gfx/materials.js';

// ---------------- Input ----------------
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyQ', 'KeyF', 'Tab', 'KeyR']);
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = {}; this.pressed = {};
    this.mdx = 0; this.mdy = 0;
    this.down = [false, false, false]; this.mPressed = [false, false, false]; this.mReleased = [false, false, false];
    this.locked = false; this.fallback = false; this.lockFailT = 0;
    this.onUnlock = null;
    // touch controls state (filled by ui/touch.js)
    this.touch = false; this.moveX = 0; this.moveY = 0; this.run = false;
    this.taps = []; this.touchHold = null; this.touchHoldStarted = false; this.touchHoldEnded = false;
    window.addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code) && (G.state === 'playing' || G.state === 'intro')) e.preventDefault();
      if (!this.keys[e.code]) this.pressed[e.code] = true;
      this.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.down = [false, false, false]; });
    document.addEventListener('mousemove', (e) => {
      if (this.locked || (this.fallback && this.down[2])) {
        const mx = e.movementX || 0, my = e.movementY || 0;
        if (Math.abs(mx) > 250 || Math.abs(my) > 250) return; // ignore browser pointer-lock spikes
        this.mdx += mx; this.mdy += my;
      }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.locked && !this.fallback) return;
      this.down[e.button] = true; this.mPressed[e.button] = true;
    });
    window.addEventListener('mouseup', (e) => { if (this.down[e.button]) this.mReleased[e.button] = true; this.down[e.button] = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (was && !this.locked && this.onUnlock) this.onUnlock();
      if (this.locked && this.onLock) this.onLock();
    });
    document.addEventListener('pointerlockerror', () => { this.lockFailT = performance.now(); if (!this.locked) { this.fallback = true; this.onLock && this.onLock(); } });
    canvas.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  }
  enableTouch() {
    if (this.touch) return;
    this.touch = true;
    document.body.classList.add('touch');
    G.ui && G.ui.onTouchMode && G.ui.onTouchMode();
  }
  requestLock() {
    if (this.locked || this.touch) return;
    try {
      const r = this.canvas.requestPointerLock({ unadjustedMovement: false });
      if (r && r.catch) r.catch(() => { this.fallback = true; this.onLock && this.onLock(); });
    } catch (e) { this.fallback = true; this.onLock && this.onLock(); }
  }
  exitLock() { if (document.pointerLockElement) document.exitPointerLock(); }
  get active() { return this.locked || this.fallback || this.touch; }
  endFrame() { this.pressed = {}; this.mdx = 0; this.mdy = 0; this.mPressed = [false, false, false]; this.mReleased = [false, false, false]; this.taps.length = 0; this.touchHoldStarted = false; this.touchHoldEnded = false; }
}

// ---------------- Player ----------------
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3();
export class Player {
  constructor(camera) {
    this.cam = camera;
    this.pos = new THREE.Vector3(0, 0, -3.0);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI; this.pitch = -0.08;
    this.eye = 1.62; this.radius = 0.28;
    this.vy = 0; this.onGround = true;
    this.held = null;
    this.bob = 0; this.bobAmt = 0; this.stepAcc = 0;
    this.kick = 0; this.roll = 0; this.slipT = 0; this.slipCd = 0;
    this.fov = 75; this.fovKick = 0;
    this.camOffset = new THREE.Vector3();
    this.lookAccum = 0;
    this.frozen = false;
    this.distWalked = 0;
    this.buildHand();
    this.outlineMat = makeOutlineMaterial('#ffffff', 0.012);
    this.outlineMat2 = makeOutlineMaterial('#4cf0ff', 0.016);
    this.hover = null;
    this.holdState = null;
    this.ray = new THREE.Raycaster();
    this.ray.far = 2.7;
    this.spraying = false;
  }

  buildHand() {
    const anchor = new THREE.Group();
    this.cam.add(anchor);
    anchor.position.set(0.25, -0.235, -0.52);
    this.anchor = anchor;
    const hand = new THREE.Group();
    anchor.add(hand);
    this.hand = hand;
    const glove = new PhysMat({ color: '#ffffff', roughness: 0.45, clearcoat: 0.3, sheen: 0.6 });
    this.sleeveMat = mat('#f8f9fa', { physical: true, rough: 0.7, sheen: 0.6 });
    // palm & fingers
    const palm = mesh(sphere(0.06, 16, 12), glove, 0, -0.04, 0.02, { parent: hand, s: [1, 0.55, 1.15], cast: false });
    for (let i = 0; i < 3; i++) mesh(capsule(0.018, 0.05, 4, 8), glove, -0.03 + i * 0.03, -0.035, -0.06, { parent: hand, rx: Math.PI / 2 + 0.6, cast: false });
    mesh(capsule(0.018, 0.035, 4, 8), glove, 0.065, -0.03, 0.0, { parent: hand, rz: -1.0, cast: false });
    mesh(torus(0.05, 0.016, 8, 18), glove, 0, -0.04, 0.09, { parent: hand, cast: false });
    const sleeve = mesh(cyl(0.065, 0.075, 0.3, 16), this.sleeveMat, 0, -0.04, 0.24, { parent: hand, rx: Math.PI / 2, cast: false });
    mesh(torus(0.068, 0.012, 6, 18), mat('#c8312b', { physical: true, rough: 0.5 }), 0, -0.04, 0.12, { parent: hand, cast: false });
    hand.position.set(0.02, -0.06, 0.05);
    this.handBase = hand.position.clone();
    this.itemAnchor = new THREE.Group();
    anchor.add(this.itemAnchor);
    this.reach = 0; this.sway = new THREE.Vector2();
    hand.traverse((o) => { if (o.isMesh) { o.renderOrder = 2; } });
  }
  setOutfit(color) { this.sleeveMat.color.set(color); }

  punch(a = 0.6) { this.reach = Math.max(this.reach, a); }

  take(item, fromWorld = null) {
    if (this.held) return false;
    if (item.slot) { item.slot.item = null; item.slot = null; }
    item.setHitbox(false);
    item.state = 'held';
    item.vel.set(0, 0, 0); item.asleep = true;
    this.held = item;
    const start = fromWorld ? fromWorld.clone() : item.group.getWorldPosition(new THREE.Vector3());
    this.itemAnchor.add(item.group);
    const h = item.def.hold || [0, -0.04, -0.02, 0.95];
    const target = new THREE.Vector3(h[0], h[1], h[2]);
    const local = this.itemAnchor.worldToLocal(start.clone());
    item.group.position.copy(local);
    const rot = item.def.rot || [0.3, -0.4, 0];
    item.group.rotation.set(rot[0], rot[1], rot[2]);
    item.group.scale.setScalar(h[3] ?? 1);
    tween(0.18, (k) => item.group.position.lerpVectors(local, target, k), null, ease.outCubic);
    this.punch(0.5);
    G.audio.play('pickup');
    if (item.dirty && item.floorT < 5.1) {} // five second rule handled on pickup below
    if (item.floorT > 0 && item.floorT <= 5 && !item.def.tool) { G.ui.popupWorld(start, '5 SECOND RULE! ✅', 'good'); G.prog.unlockAch('five_second'); }
    item.floorT = 0;
    item.group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    G.events && G.events.emit('pickup', { item });
    return true;
  }
  release() {
    const it = this.held;
    if (!it) return null;
    this.held = null;
    it.group.getWorldPosition(tv);
    G.world.dyn.add(it.group);
    it.group.position.copy(tv);
    it.group.traverse((o) => { if (o.isMesh && !o.userData.isOutline) o.castShadow = true; });
    it.state = 'world';
    return it;
  }
  throwHeld(strength = 1) {
    if (!this.held) return;
    const it = this.release();
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.cam.quaternion);
    const origin = this.cam.position.clone().addScaledVector(dir, 0.35).add(new THREE.Vector3(0, -0.15, 0));
    G.items.throwItem(it, origin, dir, 8.5 * strength);
    G.audio.play('whoosh');
    this.punch(1);
    G.prog.stat('thrown', 1);
    if (it.def.filling || it.def.dish || it.def.container) G.prog.unlockAch('yeet');
  }

  update(dt) {
    const I = G.input;
    const S = G.save.data.settings;
    // look
    if (I.active && !this.frozen) {
      const sens = 0.0022 * (S.sens || 1);
      this.yaw -= I.mdx * sens;
      this.pitch -= I.mdy * sens * (S.invertY ? -1 : 1);
      this.pitch = clamp(this.pitch, -1.45, 1.45);
      this.lookAccum += Math.abs(I.mdx) + Math.abs(I.mdy);
      this.sway.x = damp(this.sway.x, clamp(-I.mdx * 0.0006, -0.04, 0.04), 10, dt);
      this.sway.y = damp(this.sway.y, clamp(I.mdy * 0.0006, -0.04, 0.04), 10, dt);
    }
    // move
    let mx = 0, mz = 0;
    if (!this.frozen && I.active) {
      if (I.keys.KeyW || I.keys.ArrowUp) mz -= 1;
      if (I.keys.KeyS || I.keys.ArrowDown) mz += 1;
      if (I.keys.KeyA || I.keys.ArrowLeft) mx -= 1;
      if (I.keys.KeyD || I.keys.ArrowRight) mx += 1;
    }
    if (I.touch && !this.frozen && (I.moveX || I.moveY)) { mx += I.moveX; mz += I.moveY; }
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const sprint = I.keys.ShiftLeft || I.keys.ShiftRight || (I.run && len > 0.6);
    let speed = (sprint ? 5.6 : 3.7) * G.mods.playerSpeed * (G.day.has('sneakers') ? 1.1 : 1) * (G.day.has('skates') ? 1.25 : 1);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const wx = mx * cy + mz * sy, wz = -mx * sy + mz * cy;
    this.slipCd -= dt;
    if (this.slipT > 0) {
      this.slipT -= dt;
      this.roll = Math.sin(this.slipT * 12) * 0.25 * this.slipT;
    } else {
      const accel = this.onGround ? 14 : 3;
      this.vel.x = damp(this.vel.x, wx * speed, accel, dt);
      this.vel.z = damp(this.vel.z, wz * speed, accel, dt);
      this.roll = damp(this.roll, -mx * 0.012, 6, dt);
    }
    // slippery floor
    const hsp = Math.hypot(this.vel.x, this.vel.z);
    if (this.slipT <= 0 && this.slipCd <= 0 && hsp > 2.2 && G.hazards && G.hazards.slipperyAt(this.pos.x, this.pos.z) && !G.day.has('sneakers')) {
      this.slipT = 0.9; this.slipCd = 2.5;
      this.vel.multiplyScalar(1.6);
      G.audio.play('slip');
      G.fx.addShake(0.4);
      G.ui.popupWorld(tv.copy(this.pos).setY(1.2), 'WHOOPS!', 'bad');
      G.prog.stat('slips', 1);
      if (this.held && !this.held.def.tool && Math.random() < 0.5) this.throwHeld(0.6);
    }
    // jump & gravity
    if (I.pressed.Space && this.onGround && !this.frozen && I.active) { this.vy = 4.2 * Math.sqrt(1 / Math.max(0.2, G.mods.gravity)) * (G.mods.gravity < 0.5 ? 0.8 : 1); this.onGround = false; G.audio.play('jump'); }
    this.vy -= 12 * G.mods.gravity * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= 0) { if (!this.onGround && this.vy < -3) { G.audio.play('land'); this.kick = 0.06; } this.pos.y = 0; this.vy = 0; this.onGround = true; }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.collide();
    // head bob + footsteps
    const moving = this.onGround && hsp > 0.4;
    this.bobAmt = damp(this.bobAmt, moving ? Math.min(1, hsp / 4) : 0, 8, dt);
    if (moving) {
      this.bob += dt * hsp * 2.1;
      this.stepAcc += hsp * dt;
      if (this.stepAcc > (sprint ? 0.95 : 0.75)) { this.stepAcc = 0; G.audio.play('step', { pitch: rand(0.8, 1.2) }); }
      this.distWalked += hsp * dt;
    }
    this.kick = damp(this.kick, 0, 10, dt);
    // camera
    const shake = (G.fx.shake + G.mods.camShake) * 0.06;
    const bobY = Math.sin(this.bob * 2) * 0.035 * this.bobAmt;
    const bobX = Math.cos(this.bob) * 0.025 * this.bobAmt;
    this.cam.position.set(
      this.pos.x + bobX * cy + (Math.random() - 0.5) * shake,
      this.pos.y + this.eye + bobY - this.kick + (Math.random() - 0.5) * shake,
      this.pos.z - bobX * sy + (Math.random() - 0.5) * shake
    );
    this.cam.rotation.set(this.pitch + (Math.random() - 0.5) * shake * 0.3, this.yaw, this.roll + Math.cos(this.bob) * 0.006 * this.bobAmt, 'YXZ');
    // keep a sensible horizontal field of view on tall (portrait) screens
    let baseFov = S.fov || 75;
    if (this.cam.aspect < 1.25) baseFov = Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov) / 2) * 1.25 / this.cam.aspect)));
    const fovT = baseFov + (sprint && hsp > 4 ? 6 : 0) + this.fovKick;
    this.fovKick = damp(this.fovKick, 0, 6, dt);
    if (Math.abs(this.cam.fov - fovT) > 0.05) { this.cam.fov = damp(this.cam.fov, fovT, 8, dt); this.cam.updateProjectionMatrix(); }
    // viewmodel
    this.reach = damp(this.reach, 0, 9, dt);
    const bx = Math.cos(this.bob) * 0.012 * this.bobAmt, by = Math.abs(Math.sin(this.bob)) * 0.012 * this.bobAmt;
    this.anchor.position.set(0.25 + this.sway.x + bx, -0.235 + this.sway.y - by, -0.52 - this.reach * 0.1);
    this.anchor.rotation.set(this.reach * 0.25, this.sway.x * 2, 0);
    this.hand.visible = !this.held || !this.held.def.tool || this.held.type === 'ketchup' || this.held.type === 'mustard';
    if (this.held && this.held.type === 'extinguisher') this.hand.position.set(0.02, -0.12, 0.08); else this.hand.position.copy(this.handBase);
    G.audio.setListener(this.pos.x, this.pos.z, this.yaw);
  }

  collide() {
    const r = this.radius, p = this.pos;
    for (let it = 0; it < 3; it++) {
      for (const c of G.colliders) {
        if (c.disabled || (c.h !== undefined && p.y > c.h)) continue;
        if (c.type === 'box') {
          const cx = clamp(p.x, c.minX, c.maxX), cz = clamp(p.z, c.minZ, c.maxZ);
          const dx = p.x - cx, dz = p.z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 < r * r) {
            if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
            else { // inside: push out shortest
              const o = [p.x - c.minX, c.maxX - p.x, p.z - c.minZ, c.maxZ - p.z];
              const m = Math.min(...o);
              if (m === o[0]) p.x = c.minX - r; else if (m === o[1]) p.x = c.maxX + r; else if (m === o[2]) p.z = c.minZ - r; else p.z = c.maxZ + r;
            }
          }
        } else if (c.type === 'circle') {
          const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), R = c.r + r;
          if (d < R && d > 1e-6) { p.x = c.x + dx / d * R; p.z = c.z + dz / d * R; }
        }
      }
      // NPCs push (and get jiggled)
      if (G.customers) for (const n of G.customers.allNPCs()) {
        if (!n.root.visible || n.rag) continue;
        const np = n.root.position;
        const dx = p.x - np.x, dz = p.z - np.z, d = Math.hypot(dx, dz), R = n.R * n.root.scale.x + r * 0.8;
        if (d < R && d > 1e-6) {
          p.x = np.x + dx / d * R; p.z = np.z + dz / d * R;
          const hsp = Math.hypot(this.vel.x, this.vel.z);
          if (hsp > 3) { n.jigV.x -= dx / d * 3; n.jigV.z -= dz / d * 3; n.squashV += 2; if (!n._bumpCd || G.time > n._bumpCd) { n._bumpCd = G.time + 1.5; G.audio.babble({ pitch: n.look.voice, n: 2, pos: np, mood: 'angry' }); G.audio.play('boing', { pos: np }); } }
        }
      }
    }
    p.x = clamp(p.x, -8.72, 8.72);
    p.z = clamp(p.z, -6.75, 6.7);
  }

  // ---------------- interaction ----------------
  // find the first interactable under a screen point (NDC); centre = crosshair
  pick(nx = 0, ny = 0) {
    this.ray.setFromCamera({ x: nx, y: ny }, this.cam);
    const hits = this.ray.intersectObjects(this._hbList || (this._hbList = []), false);
    for (const h of hits) {
      const ia = h.object.userData.ia;
      if (!ia || ia === this.held) continue;
      const ctx = { held: this.held, point: h.point, sub: h.object.userData.sub, dist: h.distance };
      const pr = ia.prompt(ctx);
      if (!pr) continue;
      return { ia, ctx, prompt: pr };
    }
    return null;
  }
  ndc(p) { return { x: (p.x / window.innerWidth) * 2 - 1, y: -(p.y / window.innerHeight) * 2 + 1 }; }

  updateInteract(dt) {
    const I = G.input;
    this.hover = null;
    let prompt = null;
    if (this._hbVer !== G.hitboxSet.version) { this._hbVer = G.hitboxSet.version; this._hbList = [...G.hitboxSet]; }
    // touch: taps interact with whatever you tap, wherever it is on screen
    if (!this.frozen && I.touch && I.taps.length) {
      for (const t of I.taps) {
        const n = this.ndc(t);
        const h = this.pick(n.x, n.y);
        if (!h) { G.ui.tapHint(t.x, t.y, null); continue; }
        if (h.prompt.info || h.prompt.bad) G.ui.tapHint(t.x, t.y, h.prompt.text, h.prompt.bad);
        if (!h.prompt.info) this.doInteract(h);
      }
    }
    if (!this.frozen && I.active) {
      const aim = I.touchHold ? this.ndc(I.touchHold) : { x: 0, y: 0 };
      this.hover = this.pick(aim.x, aim.y);
      prompt = this.hover ? this.hover.prompt : null;
    }
    // outline
    const target = this.hover ? (this.hover.prompt.outline || this.hover.ia.outlineRoot || (this.hover.ia.group) || (this.hover.ia.npc && this.hover.ia.npc.root) || (this.hover.ia.model && this.hover.ia.model.root)) : null;
    if (this._olTarget !== target) {
      if (this._olTarget) setOutline(this._olTarget, this.outlineMat, false);
      if (target && !this.hover.prompt.info) setOutline(target, this.outlineMat, true);
      this._olTarget = target && !this.hover.prompt.info ? target : null;
    }
    this.outlineMat.uniforms.uAlpha.value = 0.65 + Math.sin(G.time * 8) * 0.3;
    this.outlineMat.uniforms.uColor.value.set(prompt && prompt.bad ? '#ff6b6b' : prompt && prompt.hot ? '#ffd43b' : '#ffffff');
    // tutorial target outline (cyan)
    const tt = G.tutorial && G.tutorial.outlineTarget;
    if (this._tutTarget !== tt) { if (this._tutTarget) setOutline(this._tutTarget, this.outlineMat2, false); if (tt) setOutline(tt, this.outlineMat2, true); this._tutTarget = tt; }
    this.outlineMat2.uniforms.uAlpha.value = 0.5 + Math.sin(G.time * 5) * 0.4;

    G.ui.setPrompt(prompt, this.held);
    if (this.frozen || !I.active) return;

    // tool: extinguisher spraying
    const held = this.held;
    this.spraying = false;
    const down0 = I.down[0] || !!I.touchHold;
    const pressed0 = I.mPressed[0] || I.touchHoldStarted;
    if (held && held.def.tool === 'spray' && down0) { this.spraying = true; G.hazards.spray(dt); }
    else if (held && held.def.tool === 'mop' && down0 && this.hover && this.hover.ia.isMess) { this.hover.ia.scrub(dt); this.punch(0.15); }
    else {
      // click / hold logic
      if (pressed0 && this.hover) {
        if (this.hover.ia.hold) this.holdState = { ia: this.hover.ia, ctx: this.hover.ctx, t: 0, used: false };
        else { this.doInteract(this.hover); }
      }
      if (this.holdState) {
        if (down0) {
          this.holdState.t += dt;
          const cur = this.hover && this.hover.ia === this.holdState.ia ? this.hover.ctx : this.holdState.ctx;
          cur.held = this.held;
          if (this.holdState.t > 0.14 && this.holdState.ia.hold(cur, dt)) this.holdState.used = true;
        } else {
          if (!this.holdState.used && this.holdState.t < 0.4) { const cur = this.holdState.ctx; cur.held = this.held; this.doInteract({ ia: this.holdState.ia, ctx: cur }); }
          this.holdState = null;
        }
      }
    }
    if (I.pressed.KeyE && this.hover) this.doInteract(this.hover);
    if ((I.mPressed[2] && !I.fallback) || I.pressed.KeyQ) this.throwHeld(1);
    if (I.pressed.KeyF && this.held) this.throwHeld(0.25);
    if (held && held.def.tool === 'spray') G.audio.setLoop('spray', this.spraying ? 0.35 : 0);
    else G.audio.setLoop('spray', 0);
  }
  doInteract(h) {
    h.ctx.held = this.held;
    const ok = h.ia.interact(h.ctx);
    if (ok) this.punch(0.5);
    G.tutorial && G.tutorial.onInteract && G.tutorial.onInteract(h.ia, ok);
  }
}
