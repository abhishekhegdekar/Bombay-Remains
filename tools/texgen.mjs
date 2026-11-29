/**
 * Generates the game's surface textures: tileable, made from noise, with no outside art.
 * Each surface is packed into one RGBA image:
 *   R, G  normal x and y (0.5 = flat), B  colour detail with cavity folded in (about 0.5 = no change).
 * Run by tools/bake-textures.mjs, which saves them as WebP in src/assets/tex.
 */

const mulberry = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Periodic gradient noise on a grid of `period` cells, so the result tiles. */
function makeNoise(seed) {
  const rnd = mulberry(seed);
  const perm = new Uint16Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const gx = new Float32Array(256), gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const a = rnd() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  return (x, y, period) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    const h = (a, b) => perm[perm[a & 255] + (b & 255)];
    const d = (hh, dx, dy) => gx[hh] * dx + gy[hh] * dy;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const n00 = d(h(x0, y0), xf, yf), n10 = d(h(x1, y0), xf - 1, yf);
    const n01 = d(h(x0, y1), xf, yf - 1), n11 = d(h(x1, y1), xf - 1, yf - 1);
    return (n00 + (n10 - n00) * u) + ((n01 + (n11 - n01) * u) - (n00 + (n10 - n00) * u)) * v;
  };
}

/** Fractal noise in 0..1, tiling over the image. `base` is the cell count of the first octave. */
function fbm(noise, u, v, base, octaves, gain = 0.5) {
  let s = 0, a = 0.5, f = base, norm = 0;
  for (let o = 0; o < octaves; o++) {
    s += a * noise(u * f, v * f, f);
    norm += a; a *= gain; f *= 2;
  }
  return 0.5 + 0.5 * (s / norm) * 1.6;
}

/** Tileable cells (Worley): distance to the nearest and second nearest point, in cell units. */
function makeCells(seed, count) {
  const rnd = mulberry(seed);
  const pts = Array.from({ length: count * count }, (_, i) => [((i % count) + rnd()) / count, (Math.floor(i / count) + rnd()) / count]);
  return (u, v) => {
    let d1 = 9, d2 = 9;
    const cx = Math.floor(u * count), cy = Math.floor(v * count);
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const ix = ((cx + ox) % count + count) % count, iy = ((cy + oy) % count + count) % count;
      const p = pts[iy * count + ix];
      let dx = p[0] + (cx + ox - ix) / count - u, dy = p[1] + (cy + oy - iy) / count - v;
      const d = Math.hypot(dx, dy) * count;
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return [d1, d2];
  };
}

const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * Each surface returns [height, colour detail, cavity] for a texel at u, v in 0..1.
 * Height drives the normal map; colour detail multiplies the vertex colour around 1.
 */
