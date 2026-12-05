// Shared materials + the custom shader-injected ones (cooking meat, jelly NPCs, outlines).
import * as THREE from 'three';
import { brushedMetal, meatTex } from './textures.js';
import { G } from '../core/state.js';

// Physical-material factory. On "lite" (phones / weak GPUs) it hands back a plain
// MeshStandardMaterial instead: same look minus clearcoat/sheen, a cheaper shader,
// and it shares compiled programs with the standard materials (= faster loading).
const PHYS_ONLY = ['clearcoat', 'clearcoatRoughness', 'clearcoatMap', 'clearcoatRoughnessMap', 'clearcoatNormalMap', 'clearcoatNormalScale',
  'sheen', 'sheenColor', 'sheenRoughness', 'sheenColorMap', 'sheenRoughnessMap', 'ior', 'reflectivity', 'iridescence', 'iridescenceIOR',
  'iridescenceThicknessRange', 'iridescenceMap', 'iridescenceThicknessMap', 'transmission', 'transmissionMap', 'thickness', 'thicknessMap',
  'attenuationDistance', 'attenuationColor', 'specularIntensity', 'specularColor', 'specularIntensityMap', 'specularColorMap',
  'anisotropy', 'anisotropyRotation', 'anisotropyMap', 'dispersion'];
export function PhysMat(params = {}) {
  if (!G.lite) return new THREE.MeshPhysicalMaterial(params);
  const p = { ...params };
  for (const k of PHYS_ONLY) delete p[k];
  return new THREE.MeshStandardMaterial(p);
}

const cache = new Map();

export function mat(color, o = {}) {
  const key = JSON.stringify([color, o]);
  if (cache.has(key)) return cache.get(key);
  const P = o.physical && !G.lite ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new P({
    color: new THREE.Color(color),
    roughness: o.rough ?? 0.6,
    metalness: o.metal ?? 0,
    side: o.side ?? THREE.FrontSide
  });
  if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
  if (o.transparent) { m.transparent = true; m.opacity = o.opacity ?? 0.5; m.depthWrite = o.depthWrite ?? false; }
  if (o.physical && !G.lite) {
    if (o.clearcoat) { m.clearcoat = o.clearcoat; m.clearcoatRoughness = o.ccr ?? 0.1; }
    if (o.sheen) { m.sheen = o.sheen; m.sheenColor = new THREE.Color(o.sheenColor || '#fff'); m.sheenRoughness = o.sheenRough ?? 0.5; }
    if (o.ior) m.ior = o.ior;
  }
  if (o.map) m.map = o.map;
  if (o.normalMap) { m.normalMap = o.normalMap; m.normalScale = new THREE.Vector2(o.ns ?? 1, o.ns ?? 1); }
  if (o.roughnessMap) m.roughnessMap = o.roughnessMap;
  if (o.vertexColors) m.vertexColors = true;
  if (o.flat) m.flatShading = true;
  if (o.envInt !== undefined) m.envMapIntensity = o.envInt;
  m.name = o.name || color;
  cache.set(key, m);
  return m;
}

// Commonly used
export const M = {};
export function initMaterials() {
  M.steel = new THREE.MeshStandardMaterial({ color: '#c8ccd2', metalness: 0.8, roughness: 0.42, map: brushedMetal('#c9ccd1') });
  M.steelDark = new THREE.MeshStandardMaterial({ color: '#7a7f86', metalness: 0.8, roughness: 0.4, map: brushedMetal('#9a9ea4') });
  // brushed steel gets world-scale box-projected UVs when baked (1 texture tile per 0.8 m), so the brush lines have
  // the same size on a 6 m counter top, a door and a 4 cm edge instead of being stretched / squashed per face
  M.steel.userData.boxUV = 0.8; M.steelDark.userData.boxUV = 0.8;
  M.chrome = mat('#e8ecf0', { metal: 1, rough: 0.12 });
  M.blackMetal = mat('#2a2b2e', { metal: 0.6, rough: 0.45 });
  M.rubber = mat('#1d1d1f', { rough: 0.9 });
  M.whitePlastic = mat('#f4f2ec', { rough: 0.35 });
  M.ceramic = mat('#fbfaf6', { physical: true, rough: 0.18, clearcoat: 0.8 });
  M.glass = PhysMat({ color: '#dff3ff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false, clearcoat: 1, envMapIntensity: 1.5 });
  M.glassDark = PhysMat({ color: '#9fc6d8', roughness: 0.05, transparent: true, opacity: 0.35, depthWrite: false, envMapIntensity: 1.2 });
  M.paperWhite = mat('#fbf8f1', { rough: 0.85 });
  M.invisible = new THREE.MeshBasicMaterial({ visible: false });
  M.shadowBlob = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.25, depthWrite: false });
  return M;
}

