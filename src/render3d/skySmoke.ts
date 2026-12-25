import * as THREE from 'three';
import { ParticleCloud } from './cloud';
import { wind } from './wind';

/**
 * Story mood: burning debris on the footpaths, each sending a column of black smoke out over
 * the rooftops, so the city reads as burning without a word. Four columns ride ahead of the camera
 * and are re-placed further up the road as they fall behind. One draw call for all of them.
 */
const COLUMNS = 4;
const PER = 26;
const SPACING = 45;

interface Column {
  x: number;
  y: number;
  z: number;
  lean: number;
}

export class SkySmoke {
  private readonly cloud = new ParticleCloud(COLUMNS * PER, true);
  private readonly cols: Column[] = [];
  private readonly age = new Float32Array(COLUMNS * PER);
  private seed = 1;
  private on = false;
  private t = 0;
  private readonly air = new THREE.Vector2();

  constructor(scene: THREE.Scene) {
    scene.add(this.cloud.points);
    this.cloud.points.visible = false;
    for (let i = 0; i < COLUMNS; i++) this.cols.push({ x: 0, y: 0, z: 1e9, lean: 0 });
    for (let i = 0; i < this.age.length; i++) this.age[i] = (i % PER) / PER;
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  setOn(on: boolean, seed = 1): void {
    this.on = on;
    this.cloud.points.visible = on;
    this.seed = seed;
    for (const c of this.cols) c.z = 1e9;
  }

  /** Where the debris under each column is burning. */
  fires(put: (x: number, y: number, z: number, h: number) => void): void {
    if (this.on) for (const c of this.cols) if (c.z < 1e8) put(c.x, c.y + 0.1, c.z, 1.1);
  }

  /** `camZ` is the road position under the camera (negative z ahead); `half` the road's half width. */
  update(dt: number, camZ: number, half: number, ground: (x: number, z: number) => number, camera: THREE.PerspectiveCamera, heightPx: number): void {
    if (!this.on) return;
    this.t += dt;
    for (let c = 0; c < COLUMNS; c++) {
      const col = this.cols[c]!;
      // Behind the camera (or never placed): put it further up the road, off to one side.
      if (col.z > camZ + 20) {
        const ahead = this.cols.reduce((m, o) => (o.z < 1e8 ? Math.min(m, o.z) : m), camZ + 10);
        col.z = Math.min(camZ - 25, ahead - SPACING * (0.7 + this.rand() * 0.6));
        const side = this.rand() < 0.5 ? -1 : 1;
        // Burning debris on the footpath; the smoke drifts out over the rooftops.
        col.x = side * (half + 1.3 + this.rand() * 1.2);
        col.y = ground(col.x, col.z);
        col.lean = side * (0.25 + this.rand() * 0.2);
      }
      // The shared wind carries the smoke (gusting with it), but always at least a little away
      // from the road, so a column never rolls across the street in front of the camera.
      wind.at(col.x, col.z, this.air);
      const side = Math.sign(col.x) || 1;
      let lx = col.lean * 4.5 + this.air.x * 1.3;
      if (lx * side < 0.8) lx = 0.8 * side;
      const lz = 1.5 + this.air.y * 1.3;
      for (let k = 0; k < PER; k++) {
        const i = c * PER + k;
        let a = this.age[i]! + dt / 9;
        if (a > 1) a -= 1;
        this.age[i] = a;
        if (k < 4) {
          // Sparks off the fire at its foot (the flame itself is the road's: see fires).
          const up = (this.t * (0.5 + k * 0.13) + k * 0.31) % 1;
          this.cloud.set(i, col.x + Math.sin(this.t * 3 + k * 2.3) * 0.25 * (0.4 + up), 0.5 + up * 1.8, col.z + (k % 2) * 0.2, '#ffb04a', 0.14, 0.9 * (1 - up));
          continue;
        }
        // Smoke: rises, spreads, leans with the wind, fades at the top.
        // The street camera looks down, so a tall column would rise off the top of the screen:
        // keep the smoke low and let it roll out over the rooftops instead.
        // No two puffs are the same size or keep to the same line, and each is wide enough to run into
        // the next, so the column billows instead of showing as a string of balls.
        const own = Math.sin(i * 12.9898) * 43758.5453;
        const r = own - Math.floor(own);
        const h = a * (6 + r * 2.5);
        const spread = (2.4 + a * 7.5) * (0.75 + r * 0.6);
        const wob = Math.sin(i * 1.7 + this.t * 0.4) * (0.25 + a * 2.6);
        const alpha = Math.min(1, a * 7) * (1 - a) ** 1.3 * (0.6 + r * 0.35);
        const out = a * (0.8 + r * 0.35);
        this.cloud.set(i, col.x + out * lx * 2 + wob, 0.9 + h, col.z + out * lz * 2 + wob * 0.4, a < 0.2 ? '#201b19' : r < 0.5 ? '#2f2b2c' : '#3a3638', spread, alpha);
      }
    }
    this.cloud.commit(camera, heightPx);
  }
}
