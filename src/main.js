// Chaos Cooking Simulator — bootstrap, state machine and main loop.
import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { G, defaultMods } from './core/state.js';
import sdk from './core/sdk.js';
import { save } from './core/save.js';
import { audio, music } from './core/audio.js';
import { initMaterials } from './gfx/materials.js';
import { Post } from './gfx/post.js';
import { FX } from './gfx/fx.js';
import { World } from './world/world.js';
import { ItemManager, Item, DEFS as ITEM_DEFS } from './game/items.js';
import { CRITTERS } from './models/critters.js';
import { Stations } from './game/stations.js';
import { Player, Input } from './game/player.js';
import { CustomerManager } from './game/customers.js';
import { Hazards, MESS_TYPES } from './game/hazards.js';
import { events } from './game/events.js';
import { prog } from './game/progression.js';
import { day } from './game/day.js';
import { orders } from './game/orders.js';
import { tutorial } from './game/tutorial.js';
import { ui } from './ui/ui.js';
import { JellyNPC, randomLook, presetLook } from './models/npc.js';
import { discoBall } from './models/decor.js';
import { initTouch, isTouchDevice } from './ui/touch.js';
import { updateTweens, updateTimers, clamp, damp, rand, pick } from './core/util.js';

Object.assign(G, { sdk, save, audio, prog, day, events, orders, tutorial, ui });
audio.music = music;
G.mods = defaultMods();
// interactable hitboxes; `version` bumps on every change so the player can cache the raycast list
G.hitboxSet = new Set();
G.hitboxSet.version = 0;
{ const S = G.hitboxSet, add = S.add.bind(S), del = S.delete.bind(S), clr = S.clear.bind(S);
  S.add = (o) => { if (!S.has(o)) S.version++; return add(o); };
  S.delete = (o) => { const r = del(o); if (r) S.version++; return r; };
  S.clear = () => { S.version++; return clr(); }; }
G.showcase = false;
window.__G = G; // debugging handle

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const OUTFITS = { white: '#f8f9fa', red: '#e03131', black: '#2b2b2e', blue: '#1c7ed6', pink: '#f783ac', gold: '#ffcc33' };

// "Lite" mode for phones / weak GPUs: strip the expensive physical-material features
// (clearcoat, sheen, iridescence) everywhere. Fewer, much cheaper shaders = faster loading and rendering.
function enableLiteMaterials() {
  const P = THREE.MeshPhysicalMaterial.prototype;
  for (const k of ['clearcoat', 'sheen', 'iridescence', 'transmission']) {
    try { Object.defineProperty(P, k, { get() { return 0; }, set() {}, configurable: true }); } catch (e) { /* ignore */ }
  }
}

// Compile every shader during the loading screen (in small chunks so the bar keeps moving),
// instead of freezing on the first rendered frame.
async function warmupShaders(renderer, scene, camera, from, to) {
  const t0 = performance.now();
  // Compile for the render target the scene is really drawn into (the post-processing buffer: linear output, no
  // tone mapping). Compiling for the screen produced different shader variants, so most of the real ones were
  // still compiled the first time each object appeared in-game: a visible hitch every time.
  const prevRT = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(G.post && G.post.composer ? G.post.composer.readBuffer : prevRT);
    renderer.compile(scene, camera);
  } catch (e) { console.warn(e); return; } finally { renderer.setRenderTarget(prevRT); }
  const progs = renderer.info.programs.slice();
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile');
  if (parallel) {
    while (performance.now() - t0 < 12000) {
      const ready = progs.filter((p) => p.isReady()).length;
      ui.showLoading(from + (to - from) * (ready / Math.max(1, progs.length)), `Warming up the grill (${ready}/${progs.length})...`);
      if (ready >= progs.length) break;
      await nextFrame();
    }
  } else {
    for (let i = 0; i < progs.length; i++) {
      progs[i].getUniforms(); // forces compile + link now
      if (i % 3 === 2) { ui.showLoading(from + (to - from) * (i / progs.length), `Warming up the grill (${i + 1}/${progs.length})...`); await nextFrame(); }
    }
  }
}