// ---------- Patty / cookable meat shader ----------
// cookA = side facing object +Y, cookB = side facing object -Y.
export function makePattyMaterial(u) {
  const m = new THREE.MeshStandardMaterial({ map: meatTex(), roughness: 0.6, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCookA = u.cookA;
    sh.uniforms.uCookB = u.cookB;
    sh.uniforms.uKind = u.kind; // 0 beef, 1 sausage
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vNY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNY = normal.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vNY;\nuniform float uCookA;\nuniform float uCookB;\nuniform float uKind;\nfloat gCook;')
      .replace('#include <map_fragment>', `
        vec4 det = texture2D(map, vMapUv);
        float side = smoothstep(-0.35, 0.35, vNY);
        float c = mix(uCookB, uCookA, side);
        gCook = c;
        vec3 raw = mix(vec3(0.80, 0.26, 0.30), vec3(0.96, 0.78, 0.76), smoothstep(0.2, 0.7, det.g));
        vec3 cooked = vec3(0.40, 0.21, 0.10) * (0.7 + 0.6 * det.b);
        if (uKind > 0.5) { raw = mix(vec3(0.93, 0.62, 0.55), vec3(0.98, 0.8, 0.75), det.g*0.5); cooked = vec3(0.62, 0.28, 0.14) * (0.8 + 0.4 * det.b); }
        vec3 burnt = vec3(0.07, 0.05, 0.045) * (0.8 + 0.4 * det.b);
        vec3 col = mix(raw, cooked, smoothstep(0.1, 1.0, c));
        col = mix(col, burnt, smoothstep(1.25, 2.1, c));
        float marks = det.r * smoothstep(0.45, 1.0, c) * smoothstep(0.55, 0.9, abs(vNY));
        col = mix(col, col * 0.28, marks);
        // seared crust on the rim
        col *= mix(1.0, 0.82, smoothstep(0.3, 1.0, c) * (1.0 - abs(vNY)));
        diffuseColor.rgb = col;
      `)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        roughnessFactor = mix(0.35, 0.72, clamp(gCook, 0.0, 1.0));
        roughnessFactor = mix(roughnessFactor, 0.95, smoothstep(1.3, 2.0, gCook));
      `);
  };
  m.customProgramCacheKey = () => 'patty_v1';
  return m;
}

// ---------- Melting cheese (vertex drape) ----------
export function makeCheeseMaterial(u, map) {
  const m = PhysMat({ color: '#ffc23a', roughness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.3, map, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMelt = u.melt;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uMelt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float rr = length(position.xz);
        float drape = smoothstep(0.05, 0.15, rr);
        transformed.y -= uMelt * drape * drape * 0.06;
        transformed.xz *= 1.0 + uMelt * 0.04;
        transformed.y += uMelt * sin(position.x * 80.0) * 0.002 * drape;`);
  };
  m.customProgramCacheKey = () => 'cheese_v1';
  return m;
}

// ---------- Jelly NPC body ----------
export function makeJellyMaterial(color, opts = {}) {
  const u = opts.u || {
    uTime: { value: 0 },
    uJiggle: { value: new THREE.Vector3() },
    uWobble: { value: 0.006 },
    uHeight: { value: 1 },
    uRim: { value: new THREE.Color(opts.rim || '#ffffff') },
    uRimStr: { value: opts.rimStr ?? 0.55 },
    uGlow: { value: opts.glow ?? 0.12 }
  };
  const m = PhysMat({
    color: new THREE.Color(color),
    roughness: opts.rough ?? 0.28,
    metalness: opts.metal ?? 0,
    clearcoat: opts.clearcoat ?? 1,
    clearcoatRoughness: 0.12,
    sheen: opts.sheen ?? 0.3,
    sheenColor: new THREE.Color('#ffffff'),
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
    depthWrite: opts.transparent ? false : true,
    vertexColors: !!opts.vertexColors
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uJiggle;\nuniform float uWobble;\nuniform float uHeight;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float hh = clamp(position.y / uHeight, 0.0, 1.0);
        transformed += uJiggle * hh * hh;
        float w = sin(uTime * 6.0 + position.y * 9.0 + position.x * 4.0) * cos(uTime * 4.7 + position.z * 7.0 + position.y * 3.0);
        transformed += normal * w * uWobble * (0.4 + hh);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;\nuniform float uRimStr;\nuniform float uGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float ndv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += uRim * pow(1.0 - ndv, 2.6) * uRimStr;
        totalEmissiveRadiance += diffuseColor.rgb * uGlow * (0.6 + 0.4 * ndv);`);
  };
  m.customProgramCacheKey = () => 'jelly_v1' + (opts.vertexColors ? 'vc' : '');
  m.userData.u = u;
  return m;
}

// ---------- Outline (inverted hull) ----------
export function makeOutlineMaterial(color = '#ffffff', width = 0.012) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uWidth: { value: width }, uAlpha: { value: 1 } },
    vertexShader: `
      uniform float uWidth;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        float d = clamp(-mv.z, 0.3, 8.0);
        mv.xyz += n * uWidth * d * 0.25;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uAlpha; void main(){ gl_FragColor = vec4(uColor, uAlpha); }`,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false
  });
}

// Toggle a hull outline on a group (lazy-creates outline children).
export function setOutline(root, outlineMat, on) {
  if (!root) return;
  const key = outlineMat.uuid;
  if (on && !root.userData['ol_' + key]) {
    const list = [];
    root.traverse((o) => {
      if (!o.isMesh || o.userData.isOutline || o.userData.noOutline || o.isInstancedMesh) return;
      if (o.material === M.invisible || (o.material && o.material.visible === false)) return;
      if (o.material && o.material.transparent && o.material.opacity < 0.3) return;
      const h = new THREE.Mesh(o.geometry, outlineMat);
      h.userData.isOutline = true;
      h.castShadow = false; h.receiveShadow = false;
      h.renderOrder = -1;
      h.frustumCulled = o.frustumCulled;
      list.push([o, h]);
    });
    for (const [o, h] of list) o.add(h);
    root.userData['ol_' + key] = list.map((x) => x[1]);
  }
  const hulls = root.userData['ol_' + key];
  if (hulls) for (const h of hulls) h.visible = on;
}
