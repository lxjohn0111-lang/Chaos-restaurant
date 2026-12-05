// Post-processing: MSAA render -> bloom -> grade (tone mapping + sRGB + event colour grading in ONE pass).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { G } from '../core/state.js';
import { damp } from '../core/util.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    saturation: { value: 1 }, contrast: { value: 1 }, brightness: { value: 0 }, bw: { value: 0 }, hue: { value: 0 },
    pixelate: { value: 0 }, chroma: { value: 0.0015 }, posterize: { value: 0 }, fisheye: { value: 0 }, mirror: { value: 0 },
    blurAmt: { value: 0 }, halftone: { value: 0 }, vignette: { value: 0.32 }, grain: { value: 0.035 },
    tint: { value: new THREE.Vector3(1, 1, 1) }, flash: { value: 0 }, flashColor: { value: new THREE.Vector3(1, 1, 1) },
    damage: { value: 0 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes;
    uniform float saturation, contrast, brightness, bw, hue, pixelate, chroma, posterize, fisheye, mirror, blurAmt, halftone, vignette, grain, flash, damage;
    uniform vec3 tint, flashColor;
    varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    // ACES filmic (same as three.js) + linear->sRGB, done here so we don't need a separate output pass
    vec3 gradeRRT(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
    vec3 gradeAces(vec3 c){
      const mat3 IM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
      const mat3 OM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
      c = IM * (c / 0.6); c = gradeRRT(c); return clamp(OM * c, 0.0, 1.0);
    }
    vec3 gradeSRGB(vec3 c){ return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
    vec3 px(vec2 uv){ return gradeSRGB(gradeAces(texture2D(tDiffuse, uv).rgb)); }
    vec3 hueShift(vec3 c, float a){ const vec3 k = vec3(0.57735); float ca = cos(a); return c*ca + cross(k,c)*sin(a) + k*dot(k,c)*(1.0-ca); }
    void main(){
      vec2 uv = vUv;
      if (mirror > 0.5) uv.x = 1.0 - uv.x;
      if (fisheye > 0.001) { vec2 c = uv - 0.5; float r2 = dot(c,c); uv = 0.5 + c * (1.0 - fisheye + fisheye * 2.2 * r2) / (1.0 - fisheye*0.45); }
      if (pixelate > 1.0) { vec2 px = uRes / pixelate; uv = (floor(uv * px) + 0.5) / px; }
      vec3 col;
      if (chroma > 0.0001) {
        vec2 off = (uv - 0.5) * chroma * 2.0;
        col = vec3(px(uv + off).r, px(uv).g, px(uv - off).b);
      } else col = px(uv);
      if (blurAmt > 0.001) {
        vec3 acc = col; float b = blurAmt * 0.01;
        for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398; acc += px(uv + vec2(cos(a), sin(a)) * b); acc += px(uv + vec2(cos(a), sin(a)) * b * 2.0); }
        col = acc / 17.0;
      }
      col = (col - 0.5) * contrast + 0.5 + brightness;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, saturation);
      if (abs(hue) > 0.001) col = hueShift(col, hue);
      col *= tint;
      vec3 sepia = vec3(l) * vec3(1.07, 1.0, 0.86);
      col = mix(col, sepia, bw);
      if (posterize > 0.5) col = floor(col * posterize + 0.5) / posterize;
      if (halftone > 0.01) {
        vec2 p = gl_FragCoord.xy / 5.0; vec2 g = fract(p) - 0.5;
        float dotR = (1.0 - l) * 0.75; float d = smoothstep(dotR, dotR - 0.12, length(g));
        col = mix(col, col * (0.55 + 0.45 * (1.0 - d)), halftone);
      }
      vec2 vc = vUv - 0.5;
      col *= 1.0 - vignette * smoothstep(0.25, 0.85, length(vc * vec2(1.25, 1.0)) * 1.25);
      col = mix(col, vec3(0.8, 0.0, 0.0), damage * smoothstep(0.2, 0.75, length(vc)));
      col += (rnd(vUv * uRes + fract(uTime) * 100.0) - 0.5) * grain;
      col = mix(col, flashColor, flash);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`
};

export class Post {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.enabled = true;
    this.flash = 0; this.flashColor = new THREE.Vector3(1, 1, 1); this.damage = 0;
    this.build(quality);
  }
  build(quality) {
    const r = this.renderer;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    if (this.composer) this.composer.dispose && this.composer.dispose();
    const samples = quality === 'high' ? 4 : quality === 'medium' ? 2 : 0;
    // HDR target where the GPU can render to half-float (almost everywhere); 8-bit fallback for old phones
    const hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, samples });
    this.composer = new EffectComposer(r, rt);
    this.composer.setPixelRatio(1);
    this.composer.setSize(size.x, size.y);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = null;
    if (quality !== 'low') {
      const div = quality === 'high' ? 2 : 4; // medium: quarter-resolution bloom (much cheaper, looks the same)
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / div, size.y / div), 0.6, 0.42, 1.6);
      const bs = this.bloom.setSize.bind(this.bloom); // (UnrealBloomPass always halves the size it's given)
      this.bloom.setSize = (w, h) => bs(Math.round(w * 2 / div), Math.round(h * 2 / div));
      this.composer.addPass(this.bloom);
    }
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.cur = { ...G.mods ? G.mods.grade : {} };
  }
  setSize(w, h) {
    this.composer.setSize(w, h);
    this.grade.uniforms.uRes.value.set(w, h);
  }
  doFlash(amount = 0.8, color = [1, 1, 1]) { this.flash = Math.max(this.flash, amount); this.flashColor.set(...color); }
  hurt(amount = 0.6) { this.damage = Math.max(this.damage, amount); }
  update(dt) {
    const g = G.mods.grade;
    const U = this.grade.uniforms;
    const k = 4;
    for (const key of ['saturation', 'contrast', 'brightness', 'bw', 'hue', 'chroma', 'fisheye', 'blur', 'halftone', 'vignette', 'grain']) {
      const uname = key === 'blur' ? 'blurAmt' : key;
      U[uname].value = damp(U[uname].value, g[key], k, dt);
    }
    U.pixelate.value = g.pixelate; U.posterize.value = g.posterize; U.mirror.value = g.mirror;
    U.tint.value.set(damp(U.tint.value.x, g.tint[0], k, dt), damp(U.tint.value.y, g.tint[1], k, dt), damp(U.tint.value.z, g.tint[2], k, dt));
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.damage = Math.max(0, this.damage - dt * 1.2);
    U.flash.value = this.flash; U.flashColor.value.copy(this.flashColor);
    U.damage.value = this.damage;
    U.uTime.value = G.time;
  }
  render() { this.composer.render(); }
}