const SURFACES = {
  generic(seed) {
    const n = makeNoise(seed);
    return (u, v) => {
      const h = fbm(n, u, v, 8, 6, 0.55);
      const blot = fbm(n, u + 0.37, v + 0.11, 3, 4);
      return [h * 0.5, 0.42 + 0.16 * blot + 0.1 * (h - 0.5), 0.85 + 0.15 * h];
    };
  },
  asphalt(seed) {
    const n = makeNoise(seed), n2 = makeNoise(seed + 7);
    const stones = makeCells(seed + 3, 96);
    const cracks = makeCells(seed + 9, 6);
    return (u, v) => {
      const [d1, d2] = stones(u, v);
      const stone = smooth(0.55, 0.15, d1);
      const tone = makeTone(n, u, v);
      const [c1, c2] = cracks(u, v);
      const crackMask = smooth(0.62, 0.7, fbm(n2, u, v, 4, 3));
      const crack = (1 - smooth(0.0, 0.05, c2 - c1)) * crackMask;
      const h = 0.35 + stone * 0.35 + fbm(n, u, v, 32, 3) * 0.2 - crack * 0.6;
      const col = 0.42 + tone * 0.12 + stone * 0.1 * (d2 > 0.9 ? 1 : 0.6) - crack * 0.25;
      return [h, col, 1 - crack * 0.7 - (1 - stone) * 0.15];
    };
  },
  concrete(seed) {
    const n = makeNoise(seed);
    const pores = makeCells(seed + 5, 140);
    return (u, v) => {
      const [d1] = pores(u, v);
      const pore = 1 - smooth(0.0, 0.18, d1);
      // Slabs: a seam every quarter.
      const su = Math.abs(((u * 4) % 1) - 0.5) * 2, sv = Math.abs(((v * 4) % 1) - 0.5) * 2;
      const seam = smooth(0.975, 1, Math.max(su, sv));
      const stain = fbm(n, u, v, 3, 5);
      const h = 0.6 + fbm(n, u, v, 24, 4) * 0.15 - pore * 0.3 - seam * 0.45;
      return [h, 0.4 + stain * 0.2 - seam * 0.12 - pore * 0.06, 1 - seam * 0.6 - pore * 0.3];
    };
  },
  brick(seed) {
    const n = makeNoise(seed);
    const rnd = mulberry(seed);
    const rows = 16, cols = 8;
    const tones = Array.from({ length: rows * cols }, () => rnd());
    return (u, v) => {
      const row = Math.floor(v * rows);
      const off = row % 2 ? 0.5 : 0;
      const cu = u * cols + off;
      const col = Math.floor(cu) % cols;
      const fu = cu - Math.floor(cu), fv = v * rows - row;
      const mortar = Math.max(smooth(0.06, 0.0, fu) + smooth(0.94, 1, fu), smooth(0.1, 0.0, fv) + smooth(0.9, 1, fv));
      const m = clamp(mortar);
      const grain = fbm(n, u, v, 32, 4);
      const tone = tones[row * cols + col];
      const h = (1 - m) * (0.7 + grain * 0.2) + m * 0.25;
      return [h, (1 - m) * (0.4 + tone * 0.2 + grain * 0.08) + m * 0.62, 1 - m * 0.5];
    };
  },
  sand(seed) {
    const n = makeNoise(seed), n2 = makeNoise(seed + 1);
    return (u, v) => {
      // Wind ripples that wander, plus fine grain.
      const warp = fbm(n2, u, v, 3, 3) * 0.6;
      const rip = 0.5 + 0.5 * Math.sin((v + warp * 0.12) * Math.PI * 2 * 22);
      const grain = fbm(n, u, v, 128, 2);
      const h = rip * 0.12 + grain * 0.45 + fbm(n, u, v, 4, 4) * 0.43;
      return [h, 0.44 + grain * 0.14 + (fbm(n2, u, v, 6, 3) - 0.5) * 0.12, 0.95 + 0.05 * rip];
    };
  },
  grass(seed) {
    const n = makeNoise(seed), n2 = makeNoise(seed + 4);
    const blades = makeCells(seed + 2, 200);
    return (u, v) => {
      const [d1] = blades(u, v);
      const blade = smooth(0.5, 0.0, d1);
      const patch = fbm(n2, u, v, 4, 4);
      const soil = smooth(0.62, 0.72, patch);
      const h = blade * 0.6 * (1 - soil) + fbm(n, u, v, 32, 3) * 0.3;
      return [h, 0.36 + blade * 0.2 + patch * 0.12 - soil * 0.06, 0.75 + 0.25 * blade];
    };
  },
  fabric(seed) {
    const n = makeNoise(seed);
    const threads = 128;
    return (u, v) => {
      const wu = Math.sin(u * Math.PI * 2 * threads), wv = Math.sin(v * Math.PI * 2 * threads);
      const over = (Math.floor(u * threads) + Math.floor(v * threads)) % 2 ? wu : wv;
      const fuzz = fbm(n, u, v, 64, 3);
      const h = 0.5 + over * 0.2 + fuzz * 0.15;
      return [h, 0.46 + over * 0.04 + (fbm(n, u, v, 4, 4) - 0.5) * 0.1, 0.9 + 0.1 * over];
    };
  },
  rock(seed) {
    const n = makeNoise(seed);
    const cells = makeCells(seed + 6, 10);
    return (u, v) => {
      const [d1, d2] = cells(u, v);
      const edge = smooth(0.0, 0.12, d2 - d1);
      const h = edge * (0.55 + fbm(n, u, v, 16, 5) * 0.4) + (1 - edge) * 0.1;
      return [h, 0.36 + fbm(n, u, v, 6, 4) * 0.22 + edge * 0.05, 0.6 + 0.4 * edge];
    };
  },
};

function makeTone(n, u, v) {
  return fbm(n, u + 0.5, v + 0.25, 2, 4);
}

export const SURFACE_NAMES = Object.keys(SURFACES);

/** Builds one surface as RGBA bytes, size x size. */
export function generate(name, size, seed = 11) {
  const f = SURFACES[name](seed);
  const H = new Float32Array(size * size);
  const C = new Float32Array(size * size);
  const A = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [h, c, a] = f(x / size, y / size);
    H[y * size + x] = h; C[y * size + x] = c; A[y * size + x] = a;
  }
  const out = new Uint8ClampedArray(size * size * 4);
  const strength = size / 128;
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    // Sobel, wrapping at the edges so the normal map tiles too.
    const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    let nx = -dx * strength, ny = -dy * strength;
    const len = Math.hypot(nx, ny, 1);
    nx /= len; ny /= len;
    const i = (y * size + x) * 4;
    out[i] = (nx * 0.5 + 0.5) * 255;
    out[i + 1] = (ny * 0.5 + 0.5) * 255;
    // Colour detail with the cavity folded in; alpha stays opaque so the browser keeps RGB exact.
    out[i + 2] = clamp(C[y * size + x] * (0.55 + 0.45 * A[y * size + x]) / 0.85) * 255;
    out[i + 3] = 255;
  }
  return out;
}
