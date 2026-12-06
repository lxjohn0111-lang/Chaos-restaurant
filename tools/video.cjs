// Renders a short gameplay video frame by frame (deterministic time step, so it is smooth even on a slow renderer).
// usage: node tools/video.cjs <width> <height> <outDir> [seconds] [fps]   (needs `npx vite preview` on :4173)
const { chromium } = require('playwright');
const fs = require('fs');
const [W, H, OUT, SECS = '15', FPS = '24'] = process.argv.slice(2);
const fps = +FPS, total = Math.round(+SECS * fps);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: +W, height: +H } });
  await page.addInitScript((q) => { try { localStorage.setItem('chaosCookingSim_save_v1', JSON.stringify({ tutorialDone: true, settings: { quality: q, music: 0, sfx: 0 }, meta: { level: 4, xp: 900 } })); } catch (e) {} }, process.env.Q || 'low');
  await page.goto(process.env.URL || 'http://localhost:4173/');
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 180000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => { document.getElementById('screen').click(); });
  await page.waitForTimeout(1500);
  // set the scene: open restaurant, seated customers, patties on the grill
  await page.evaluate(() => {
    const G = __G;
    G.day.phase = 'open'; G.day.introT = 0; G.events.schedT = 9999;
    for (let i = 0; i < 6; i++) { const c = G.customers.spawn({ instantSeat: true }); if (c && i < 5) c.takeOrder(); }
    const gr = G.stations.grill;
    [1, 2, 4].forEach((s, i) => { const it = G.items.spawn('patty'); gr.put(it, gr.slots[s]); it.cookB = 0.4 + i * 0.3; it.cookA = 0.2 * i; });
    document.getElementById('dbg') && (document.getElementById('dbg').style.display = 'none');
    // take over the frame loop: frames only advance when we say so
    window.__q = []; window.__t = performance.now();
    window.requestAnimationFrame = (cb) => { window.__q.push(cb); return 1; };
    window.__step = (ms) => { window.__t += ms; const q = window.__q; window.__q = []; for (const cb of q) cb(window.__t); };
  });
  await page.waitForTimeout(300);
  // camera path: kitchen grill (fire) -> turn to the dining room (disco) -> walk in (crab rave)
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const keys = [
    { t: 0.0, x: -3.0, z: -4.9, yaw: 0.35, pitch: -0.42 },
    { t: 0.22, x: -1.6, z: -5.0, yaw: -0.15, pitch: -0.38 },
    { t: 0.42, x: 0.2, z: -3.0, yaw: -2.6, pitch: -0.12 },
    { t: 0.62, x: 0.0, z: -0.6, yaw: -3.14, pitch: -0.1 },
    { t: 1.0, x: 0.6, z: 2.4, yaw: -3.6, pitch: -0.12 }
  ];
  const cam = (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1].t) i++; const a = keys[i], b = keys[i + 1]; const k = ease(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)))); return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k) }; };
  const cdp = await page.context().newCDPSession(page);
  const t0 = Date.now();
  for (let f = 0; f < total; f++) {
    const t = f / total;
    const c = cam(t);
    await page.evaluate(([c, f, fps, total]) => {
      const G = __G;
      if (f === 2) G.events.trigger('grill_fire');
      if (f === Math.round(total * 0.38)) { G.hazards.clearAll(); G.events.trigger('disco'); }
      if (f === Math.round(total * 0.68)) G.events.trigger('crab_rave');
      G.player.pos.set(c.x, 0, c.z); G.player.vel && G.player.vel.set(0, 0, 0); G.player.yaw = c.yaw; G.player.pitch = c.pitch;
      window.__step(1000 / fps);
    }, [c, f, fps, total]);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
    fs.writeFileSync(`${OUT}/f${String(f).padStart(4, '0')}.jpg`, Buffer.from(data, 'base64'));
    if (f % 40 === 0) console.log(`${W}x${H} frame ${f}/${total} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await browser.close();
})();
