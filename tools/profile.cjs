const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  await page.goto(process.env.URL || 'http://localhost:4173/');
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 200000 });
  const { profile } = await cdp.send('Profiler.stop');
  // self time per function
  const self = new Map(); const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const dt = profile.timeDeltas; const counts = new Map();
  profile.samples.forEach((id, i) => counts.set(id, (counts.get(id) || 0) + (dt[i] || 0)));
  for (const [id, t] of counts) { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) || 0) + t); }
  const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  for (const [k, t] of top) console.log((t / 1000).toFixed(0).padStart(6) + 'ms  ' + k);
  // inclusive time per function name
  const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const incl = new Map();
  for (const [id, t] of counts) { const seen = new Set(); let cur = id; while (cur !== undefined) { const n = byId.get(cur); const k = n.callFrame.functionName || '(anon)'; if (!seen.has(k)) { incl.set(k, (incl.get(k) || 0) + t); seen.add(k); } cur = parent.get(cur); } }
  const want = (process.env.FN || 'build,buildOutside,buildLights,bakeStatic,bakeLocal,mergeGeometries,floorTextures,subwayTile,heightToNormal,coldWell,grill,stove,fryer,sodaFountain,coffeeMachine,wireBin,counter,diningTable,diningChair,jukebox,buildVisual,applyProfile,setMascot,redrawMenu,tableTopMaterial,vinylTex,brickTex,buildingTex,woodTex,init,FX,Stations,spawnTools,JellyNPC,mascotStatue,neonSignMesh,compileAsync,compile,render,fromScene,initMaterials').split(',');
  console.log('--- inclusive ---'); for (const k of want) if (incl.has(k)) console.log((incl.get(k) / 1000).toFixed(0).padStart(6) + 'ms  ' + k);
  await browser.close();
})();
