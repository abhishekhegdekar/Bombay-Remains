import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { addHeroWindow } from './seeThrough';

/**
 * What the shops still have on their shelves: packets, sacks, tins and bottles with printed labels.
 * Every label is a cell of one painted sheet, so a whole supermarket's goods are one mesh, one
 * texture and one draw call. The brands are made up.
 */
const COLS = 4;
const CELL = 256;

interface Label {
  name: string;
  line: string;
  bg: string;
  band: string;
  ink: string;
  /** What is drawn in the middle. */
  mark: 'sun' | 'leaf' | 'burst' | 'bowl' | 'drop' | 'cow' | 'chilli' | 'wave';
}

const LABELS: readonly Label[] = [
  { name: 'TARA', line: 'STRONG LEAF TEA', bg: '#a3201c', band: '#e8b63a', ink: '#fff4da', mark: 'leaf' },
  { name: 'SONA', line: 'WHOLE WHEAT ATTA', bg: '#e9dcb8', band: '#b0452a', ink: '#ffffff', mark: 'sun' },
  { name: 'RAJWADI', line: 'GARAM MASALA', bg: '#d8561e', band: '#5a1a12', ink: '#ffe3a0', mark: 'chilli' },
  { name: 'GOLU', line: 'GLUCOSE BISCUITS', bg: '#f2c42a', band: '#c22a22', ink: '#ffffff', mark: 'burst' },
  { name: 'NEEL', line: 'WASHING POWDER', bg: '#1f5fae', band: '#f4f4f0', ink: '#1f4f9a', mark: 'burst' },
  { name: 'KHETI', line: 'BASMATI RICE', bg: '#1f7a45', band: '#f0e2b0', ink: '#1a5a34', mark: 'bowl' },
  { name: 'JHATPAT', line: 'MASALA NOODLES', bg: '#f4b21c', band: '#c8321c', ink: '#fff6dc', mark: 'bowl' },
  { name: 'NARIYAL', line: 'PURE COCONUT OIL', bg: '#1c4f9c', band: '#e8f0f4', ink: '#1c4f9c', mark: 'drop' },
  { name: 'COORG', line: 'FILTER COFFEE', bg: '#3f2418', band: '#c98a3a', ink: '#fff0d8', mark: 'leaf' },
  { name: 'GOPI', line: 'MILK POWDER', bg: '#f2efe6', band: '#2f7ab8', ink: '#ffffff', mark: 'cow' },
  { name: 'KURKUR', line: 'TOMATO CHIPS', bg: '#e0432a', band: '#f8d23a', ink: '#a01c14', mark: 'sun' },
  { name: 'DANTI', line: 'CLOVE TOOTHPASTE', bg: '#f6f4ee', band: '#c8283a', ink: '#ffffff', mark: 'wave' },
  { name: 'ALPHONSO', line: 'MANGO SQUASH', bg: '#f3a21c', band: '#2f7a34', ink: '#fff6d8', mark: 'drop' },
  { name: 'NANI', line: 'LIME PICKLE', bg: '#d9e08a', band: '#5a7a1c', ink: '#fffbe0', mark: 'leaf' },
  { name: 'SAHYA', line: 'SPRING WATER', bg: '#cfe6f0', band: '#2f86b8', ink: '#ffffff', mark: 'wave' },
  { name: 'SAGAR', line: 'IODISED SALT', bg: '#f4f2ea', band: '#1f5a9a', ink: '#ffffff', mark: 'wave' },
];

