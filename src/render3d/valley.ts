import * as THREE from 'three';
import { Rng } from '../core/rng';
import { forest, landPaint, landSheet, mist, ribbon, tintMist, type LandPlan, type TreeSpot } from './country';
import { GeoBuilder } from './geo';
import { valueNoise } from './peaks';
import { WaterMaterial } from './water';

/**
 * The country round the camp as it is seen from the relay tower: a river that comes down from the
 * hills and goes past the fence, fields nobody has cut, forest, and row behind row of flat-topped
 * hills going pale with distance. One sheet of ground round the tower, fine near its feet and coarse
 * at the rim, so it is one draw however far the eye goes.
 */

/** Where the sun comes up: the way the river comes from, and what the dish has to look at. */
export const SUNRISE = new THREE.Vector3(-0.74, 0, -0.67).normalize();
/** The camp inside its fence, metres from the tower. */
export const YARD = { x0: -36, x1: 44, z0: -74, z1: 17 } as const;
const RIM = 2100;
const RIVER = -0.75;

const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;

/** The middle of the river, z metres along. It bends past the camp and climbs away towards the sunrise. */
export function riverX(z: number): number {
  const up = Math.max(0, -z - 170);
  return -92 + 30 * Math.sin(z / 150 + 0.6) + 13 * Math.sin(z / 57) - up * 0.92 + 60 * Math.sin(up / 210) - Math.max(0, z - 150) * 0.35;
}

/** How far a place is from the middle of the river, near enough. */
function fromRiver(x: number, z: number): number {
  const slope = (riverX(z + 2) - riverX(z - 2)) / 4;
  return Math.abs(x - riverX(z)) / Math.hypot(1, slope);
}

/** The road out of the camp gate, going east. */
function roadZ(x: number): number {
  return -22 + 46 * Math.sin((x - 44) / 170) + (x - 44) * 0.12;
}

const ROWS = [
  { r: 470, h: 62, w: 120, n: 150, seed: 3 },
  { r: 820, h: 128, w: 165, n: 230, seed: 11 },
  { r: 1230, h: 215, w: 210, n: 320, seed: 23 },
  { r: 1720, h: 330, w: 260, n: 430, seed: 41 },
] as const;

/** The height of the land. Flat in the yard, a bed for the river, hills beyond. */
export function landAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const out = Math.hypot(Math.max(YARD.x0 - x, 0, x - YARD.x1), Math.max(YARD.z0 - z, 0, z - YARD.z1));
  const loose = smooth(out, 8, 130);
  let h = loose * ((valueNoise(x / 118, z / 118, 5) - 0.32) * 21 + (valueNoise(x / 41, z / 41, 9) - 0.5) * 5);
  const river = fromRiver(x, z);
  // The hills stand back where the river comes through.
  const pass = 1 - 0.86 * Math.exp(-((river / (120 + r * 0.05)) ** 2));
  for (const o of ROWS) {
    const at = (r - o.r) / o.w;
    if (at < -2.4 || at > 2.4) continue;
    const a = valueNoise(x / o.n + 40, z / o.n, o.seed);
    const b = valueNoise(x / (o.n * 0.36), z / (o.n * 0.36), o.seed + 3);
    // Flat on top, as these hills are, and cut into by gullies on the way up.
    const crest = smooth(a * 0.78 + b * 0.32, 0.3, 0.68);
    h += o.h * crest * Math.exp(-at * at * 1.5) * pass * (0.86 + 0.28 * valueNoise(x / 60, z / 60, o.seed + 8));
  }
  return lerp(-2.6, h + 0.35 * smooth(river, 20, 60) * loose, smooth(river, 13, 34));
}

const C = (hex: string): THREE.Color => new THREE.Color(hex);
const PAINT = {
  yard: C('#8d7859'), grass: C('#6f9241'), lush: C('#4f7f3c'), dry: C('#a59a52'), wood: C('#39623c'), bank: C('#c0a878'), rock: C('#83705f'), top: C('#7f9150'),
};

