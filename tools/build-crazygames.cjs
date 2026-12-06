// Builds crazygames-upload/chaos-cooking-simulator.zip containing ONE file: index.html with the game's JS,
// CSS and fonts inlined. (The CrazyGames SDK <script> stays a link to sdk.crazygames.com, as CrazyGames requires.)
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'crazygames-upload');
execSync('npx vite build --config vite.single.config.js', { cwd: root, stdio: 'inherit' });
const dist = path.join(root, 'dist-single');
let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const assets = path.join(dist, 'assets');
// CSS
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/assets\/([^"]+\.css)"[^>]*>/g, (m, f) => `<style>\n${fs.readFileSync(path.join(assets, f), 'utf8')}\n</style>`);
// JS (escape any closing script tag inside the bundle)
html = html.replace(/<script type="module"[^>]*src="\.\/assets\/([^"]+\.js)"[^>]*><\/script>/g, (m, f) => {
  const js = fs.readFileSync(path.join(assets, f), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script type="module">\n${js}\n</script>`;
});
if (/\.\/assets\//.test(html)) throw new Error('index.html still references ./assets/: ' + html.match(/[^"'\s]*\.\/assets\/[^"'\s]*/)[0]);
fs.mkdirSync(out, { recursive: true });
const tmp = path.join(dist, 'single');
fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp);
fs.writeFileSync(path.join(tmp, 'index.html'), html);
const zip = path.join(out, 'chaos-cooking-simulator.zip');
fs.rmSync(zip, { force: true });
execSync(`zip -q -X -j "${zip}" index.html`, { cwd: tmp });
console.log(`index.html ${(html.length / 1024 / 1024).toFixed(2)} MB -> ${path.relative(root, zip)} (${(fs.statSync(zip).size / 1024).toFixed(0)} KB)`);
