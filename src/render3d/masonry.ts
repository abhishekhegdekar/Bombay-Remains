import * as THREE from 'three';
import { GeoBuilder } from './geo';
import type { Rng } from '../core/rng';
import { Surf } from './surfaces';

/**
 * Old Bombay in stone: walls that are really cut through for their windows, with the pane set back
 * in the reveal and a room behind it, balconies on brackets, ribbed domes, arcades. The Taj, the
 * Gateway, the waterfront blocks, the station and the hospital are put together from these.
 *
 * A wall is made in its own frame: x along it from its middle, y up, its face on z = 0 looking
 * along +z. `Wall.place` stands it where it belongs. On Low graphics (GeoBuilder.facade off) the
 * openings stay, and the carving round them is left out.
 */

export type Head = 'pointed' | 'round' | 'flat';

export interface Opening {
  /** Width of the opening, height of its foot above the bay's floor, and of the springing of its head. */
  w: number;
  sill: number;
  spring: number;
  head: Head;
}

/** The outline of an opening `grow` wider all round, from the foot on the right, over the head. */
function outline(o: Opening, grow: number, seg: number): THREE.Vector2[] {
  const a = o.w / 2 + grow;
  const pts = [new THREE.Vector2(a, o.sill - (o.sill > 0.05 ? grow : 0)), new THREE.Vector2(a, o.spring)];
  if (o.head === 'flat') pts.push(new THREE.Vector2(a, o.spring + grow), new THREE.Vector2(-a, o.spring + grow));
  else if (o.head === 'round') for (let i = 1; i < seg; i++) pts.push(new THREE.Vector2(Math.cos((i / seg) * Math.PI) * a, o.spring + Math.sin((i / seg) * Math.PI) * a));
  else {
    // Two arcs of 3/4 of the width, meeting in a point.
    const R = a * 1.5;
    const top = Math.acos((R - a) / R);
    const half = Math.max(2, seg >> 1);
    for (let i = 1; i <= half; i++) pts.push(new THREE.Vector2(a - R + Math.cos((i / half) * top) * R, o.spring + Math.sin((i / half) * top) * R));
    for (let i = half - 1; i >= 1; i--) pts.push(new THREE.Vector2(R - a - Math.cos((i / half) * top) * R, o.spring + Math.sin((i / half) * top) * R));
  }
  pts.push(new THREE.Vector2(-a, o.spring), new THREE.Vector2(-a, pts[0]!.y));
  return pts;
}

/** The top of an opening's head. */
export function headTop(o: Opening): number {
  return o.spring + (o.head === 'flat' ? 0 : o.head === 'round' ? o.w / 2 : Math.sqrt((0.75 * o.w) ** 2 - (0.25 * o.w) ** 2));
}

/** Keeps the triangles that `keep` says yes to (by their middle and their normal). */
function sift(geo: THREE.BufferGeometry, keep: (m: THREE.Vector3, n: THREE.Vector3) => boolean): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
  const [pos, nor]: [number[], number[]] = [[], []];
  const [m, v, k] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    m.set(0, 0, 0);
    for (let j = 0; j < 3; j++) m.add(v.fromBufferAttribute(p, i + j));
    if (!keep(m.divideScalar(3), k.fromBufferAttribute(n, i))) continue;
    for (let j = 0; j < 3; j++) {
      pos.push(p.getX(i + j), p.getY(i + j), p.getZ(i + j));
      nor.push(n.getX(i + j), n.getY(i + j), n.getZ(i + j));
    }
  }
  g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

const cut = (shape: THREE.Shape, depth: number, back: number): THREE.BufferGeometry =>
  new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, back);

