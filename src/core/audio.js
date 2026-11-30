// Fully procedural audio: synthesized SFX, gibberish voices, ambience loops and an adaptive music sequencer.
import { G } from './state.js';
import { clamp, rand, pick } from './util.js';
import sdk from './sdk.js';

const A = {
  ctx: null, master: null, sfx: null, music: null, amb: null, reverb: null, revSend: null,
  noiseBuf: null, ready: false, vol: { music: 0.6, sfx: 0.8 },
  loops: {}, listener: { x: 0, z: 0, yaw: 0 }
};

function mkNoise(ctx, sec = 2) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function mkImpulse(ctx, sec = 1.6, decay = 3) {
  const len = ctx.sampleRate * sec;
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
  return b;
}

export const audio = {
  get ctx() { return A.ctx; },
  init() {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    A.ctx = ctx;
    A.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    A.master.connect(comp); comp.connect(ctx.destination);
    A.sfx = ctx.createGain(); A.music = ctx.createGain(); A.amb = ctx.createGain();
    A.sfx.connect(A.master); A.music.connect(A.master); A.amb.connect(A.master);
    A.reverb = ctx.createConvolver(); A.reverb.buffer = mkImpulse(ctx);
    A.revSend = ctx.createGain(); A.revSend.gain.value = 0.25;
    A.revSend.connect(A.reverb); A.reverb.connect(A.master);
    A.noiseBuf = mkNoise(ctx);
    A.ready = true;
    this.setVolumes(A.vol.music, A.vol.sfx);
    this.applyMute();
    music.start();
  },
  setVolumes(m, s) {
    A.vol.music = m; A.vol.sfx = s;
    if (!A.ready) return;
    A.music.gain.value = m * 0.55;
    A.sfx.gain.value = s;
    A.amb.gain.value = s * 0.6;
  },
  applyMute() {
    if (!A.ready) return;
    const muted = sdk.muted || sdk.adPlaying || G.state === 'adbreak';
    A.master.gain.setTargetAtTime(muted ? 0 : 1, A.ctx.currentTime, 0.05);
    if (sdk.adPlaying) A.ctx.suspend && A.ctx.suspend(); else if (A.ctx.state === 'suspended') A.ctx.resume();
  },
  setListener(x, z, yaw) { A.listener.x = x; A.listener.z = z; A.listener.yaw = yaw; },

  // spatial helper: returns [gainMul, pan]
  spatial(pos, range = 14) {
    if (!pos) return [1, 0];
    const dx = pos.x - A.listener.x, dz = pos.z - A.listener.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    const g = clamp(1 - d / range, 0, 1);
    const ang = Math.atan2(dx, dz) - (A.listener.yaw + Math.PI);
    const pan = clamp(Math.sin(-ang) * 0.8, -1, 1);
    return [0.25 + 0.75 * g * g, pan];
  },

  out(pos, gain = 1, reverb = 0.15) {
    const ctx = A.ctx;
    const g = ctx.createGain();
    const [gm, pan] = this.spatial(pos);
    g.gain.value = gain * gm;
    let node = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(A.sfx);
    if (reverb > 0) { const r = ctx.createGain(); r.gain.value = reverb; node.connect(r); r.connect(A.revSend); }
    return g;
  },

  tone(freq, dur, { type = 'sine', gain = 0.3, attack = 0.005, slide = 0, pos = null, delay = 0, reverb = 0.12, detune = 0 } = {}) {
    if (!A.ready) return;
    const ctx = A.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const e = ctx.createGain();
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(gain, t + attack); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e); e.connect(this.out(pos, 1, reverb));
    o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, { gain = 0.3, type = 'bandpass', freq = 1000, q = 1, attack = 0.002, slideTo = 0, pos = null, delay = 0, reverb = 0.1 } = {}) {
    if (!A.ready) return;
    const ctx = A.ctx, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = A.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const e = ctx.createGain();
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(gain, t + attack); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(e); e.connect(this.out(pos, 1, reverb));
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },

  // Named sound effects
  play(name, o = {}) {
    if (!A.ready) return;
    const pos = o.pos || null;
    const p = o.pitch || 1;
    switch (name) {
      case 'pickup': this.tone(500 * p, 0.09, { type: 'sine', gain: 0.25, slide: 1.8, pos }); break;
      case 'place': this.tone(320 * p, 0.12, { type: 'sine', gain: 0.3, slide: 0.55, pos }); this.noise(0.03, { freq: 2500, gain: 0.08, pos }); break;
      case 'stack': this.tone(260 * p, 0.14, { type: 'triangle', gain: 0.35, slide: 0.6, pos }); this.noise(0.06, { freq: 900, q: 2, gain: 0.18, pos, slideTo: 300 }); break;
      case 'squish': this.noise(0.12, { freq: 700 * p, q: 3, gain: 0.25, pos, slideTo: 200 }); this.tone(180 * p, 0.1, { type: 'sine', gain: 0.2, slide: 0.5, pos }); break;
      case 'chop': this.noise(0.05, { freq: 3000, q: 1, gain: 0.35, pos }); this.tone(160 * p, 0.08, { type: 'square', gain: 0.12, slide: 0.4, pos }); this.tone(900 * p, 0.05, { type: 'triangle', gain: 0.08, pos }); break;
      case 'flip': this.noise(0.18, { freq: 1200, q: 0.8, gain: 0.25, pos, slideTo: 3000 }); this.tone(400, 0.15, { type: 'sine', gain: 0.15, slide: 2, pos }); this.noise(0.4, { type: 'highpass', freq: 4000, gain: 0.25, pos, delay: 0.2 }); break;
      case 'sizzleBurst': this.noise(0.6, { type: 'highpass', freq: 3500, gain: 0.3, pos, attack: 0.01 }); break;
      case 'ding': [1, 2.76, 5.4].forEach((m, i) => this.tone(1320 * p * m, 1.2 / (i + 1), { type: 'sine', gain: 0.18 / (i + 1), pos, reverb: 0.3 })); break;
      case 'perfect': [0, 4, 7, 12].forEach((n, i) => this.tone(660 * Math.pow(2, n / 12) * p, 0.25, { type: 'triangle', gain: 0.16, delay: i * 0.06, reverb: 0.3 })); this.play('ding', { pitch: 1.5 }); break;
      case 'cash': this.tone(1800, 0.5, { type: 'sine', gain: 0.18, reverb: 0.3 }); this.tone(2400, 0.5, { type: 'sine', gain: 0.12, delay: 0.08, reverb: 0.3 }); this.noise(0.15, { freq: 6000, gain: 0.15, delay: 0.02 }); this.noise(0.25, { freq: 3500, q: 4, gain: 0.12, delay: 0.1 }); break;
      case 'coin': this.tone(988 * p, 0.08, { type: 'square', gain: 0.07 }); this.tone(1319 * p, 0.22, { type: 'square', gain: 0.07, delay: 0.07 }); break;
      case 'whoosh': this.noise(0.25, { freq: 400, q: 1.2, gain: 0.3, slideTo: 2200, pos }); break;
      case 'bonk': this.tone(520 * p, 0.18, { type: 'sine', gain: 0.4, slide: 0.45, pos }); this.noise(0.04, { freq: 1800, gain: 0.25, pos }); this.tone(1200, 0.06, { type: 'triangle', gain: 0.1, pos }); break;
      case 'slip': this.tone(1400, 0.7, { type: 'sine', gain: 0.22, slide: 0.25, pos, attack: 0.02 }); this.tone(1420, 0.7, { type: 'sine', gain: 0.1, slide: 0.25, pos }); break;
      case 'boing': this.tone(180, 0.5, { type: 'sine', gain: 0.3, slide: 3, pos }); break;
      case 'thud': this.tone(90, 0.3, { type: 'sine', gain: 0.5, slide: 0.5, pos }); this.noise(0.15, { type: 'lowpass', freq: 400, gain: 0.4, pos }); break;
      case 'splat': this.noise(0.25, { type: 'lowpass', freq: 1200, gain: 0.45, slideTo: 200, pos }); this.tone(140, 0.2, { slide: 0.5, gain: 0.2, pos }); break;
      case 'pop': this.tone(800 * p, 0.06, { gain: 0.25, slide: 2.5, pos }); break;
      case 'glug': for (let i = 0; i < 3; i++) this.tone(200 + i * 60, 0.08, { gain: 0.2, slide: 1.6, delay: i * 0.09, pos }); break;
      case 'crack': this.noise(0.05, { freq: 4000, q: 2, gain: 0.4, pos }); this.noise(0.08, { freq: 1800, q: 3, gain: 0.25, pos, delay: 0.03 }); this.play('squish', { pos, pitch: 1.5 }); break;
      case 'bell': [1, 2.4, 3.9].forEach((m, i) => this.tone(1046 * m, 1.6 / (i + 1), { gain: 0.15 / (i + 1), pos, reverb: 0.4 })); [1, 2.4].forEach((m, i) => this.tone(1318 * m, 1.4 / (i + 1), { gain: 0.12 / (i + 1), pos, delay: 0.18, reverb: 0.4 })); break;
      case 'door': this.noise(0.4, { type: 'lowpass', freq: 600, gain: 0.25, pos }); this.tone(120, 0.3, { type: 'triangle', gain: 0.15, slide: 0.8, pos }); break;
      case 'spray': this.noise(0.12, { type: 'highpass', freq: 2500, gain: 0.25, pos, attack: 0.02 }); break;
      case 'extinguish': this.noise(0.8, { type: 'highpass', freq: 1500, gain: 0.4, pos, slideTo: 6000 }); this.tone(300, 0.6, { slide: 0.4, gain: 0.15, pos }); break;
      case 'squeak': this.tone(1800 * p, 0.12, { type: 'sine', gain: 0.12, slide: 1.3, pos }); break;
      case 'scrub': this.noise(0.1, { freq: 1500 + Math.random() * 1000, q: 3, gain: 0.2, pos }); if (Math.random() < 0.4) this.play('squeak', { pos, pitch: rand(0.8, 1.3) }); break;
      case 'fanfare': [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => this.tone(523 * Math.pow(2, n / 12), 0.3, { type: 'square', gain: 0.07, delay: i * 0.09, reverb: 0.3 })); [0, 4, 7, 12].forEach((n, i) => this.tone(523 * Math.pow(2, n / 12), 0.8, { type: 'triangle', gain: 0.1, delay: 0.63, reverb: 0.4 })); break;
      case 'levelup': [0, 4, 7, 11, 12, 16, 19, 24].forEach((n, i) => this.tone(392 * Math.pow(2, n / 12), 0.35, { type: 'triangle', gain: 0.14, delay: i * 0.07, reverb: 0.35 })); this.play('cash'); break;
      case 'error': this.tone(180, 0.15, { type: 'square', gain: 0.1 }); this.tone(140, 0.2, { type: 'square', gain: 0.1, delay: 0.12 }); break;
      case 'ui': this.tone(700, 0.05, { type: 'triangle', gain: 0.12 }); break;
      case 'uihover': this.tone(1100, 0.03, { type: 'sine', gain: 0.05 }); break;
      case 'scratch': this.noise(0.3, { freq: 1500, q: 2, gain: 0.35, slideTo: 300 }); this.noise(0.2, { freq: 600, q: 2, gain: 0.3, delay: 0.25, slideTo: 2000 }); break;
      case 'alert': [0, 0.18].forEach((d) => { this.tone(880, 0.15, { type: 'square', gain: 0.08, delay: d }); this.tone(660, 0.15, { type: 'square', gain: 0.08, delay: d + 0.09 }); }); break;
      case 'stinger_weird': this.play('scratch'); this.tone(220, 0.6, { type: 'sawtooth', gain: 0.06, slide: 0.5, delay: 0.3 }); break;
      case 'stinger_good': [0, 7, 12].forEach((n, i) => this.tone(660 * Math.pow(2, n / 12), 0.4, { type: 'triangle', gain: 0.12, delay: i * 0.08, reverb: 0.4 })); break;
      case 'stinger_bad': [0, -1, -2, -6].forEach((n, i) => this.tone(330 * Math.pow(2, n / 12), 0.35, { type: 'sawtooth', gain: 0.07, delay: i * 0.22 })); break;
      case 'sadtrombone': [0, -1, -2, -3].forEach((n, i) => this.tone(233 * Math.pow(2, n / 12), i === 3 ? 1.0 : 0.3, { type: 'sawtooth', gain: 0.08, delay: i * 0.32, slide: i === 3 ? 0.94 : 1 })); break;
      case 'theremin': this.tone(rand(500, 800), 1.2, { type: 'sine', gain: 0.12, slide: rand(0.6, 1.6), pos, attack: 0.15 }); break;
      case 'ghost': this.tone(300, 1.6, { type: 'sine', gain: 0.15, slide: 1.6, pos, attack: 0.3, reverb: 0.6 }); this.tone(305, 1.6, { type: 'sine', gain: 0.1, slide: 1.55, pos, attack: 0.3, reverb: 0.6 }); break;
      case 'honk': this.tone(330, 0.25, { type: 'square', gain: 0.15, slide: 1.25, pos }); this.tone(332, 0.25, { type: 'sawtooth', gain: 0.08, slide: 1.25, pos }); break;
      case 'moo': this.tone(140, 0.8, { type: 'sawtooth', gain: 0.12, slide: 0.8, pos, attack: 0.1 }); break;
      case 'baa': for (let i = 0; i < 5; i++) this.tone(420, 0.12, { type: 'sawtooth', gain: 0.1, delay: i * 0.1, pos }); break;
      case 'quack': this.tone(500, 0.15, { type: 'sawtooth', gain: 0.12, slide: 0.6, pos }); break;
      case 'cluck': this.tone(700, 0.06, { type: 'square', gain: 0.08, slide: 0.6, pos }); this.tone(900, 0.08, { type: 'square', gain: 0.08, slide: 0.5, pos, delay: 0.08 }); break;
      case 'squeakAnimal': this.tone(2400, 0.08, { type: 'sine', gain: 0.1, slide: 1.4, pos }); this.tone(2600, 0.06, { type: 'sine', gain: 0.08, slide: 1.3, pos, delay: 0.1 }); break;
      case 'meow': this.tone(600, 0.5, { type: 'sawtooth', gain: 0.08, slide: 1.4, pos, attack: 0.05 }); break;
      case 'roar': this.noise(0.9, { type: 'lowpass', freq: 500, gain: 0.5, slideTo: 150, pos, attack: 0.05 }); this.tone(90, 0.9, { type: 'sawtooth', gain: 0.2, slide: 0.6, pos }); break;
      case 'explosion': this.noise(1.2, { type: 'lowpass', freq: 1200, gain: 0.8, slideTo: 60, pos, attack: 0.005 }); this.tone(60, 0.8, { gain: 0.5, slide: 0.5, pos }); break;
      case 'zap': this.tone(1500, 0.25, { type: 'sawtooth', gain: 0.1, slide: 0.2, pos }); break;
      case 'magic': [0, 3, 7, 10, 14, 17].forEach((n, i) => this.tone(880 * Math.pow(2, n / 12), 0.3, { type: 'sine', gain: 0.08, delay: i * 0.05, reverb: 0.5, pos })); break;
      case 'applause': for (let i = 0; i < 40; i++) this.noise(0.05, { freq: rand(1500, 4000), q: 1.5, gain: 0.12, delay: rand(0, 1.8) }); break;
      case 'phone': for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) { this.tone(440, 0.04, { type: 'square', gain: 0.05, delay: k * 0.6 + i * 0.04, pos }); this.tone(480, 0.04, { type: 'square', gain: 0.05, delay: k * 0.6 + i * 0.04, pos }); } break;
      case 'alarm': for (let i = 0; i < 3; i++) this.tone(3100, 0.12, { type: 'square', gain: 0.07, delay: i * 0.2, pos }); break;
      case 'yeehaw': this.babble({ pitch: 0.8, n: 4, pos, mood: 'happy' }); break;
      case 'buzz': this.tone(220, 0.3, { type: 'sawtooth', gain: 0.04, pos, detune: rand(-30, 30) }); break;
      case 'drop': this.tone(600, 0.25, { type: 'sine', gain: 0.2, slide: 0.3, pos }); break;
      case 'rumble': this.noise(1.5, { type: 'lowpass', freq: 120, gain: 0.7, pos, attack: 0.1 }); break;
      case 'step': this.noise(0.05, { type: 'lowpass', freq: 500 * p, gain: 0.1, attack: 0.003, reverb: 0.05 }); break;
      case 'jump': this.tone(300, 0.15, { gain: 0.1, slide: 1.8 }); break;
      case 'land': this.noise(0.08, { type: 'lowpass', freq: 400, gain: 0.25 }); break;
      case 'hiccup': this.tone(900, 0.07, { gain: 0.15, slide: 1.6, pos }); break;
      case 'snore': this.noise(0.9, { type: 'lowpass', freq: 300, gain: 0.25, pos, attack: 0.4 }); break;
      case 'sneeze': this.noise(0.12, { freq: 2000, q: 1, gain: 0.3, pos, delay: 0.35 }); this.tone(600, 0.35, { slide: 1.5, gain: 0.08, pos }); break;
      case 'brew': this.play('glug', { pos }); this.noise(1.0, { type: 'highpass', freq: 3000, gain: 0.08, pos }); break;
      case 'blend': this.tone(110, 1.8, { type: 'sawtooth', gain: 0.08, pos, slide: 1.4, attack: 0.1 }); this.noise(1.8, { freq: 900, gain: 0.08, pos, attack: 0.1 }); break;
      case 'trash': this.noise(0.25, { freq: 800, gain: 0.3, pos, slideTo: 200 }); this.tone(200, 0.15, { type: 'triangle', gain: 0.15, delay: 0.1, pos, slide: 0.5 }); break;
      case 'lidpop': this.tone(1200, 0.05, { gain: 0.15, pos }); this.noise(0.03, { freq: 5000, gain: 0.1, pos }); break;
      case 'tick': this.tone(2000, 0.02, { type: 'square', gain: 0.04 }); break;
      case 'clang': [1, 2.3, 3.7, 5.1].forEach((m, i) => this.tone(420 * m * p, 0.6 / (i + 1), { type: 'triangle', gain: 0.18 / (i + 1), pos, reverb: 0.3 })); break;
      case 'meteor': this.noise(2, { freq: 3000, q: 1, gain: 0.3, slideTo: 200 }); break;
      case 'flashbulb': this.noise(0.1, { type: 'highpass', freq: 5000, gain: 0.2, pos }); this.tone(3000, 0.2, { gain: 0.05, slide: 0.3, pos }); break;
      default: break;
    }
  },

  // Gibberish voice: "Animal Crossing"-style syllables with formant filtering
  babble({ pitch = 1, n = 6, pos = null, mood = 'neutral', robot = false } = {}) {
    if (!A.ready || pitch <= 0) return;
    const ctx = A.ctx;
    const out = this.out(pos, 0.5, 0.12);
    let t = ctx.currentTime;
    const base = 180 * pitch * (mood === 'angry' ? 0.8 : mood === 'happy' ? 1.15 : 1) * (G.mods && G.mods.chipmunk ? 1.8 : 1);
    const vowels = [[700, 1200], [400, 2000], [300, 900], [600, 1700], [350, 2300]];
    for (let i = 0; i < n; i++) {
      const dur = (robot ? 0.08 : rand(0.06, 0.11)) * (mood === 'angry' ? 0.8 : 1);
      const o = ctx.createOscillator();
      o.type = robot ? 'square' : 'sawtooth';
      const f = base * Math.pow(2, (robot ? pick([0, 7, 12]) : rand(-3, 5)) / 12);
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * (mood === 'angry' ? 0.9 : rand(0.95, 1.12)), t + dur);
      const [f1, f2] = pick(vowels);
      const b1 = ctx.createBiquadFilter(); b1.type = 'bandpass'; b1.frequency.value = f1 * (pitch > 1.5 ? 1.3 : 1); b1.Q.value = 5;
      const b2 = ctx.createBiquadFilter(); b2.type = 'bandpass'; b2.frequency.value = f2; b2.Q.value = 6;
      const e = ctx.createGain();
      e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.9, t + 0.012); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(b1); o.connect(b2); b1.connect(e); b2.connect(e); e.connect(out);
      o.start(t); o.stop(t + dur + 0.02);
      t += dur + rand(0.01, 0.04);
    }
  },

  // Continuous loops with controllable gain: sizzle, fryer, fire, pour, spray, crowd, street
  loop(name) {
    if (!A.ready) return null;
    if (A.loops[name]) return A.loops[name];
    const ctx = A.ctx;
    const g = ctx.createGain(); g.gain.value = 0;
    const s = ctx.createBufferSource(); s.buffer = A.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter();
    let extra = null;
    if (name === 'sizzle') { f.type = 'highpass'; f.frequency.value = 2800; }
    else if (name === 'fryer') { f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.7; }
    else if (name === 'fire') { f.type = 'lowpass'; f.frequency.value = 900; }
    else if (name === 'pour') { f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 4; }
    else if (name === 'spray') { f.type = 'highpass'; f.frequency.value = 1800; }
    else if (name === 'street') { f.type = 'lowpass'; f.frequency.value = 400; }
    else if (name === 'hum') { f.type = 'lowpass'; f.frequency.value = 120; }
    else if (name === 'rain') { f.type = 'highpass'; f.frequency.value = 1200; }
    else if (name === 'wind') { f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 2; }
    s.connect(f); f.connect(g); g.connect(name === 'street' || name === 'hum' || name === 'rain' || name === 'wind' ? A.amb : A.sfx);
    s.start(0, Math.random());
    const L = { g, f, s, name, target: 0, crackle: 0 };
    A.loops[name] = L;
    return L;
  },
  setLoop(name, gain, filterFreq = null) {
    const L = this.loop(name);
    if (!L) return;
    L.g.gain.setTargetAtTime(gain, A.ctx.currentTime, 0.08);
    if (filterFreq) L.f.frequency.setTargetAtTime(filterFreq, A.ctx.currentTime, 0.05);
    L.target = gain;
  },
  update(dt) {
    if (!A.ready) return;
    // random crackles for sizzle/fire
    for (const k of ['sizzle', 'fire', 'fryer']) {
      const L = A.loops[k];
      if (L && L.target > 0.02 && Math.random() < dt * (k === 'fryer' ? 18 : 30) * L.target * 3) {
        if (k === 'fryer') this.tone(rand(200, 500), 0.04, { gain: 0.06 * L.target * 3, slide: 1.6, reverb: 0 });
        else this.noise(0.015, { freq: rand(2000, 6000), q: 2, gain: 0.25 * Math.min(1, L.target * 3), reverb: 0 });
      }
    }
    music.update();
  },
  stopAllLoops() { for (const k in A.loops) this.setLoop(k, 0); }
};

