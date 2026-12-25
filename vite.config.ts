/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { soundsLast } from './tools/one-file.ts';
import pkg from './package.json' with { type: 'json' };

// `npm run build` makes a normal static site in dist/ (for Cloudflare Pages).
// `npm run build:single` makes one self-contained HTML file (handy for quick previews).
export default defineConfig(({ mode }) => ({
  plugins: mode === 'single' ? [soundsLast(), viteSingleFile()] : [],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', target: 'es2020' },
  test: { include: ['tests/**/*.test.ts'] },
}));
