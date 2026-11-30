(async () => {
const { chromium } = require('playwright');
const url = process.argv[2], out = process.argv[3], wait = +(process.argv[4] || 3000);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
const errs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message + '\n' + (e.stack||'').split('\n').slice(0,4).join('\n')));
await page.goto(url);
await page.waitForTimeout(wait);
await page.screenshot({ path: out });
console.log(errs.slice(0, 30).join('\n') || 'no errors');
await browser.close();
})();