/** Trees stand here: 0 open ground, 1 thick forest. */
function woods(x: number, z: number): number {
  const river = fromRiver(x, z);
  if (river < 38) return 0;
  const out = Math.hypot(Math.max(YARD.x0 - x, 0, x - YARD.x1), Math.max(YARD.z0 - z, 0, z - YARD.z1));
  if (out < 9 || Math.abs(z - roadZ(x)) < 9 && x > 40) return 0;
  const n = valueNoise(x / 92, z / 92, 61) * 0.72 + valueNoise(x / 27, z / 27, 67) * 0.28;
  return smooth(n + 0.16 * smooth(Math.hypot(x, z), 260, 560) + 0.3 * Math.exp(-(((river - 52) / 13) ** 2)), 0.5, 0.66);
}

function paint(x: number, z: number, h: number, steep: number, out: THREE.Color): void {
  const n = valueNoise(x / 19, z / 19, 71);
  out.copy(PAINT.grass).lerp(PAINT.lush, valueNoise(x / 60, z / 60, 73)).lerp(PAINT.dry, 0.35 * n);
  out.lerp(PAINT.wood, 0.85 * woods(x, z));
  out.lerp(PAINT.top, 0.6 * smooth(h, 60, 180));
  out.lerp(PAINT.rock, 0.75 * smooth(steep, 0.5, 0.95));
  const inYard = 1 - smooth(Math.hypot(Math.max(YARD.x0 - x, 0, x - YARD.x1), Math.max(YARD.z0 - z, 0, z - YARD.z1)), 0, 7);
  out.lerp(PAINT.yard, inYard * (0.72 + 0.28 * n));
  const river = fromRiver(x, z);
  out.lerp(PAINT.bank, (1 - smooth(river, 21, 29)) * 0.85);
  // (Under the trees it is darker than it is out in the open.)
  out.multiplyScalar(0.86 + 0.24 * valueNoise(x / 7, z / 7, 89));
}

/** How far a place is laid out in fields: flat land, away from the camp, the river and the trees. */
function sown(x: number, z: number, steep: number): number {
  const out = Math.hypot(Math.max(YARD.x0 - x, 0, x - YARD.x1), Math.max(YARD.z0 - z, 0, z - YARD.z1));
  const patch = smooth(valueNoise(x / 130, z / 130, 83), 0.36, 0.44);
  return patch * (1 - smooth(steep, 0.12, 0.26)) * smooth(out, 26, 40) * smooth(fromRiver(x, z), 40, 50) * (1 - 0.9 * woods(x, z)) * (1 - smooth(Math.hypot(x, z), 560, 760));
}

const PLAN: LandPlan = {
  at: landAt, paint, woods, sown, rim: RIM,
  steps: (x, z, steep) => smooth(steep, 0.12, 0.3) * (1 - smooth(steep, 0.7, 1)) * (1 - 0.8 * woods(x, z)) * (1 - smooth(Math.hypot(x, z), 700, 1000)),
};

export class Valley {
  readonly group = new THREE.Group();
  private readonly water = new WaterMaterial();
  private readonly clock = { value: 0 };
  private readonly sunUp = { value: 0 };
  private readonly mist: THREE.Mesh;