// render resolution per quality level (x device pixels). resDrop = extra step when even 'low' is too slow.
function pixelRatioFor(q) {
  const base = q === 'high' ? 1.5 : q === 'medium' ? 1.0 : G.isMobile ? 0.9 : 0.85;
  return Math.min(window.devicePixelRatio || 1, base) * (G.resDrop ? 0.75 : 1);
}

function guessQuality() {
  if (isTouchDevice()) return 'low';
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return 'low';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const r = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).toLowerCase() : '';
    if (/swiftshader|llvmpipe|software|mali-4|adreno \(tm\) 3/.test(r)) return 'low';
    // 'high' only for clearly dedicated GPUs (and Apple M-chips); integrated / unknown GPUs start on medium
    if (/nvidia|geforce|quadro|rtx|gtx|radeon rx|radeon pro|apple m\d/.test(r)) return 'high';
    return 'medium';
  } catch (e) { return 'medium'; }
}

const bootT0 = performance.now();
const bootTimes = (window.__bootTimes = []);
let lastMark = bootT0;
const mark = (name) => { const n = performance.now(); bootTimes.push(`${name}: ${Math.round(n - lastMark)}ms`); lastMark = n; };

async function boot() {
  mark('js-start(' + Math.round(bootT0) + ')');
  ui.init();
  ui.showLoading(0.03, 'Waking up the chef...');
  // fonts are needed for the signs/labels painted on canvases; load them while the SDK boots
  const fontsReady = (document.fonts && document.fonts.load
    ? Promise.race([Promise.all(['40px "Lilita One"', '800 16px Nunito', '900 16px Nunito'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))])
    : Promise.resolve()).catch(() => {});
  await Promise.all([sdk.init(), fontsReady]);
  mark('sdk');
  sdk.loadingStart();
  save.load();
  const S = save.data.settings;
  G.autoQuality = guessQuality();
  G.quality = S.quality === 'auto' ? G.autoQuality : S.quality;
  G.isMobile = isTouchDevice();
  G.lite = G.quality === 'low';
  G.geoDetail = G.lite ? 0.6 : 1; // fewer segments on curved shapes on phones / weak GPUs
  if (G.lite) enableLiteMaterials();

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
  renderer.setPixelRatio(pixelRatioFor(G.quality));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = G.quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.getElementById('game').appendChild(renderer.domElement);
  renderer.info.autoReset = false;
  G.renderer = renderer;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9fc3e8');
  scene.fog = new THREE.FogExp2('#d9d2c5', 0.0);
  G.scene = scene;
  // near plane 6cm (was 3cm): doubles depth precision, which stops thin/coplanar surfaces flickering on real GPUs
  const camera = new THREE.PerspectiveCamera(S.fov || 75, window.innerWidth / window.innerHeight, 0.06, 300);
  scene.add(camera);
  G.camera = camera;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  mark('renderer+env');

  ui.showLoading(0.1, 'Sharpening the knives...');
  await nextFrame();
  initMaterials();
  G.fx = new FX(scene);
  G.items = new ItemManager();
  G.hazards = new Hazards();
  G.customers = new CustomerManager();
  G.stations = new Stations();
  mark('materials');
  ui.showLoading(0.2, 'Painting the walls (badly)...');
  await nextFrame();
  const world = new World(scene);
  G.world = world;
  world.build(save.data.profile);
  mark('world.build');
  ui.showLoading(0.5, 'Hiring jelly people...');
  await nextFrame();
  for (const id of Object.keys(save.data.decor)) world.setDecor(id, true);
  G.stations.build();
  G.input = new Input(renderer.domElement);
  initTouch(G.input);
  if (G.isMobile) G.input.enableTouch();
  window.addEventListener('touchstart', () => G.input.enableTouch(), { passive: true });
  const rh = document.createElement('div'); rh.id = 'rotate-hint'; rh.textContent = '🔄 Turn your phone sideways for a wider view'; document.getElementById('ui').appendChild(rh);
  G.player = new Player(camera);
  G.player.setOutfit(OUTFITS[save.data.profile.outfit] || '#f8f9fa');
  mark('decor+stations+player');
  ui.showLoading(0.65, 'Teaching the grill to sizzle...');
  await nextFrame();
  G.post = new Post(renderer, scene, camera, G.quality);
  G.post.setSize(renderer.domElement.width, renderer.domElement.height);
  ambient.init();
  mark('post+ambient');
  ui.showLoading(0.72, 'Warming up the grill...');
  await nextFrame();
  // one of every food/tool, a few customers and every critter, so their shaders compile now (not mid-shift)
  const warm = new THREE.Group();
  const warmItems = [];
  for (const type of Object.keys(ITEM_DEFS)) { try { const it = new Item(type); warmItems.push(it); warm.add(it.group); } catch (e) { /* ignore */ } }
  for (let i = 0; i < 4; i++) { try { warm.add(new JellyNPC(randomLook()).root); } catch (e) { /* ignore */ } }
  for (const k of Object.keys(CRITTERS)) { try { warm.add(CRITTERS[k].build().root); } catch (e) { /* ignore */ } }
  // ...plus the few things only chaos events create (ghost customers, the disco ball, every kind of mess)
  const warmNPCs = [];
  for (const look of ['ghost', 'sal', 'alien']) { try { const n = new JellyNPC(presetLook(look)); warmNPCs.push(n); warm.add(n.root); } catch (e) { /* ignore */ } }
  try { warm.add(discoBall()); } catch (e) { /* ignore */ }
  const warmMess = [];
  for (const t of Object.keys(MESS_TYPES)) { try { const m = G.hazards.spawnMess(t, new THREE.Vector3(0, 0, 0)); m.group.position.y = -50; warmMess.push(m); } catch (e) { /* ignore */ } }
  for (const n of warmNPCs) { try { n.update(0.016); n.update(0.016); } catch (e) { /* ignore */ } }
  warm.position.set(0, -50, 0);
  scene.add(warm);
  await warmupShaders(renderer, scene, camera, 0.72, 0.97);
  scene.remove(warm);
  for (const it of warmItems) G.items.remove(it); // Item registers itself in the live list; take them out again
  for (const m of warmMess) { m.clean(true); m.group.parent && m.group.parent.remove(m.group); }
  G.hazards.messes = G.hazards.messes.filter((m) => !warmMess.includes(m));
  // (warm NPCs are NOT disposed: disposing their materials would also free the shaders we just compiled)
  warmNPCs.length = 0;
  world.setTimeOfDay(0.05);
  syncShadows();
  G.post.render(); // first full frame (post + any remaining shaders) while the loading screen is still up
  mark('compile(' + renderer.info.programs.length + ' programs)');
  ui.showLoading(1, 'Opening the doors!');
  await nextFrame();

  // pointer lock wiring
  G.input.onUnlock = () => { if (G.state === 'playing' && !G.input.fallback) G.pause(); };
  G.input.onLock = () => { if (G.state === 'paused' || G.state === 'intro') { ui.closeScreen(); G.setState('playing'); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { save.flush(); if (G.state === 'playing') { G.input.exitLock(); G.pause(); } } });
  window.addEventListener('pagehide', () => save.flush());
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && G.state === 'playing' && G.input.fallback) G.pause();
    if (e.code === 'KeyP' && G.state === 'playing') { G.input.exitLock(); G.pause(); }
    if (e.code === 'Backquote') { const d = document.getElementById('dbg') || Object.assign(document.body.appendChild(document.createElement('div')), { id: 'dbg' }); d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;background:rgba(0,0,0,.7);color:#0f0;font:12px monospace;padding:4px 8px;border-radius:6px;pointer-events:none'; G.debug = !G.debug; d.style.display = G.debug ? '' : 'none'; }
  });

  ui.updateXP();
  world.setTimeOfDay(0.05);
  G.player.pos.set(0, 0, 1.8); G.player.yaw = 0;
  sdk.loadingStop();
  ui.hideLoading();
  G.setState('intro');
  const login = save.checkLogin();
  ui.showClickStart(save.data.tutorialDone ? (save.data.run ? `CLICK TO START DAY ${save.data.run.day}` : 'CLICK TO OPEN THE RESTAURANT') : 'CLICK TO CLOCK IN');
  if (login.isNew && save.data.meta.runs > 0) setTimeout(() => ui.toast(`🔥 <b>Daily login streak: ${login.streak}!</b> +${login.reward} 🥄`, 'gold', 5), 800);
  last = performance.now();
  requestAnimationFrame(loop);
  requestAnimationFrame(() => requestAnimationFrame(() => { mark('first-frames'); console.info('[boot]', bootTimes.join(' | ')); }));
}