/** A bay of wall w by h with an opening through it: the face and the reveal, `deep` metres back. */
export function bayWall(w: number, h: number, o: Opening, deep: number, seg = 8): THREE.BufferGeometry {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, h), new THREE.Vector2(-w / 2, h)]);
  s.holes.push(new THREE.Path(outline({ ...o, sill: Math.max(0.01, o.sill) }, 0, seg)));
  // No back, and no edges where the next bay follows on.
  return sift(cut(s, deep, -deep), (m, n) => n.z > 0.5 || (n.z > -0.5 && Math.abs(m.x) < w / 2 - 1e-3 && m.y > 1e-3 && m.y < h - 1e-3));
}

/** A raised band round an opening. */
export function surround(o: Opening, wide: number, proud: number, seg = 8): THREE.BufferGeometry {
  const outer = outline(o, wide, seg);
  const inner = outline(o, 0, seg);
  const s = new THREE.Shape([...outer, ...inner.reverse()]);
  return sift(cut(s, proud, 0), (_m, n) => n.z > -0.5);
}

/** The opening's own shape, flat: a pane, or the dark behind it. */
function paneShape(o: Opening, seg = 8): THREE.BufferGeometry {
  return new THREE.ShapeGeometry(new THREE.Shape(outline(o, 0.02, seg)), 1);
}

/** What is seen of a lit room: warm at the ceiling, darker to the floor, so a window has depth. */
export function lampLit(geo: THREE.BufferGeometry, colour: string, y0: number, y1: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute('position');
  const [top, foot, c] = [new THREE.Color(colour), new THREE.Color(colour), new THREE.Color()];
  foot.lerp(new THREE.Color('#3a1c0c'), 0.72);
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.copy(foot).lerp(top, Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0))) ** 0.8).toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Colours of rooms at night. Not one of them as bright as a lamp. */
const ROOMS = ['#e8a860', '#d99a58', '#f0bb78', '#c98a50', '#e6b47c'];
const CURTAINS = ['#7a4a38', '#8a6a4a', '#5a4038', '#94805e'];

/** A length of wall being put together bay by bay. */
export class Wall {
  readonly b = new GeoBuilder();
  readonly glow = new GeoBuilder();
  /** For what is only seen from far: no frames, no curtains, no carving. */
  plain = !GeoBuilder.facade;
  private readonly cache = new Map<string, THREE.BufferGeometry>();
  private readonly m = new THREE.Matrix4();

  constructor(private readonly rng: Rng, readonly stone: string, readonly trim: string, surface: number = Surf.Rock) {
    this.b.surface = surface;
  }

  private kept(key: string, colour: string | null, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    const k = `${colour}|${key}`;
    let g = this.cache.get(k);
    if (!g) {
      const one = new GeoBuilder();
      one.surface = this.b.surface;
      const made = make();
      if (colour) one.add(made, colour, 0, 0, 0);
      else one.addPainted(made);
      this.cache.set(k, (g = one.build()));
    }
    return g;
  }

  private put(to: GeoBuilder, g: THREE.BufferGeometry, x: number, y: number, z: number): void {
    to.addBuilt(g, this.m.makeTranslation(x, y, z));
  }

