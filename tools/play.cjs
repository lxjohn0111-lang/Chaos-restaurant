// usage: node tools/play.cjs <outdir> <script-name>
const { chromium } = require('playwright');
const out = process.argv[2], scen = process.argv[3] || 'intro';
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const MOBILE = !!process.env.MOBILE;
  const ctx = await browser.newContext(MOBILE
    ? { viewport: { width: +(process.env.VW || 844), height: +(process.env.VH || 390) }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' }
    : { viewport: { width: +(process.env.VW || 1280), height: +(process.env.VH || 720) } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !t.includes('GPU stall') && !t.includes('GL Driver')) errs.push(m.type() + ': ' + t); });
  page.on('pageerror', e => { const m = 'PAGEERROR: ' + e.message + '\n' + (e.stack||'').split('\n').slice(0,6).join('\n'); errs.push(m); console.log(m); });
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });
  if (process.env.SEED) await page.addInitScript((seed) => { try { localStorage.setItem('chaosCookingSim_save_v1', seed); } catch (e) {} }, process.env.SEED);
  await page.addInitScript(() => { window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(e.message)); const oe = console.error; console.error = (...a) => { window.__errs.push(a.map(String).join(' ').slice(0, 200)); oe.apply(console, a); }; });
  await page.goto((process.env.URL || 'http://localhost:5173/') + '?' + Date.now());
  const t0 = Date.now();
  while (true) {
    const st = await page.evaluate(() => { const l = document.getElementById('loading'); return l ? l.querySelector('.lt').textContent : 'DONE'; });
    if (st === 'DONE') break;
    if (Date.now() - t0 > 240000) { console.log('TIMEOUT at:', st); await page.screenshot({ path: `${out}/timeout.png` }); break; }
    await page.waitForTimeout(3000);
  }
  console.log('load time', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  await page.waitForTimeout(1500);
  const shot = async (n) => { await page.screenshot({ path: `${out}/${n}.png`, timeout: 180000 }); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await shot('01_intro');
  if (scen !== 'intro') {
    const cx = Math.round((+(process.env.VW || (MOBILE ? 844 : 1280))) / 2), cy = Math.round((+(process.env.VH || (MOBILE ? 390 : 720))) * 0.55);
    if (MOBILE) await page.touchscreen.tap(cx, cy); else await page.mouse.click(cx, cy);
    await page.waitForTimeout(2500);
    await shot('02_start');
    const scenarios = require('./scenarios.cjs');
    await scenarios[scen](page, shot, ev);
  }
  console.log(errs.slice(0, 40).join('\n') || 'no errors');
  await browser.close();
})();