// ---------- state machine ----------
G.setState = (s) => {
  G.state = s;
  document.body.dataset.state = s;
  const playing = s === 'playing';
  ui.showHUD(playing || s === 'paused');
  if (playing) sdk.gameplayStart(); else sdk.gameplayStop();
  if (!playing && s !== 'paused') G.input && G.input.exitLock();
};
G.begin = () => {
  audio.init();
  audio.setVolumes(save.data.settings.music, save.data.settings.sfx);
  ui.closeScreen();
  G.input.requestLock();
  G.setState('playing');
  if (!save.data.tutorialDone) {
    if (!save.data.run) day.newRun();
    G.player.pos.set(0, 0, 2.2); G.player.yaw = 0; G.player.pitch = -0.05;
    tutorial.start();
  } else {
    G.player.pos.set(0, 0, -3); G.player.yaw = Math.PI; G.player.pitch = -0.05;
    day.startDay();
  }
};
G.pause = () => {
  if (G.state !== 'playing') return;
  G.setState('paused');
  ui.showPause();
  audio.stopAllLoops();
};
G.resume = () => {
  ui.closeScreen();
  G.setState('playing');
  G.input.requestLock();
};
G.afterTutorial = () => {
  G.setState('customize');
  ui.showCustomize(true, () => {
    ui.closeScreen();
    G.player.pos.set(0, 0, -3); G.player.yaw = Math.PI; G.player.pitch = -0.05;
    G.setState('playing');
    G.input.requestLock();
    day.startDay();
  });
};
G.nextDay = async () => {
  ui.closeScreen();
  const d = day.run.day;
  if (d >= 3) { G.state = 'adbreak'; await sdk.requestAd('midgame'); }
  G.player.pos.set(0, 0, -3); G.player.yaw = Math.PI; G.player.pitch = -0.05;
  G.setState('playing');
  day.startDay();
  G.input.requestLock();
  setTimeout(() => { if (G.state === 'playing' && !G.input.active) G.pause(); }, 400);
};
// the key light's shadow map is static: redraw it only when the room changed (see World.addStaticCasters)
function syncShadows() {
  const W = G.world;
  if (W && W.shadowDirty && G.renderer.shadowMap.enabled) { W.key.shadow.needsUpdate = true; W.shadowDirty = false; }
}

