#!/usr/bin/env node
/**
 * Bakes the picture people's faces wear: twelve faces in one sheet, made from MakeHuman's skin
 * pictures, which are CC0 1.0 (read from the `ara3d-data` npm package, CC0-1.0; tools/bake-hair.mjs
 * downloads it, so run that first).
 *
 *  1. Turns the front of each skin picture upright and cuts it to the face.
 *  2. Divides it by its own soft average, so only the detail is left (pores, lips, lids, creases) and
 *     any skin tone can wear it: 0.5 means "the person's own skin", twice as bright is 0.71.
 *  3. Paints what the pictures leave out: brows, lash lines, stubble, moustaches and beards, hair by
 *     hair, and a little colour on lips and cheeks.
 *  4. Fades to plain skin at the edge of each face, where the rest of the head takes over.
 *
 * Writes src/render3d/skinData.ts. Run: node tools/bake-skin.mjs [preview.png]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PICS = path.join(ROOT, 'tools/.cache/hair/ara3d-data/package/assets/textures');
const OUT = path.join(ROOT, 'src/render3d/skinData.ts');
const CELL = 384;
/** Each face is drawn square and stored narrower: twelve fit where eight did, and height matters more. */
const WIDE = 256;
const COLS = 6;
/** The face in the 2048 px pictures: it lies on its side there, forehead to the left. */
const FACE = { u: 1527, v: 806, size: 500 };