function mark(c: CanvasRenderingContext2D, m: Label['mark'], x: number, y: number, r: number, a: string, b: string): void {
  c.fillStyle = a;
  c.beginPath();
  if (m === 'burst' || m === 'sun') {
    const n = m === 'sun' ? 22 : 13;
    for (let i = 0; i < n * 2; i++) {
      const k = i % 2 ? r * (m === 'sun' ? 0.74 : 0.66) : r;
      const t = (i / (n * 2)) * Math.PI * 2;
      c.lineTo(x + Math.cos(t) * k, y + Math.sin(t) * k);
    }
    c.fill();
    c.fillStyle = b;
    c.beginPath();
    c.arc(x, y, r * 0.5, 0, Math.PI * 2);
  } else if (m === 'leaf') {
    for (const s of [-1, 0, 1]) {
      c.save();
      c.translate(x, y + r * 0.7);
      c.rotate(s * 0.75);
      c.moveTo(0, 0);
      c.quadraticCurveTo(r * 0.55, -r * 0.8, 0, -r * 1.55);
      c.quadraticCurveTo(-r * 0.55, -r * 0.8, 0, 0);
      c.restore();
    }
  } else if (m === 'bowl') {
    c.arc(x, y, r, 0, Math.PI);
    c.fill();
    c.fillStyle = b;
    c.beginPath();
    c.ellipse(x, y, r * 0.98, r * 0.42, 0, 0, Math.PI * 2);
  } else if (m === 'drop') {
    c.moveTo(x, y - r * 1.2);
    c.bezierCurveTo(x + r * 1.2, y + r * 0.2, x + r * 0.7, y + r, x, y + r);
    c.bezierCurveTo(x - r * 0.7, y + r, x - r * 1.2, y + r * 0.2, x, y - r * 1.2);
  } else if (m === 'cow') {
    c.ellipse(x - r * 0.4, y - r * 0.2, r * 0.6, r * 0.42, 0.4, 0, Math.PI * 2);
    c.ellipse(x + r * 0.5, y + r * 0.35, r * 0.5, r * 0.34, -0.3, 0, Math.PI * 2);
  } else if (m === 'chilli') {
    for (const s of [-1, 1]) {
      c.moveTo(x + s * r * 0.15, y - r * 0.7);
      c.bezierCurveTo(x + s * r * 1.1, y - r * 0.6, x + s * r * 0.9, y + r * 0.6, x + s * r * 0.2, y + r);
      c.bezierCurveTo(x + s * r * 0.5, y + r * 0.3, x + s * r * 0.4, y - r * 0.2, x + s * r * 0.15, y - r * 0.7);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      c.moveTo(x - r, y - r * 0.6 + i * r * 0.6);
      c.bezierCurveTo(x - r * 0.3, y - r * 1.1 + i * r * 0.6, x + r * 0.3, y - r * 0.1 + i * r * 0.6, x + r, y - r * 0.6 + i * r * 0.6);
      c.lineTo(x + r, y - r * 0.35 + i * r * 0.6);
      c.bezierCurveTo(x + r * 0.3, y + r * 0.15 + i * r * 0.6, x - r * 0.3, y - r * 0.85 + i * r * 0.6, x - r, y - r * 0.35 + i * r * 0.6);
    }
  }
  c.fill();
}

let sheet: THREE.CanvasTexture | null = null;