// keepShadows: automatic downgrades leave shadows as they are. Switching shadows on/off recompiles EVERY
// shader (a multi-second freeze on weak GPUs), and static shadows are cheap now anyway.
G.applyQuality = (q, { keepShadows = false } = {}) => {
  G.quality = q;
  const r = G.renderer;
  r.setPixelRatio(pixelRatioFor(q));
  r.setSize(window.innerWidth, window.innerHeight);
  const sh = keepShadows ? r.shadowMap.enabled : q !== 'low';
  if (r.shadowMap.enabled !== sh) { r.shadowMap.enabled = sh; G.world.key.castShadow = sh; G.scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true)); }); }
  G.world.key.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
  if (G.world.key.shadow.map) { G.world.key.shadow.map.dispose(); G.world.key.shadow.map = null; }
  G.world.shadowsDirty();
  G.post.build(q);
  onResize();
};

function onResize() {
  const r = G.renderer; if (!r) return;
  r.setSize(window.innerWidth, window.innerHeight);
  G.camera.aspect = window.innerWidth / window.innerHeight;
  G.camera.updateProjectionMatrix();
  G.post.setSize(r.domElement.width, r.domElement.height);
}

// ---------- ambient life: pedestrians on the sidewalk ----------
const ambient = {
  list: [],
  init() { for (let i = 0; i < (G.lite ? 1 : 2); i++) this.spawn(rand(-14, 14)); },
  spawn(x = null) {
    const L = randomLook(); L.prop = pick(['none', 'balloon', 'phone', 'newspaper', 'coffee']);
    const n = new JellyNPC(L);
    const dir = Math.random() < 0.5 ? 1 : -1;
    n.root.position.set(x ?? -18 * dir, 0, rand(9.1, 10.0));
    n.root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    n.walking = true; n.speed = 1;
    G.world.dyn.add(n.root);
    this.list.push({ n, dir, sp: rand(0.9, 1.4) });
  },
  update(dt) {
    for (const p of this.list) {
      p.n.root.position.x += p.dir * p.sp * dt;
      p.n.update(dt);
      if (Math.abs(p.n.root.position.x) > 19) { p.n.dispose(); p.dead = true; }
    }
    this.list = this.list.filter((p) => !p.dead);
    if (this.list.length < (G.lite ? 1 : 2) && Math.random() < dt * 0.3) this.spawn();
  }
};