  /** A bay w by h with its middle at x and its floor at y. `lit`: how likely somebody is in. */
  bay(x: number, y: number, w: number, h: number, o: Opening, lit: number, deep = 0.42, stone = this.stone): void {
    const { b, glow, rng } = this;
    const id = `${w.toFixed(3)},${h.toFixed(3)},${o.w},${o.sill},${o.spring},${o.head},${deep}`;
    const top = headTop(o);
    // Stone is never one colour: each bay comes in one of three.
    const shade = [0.94, 1, 1.05][rng.int(0, 3)]!;
    this.put(b, this.kept(`bay${id}`, `#${new THREE.Color(stone).multiplyScalar(shade).getHexString()}`, () => bayWall(w, h, o, deep)), x, y, 0);
    const on = rng.chance(lit);
    const was = b.surface;
    b.surface = Surf.None;
    if (on) {
      const c = ROOMS[rng.int(0, ROOMS.length)]!;
      this.put(glow, this.kept(`pane${id}`, null, () => lampLit(paneShape(o), c, o.sill, top)), x, y, -deep);
      // Curtains, drawn back or half across.
      if (!this.plain && rng.chance(0.6)) for (const s of [-1, 1]) {
        const cw = o.w * rng.range(0.12, 0.34);
        b.box(cw, o.spring - o.sill, 0.03, x + s * (o.w / 2 - cw / 2), y + (o.spring + o.sill) / 2, -deep + 0.04, CURTAINS[rng.int(0, CURTAINS.length)]!);
      }
    } else this.put(b, this.kept(`dark${id}`, rng.chance(0.5) ? '#23272e' : '#2c2f35', () => paneShape(o)), x, y, -deep);
    // The frame: a mullion, a transom where the head begins.
    const wood = '#4a3a2c';
    b.box(0.06, top - o.sill - 0.05, 0.05, x, y + (top + o.sill) / 2, -deep + 0.07, wood);
    b.box(o.w, 0.07, 0.05, x, y + o.spring, -deep + 0.07, wood);
    if (!this.plain) {
      for (const s of [-1, 1]) b.box(0.05, o.spring - o.sill, 0.05, x + s * (o.w / 2 - 0.03), y + (o.spring + o.sill) / 2, -deep + 0.07, wood);
      b.box(o.w, 0.04, 0.05, x, y + o.sill + (o.spring - o.sill) * 0.5, -deep + 0.07, wood);
    }
    b.surface = was;
    if (!this.plain) this.put(b, this.kept(`ring${id}`, this.trim, () => surround(o, 0.13, 0.08)), x, y, 0);
    if (o.sill > 0.2) b.box(o.w + 0.45, 0.13, 0.26, x, y + o.sill - 0.07, 0.1, this.trim);
  }

  /** A balcony at floor height y: a slab on brackets, turned balusters and a rail. */
  balcony(x: number, y: number, w: number, out = 0.95): void {
    const { b, trim } = this;
    b.box(w, 0.14, out, x, y - 0.07, out / 2, trim);
    b.box(w - 0.12, 0.08, out - 0.1, x, y - 0.18, out / 2 - 0.05, trim);
    for (const s of [-1, 1]) {
      const bx = x + s * (w / 2 - 0.25);
      b.box(0.14, 0.5, 0.2, bx, y - 0.45, 0.1, trim);
      b.box(0.13, 0.22, out * 0.7, bx, y - 0.32, out * 0.36, trim, -0.42, 0, 0);
    }
    b.box(w, 0.09, 0.12, x, y + 0.92, out - 0.08, trim);
    for (const s of [-1, 1]) {
      b.box(0.09, 0.09, out, x + s * (w / 2 - 0.05), y + 0.92, out / 2, trim);
      b.box(0.14, 0.95, 0.14, x + s * (w / 2 - 0.07), y + 0.47, out - 0.08, trim);
    }
    const n = !this.plain ? Math.round(w / 0.24) : Math.round(w / 0.6);
    for (let i = 1; i < n; i++) b.box(0.07, 0.86, 0.07, x - w / 2 + (w * i) / n, y + 0.45, out - 0.08, trim, 0, Math.PI / 4, 0);
    for (let i = 1; i < 3; i++) for (const s of [-1, 1]) b.box(0.07, 0.86, 0.07, x + s * (w / 2 - 0.05), y + 0.45, (out * i) / 3, trim);
  }

  /** A stepped string course along the wall, with its little blocks underneath when `teeth`. */
  course(x: number, y: number, w: number, tall: number, out: number, teeth = false): void {
    const { b, trim } = this;
    b.box(w, tall * 0.55, out, x, y + tall * 0.27, out / 2 - 0.05, trim);
    b.box(w, tall * 0.45, out * 0.6, x, y - tall * 0.2, out * 0.3 - 0.05, trim);
    if (teeth && !this.plain) for (let k = -w / 2 + 0.3; k < w / 2 - 0.1; k += 0.7) b.box(0.24, 0.26, out * 0.75, x + k, y - tall * 0.42 - 0.12, out * 0.37 - 0.05, trim);
  }