// ---------------- Music sequencer ----------------
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const STYLES = {
  diner: { bpm: 104, swing: 0.62, prog: [[62, 65, 69, 72], [67, 71, 74, 77], [60, 64, 67, 71], [57, 61, 64, 67]], bass: 'walk', drums: 'brush', lead: 'epiano', scale: [0, 2, 3, 5, 7, 9, 10], root: 62 },
  rush: { bpm: 132, swing: 0.58, prog: [[62, 65, 69, 72], [67, 71, 74, 77], [60, 64, 67, 71], [57, 61, 64, 67]], bass: 'walk', drums: 'swing', lead: 'organ', scale: [0, 2, 3, 5, 7, 9, 10], root: 62 },
  disco: { bpm: 120, swing: 0.5, prog: [[57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71]], bass: 'octave', drums: 'disco', lead: 'strings', scale: [0, 2, 3, 5, 7, 8, 10], root: 57 },
  spooky: { bpm: 80, swing: 0.5, prog: [[57, 60, 64], [58, 61, 65], [57, 60, 63], [56, 59, 63]], bass: 'drone', drums: 'none', lead: 'theremin', scale: [0, 1, 4, 5, 7, 8, 11], root: 57 },
  silent: { bpm: 150, swing: 0.5, prog: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]], bass: 'stride', drums: 'none', lead: 'piano', scale: [0, 2, 4, 5, 7, 9, 11], root: 60 },
  vapor: { bpm: 72, swing: 0.5, prog: [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [60, 64, 67, 71]], bass: 'slow', drums: 'lofi', lead: 'epiano', scale: [0, 2, 4, 7, 9], root: 65, detune: -25 },
  polka: { bpm: 168, swing: 0.5, prog: [[60, 64, 67], [67, 71, 74], [67, 71, 74], [60, 64, 67]], bass: 'oompah', drums: 'polka', lead: 'organ', scale: [0, 2, 4, 5, 7, 9, 11], root: 60 },
  tense: { bpm: 110, swing: 0.5, prog: [[57, 60, 64], [57, 60, 64], [58, 62, 65], [56, 60, 63]], bass: 'pulse', drums: 'tick', lead: 'pizz', scale: [0, 2, 3, 5, 7, 8, 11], root: 57 },
  rave: { bpm: 128, swing: 0.5, prog: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], bass: 'octave', drums: 'disco', lead: 'saw', scale: [0, 3, 5, 7, 10], root: 57 },
  calm: { bpm: 88, swing: 0.6, prog: [[65, 69, 72, 76], [62, 65, 69, 72], [67, 70, 74, 77], [60, 64, 67, 70]], bass: 'slow', drums: 'lofi', lead: 'epiano', scale: [0, 2, 4, 7, 9], root: 65 },
  slowmo: { bpm: 52, swing: 0.5, prog: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]], bass: 'drone', drums: 'none', lead: 'strings', scale: [0, 2, 3, 7, 8], root: 57 }
};

