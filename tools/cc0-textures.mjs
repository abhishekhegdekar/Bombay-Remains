/**
 * Replaces some of the generated surface layers with real-world detail from Poly Haven's CC0
 * textures (public domain: free to use, no attribution needed; sources are listed in
 * docs/TEXTURES.md all the same). `node tools/cc0-textures.mjs` (needs polyhaven.com reachable).
 *
 * The game's surface layers are not colour maps: the world keeps its own vertex colours, and each
 * layer only carries a normal (R, G) and a brightness detail around 0.47 (B) that multiplies the
 * colour (see surfaces.ts). So from each texture we take its height map, turned into a normal the
 * same way texgen.mjs does (so the bump reads the same way round), and the brightness of its
 * photo, levelled to an average of 0.47. A road stays the colour the map gives it, it just gains
 * real grit, cracks and wear.
 *
 * Alpha carries how much warmer (rust, clay, dry grass) or cooler (damp, moss, bare metal) than its
 * own average each spot of the photo is: 0.8 is the average, 0.65 to 0.95 the range. It never goes
 * low, because a 2D canvas loses colour precision under low alpha.
 *
 * Downloads are cached in CC0_CACHE (default /tmp/cc0-cache) and checked against Poly Haven's md5.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

/** Layer name → Poly Haven texture id, and how hard its height map bends the light. */
export const CC0_LAYERS = {
  asphalt: { id: 'worn_asphalt', bump: 0.7 },
  concrete: { id: 'concrete_floor_worn_001', bump: 0.6 },
  brick: { id: 'red_brick_03', bump: 0.9 },
  sand: { id: 'dense_sand', bump: 0.6 },
  grass: { id: 'sparse_grass', bump: 0.8 },
  fabric: { id: 'rough_linen', bump: 0.7 },
  rock: { id: 'rock_face', bump: 1 },
  plaster: { id: 'worn_plaster_wall', bump: 0.7 },
  wood: { id: 'weathered_brown_planks', bump: 0.8 },
  metal: { id: 'corrugated_iron_02', bump: 0.6 },
  tile: { id: 'tiled_floor_001', bump: 0.7 },
};

const SIZE = Number(process.env.TEX_SIZE || 1024);
const CACHE = process.env.CC0_CACHE || '/tmp/cc0-cache';
const OUT = new URL('../src/assets/tex/', import.meta.url);
const ONLY = process.env.TEX_ONLY ? process.env.TEX_ONLY.split(',') : null;

async function fetchFile(info) {
  mkdirSync(CACHE, { recursive: true });
  const path = `${CACHE}/${info.url.split('/').pop()}`;
  if (!existsSync(path)) {
    const res = await fetch(info.url);
    if (!res.ok) throw new Error(`${info.url}: HTTP ${res.status}`);
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  const buf = readFileSync(path);
  const md5 = createHash('md5').update(buf).digest('hex');
  if (md5 !== info.md5) throw new Error(`${path}: md5 ${md5}, expected ${info.md5}`);
  return buf;
}

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [layer, { id, bump }] of Object.entries(CC0_LAYERS)) {
  if (ONLY && !ONLY.includes(layer)) continue;
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  const diff = await fetchFile(files.Diffuse['1k'].jpg);
  const disp = await fetchFile(files.Displacement['1k'].png);
  const url = await page.evaluate(async ([diff64, disp64, size, bump]) => {
    const load = async (b64, type) => {
      const img = new Image();
      img.src = `data:${type};base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, size, size);
      return ctx.getImageData(0, 0, size, size).data;
    };
    const d = await load(diff64, 'image/jpeg');
    const h = await load(disp64, 'image/png');
    const n = size * size;
    // Brightness of the photo, and height, each levelled between its 2nd and 98th percentiles.
    const L = new Float32Array(n);
    const H = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      L[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
      H[i] = h[i * 4];
    }
    const level = (a) => {
      const s = Float32Array.from(a).sort();
      const lo = s[Math.floor(n * 0.02)];
      const hi = Math.max(lo + 1e-3, s[Math.floor(n * 0.98)]);
      for (let i = 0; i < n; i++) a[i] = Math.min(1, Math.max(0, (a[i] - lo) / (hi - lo)));
    };
    // Warmth: red against blue for its brightness, softened to patches a few texels wide, since the
    // eye reads hue in patches and a smooth alpha packs far smaller.
    const Q = size / 4;
    const W = new Float32Array(Q * Q);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x;
      W[(y >> 2) * Q + (x >> 2)] += (d[i * 4] - d[i * 4 + 2]) / (L[i] + 24) / 16;
    }
    for (let pass = 0; pass < 2; pass++) {
      const s = Float32Array.from(W);
      for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) {
        let sum = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) sum += s[((y + b + Q) % Q) * Q + ((x + a + Q) % Q)];
        W[y * Q + x] = sum / 9;
      }
    }
    const mid = W.reduce((a, b) => a + b, 0) / W.length;
    const dev = Math.sqrt(W.reduce((a, b) => a + (b - mid) ** 2, 0) / W.length);
    // The same strength for every photo that has any colour in it; none for a grey one.
    const gain = dev > 0.004 ? 1 / Math.max(dev * 2.2, 0.05) : 0;
    const warm = (x, y) => {
      const fx = (x + 0.5) / 4 - 0.5;
      const fy = (y + 0.5) / 4 - 0.5;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const g = (a, b) => W[((b + Q) % Q) * Q + ((a + Q) % Q)];
      const u = fx - x0;
      const v = fy - y0;
      return (g(x0, y0) * (1 - u) + g(x0 + 1, y0) * u) * (1 - v) + (g(x0, y0 + 1) * (1 - u) + g(x0 + 1, y0 + 1) * u) * v;
    };
    level(L);
    level(H);
    let mean = 0;
    for (let i = 0; i < n; i++) mean += L[i];
    mean /= n;
    const out = new Uint8ClampedArray(n * 4);
    const strength = (size / 128) * bump * 0.35;
    const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      // Sobel, as texgen.mjs, wrapping so the normal tiles.
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let nx = -dx * strength;
      let ny = -dy * strength;
      const len = Math.hypot(nx, ny, 1);
      nx /= len;
      ny /= len;
      const i = y * size + x;
      out[i * 4] = (nx * 0.5 + 0.5) * 255;
      out[i * 4 + 1] = (ny * 0.5 + 0.5) * 255;
      // Detail: brightness around 0.47, contrast kept inside what the shader uses (0.55-1.45 x).
      const det = 0.47 * (1 + Math.max(-0.42, Math.min(0.42, (L[i] - mean) * 0.9)));
      out[i * 4 + 2] = det * 255;
      const wm = Math.max(-1, Math.min(1, (warm(x, y) - mid) * gain));
      out[i * 4 + 3] = Math.round((0.8 + 0.15 * wm) * 255 / 2) * 2;
    }
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d', { colorSpace: 'srgb' }).putImageData(new ImageData(out, size, size), 0, 0);
    return c.toDataURL('image/webp', 0.9);
  }, [diff.toString('base64'), disp.toString('base64'), SIZE, bump]);
  const buf = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(new URL(`${layer}.webp`, OUT), buf);
  console.log(`${layer} ← ${id}: ${(buf.length / 1024).toFixed(0)} KB`);
}
await browser.close();