  /** Stands the wall: its middle at (x, y, z), turned by `ry`. */
  place(b: GeoBuilder, glow: GeoBuilder, x: number, y: number, z: number, ry = 0): void {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    for (const [from, to] of [[this.b, b], [this.glow, glow]] as const) if (from.partCounts().length) {
      const g = from.build();
      to.addBuilt(g, m);
      g.dispose();
    }
    for (const g of this.cache.values()) g.dispose();
    this.cache.clear();
  }
}

/** A dome's side, from its foot (1, 0) to its crown (0, 1): a plain one, or one that swells first. */
function domeProfile(onion: number, n: number): Array<[number, number]> {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const a = t * (Math.PI / 2);
    const swell = onion * Math.sin(Math.min(1, t * 2.2) * Math.PI) * 0.16;
    // Drawn up to a point at the end.
    return [i === n ? 0.001 : Math.cos(a) ** (1 + onion * 0.35) + swell, Math.sin(a) * (1 - onion * 0.12) + onion * 0.12 * t ** 3];
  });
}

/**
 * A ribbed dome r wide and h high, its foot at y, with a finial. `onion` 0 is a plain dome, 1 swells
 * out over its foot. The ribs are part of its skin, so the light runs over them.
 */
export function ribDome(b: GeoBuilder, x: number, y: number, z: number, r: number, h: number, colour: string, ribs: number, onion = 0, gold = '#c9a24a'): void {
  const fine = GeoBuilder.facade;
  // Eight corners to a rib on a big dome: with fewer the light breaks into squares.
  const round = ribs * (fine ? (r > 3 ? 8 : 6) : 2);
  const g = new THREE.LatheGeometry(domeProfile(onion, fine ? (r > 3 ? 18 : 12) : 7).map(([a, c]) => new THREE.Vector2(a * r, c * h)), round);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [px, pz] = [p.getX(i), p.getZ(i)];
    const k = 1 + 0.045 * Math.max(0, Math.cos(Math.atan2(pz, px) * ribs)) ** 2;
    p.setXYZ(i, px * k, p.getY(i), pz * k);
  }
  g.computeVertexNormals();
  const was = b.surface;
  b.surface = Surf.Plaster;
  b.add(g, colour, x, y, z);
  b.surface = Surf.None;
  b.lathe([[0.001, 0], [r * 0.16, 0], [r * 0.05, h * 0.05], [r * 0.09, h * 0.09], [r * 0.04, h * 0.13], [r * 0.055, h * 0.17], [0.012, h * 0.34]], x, y + h * 0.97, z, gold, 1, 8);
  b.surface = was;
}

/** A pavilion on a roof: slim columns under arches, an eave and a small dome. Seen through from side to side. */
export function chhatri(b: GeoBuilder, x: number, y: number, z: number, r: number, h: number, stone: string, trim: string, dome: string, onion = 0.6): void {
  const sides = 8;
  const w = 2 * r * Math.tan(Math.PI / sides);
  const o: Opening = { w: w * 0.62, sill: h * 0.16, spring: h * 0.62, head: 'pointed' };
  b.add(new THREE.CylinderGeometry(r * 1.22, r * 1.3, h * 0.09, sides).rotateY(Math.PI / 8), trim, x, y + h * 0.045, z);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    b.add(bayWall(w, h, o, r * 0.16, 6), stone, x + Math.sin(a) * r, y + h * 0.05, z + Math.cos(a) * r, 0, a, 0);
    // The inside of the wall opposite, seen through the arches.
    b.add(bayWall(w * 0.86, h, { ...o, w: o.w * 0.98 }, 0.01, 6), stone, x + Math.sin(a) * r * 0.84, y + h * 0.05, z + Math.cos(a) * r * 0.84, 0, a + Math.PI, 0);
  }
  b.add(new THREE.CylinderGeometry(r * 1.45, r * 1.12, h * 0.1, sides).rotateY(Math.PI / 8), trim, x, y + h * 1.08, z);
  b.add(new THREE.CylinderGeometry(r * 1.0, r * 1.05, h * 0.1, 16), trim, x, y + h * 1.17, z);
  ribDome(b, x, y + h * 1.2, z, r * 0.98, r * 1.25, dome, 8, onion);
}

