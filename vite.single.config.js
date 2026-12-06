// Single-file build for CrazyGames: fonts are inlined (base64) and everything ends up in one chunk,
// which tools/build-crazygames.cjs then inlines into a single index.html.
import { defineConfig } from 'vite';
import base from './vite.config.js';

export default defineConfig({
  ...base,
  build: {
    ...base.build,
    outDir: 'dist-single',
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    modulePreload: false
  }
});