  /** `fine`: not Low graphics. */
  constructor(fine: boolean) {
    const land = new THREE.Mesh(fine ? landSheet(PLAN, 104, 184) : landSheet(PLAN, 68, 112), landPaint());
    land.userData.backdrop = land.userData.ownsMaterial = true;
    land.receiveShadow = true;
    this.group.add(land);

    const line: Array<[number, number]> = [];
    for (let z = 760; z > -1700; z -= 13) line.push([riverX(z), z]);
    this.water.uniforms.uCalm!.value = 1;
    const river = new THREE.Mesh(ribbon(line, 40, () => RIVER, '#3f6f7c'), this.water);
    river.userData.backdrop = river.userData.ownsMaterial = true;
    this.group.add(river);

    const b = new GeoBuilder();
    // The road, out of the gate and away east.
    const road: Array<[number, number]> = [];
    for (let x = YARD.x1 - 2; x < 640; x += 7) road.push([x, roadZ(x)]);
    const lift = (x: number, z: number): number => landAt(x, z) + 0.12 + Math.min(1.1, Math.hypot(x, z) * 0.003);
    const tar = ribbon(road, 3.4, lift, '#55524f');
    tar.deleteAttribute('shoreDist');
    const plain = new THREE.MeshLambertMaterial({ vertexColors: true });
    const strip = new THREE.Mesh(tar, plain);
    strip.userData.backdrop = strip.userData.ownsMaterial = true;
    this.group.add(strip);
    this.farms(b);
    const built = new THREE.Mesh(b.build(), plain);
    built.userData.backdrop = true;
    this.group.add(built);

    this.forest(fine);
    this.mist = mist(this.clock, this.sunUp, (sheet, rng) => {
      for (let z = 330; z > -1180; z -= 74) for (const k of [0, 1]) sheet(riverX(z) + rng.range(-20, 20), 2.4 + k * 4.2 + rng.range(0, 2), z + rng.range(-12, 12), 72 + rng.range(0, 34), 62, rng.next());
      for (let i = 0; i < 22; i++) {
        const a = rng.range(0, Math.PI * 2);
        const r = rng.range(170, 780);
        const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
        sheet(x, Math.min(26, landAt(x, z)) + rng.range(5, 11), z, rng.range(90, 170), rng.range(70, 120), rng.next());
      }
    });
    this.group.add(this.mist);
  }

  /** Little farmhouses among the fields, their roofs fallen in or not. */
  private farms(b: GeoBuilder): void {
    const rng = new Rng(404);
    for (let i = 0; i < 26; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(125, 380);
      const [cx, cz] = [Math.sin(a) * r, Math.cos(a) * r];
      if (fromRiver(cx, cz) < 55 || woods(cx, cz) > 0.3) continue;
      for (let k = 0; k < 3; k++) {
        const [x, z, turn] = [cx + rng.range(-14, 14), cz + rng.range(-14, 14), rng.range(0, 3)];
        const y = landAt(x, z);
        const [w, d] = [rng.range(5, 8), rng.range(4, 6)];
        b.box(w, 3, d, x, y + 1.3, z, rng.chance(0.5) ? '#c9b48e' : '#a98a6a', 0, turn, 0);
        const roof = new THREE.CylinderGeometry(0.01, d * 0.78, 2, 4, 1).rotateY(Math.PI / 4).scale((w + 1) / (d * 1.1), 1, 1);
        b.add(roof, rng.chance(0.6) ? '#9c4f38' : '#6d5a48', x, y + 3.7, z, 0, turn, 0);
      }
    }
  }

  private forest(fine: boolean): void {
    const rng = new Rng(5150);
    const want = fine ? 4200 : 1300;
    const spots: TreeSpot[] = [];
    for (let tries = 0; spots.length < want && tries < want * 14; tries++) {
      const a = rng.range(0, Math.PI * 2);
      const r = 46 + 900 * Math.pow(rng.next(), 1.25);
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      if (rng.next() < woods(x, z) * 0.92 + 0.012 * (fromRiver(x, z) > 34 ? 1 : 0)) {
        const out = Math.hypot(Math.max(YARD.x0 - x, 0, x - YARD.x1), Math.max(YARD.z0 - z, 0, z - YARD.z1));
        if (out > 7 && !(x > 38 && Math.abs(z - roadZ(x)) < 8)) spots.push([x, z, r]);
      }
    }
    this.group.add(...forest(PLAN, spots, rng, fine ? 190 : 110));
  }

  /** `up`: 0 before dawn, 1 the sun over the hills. */
  update(t: number, up: number, air: THREE.Color, sky: THREE.Color, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, dir: THREE.Vector3, glow: THREE.Color): void {
    this.clock.value = t;
    this.sunUp.value = up;
    this.water.sync(t, sky, sun, hemi);
    this.water.path(dir, glow);
    tintMist(this.mist, air, 0.16 + 0.12 * up);
  }
}