// ---------- simulation step (also used by automated tests via G.simStep) ----------
function simUpdate(dt) {
  const sdt = dt * G.mods.timeScale;
  G.gameTime += sdt;
  updateTimers(sdt);
  G.player.update(dt);
  G.player.updateInteract(dt);
  G.stations.update(sdt);
  G.items.update(sdt);
  G.customers.update(sdt);
  G.hazards.update(sdt);
  events.update(sdt);
  day.update(sdt);
  tutorial.update(dt);
}
G.simStep = (n = 1, dt = 0.05) => {
  for (let i = 0; i < n; i++) {
    G.time += dt;
    updateTweens(dt);
    if (G.state === 'playing') simUpdate(dt);
    G.world.update(dt, G.time);
    G.fx.update(dt);
    ui.update(dt);
  }
};

// ---------- adaptive quality ----------
// Keeps watching the real frame rate during play (not just once at the start). Over 4-second windows it steps
// down one level when the game runs below ~40 fps: high -> medium -> low -> low at a lower resolution.
// One-off hitches (tab switches, a shader compile) are ignored; it never steps back up on its own.
let aqT = 0, aqN = 0, aqSlow = 0, aqCool = 3;
function autoQuality(rawDt) {
  if (save.data.settings.quality !== 'auto' || G.resDrop) return;
  if (aqCool > 0) { aqCool -= rawDt; return; }            // let things settle after a change
  if (rawDt > 0.25) return;                                 // a hitch, not the steady frame rate
  aqT += rawDt; aqN++; if (rawDt > 1 / 40) aqSlow++;
  if (aqT < 4) return;
  const avg = aqT / aqN, slowShare = aqSlow / aqN;
  aqT = 0; aqN = 0; aqSlow = 0;
  if (avg <= 1 / 40 && slowShare < 0.35) return;
  if (G.quality === 'high') G.applyQuality('medium', { keepShadows: true });
  else if (G.quality === 'medium') G.applyQuality('low', { keepShadows: true });
  else { G.resDrop = true; G.applyQuality('low', { keepShadows: true }); }
  ui.toast('⚙️ Graphics adjusted for smoother play', 'small');
  aqCool = 3;
}

