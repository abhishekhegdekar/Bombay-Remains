/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { soundsLast } from './tools/one-file.ts';
import { safeArea } from './tools/safe-area.ts';
import pkg from './package.json' with { type: 'json' };

// `npm run build` makes a normal static site in dist/ (for Cloudflare Pages).
// `npm run build:single` makes one self-contained HTML file (handy for quick previews).
// `npm run build:apple` makes the copy that goes into the app for Mac, iPhone and iPad (apple/).
// `npm run build:android` makes the copy that goes into the Android app (android/).
export default defineConfig(({ mode }) => ({
  plugins: mode === 'single' ? [soundsLast(), viteSingleFile()] : mode === 'android' ? [safeArea()] : [],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { outDir: mode === 'single' ? 'dist-single' : mode === 'android' || mode === 'apple' ? `dist-${mode}` : 'dist', target: 'es2020' },
  test: { include: ['tests/**/*.test.ts'] },
}));