const quad = (w: number, h: number): THREE.BufferGeometry => new THREE.PlaneGeometry(w, h);

/**
 * A block of flats that is only ever seen from far: floors, bands of windows with a few people in,
 * a parapet, a tank and a stair head on the roof. Few triangles, but no two alike. `plain`: farther
 * off still, a floor's dark windows are one band.
 */
export function farBlock(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number, w: number, d: number, h: number, colour: string, lit = 0.24, plain = false): void {
  const was = b.surface;
  b.surface = Surf.Plaster;
  const fh = rng.range(3.1, 3.7);
  const floors = Math.max(2, Math.floor(h / fh));
  const wing = rng.chance(0.5) ? rng.range(0.25, 0.4) * w : 0;
  const top = floors * fh;
  b.box(w, top, d, x, top / 2, z, colour);
  if (wing) b.box(wing, top - fh * rng.int(1, 3), 2.4, x + (rng.chance(0.5) ? 1 : -1) * (w / 2 - wing / 2), (top - fh) / 2, z + d / 2 + 1.2, colour);
  b.surface = Surf.None;
  const pale = `#${new THREE.Color(colour).lerp(new THREE.Color('#d8d0c0'), 0.3).getHexString()}`;
  const dark = '#24262c';
  const cols = Math.max(3, Math.round(w / 3));
  const cw = (w - 1) / cols;
  const front = z + d / 2 + 0.05;
  const stair = rng.int(0, cols);
  const wide = rng.range(0.5, 0.74);
  for (let f = 0; f < floors; f++) {
    const y = f * fh;
    if (plain) b.add(quad(w - 1, fh * 0.42), dark, x, y + fh * 0.55, front);
    else if (f) b.add(quad(w + 0.3, 0.22), pale, x, y, front + 0.12);
    for (let k = 0; k < cols; k++) {
      const wx = x - w / 2 + 0.5 + cw * (k + 0.5);
      const on = rng.chance(k === stair ? 0.85 : lit);
      const [ww, wh] = k === stair ? [cw * 0.3, fh * 0.7] : [cw * wide, fh * 0.48];
      if (on) glow.addPainted(lampLit(quad(ww, wh), k === stair ? '#8f9a92' : ROOMS[rng.int(0, ROOMS.length)]!, -wh / 2, wh / 2).translate(wx, y + fh * 0.55, front + 0.02));
      else if (!plain) b.add(quad(ww, wh), dark, wx, y + fh * 0.55, front + 0.02);
    }
    // The side that shows past its neighbour.
    if (!plain) for (const s of [-1, 1]) b.add(quad(d * 0.6, fh * 0.4), dark, x + s * (w / 2 + 0.03), y + fh * 0.55, z, 0, (s * Math.PI) / 2, 0);
  }
  b.surface = Surf.Plaster;
  b.box(w + 0.4, 0.9, d + 0.4, x, top + 0.3, z, pale);
  b.box(w * 0.24, 2.8, d * 0.3, x + rng.range(-0.25, 0.25) * w, top + 2.1, z, colour);
  b.cylinder(1.1, 1.7, x + rng.range(-0.35, 0.35) * w, top + 1.6, z + d * 0.2, '#2e3034', 10);
  b.surface = was;
}