// ---------- main loop ----------
let last = 0, slowT = 0, fpsAcc = 0, fpsN = 0;
const tmpV = new THREE.Vector3();
function loop(now) {
  requestAnimationFrame(loop);
  const rawDt = (now - last) / 1000;
  let dt = Math.min(0.05, rawDt);
  last = now;
  if (G.state === 'adbreak') return;
  G.time += dt; G.dt = dt;
  updateTweens(dt);
  const W = G.world;

  if (G.state === 'playing') {
    simUpdate(dt);
    autoQuality(rawDt);
  } else if (G.state !== 'paused') {
    // showcase camera for menus
    const t = G.time * 0.12;
    const cx = Math.sin(t) * 4.2, cz = 5.6 + Math.cos(t * 0.7) * 0.6;
    G.camera.position.set(cx, 2.5 + Math.sin(t * 0.5) * 0.2, cz);
    G.camera.lookAt(G.state === 'customize' ? -cx * 0.15 + 1.2 : 0, 1.3, -1.6);
    if (G.camera.fov !== 60) { G.camera.fov = 60; G.camera.updateProjectionMatrix(); }
    G.customers.update(dt);
    G.hazards.update(dt);
    if (W) W.setTimeOfDay(G.state === 'dayEnd' || G.state === 'gameOver' ? 0.97 : 0.25);
  }
  ambient.update(dt);
  W.update(dt, G.time);
  G.fx.update(dt);
  // lighting effects
  const M = G.mods;
  G.scene.fog.density = damp(G.scene.fog.density, M.fog, 2, dt);
  W.pedestrianLights && 0;
  G.scene.environmentIntensity = 0.45 * (0.3 + 0.7 * M.lights);
  // eye glow during blackouts
  // (shared eye material lives in npc module; cheap global toggle via emissive)
  if (G.eyeMat === undefined) { G.scene.traverse((o) => { if (!G.eyeMat && o.material && o.material.color && o.material.emissive && o.material.clearcoat === 1 && o.material.emissiveIntensity === 0.05) G.eyeMat = o.material; }); G.eyeMat = G.eyeMat || null; }
  if (G.eyeMat) G.eyeMat.emissiveIntensity = M.eyeGlow ? 2.5 : 0.05;
  // music
  if (G.state === 'playing') {
    const busy = G.customers.waitingCount();
    const style = M.music || ui.jukeboxStyle || (tutorial.active ? 'calm' : day.phase === 'closing' ? 'calm' : busy >= 5 ? 'rush' : 'diner');
    music.setStyle(style);
    music.intensity = clamp(busy / 6);
  } else if (G.state === 'dayEnd' || G.state === 'customize' || G.state === 'intro') music.setStyle('calm');
  else if (G.state === 'gameOver') music.setStyle('slowmo');
  audio.update(dt);
  G.post.update(dt);
  ui.update(dt);
  G.renderer.info.reset();
  syncShadows();
  G.post.render();
  G.input.endFrame();
  if (G.debug) { fpsAcc += rawDt; fpsN++; if (fpsAcc > 0.5) { const i = G.renderer.info.render; document.getElementById('dbg').textContent = `${Math.round(fpsN / fpsAcc)} fps · ${i.calls} calls · ${(i.triangles / 1000).toFixed(0)}k tris · ${G.quality}`; fpsAcc = 0; fpsN = 0; } }
}

boot().catch((e) => {
  console.error(e);
  const l = document.getElementById('loading');
  if (l) l.querySelector('.lt').textContent = 'Oops! Something broke: ' + e.message;
});