/** The sheet of labels, painted once and kept. */
function labels(): THREE.Texture | null {
  if (sheet || typeof document === 'undefined') return sheet;
  const cv = document.createElement('canvas');
  cv.width = cv.height = COLS * CELL;
  const c = cv.getContext('2d');
  if (!c) return null;
  LABELS.forEach((l, i) => {
    const [x, y] = [(i % COLS) * CELL, Math.floor(i / COLS) * CELL];
    c.save();
    c.beginPath();
    c.rect(x, y, CELL, CELL);
    c.clip();
    c.fillStyle = l.bg;
    c.fillRect(x, y, CELL, CELL);
    // A paler foot and a diagonal of the band's colour, as cheap packets have.
    c.globalAlpha = 0.16;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(x, y + CELL);
    c.lineTo(x + CELL, y + CELL * 0.62);
    c.lineTo(x + CELL, y + CELL);
    c.fill();
    c.globalAlpha = 1;
    mark(c, l.mark, x + CELL / 2, y + CELL * 0.68, CELL * 0.17, l.band, l.bg);
    c.fillStyle = l.band;
    c.beginPath();
    c.ellipse(x + CELL / 2, y + CELL * 0.29, CELL * 0.46, CELL * 0.17, -0.05, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = l.ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = 58;
    do c.font = `italic 900 ${(size -= 2)}px Georgia, serif`;
    while (c.measureText(l.name).width > CELL * 0.76 && size > 20);
    c.fillText(l.name, x + CELL / 2, y + CELL * 0.29);
    c.font = '700 17px system-ui, sans-serif';
    c.fillStyle = new THREE.Color(l.bg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.55 ? '#3a2a1e' : '#fff8e8';
    c.fillText(l.line, x + CELL / 2, y + CELL * 0.51);
    c.font = '600 11px system-ui, sans-serif';
    c.fillText('NET WT. 500 g   MRP ₹ 45', x + CELL / 2, y + CELL * 0.93);
    // The band again down the right edge: it wraps round the side of the pack.
    c.fillStyle = l.band;
    c.fillRect(x + CELL - 14, y, 14, CELL);
    c.restore();
  });
  // One white corner, for parts that are plain colour.
  c.fillStyle = '#ffffff';
  c.fillRect(0, cv.height - 10, 10, 10);
  sheet = new THREE.CanvasTexture(cv);
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.anisotropy = 4;
  return sheet;
}

/** The labels that go on bottles and jars, with the colour of what is in them. */
const POURED: ReadonlyArray<readonly [cell: number, body: string, cap: string]> = [
  [7, '#d8c070', '#1c4f9c'], [12, '#e8902a', '#f0ece0'], [13, '#9a8a2a', '#b8321c'], [14, '#b8dcea', '#2f86b8'], [7, '#c8a040', '#2f7a34'],
];
/** The rest are packets, sacks and boxes: [cell, width, height, depth] of one. */
const PACKED: ReadonlyArray<readonly [cell: number, w: number, h: number, d: number]> = [
  [0, 0.17, 0.25, 0.09], [1, 0.28, 0.34, 0.14], [2, 0.14, 0.2, 0.07], [3, 0.24, 0.12, 0.1], [4, 0.2, 0.3, 0.1], [5, 0.26, 0.33, 0.13],
  [6, 0.2, 0.17, 0.09], [8, 0.15, 0.24, 0.09], [9, 0.18, 0.28, 0.12], [10, 0.22, 0.29, 0.1], [11, 0.24, 0.07, 0.07], [15, 0.17, 0.25, 0.08],
];

/** Collects goods into one mesh. */
export class Goods {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  private readonly c = new THREE.Color();
  /** Off on Low graphics: rounder bottles, and packets with backs. */
  private readonly fine = GeoBuilder.facade;

  /** Turns and places everything added until the next call: at (x, y, z), turned `ry`, tipped `rx`. */
  private place(x: number, y: number, z: number, ry: number, rx: number): void {
    this.m.makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z);
  }

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): void {
    this.v.set(x, y, z).applyMatrix4(this.m);
    this.pos.push(this.v.x, this.v.y, this.v.z);
    this.v.set(nx, ny, nz).transformDirection(this.m);
    this.nrm.push(this.v.x, this.v.y, this.v.z);
    this.uv.push(u, v);
    this.col.push(this.c.r, this.c.g, this.c.b);
  }

  /** One packet standing with its foot at (x, y, z), its face to +z before it is turned. */
  pack(kind: number, x: number, y: number, z: number, ry = 0, rx = 0, shade = 1, size = 1): void {
    const [cell, w0, h0, d0] = PACKED[((kind % PACKED.length) + PACKED.length) % PACKED.length]!;
    const [w, h, d] = [(w0 * size) / 2, h0 * size, (d0 * size) / 2];
    this.place(x, y, z, ry, rx);
    this.c.setScalar(shade);
    const u0 = (cell % COLS) / COLS;
    const v0 = 1 - (Math.floor(cell / COLS) + 1) / COLS;
    const k = 1 / COLS;
    const e = 0.004;
    const quad = (p: ReadonlyArray<readonly [number, number, number]>, n: readonly [number, number, number], u: readonly [number, number], v: readonly [number, number]): void => {
      const t = [[u[0], v[0]], [u[1], v[0]], [u[1], v[1]], [u[0], v[1]]] as const;
      for (const i of [0, 1, 2, 0, 2, 3]) this.vert(...p[i]!, ...n, u0 + e + t[i]![0] * (k - e * 2), v0 + e + t[i]![1] * (k - e * 2));
    };
    quad([[-w, 0, d], [w, 0, d], [w, h, d], [-w, h, d]], [0, 0, 1], [0, 1], [0, 1]);
    if (this.fine) quad([[w, 0, -d], [-w, 0, -d], [-w, h, -d], [w, h, -d]], [0, 0, -1], [0, 1], [0, 1]);
    quad([[w, 0, d], [w, 0, -d], [w, h, -d], [w, h, d]], [1, 0, 0], [0.955, 0.99], [0, 1]);
    quad([[-w, 0, -d], [-w, 0, d], [-w, h, d], [-w, h, -d]], [-1, 0, 0], [0.955, 0.99], [0, 1]);
    quad([[-w, h, d], [w, h, d], [w, h, -d], [-w, h, -d]], [0, 1, 0], [0.04, 0.3], [0.9, 0.985]);
  }

  /** One bottle or jar standing at (x, y, z). */
  bottle(kind: number, x: number, y: number, z: number, ry = 0, rx = 0, size = 1): void {
    const [cell, body, cap] = POURED[((kind % POURED.length) + POURED.length) % POURED.length]!;
    const jar = cell === 13;
    const r = (jar ? 0.055 : 0.042) * size;
    const h = (jar ? 0.17 : 0.27) * size;
    this.place(x, y, z, ry, rx);
    const n = this.fine ? 8 : 5;
    const u0 = (cell % COLS) / COLS;
    const v0 = 1 - (Math.floor(cell / COLS) + 1) / COLS;
    const k = 1 / COLS;
    // Rings from the foot up: [height, radius, colour, or null where the label goes].
    const parts: Array<[number, number, number, number, string | null]> = [
      [0, r * 0.94, h * 0.12, r, body], [h * 0.12, r * 1.02, h * 0.55, r * 1.02, null],
      [h * 0.55, r, h * (jar ? 0.8 : 0.7), r * (jar ? 0.96 : 0.92), body], [h * (jar ? 0.8 : 0.7), r * (jar ? 0.96 : 0.92), h * 0.88, r * (jar ? 0.8 : 0.36), body],
      [h * 0.88, r * (jar ? 0.86 : 0.42), h, r * (jar ? 0.86 : 0.4), cap],
    ];
    // (Low graphics: the foot goes with the label, and the shoulder runs straight to the cap.)
    const rings = this.fine ? parts : [[0, r, h * 0.66, r, null] as const, [h * 0.66, r, h, r * (jar ? 0.86 : 0.4), cap] as const];
    for (const [ya, ra, yb, rb, col] of rings) {
      if (col) this.c.set(col);
      else this.c.setScalar(1);
      for (let i = 0; i < n; i++) {
        const [a0, a1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
        const at = (a: number, top: boolean): void => {
          const rr = top ? rb : ra;
          const f = ((a / (Math.PI * 2)) * 2) % 1.0001;
          this.vert(Math.sin(a) * rr, top ? yb : ya, Math.cos(a) * rr, Math.sin(a), 0, Math.cos(a),
            col ? 0.004 : u0 + (0.03 + f * 0.9) * k, col ? 0.004 : v0 + (top ? 0.93 : 0.12) * k);
        };
        at(a0, false); at(a1, false); at(a1, true);
        at(a0, false); at(a1, true); at(a0, true);
      }
    }
    this.c.set(cap);
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const top = parts[4]![3];
      this.vert(0, h, 0, 0, 1, 0, 0.004, 0.004);
      this.vert(Math.sin(a0) * top, h, Math.cos(a0) * top, 0, 1, 0, 0.004, 0.004);
      this.vert(Math.sin(a1) * top, h, Math.cos(a1) * top, 0, 1, 0, 0.004, 0.004);
    }
  }

  /**
   * A stretch of shelf `len` long, stocked with one thing after another, some of it gone. The shelf
   * runs along the direction `ry` turns +x to; its goods face the way `ry` turns +z to.
   */
  shelf(x: number, y: number, z: number, len: number, depth: number, ry: number, seed: number, room: number, left = 0.75): void {
    const [c, s] = [Math.cos(ry), Math.sin(ry)];
    const h = (i: number): number => {
      const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    let u = -len / 2;
    for (let q = 0; u < len / 2 - 0.12 && q < 60; q++) {
      const what = Math.floor(h(q) * 17);
      const run = 0.35 + h(q + 200) * 0.45;
      const end = Math.min(len / 2, u + run);
      if (h(q + 400) > left) {
        // Taken: a gap, with the odd one lying where it fell.
        if (h(q + 500) > 0.6 && end - u > 0.3) this.pack(what, x + c * (u + 0.2) + s * 0.1, y + 0.05, z - s * (u + 0.2) + c * 0.1, ry + h(q) * 3, -Math.PI / 2, 0.9, 0.9);
        u = end + 0.04;
        continue;
      }
      const poured = what < 4;
      const w = poured ? 0.1 : PACKED[what % PACKED.length]![1] + 0.012;
      const tall = poured ? 0.27 : PACKED[what % PACKED.length]![2];
      const size = Math.min(1, (room - 0.03) / tall);
      for (let i = 0; u + w <= end + 0.02; i++, u += w) {
        // The front few have been bought, or knocked over: the row steps back here and there.
        const back = h(q * 31 + i) > 0.72 ? 0.13 : 0;
        const f = depth / 2 - 0.09 - back;
        const px = x + c * (u + w / 2) + s * f;
        const pz = z - s * (u + w / 2) + c * f;
        const turn = ry + (h(q * 17 + i) - 0.5) * 0.22;
        if (poured) this.bottle(what, px, y, pz, turn, 0, size);
        else this.pack(what, px, y, pz, turn, 0, back ? 0.78 : 1, size);
        // A thing on its flat side takes another on top.
        if (!poured && tall < 0.14) for (let up = 1; up < Math.floor(room / tall) && up < 3; up++) this.pack(what, px, y + up * tall * size, pz, turn + (up % 2 ? 0.05 : -0.04), 0, back ? 0.78 : 1, size);
      }
      u = end + 0.03;
    }
  }

  build(): THREE.Mesh | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const mat = new THREE.MeshLambertMaterial({ map: labels(), vertexColors: true });
    addHeroWindow(mat);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.userData.noCast = m.userData.ownsMaterial = true;
    return m;
  }
}