export const music = {
  style: 'calm', next: 0, step: 0, playing: false, intensity: 0, gainNode: null, _desired: 'calm', lastLead: 0,
  start() { this.playing = true; this.next = A.ctx.currentTime + 0.1; },
  setStyle(s) { if (STYLES[s]) this._desired = s; },
  update() {
    if (!A.ready || !this.playing) return;
    const ctx = A.ctx;
    if (this._desired !== this.style && this.step % 16 === 0) { this.style = this._desired; }
    const S = STYLES[this.style];
    const spb = 60 / (S.bpm * (G.mods && G.mods.timeScale < 0.9 && this.style !== 'slowmo' ? 0.8 : 1));
    while (this.next < ctx.currentTime + 0.15) {
      const st = this.step;
      const sixteenth = spb / 4;
      let t = this.next;
      if (st % 2 === 1) t += sixteenth * (S.swing - 0.5) * 2;
      this.playStep(S, st, t, spb);
      this.next += sixteenth;
      this.step = (this.step + 1) % 256;
    }
  },
  playStep(S, st, t, spb) {
    const bar = Math.floor(st / 16) % S.prog.length;
    const chord = S.prog[bar];
    const beat = st % 16;
    const out = A.music;
    const det = S.detune || 0;
    // drums
    const D = S.drums;
    if (D === 'brush' || D === 'swing') {
      if (beat % 4 === 0) this.hat(t, 0.05, 6000);
      if (beat % 8 === 6 || beat % 8 === 7) this.hat(t, 0.03, 7000);
      if (beat === 0 || beat === 10) this.kick(t, 0.5);
      if (beat === 4 || beat === 12) this.snare(t, D === 'brush' ? 0.12 : 0.2, D === 'brush');
      if (D === 'swing' && beat % 2 === 0) this.hat(t, 0.025, 9000);
    } else if (D === 'disco') {
      if (beat % 4 === 0) this.kick(t, 0.8);
      if (beat % 4 === 2) this.hat(t, 0.09, 8000, true);
      if (beat === 4 || beat === 12) this.snare(t, 0.25);
    } else if (D === 'lofi') {
      if (beat === 0 || beat === 7) this.kick(t, 0.5);
      if (beat === 8) this.snare(t, 0.15, true);
      if (beat % 2 === 0) this.hat(t, 0.02, 5000);
    } else if (D === 'polka') {
      if (beat % 8 === 0) this.kick(t, 0.6);
      if (beat % 8 === 4) this.snare(t, 0.2);
    } else if (D === 'tick') {
      if (beat % 2 === 0) this.hat(t, 0.04, 9000);
      if (beat % 8 === 0) this.kick(t, 0.4);
    }
    // bass
    const root = chord[0] - 24;
    const B = S.bass;
    if (B === 'walk' && beat % 4 === 0) { const steps = [0, 4, 7, 9]; this.bass(NOTE(root + steps[beat / 4] - (beat === 12 ? 1 : 0)), t, spb * 0.9, 0.5); }
    if (B === 'octave' && beat % 2 === 0) this.bass(NOTE(root + (beat % 4 === 2 ? 12 : 0)), t, spb * 0.4, 0.5);
    if (B === 'slow' && beat % 8 === 0) this.bass(NOTE(root), t, spb * 1.8, 0.45);
    if (B === 'drone' && beat === 0) this.bass(NOTE(root), t, spb * 4, 0.4, 'sine');
    if (B === 'stride') { if (beat % 4 === 0) this.piano(NOTE(root + (beat % 8 === 0 ? 0 : 7)), t, spb * 0.4, 0.2); if (beat % 4 === 2) chord.forEach((n) => this.piano(NOTE(n - 12), t, spb * 0.3, 0.08)); }
    if (B === 'oompah') { if (beat % 4 === 0) this.bass(NOTE(root + (beat % 8 === 0 ? 0 : 7)), t, spb * 0.4, 0.6, 'triangle'); if (beat % 4 === 2) chord.forEach((n) => this.organ(NOTE(n), t, spb * 0.3, 0.05)); }
    if (B === 'pulse' && beat % 2 === 0) this.bass(NOTE(root), t, spb * 0.3, 0.35);
    // chords
    const L = S.lead;
    if (beat === 0 || (beat === 8 && S.bpm < 100)) {
      if (L === 'epiano' || L === 'organ') chord.forEach((n, i) => (L === 'epiano' ? this.epiano : this.organ).call(this, NOTE(n), t + i * 0.012, spb * (L === 'organ' ? 1.8 : 3.5), 0.07, det));
      if (L === 'strings' || L === 'saw') chord.forEach((n) => this.pad(NOTE(n), t, spb * 3.8, 0.04, L === 'saw'));
      if (L === 'theremin') chord.forEach((n) => this.pad(NOTE(n - 12), t, spb * 3.8, 0.04));
      if (L === 'pizz') chord.forEach((n, i) => this.piano(NOTE(n), t + i * spb / 4, spb * 0.2, 0.08));
    }
    if (L === 'epiano' && (beat === 6 || beat === 11) && S.bpm > 90) chord.slice(1).forEach((n) => this.epiano(NOTE(n), t, spb * 0.6, 0.04, det));
    // melody: sparse improvised notes from scale
    const density = (L === 'theremin' ? 0.12 : L === 'piano' ? 0.45 : 0.22) + this.intensity * 0.15;
    if (beat % 2 === 0 && Math.random() < density) {
      const deg = S.scale[Math.floor(Math.random() * S.scale.length)];
      const oct = 12 * (Math.random() < 0.3 ? 2 : 1);
      const n = S.root + deg + oct;
      if (L === 'theremin') this.theremin(NOTE(n), t, spb * 2);
      else if (L === 'piano') this.piano(NOTE(n), t, spb * 0.5, 0.12);
      else if (L === 'organ') this.organ(NOTE(n), t, spb * 0.5, 0.07);
      else if (L === 'saw') this.lead(NOTE(n), t, spb * 0.4, 0.06);
      else if (L === 'pizz') this.piano(NOTE(n), t, spb * 0.2, 0.09);
      else this.epiano(NOTE(n), t, spb * 0.9, 0.08, det);
    }
  },
  env(t, dur, peak, a = 0.005) { const e = A.ctx.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(peak, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); return e; },
  osc(type, f, t, dur, det = 0) { const o = A.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.start(t); o.stop(t + dur + 0.05); return o; },
  kick(t, g) { const o = A.ctx.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.15); const e = this.env(t, 0.25, g); o.connect(e); e.connect(A.music); o.start(t); o.stop(t + 0.3); },
  snare(t, g, brush = false) { const s = A.ctx.createBufferSource(); s.buffer = A.noiseBuf; const f = A.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = brush ? 3000 : 1800; f.Q.value = 0.7; const e = this.env(t, brush ? 0.18 : 0.15, g); s.connect(f); f.connect(e); e.connect(A.music); s.start(t, Math.random()); s.stop(t + 0.25); },
  hat(t, g, freq = 7000, open = false) { const s = A.ctx.createBufferSource(); s.buffer = A.noiseBuf; const f = A.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq; const e = this.env(t, open ? 0.15 : 0.04, g); s.connect(f); f.connect(e); e.connect(A.music); s.start(t, Math.random()); s.stop(t + 0.2); },
  bass(f, t, dur, g, type = 'triangle') { const o = this.osc(type, f, t, dur); const lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; const e = this.env(t, dur, g, 0.01); o.connect(lp); lp.connect(e); e.connect(A.music); },
  epiano(f, t, dur, g, det = 0) {
    const ctx = A.ctx;
    const c = this.osc('sine', f, t, dur, det), m = this.osc('sine', f, t, dur, det);
    const mg = ctx.createGain(); mg.gain.setValueAtTime(f * 1.8, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur * 0.6);
    m.connect(mg); mg.connect(c.frequency);
    const e = this.env(t, dur, g, 0.004); c.connect(e); e.connect(A.music);
    const r = ctx.createGain(); r.gain.value = 0.5; e.connect(r); r.connect(A.revSend);
  },
  organ(f, t, dur, g) { for (const [m, k] of [[1, 1], [2, 0.5], [3, 0.25]]) { const o = this.osc(m === 1 ? 'square' : 'sine', f * m, t, dur); const lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2500; const e = this.env(t, dur, g * k * 0.6, 0.01); o.connect(lp); lp.connect(e); e.connect(A.music); } },
  piano(f, t, dur, g) { for (const [m, k] of [[1, 1], [2, 0.35], [4, 0.1]]) { const o = this.osc('triangle', f * m, t, dur * 2); const e = this.env(t, dur * 2, g * k, 0.003); o.connect(e); e.connect(A.music); } },
  pad(f, t, dur, g, bright = false) { for (const d of [-8, 8]) { const o = this.osc('sawtooth', f, t, dur, d); const lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = bright ? 3000 : 1200; const e = this.env(t, dur, g, dur * 0.3); o.connect(lp); lp.connect(e); e.connect(A.music); const r = A.ctx.createGain(); r.gain.value = 0.6; e.connect(r); r.connect(A.revSend); } },
  lead(f, t, dur, g) { const o = this.osc('sawtooth', f, t, dur); const lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; const e = this.env(t, dur, g); o.connect(lp); lp.connect(e); e.connect(A.music); },
  theremin(f, t, dur) { const o = this.osc('sine', f, t, dur); const lfo = this.osc('sine', 6, t, dur); const lg = A.ctx.createGain(); lg.gain.value = f * 0.02; lfo.connect(lg); lg.connect(o.frequency); const e = this.env(t, dur, 0.08, dur * 0.3); o.connect(e); e.connect(A.music); const r = A.ctx.createGain(); r.gain.value = 0.8; e.connect(r); r.connect(A.revSend); }
};

export default audio;