const FACES = [
  { name: 'woman', pic: 'young_asian_female', brow: { w: 0.02, arch: 0.034, n: 210, dark: 0.85 }, lash: 1, lips: [1.02, 0.72, 0.76], blush: 0.2 },
  { name: 'woman2', pic: 'young_caucasian_female', brow: { w: 0.026, arch: 0.02, n: 270, dark: 0.95 }, lash: 0.85, lips: [0.98, 0.76, 0.78], blush: 0.12 },
  { name: 'woman3', pic: 'young_caucasian_female2', brow: { w: 0.016, arch: 0.042, n: 170, dark: 0.8 }, lash: 1, lips: [1.0, 0.62, 0.68], blush: 0.14 },
  { name: 'woman4', pic: 'middleage_asian_female', brow: { w: 0.021, arch: 0.026, n: 200, dark: 0.8 }, lash: 0.7, lips: [0.96, 0.8, 0.8], blush: 0.1 },
  { name: 'oldwoman', pic: 'old_asian_female', brow: { w: 0.02, arch: 0.026, n: 130, dark: 0.55 }, lash: 0.45, lips: [1, 0.82, 0.82], blush: 0.08 },
  { name: 'man', pic: 'young_asian_male', brow: { w: 0.027, arch: 0.02, n: 260, dark: 0.9 }, lash: 0.55, lips: [0.95, 0.86, 0.84], blush: 0.06 },
  { name: 'man2', pic: 'young_caucasian_male2', brow: { w: 0.034, arch: 0.012, n: 330, dark: 0.95 }, lash: 0.5, lips: [0.92, 0.8, 0.8], blush: 0.04, stubble: 0.35 },
  { name: 'stubble', pic: 'middleage_asian_male', brow: { w: 0.028, arch: 0.02, n: 270, dark: 0.9 }, lash: 0.5, lips: [0.93, 0.86, 0.84], blush: 0.05, stubble: 1 },
  { name: 'moustache', pic: 'young_asian_male', brow: { w: 0.028, arch: 0.022, n: 290, dark: 0.95 }, lash: 0.55, lips: [0.95, 0.84, 0.82], blush: 0.06, stubble: 0.75, moustache: 1 },
  { name: 'beard', pic: 'middleage_asian_male', brow: { w: 0.03, arch: 0.02, n: 300, dark: 0.95 }, lash: 0.5, lips: [0.95, 0.84, 0.82], blush: 0.04, stubble: 0.6, moustache: 1, beard: 1 },
  { name: 'oldman', pic: 'old_asian_male', brow: { w: 0.036, arch: 0.018, n: 230, dark: 0.6, grey: 1 }, lash: 0.35, lips: [0.95, 0.88, 0.86], blush: 0.04 },
  { name: 'oldbeard', pic: 'old_asian_male', brow: { w: 0.036, arch: 0.018, n: 230, dark: 0.6, grey: 1 }, lash: 0.35, lips: [0.95, 0.88, 0.86], blush: 0.04, moustache: 1, beard: 1, grey: 1 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
const sources = Object.fromEntries([...new Set(FACES.map((f) => f.pic))].map((p) => [p, `data:image/jpeg;base64,${fs.readFileSync(path.join(PICS, `skin_${p}.jpg`)).toString('base64')}`]));
const url = await page.evaluate(async ({ FACES, sources, CELL, WIDE, COLS, FACE }) => {
  const sheet = document.createElement('canvas');
  sheet.width = WIDE * COLS;
  sheet.height = CELL * Math.ceil(FACES.length / COLS);
  const sx = sheet.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const span = (a, b) => a + (b - a) * rnd();
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const lin = (v) => Math.pow(v / 255, 2.2);
  const N = CELL * CELL;
  /** Three box blurs: near enough a wide soft one. */
  const blur = (src, r) => {
    let a = Float32Array.from(src);
    for (let pass = 0; pass < 3; pass++) for (const [step, line] of [[1, CELL], [CELL, 1]]) {
      const b = new Float32Array(N);
      for (let l = 0; l < CELL; l++) {
        const at = (k) => a[l * line + Math.min(CELL - 1, Math.max(0, k)) * step];
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += at(k);
        for (let k = 0; k < CELL; k++) {
          b[l * line + k * step] = sum / (2 * r + 1);
          sum += at(k + r + 1) - at(k - r);
        }
      }
      a = b;
    }
    return a;
  };
  for (const [index, f] of FACES.entries()) {
    const img = new Image();
    img.src = sources[f.pic];
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = CELL;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    // Upright: the picture's left is the top of the face.
    x.translate(CELL, 0);
    x.rotate(Math.PI / 2);
    x.drawImage(img, FACE.u, FACE.v, FACE.size, FACE.size, 0, 0, CELL, CELL);
    const px = x.getImageData(0, 0, CELL, CELL).data;

    // What is painted on: hairs and lines, dark on white, multiplied in below.
    const ink = document.createElement('canvas');
    ink.width = ink.height = CELL;
    const k = ink.getContext('2d', { willReadFrequently: true });
    k.fillStyle = '#fff';
    k.fillRect(0, 0, CELL, CELL);
    k.lineCap = 'round';
    /** One hair from (a, b), in face units (0..1), heading `ang`, bending a little. */
    const hair = (a, b, len, ang, w, tone, alpha) => {
      k.strokeStyle = `rgba(${tone},${alpha})`;
      k.lineWidth = w * CELL;
      const bend = span(-0.35, 0.35);
      k.beginPath();
      k.moveTo(a * CELL, b * CELL);
      k.quadraticCurveTo((a + Math.cos(ang) * len * 0.5) * CELL, (b + Math.sin(ang) * len * 0.5) * CELL, (a + Math.cos(ang + bend) * len) * CELL, (b + Math.sin(ang + bend) * len) * CELL);
      k.stroke();
    };
    const dark = '44,32,25';
    const EYE = [0.147, 0.376];
    for (const s of [-1, 1]) {
      const X = (d) => 0.5 + s * d;
      // Brow: from the inner end up to the arch and down to a thin tail.
      const b = f.brow;
      const tone = b.grey ? '120,108,100' : dark;
      const spine = (t) => [0.062 + t * 0.165, EYE[1] - 0.062 - b.arch * Math.sin(Math.min(1, t * 1.35) * Math.PI * 0.62) + 0.02 * Math.max(0, t - 0.62) * 2.4];
      const wide = (t) => b.w * (0.55 + 0.45 * smooth(0, 0.22, t)) * (1 - 0.72 * smooth(0.45, 1, t));
      k.filter = 'blur(2.2px)';
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const [bx, by] = spine(t);
        k.fillStyle = `rgba(${tone},${0.17 * b.dark * (0.4 + 0.6 * smooth(0, 0.2, t))})`;
        k.beginPath();
        k.ellipse(X(bx) * CELL, by * CELL, 0.013 * CELL, wide(t) * 0.46 * CELL, 0, 0, 7);
        k.fill();
      }
      k.filter = 'none';
      for (let i = 0; i < b.n; i++) {
        const t = Math.pow(rnd(), 0.85);
        const [bx, by] = spine(t);
        const off = span(-0.5, 0.5);
        // Hairs stand up at the inner end and lie along the brow further out.
        const lie = -1.15 + smooth(0, 0.45, t) * 1.05 + t * 0.35 + off * 0.5;
        hair(X(bx), by + off * wide(t), 0.018 + 0.008 * rnd(), s > 0 ? lie : Math.PI - lie, 0.0024, tone, b.dark * span(0.2, 0.55));
      }
      // Lash line on the upper lid, thicker towards the outer corner; a faint one below.
      const lid = (d) => [EYE[0] + d * 0.056, EYE[1] - 0.003 - 0.017 * (1 - d * d) + d * -0.002];
      for (const [wd, al] of [[0.011, 0.35], [0.006, 0.9]]) {
        for (let i = 0; i < 20; i++) {
          const d0 = -1 + i / 10;
          const p = lid(d0);
          const q = lid(d0 + 0.1);
          k.strokeStyle = `rgba(20,12,10,${al * f.lash * (0.45 + 0.55 * smooth(-1, 0.5, d0))})`;
          k.lineWidth = wd * CELL * (0.6 + 0.5 * smooth(-1, 0.8, d0));
          k.beginPath();
          k.moveTo(X(p[0]) * CELL, p[1] * CELL);
          k.lineTo(X(q[0]) * CELL, q[1] * CELL);
          k.stroke();
        }
      }
    }
    // The hairline: fine short hairs that thin out over the forehead and temples, so real hair (hair.ts)
    // grows out of the skin instead of ending at an edge.
    const crown = (a, b) => {
      const d = Math.abs(a - 0.5);
      const line = 0.15 + 0.012 * Math.cos(d * 30) + 1.1 * Math.max(0, d - 0.2) ** 1.5 + 6 * Math.max(0, d - 0.3) ** 1.5;
      return smooth(line + 0.035, line - 0.035, b) * (1 - smooth(0.42, 0.5, b));
    };
    k.filter = 'blur(3px)';
    for (let j = 0; j < 60; j++) for (let i = 0; i < 100; i++) {
      const [a, b] = [i / 100, j / 120];
      k.fillStyle = `rgba(${dark},${0.55 * crown(a, b)})`;
      k.fillRect(a * CELL, b * CELL, CELL / 100 + 1, CELL / 120 + 1);
    }
    k.filter = 'none';
    for (let i = 0; i < 9000; i++) {
      const [a, b] = [rnd(), rnd() * 0.5];
      if (rnd() > crown(a, b)) continue;
      const out = a - 0.5;
      hair(a, b, span(0.015, 0.035), Math.atan2(-0.5 + Math.abs(out) * 1.1, out * 2.4) + span(-0.25, 0.25), 0.0022, f.grey ? '120,108,100' : dark, 0.4);
    }
    /** How much beard grows at a point: jaw, chin and round the mouth, thin on the cheek. */
    const jaw = (a, b) => {
      const d = Math.abs(a - 0.5);
      const line = 0.66 - 0.2 * smooth(0.17, 0.36, d);
      const edge = smooth(line - 0.02, line + 0.035, b);
      const mouth = 1 - smooth(0.85, 1.2, Math.hypot(d / 0.1, (b - 0.672) / 0.062));
      return edge * (1 - mouth) * (1 - smooth(0.9, 0.97, b)) * (1 - smooth(f.beard ? 0.45 : 0.36, f.beard ? 0.49 : 0.42, d));
    };
    const lipHair = (a, b) => {
      const d = Math.abs(a - 0.5);
      // Fullest beside the dip under the nose, thinning to the corners of the mouth.
      const top = 0.578 - 0.006 * smooth(0, 0.02, d) + 0.42 * Math.max(0, d - 0.03);
      const low = 0.606 + 0.4 * Math.max(0, d - 0.04);
      return smooth(top - 0.004, top + 0.016, b) * (1 - smooth(low - 0.006, low + 0.004, b)) * (1 - smooth(0.085, 0.115, d)) * (0.45 + 0.55 * smooth(0, 0.014, d));
    };
    const grow = f.grey ? '235,228,218' : dark;
    if (f.stubble) {
      k.fillStyle = `rgba(${dark},1)`;
      for (let i = 0; i < 26000; i++) {
        const [a, b] = [rnd(), span(0.4, 1)];
        if (rnd() > Math.max(jaw(a, b), lipHair(a, b))) continue;
        k.globalAlpha = 0.2 * f.stubble;
        k.fillRect(a * CELL, b * CELL, 1.1, 1.3);
      }
      k.globalAlpha = 1;
    }
    if (f.beard) for (let i = 0; i < 9000; i++) {
      const [a, b] = [rnd(), span(0.42, 1)];
      if (rnd() > jaw(a, b)) continue;
      hair(a, b, span(0.018, 0.034), Math.PI / 2 + (0.5 - a) * 1.1, 0.003, grow, f.grey ? 0.5 : 0.42);
    }
    if (f.moustache) for (let i = 0; i < 3600; i++) {
      const [a, b] = [span(0.36, 0.64), span(0.55, 0.66)];
      if (rnd() > lipHair(a, b)) continue;
      const s = a < 0.5 ? -1 : 1;
      const d = Math.abs(a - 0.5);
      const ang = 0.95 - 0.35 * Math.min(1, d / 0.08);
      hair(a, b, 0.013, s > 0 ? ang : Math.PI - ang, 0.0028, grow, f.grey ? 0.5 : 0.42);
    }
    const ik = k.getImageData(0, 0, CELL, CELL).data;

    const chan = [0, 1, 2].map((ch) => Float32Array.from({ length: N }, (_, i) => lin(px[i * 4 + ch])));
    // The skin's own tone: the middle of both cheeks.
    const tone = chan.map((q) => {
      let sum = 0;
      let n = 0;
      for (const cx of [0.27, 0.73]) for (let j = -12; j < 12; j++) for (let i = -12; i < 12; i++) [sum, n] = [sum + q[Math.round(0.55 * CELL + j) * CELL + Math.round(cx * CELL + i)], n + 1];
      return sum / n;
    });
    const soft = chan.map((q) => blur(q, 24));
    const im = sx.createImageData(CELL, CELL);
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
      const at = j * CELL + i;
      const [a, b] = [(i + 0.5) / CELL, (j + 0.5) / CELL];
      const d = Math.abs(a - 0.5);
      // Lips and cheeks take a little colour of their own.
      const bow = 0.612 + 0.006 * Math.cos(Math.min(1, d / 0.03) * Math.PI) + 0.045 * (d / 0.088) ** 2;
      const lip = smooth(-0.006, 0.006, b - bow) * (1 - smooth(-0.008, 0.008, b - (0.734 - 0.052 * (d / 0.088) ** 2))) * (1 - smooth(0.08, 0.092, d));
      const cheek = Math.exp(-(((d - 0.21) / 0.075) ** 2) - ((b - 0.52) / 0.06) ** 2) * f.blush;
      const hole = 1 - smooth(0.7, 1, Math.hypot((d - EYE[0]) / 0.05, (b - EYE[1] - 0.004) / 0.012));
      // The scalp and the sides of the head belong to the plain skin and the hair.
      const keep = smooth(0.005, 0.06, b) * (1 - smooth(0.88, 0.97, b)) * (1 - smooth(f.beard ? 0.46 : 0.35, f.beard ? 0.5 : 0.47, d) * smooth(0.36, 0.44, b));
      // (The pictures' own cropped scalp stays out of it.)
      const bare = smooth(0.0, 0.12, b - 0.06 - 0.35 * d * d) * (1 - smooth(0.33, 0.45, d));
      for (let ch = 0; ch < 3; ch++) {
        let r = chan[ch][at] / (soft[ch][at] * 0.7 + tone[ch] * 0.3);
        r = 1 + (r - 1) * (1 - hole);
        r *= 1 + (f.lips[ch] - 1) * lip;
        r *= 1 + ([0.18, -0.3, -0.22][ch] ?? 0) * cheek * 2;
        r *= [0.62, 0.42, 0.4][ch] * hole + 1 - hole;
        // Hair on skin must read black, not a deeper shade of the skin: more of its blue survives.
        const v = 1 + (Math.pow(lin(ik[at * 4 + ch]), [1, 0.82, 0.62][ch]) - 1) * keep;
        // Grey hair is lighter than the skin it grows on: it adds instead.
        r = 1 + (r - 1) * keep * bare;
        r = f.grey && b > 0.5 && !lip ? r * (1 + (1 - v) * [2.2, 4.2, 6.5][ch]) : r * v;
        im.data[at * 4 + ch] = Math.round(255 * Math.min(1, 0.5 * Math.sqrt(Math.max(0, r))));
      }
      im.data[at * 4 + 3] = 255;
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.putImageData(im, 0, 0);
    sx.imageSmoothingQuality = 'high';
    sx.drawImage(c, (index % COLS) * WIDE, Math.floor(index / COLS) * CELL, WIDE, CELL);
  }
  return sheet.toDataURL('image/webp', 0.86);
}, { FACES, sources, CELL, WIDE, COLS, FACE });
if (process.argv[2]) {
  await page.setViewportSize({ width: WIDE * COLS, height: CELL * 2 });
  await page.setContent(`<body style="margin:0"><img src="${url}"></body>`);
  await page.screenshot({ path: process.argv[2] });
}
await browser.close();
const ts = `// Generated by tools/bake-skin.mjs from MakeHuman's skin pictures, which are CC0 1.0. Do not edit.
/* eslint-disable */
/** The faces on the sheet, left to right, top to bottom. */
export const SKIN_FACES = ${JSON.stringify(FACES.map((f) => f.name))} as const;
export const SKIN_COLS = ${COLS};
/** Where a face lies in the bodies' own picture coordinates. */
export const SKIN_BOX = { u: ${FACE.u / 2048}, v: ${FACE.v / 2048}, size: ${FACE.size / 2048} } as const;
export const SKIN_ATLAS = '${url}';
`;
fs.writeFileSync(OUT, ts);
console.log('wrote', path.relative(ROOT, OUT), (ts.length / 1024).toFixed(0), 'KB');
