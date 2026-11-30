// The global game context. Every system registers itself here so modules
// can talk to each other without tangled imports.
export const G = {
  scene: null, camera: null, renderer: null, post: null,
  audio: null, ui: null, fx: null, world: null, player: null, input: null,
  items: null, stations: null, customers: null, hazards: null, events: null,
  day: null, prog: null, tutorial: null, sdk: null, save: null, interact: null,

  state: 'loading', // loading | intro | playing | paused | customize | dayEnd | gameOver
  time: 0,          // real seconds since boot
  gameTime: 0,      // simulated seconds (affected by pause)
  dt: 0,
  hitboxes: [],     // raycast targets (invisible meshes with userData.ia)
  colliders: [],    // 2D colliders for player/NPC: {type:'box',minX,maxX,minZ,maxZ} | {type:'circle',x,z,r}
  boxes3D: [],      // 3D AABBs for item physics: {min:Vector3,max:Vector3}
  surfaces: [],     // placement surfaces
  mods: null,       // per-frame global modifiers (recomputed by events)
  quality: 'high',
  debug: false
};

export function defaultMods() {
  return {
    timeScale: 1,          // world simulation speed (bullet-time etc)
    npcSpeed: 1,
    npcScale: 1,
    headScale: 1,
    gravity: 1,
    patienceMul: 1,        // >1 = patience drains faster
    tipMul: 1,
    payMul: 1,
    spawnMul: 1,           // customer spawn rate
    cookMul: { grill: 1, pan: 1, fryer: 1, coffee: 1 },
    lights: 1,             // interior light multiplier
    flashlight: false,
    fog: 0,
    playerSpeed: 1,
    slippery: 0,           // extra floor slipperiness
    burntPreferred: false,
    patienceFrozen: false,
    dance: false,
    cower: false,
    chipmunk: false,
    eyeGlow: false,
    music: null,           // override music style
    camShake: 0,
    grade: {
      saturation: 1.06, contrast: 1.05, brightness: 0, bw: 0, hue: 0, pixelate: 0, chroma: 0.0015,
      posterize: 0, fisheye: 0, mirror: 0, blur: 0, halftone: 0, vignette: 0.32, grain: 0.035,
      tint: [1, 1, 1]
    },
    discoLights: false,
    zombieTint: false
  };
}
