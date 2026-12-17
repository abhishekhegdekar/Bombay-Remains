/**
 * Bakes the surface textures to WebP: `node tools/bake-textures.mjs`.
 * Uses the browser that Playwright already has to encode WebP, so no image library is needed.
 * Some layers come from CC0 photos instead (tools/cc0-textures.mjs, docs/TEXTURES.md): run that after this.
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { generate, SURFACE_NAMES } from './texgen.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SIZE = Number(process.env.TEX_SIZE || 1024);
const OUT = new URL('../src/assets/tex/', import.meta.url);

const browser = await chromium.launch();
const page = await browser.newPage();
let total = 0;
// TEX_ONLY=rock,leaf bakes just those layers.
const ONLY = process.env.TEX_ONLY ? process.env.TEX_ONLY.split(",") : null;
for (const name of SURFACE_NAMES.filter((n) => !ONLY || ONLY.includes(n))) {
  const t0 = Date.now();
  const rgba = generate(name, SIZE);
  const b64 = Buffer.from(rgba.buffer).toString('base64');
  const url = await page.evaluate(([b64, size]) => {
    const bytes = Uint8ClampedArray.from(atob(b64), (c) => c.charCodeAt(0));
    const c = document.createElement('canvas');
    c.width = c.height = size;
    // Keep the alpha channel's data exact: no premultiplication on the way to WebP.
    const ctx = c.getContext('2d', { colorSpace: 'srgb' });
    ctx.putImageData(new ImageData(bytes, size, size), 0, 0);
    return c.toDataURL('image/webp', 0.92);
  }, [b64, SIZE]);
  const buf = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(new URL(`${name}.webp`, OUT), buf);
  total += buf.length;
  console.log(`${name}: ${(buf.length / 1024).toFixed(0)} KB in ${Date.now() - t0} ms`);
}
console.log(`total ${(total / 1024 / 1024).toFixed(2)} MB`);
await browser.close();
