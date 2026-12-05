// Texture atlas for baked static meshes. Small canvas textures (labels, signs, posters, packaging) are packed
// into shared 2048x2048 pages, so all the meshes that used them can be merged into a few draw calls.
// If the game later redraws one of the packed canvases (texture.needsUpdate = true), its slot in the atlas is
// redrawn automatically, so dynamic labels keep working.
import * as THREE from 'three';

const PAGE = 2048;
const PAD = 4;
const MAX = 512;
const pages = [];
const slots = new Map(); // texture -> slot

function newPage() {
  const c = document.createElement('canvas');
  c.width = c.height = PAGE;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const p = { canvas: c, ctx: c.getContext('2d'), tex, x: 0, y: 0, rowH: 0, index: pages.length, dirty: true };
  pages.push(p);
  return p;
}

function draw(slot) {
  const { page, x, y, w, h, texture } = slot;
  const img = texture.image, ctx = page.ctx;
  ctx.clearRect(x - PAD, y - PAD, w + PAD * 2, h + PAD * 2);
  // stretched copy first: fills the padding with the edge colours (no bleeding at lower mip levels)
  ctx.drawImage(img, x - PAD, y - PAD, w + PAD * 2, h + PAD * 2);
  ctx.drawImage(img, x, y, w, h);
  page.dirty = true;
}

// Can this texture be packed? (small canvas, sRGB, no tiling / offsets)
export function atlasable(t) {
  if (!t || !t.isTexture || t.isRenderTargetTexture || t.isDataTexture || t.isCompressedTexture) return false;
  const img = t.image;
  if (!img || !(img instanceof HTMLCanvasElement || (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) || img instanceof HTMLImageElement)) return false;
  if (!img.width || !img.height || img.width > MAX || img.height > MAX) return false;
  if (t.colorSpace !== THREE.SRGBColorSpace) return false;
  if (t.repeat.x !== 1 || t.repeat.y !== 1 || t.offset.x !== 0 || t.offset.y !== 0 || t.rotation !== 0) return false;
  return true;
}

export function atlasSlot(t) {
  if (slots.has(t)) return slots.get(t);
  const w = t.image.width, h = t.image.height;
  let page = pages[pages.length - 1] || newPage();
  if (page.x + w + PAD * 2 > PAGE) { page.x = 0; page.y += page.rowH; page.rowH = 0; }
  if (page.y + h + PAD * 2 > PAGE) { page = newPage(); }
  const slot = { page, x: page.x + PAD, y: page.y + PAD, w, h, texture: t, flipY: t.flipY };
  page.x += w + PAD * 2; page.rowH = Math.max(page.rowH, h + PAD * 2);
  slots.set(t, slot);
  draw(slot);
  // keep the atlas in sync if the game redraws this canvas later
  try {
    Object.defineProperty(t, 'needsUpdate', {
      configurable: true,
      set(v) { if (v === true) { this.version++; if (this.source) this.source.needsUpdate = true; draw(slot); slot.page.tex.needsUpdate = true; } }
    });
  } catch (e) { /* ignore */ }
  return slot;
}

// remap a geometry's UVs (0..1 on the source texture) into the slot's rectangle on its page
export function remapUV(geo, slot) {
  const uv = geo.attributes.uv;
  const S = PAGE;
  for (let i = 0; i < uv.count; i++) {
    const u = Math.min(1, Math.max(0, uv.getX(i))), v = Math.min(1, Math.max(0, uv.getY(i)));
    // canvas pixel inside the source image (flipY textures have v=1 at the top row)
    const px = slot.x + u * slot.w;
    const py = slot.y + (slot.flipY ? (1 - v) : v) * slot.h;
    uv.setXY(i, px / S, 1 - py / S);
  }
  uv.needsUpdate = true;
}

// upload any pages that changed (call after baking)
export function flushAtlas() {
  for (const p of pages) if (p.dirty) { p.tex.needsUpdate = true; p.dirty = false; }
  return pages.length;
}
