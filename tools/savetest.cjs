// Checks that progress is saved/loaded through the CrazyGames Data module.
// A stand-in window.CrazyGames.SDK records data calls (the real SDK script can't load in this sandbox).
// usage: URL=http://localhost:4190/ node tools/savetest.cjs
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 480, height: 270 } });
  const stub = (store) => {
    const S = { store: store || {}, calls: [] };
    window.__cgData = S;
    window.CrazyGames = { SDK: {
      init: async () => {}, environment: 'crazygames',
      data: { getItem: (k) => { S.calls.push('get:' + k); return k in S.store ? S.store[k] : null; }, setItem: (k, v) => { S.calls.push('set:' + k); S.store[k] = String(v); }, removeItem: (k) => { delete S.store[k]; } },
      game: { settings: { muteAudio: false }, addSettingsChangeListener() {}, loadingStart() {}, loadingStop() {}, gameplayStart() {}, gameplayStop() {}, happytime() {} },
      ad: { requestAd: (t, cb) => cb.adFinished && cb.adFinished() }
    } };
    // keep the stand-in even if the real SDK script were to load
    Object.defineProperty(window, 'CrazyGames', { value: window.CrazyGames, writable: false });
  };
  const run = async (store) => {
    const page = await ctx.newPage();
    await page.addInitScript(stub, store);
    await page.goto(process.env.URL || 'http://localhost:4190/');
    await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 180000 });
    await page.waitForTimeout(500);
    return page;
  };
  // 1) fresh player: earn something, the game saves it
  let page = await run({});
  const r1 = await page.evaluate(() => {
    const G = __G; G.save.data.meta.spatulas = 77; G.save.data.tutorialDone = true; G.save.write();
    const key = Object.keys(window.__cgData.store)[0];
    return { sdkReady: G.save && true, key, savedSpatulas: key ? JSON.parse(window.__cgData.store[key]).meta.spatulas : null, localStorageCopy: localStorage.getItem(key), calls: window.__cgData.calls.slice(0, 4) };
  });
  const saved = await page.evaluate(() => ({ ...window.__cgData.store }));
  await page.evaluate(() => localStorage.clear());
  await page.close();
  // 2) next visit: the progress comes back from the Data module (localStorage is empty)
  page = await run(saved);
  const r2 = await page.evaluate(() => ({ spatulas: __G.save.data.meta.spatulas, tutorialDone: __G.save.data.tutorialDone }));
  console.log('first visit :', JSON.stringify(r1));
  console.log('second visit:', JSON.stringify(r2));
  console.log(r1.savedSpatulas === 77 && !r1.localStorageCopy && r2.spatulas === 77 && r2.tutorialDone ? 'PASS: progress saved and restored through the CrazyGames Data module' : 'FAIL');
  await browser.close();
})();
