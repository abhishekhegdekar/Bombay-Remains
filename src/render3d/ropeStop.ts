import * as THREE from 'three';
import { CABIN, PYLONS } from '../systems/ride';
import type { SetKit } from './checkpoints';
import { shrub, sward, verge } from './flora';
import { GeoBuilder, setMesh } from './geo';
import { cityBus } from './heavy';
import { patchyGround } from './peaks';
import { atWindows, panes } from './ropeCabin';
import { onRim, RopeSite, wireY } from './ropeSite';
import { cabin, cabinDoor, farStation, pylons, station, trolley, wire } from './ropeWorks';
import { Surf } from './surfaces';
import type { Vista } from './vista';

/** Where the upper station stands, in the story scene's own metres: to the right of the group and behind it, so the wire runs out over their heads. */
export const ROPE_AT_STOP = [12, -13] as const;
const [OX, OZ] = ROPE_AT_STOP;

/** Morning up there: a deep sky, and as much light off the cloud as out of it. */
export const ROPE_LIGHT = { sky: '#c3d9ea', hemiSky: '#e6f0ff', hemiGround: '#a39c86', hemi: 1.7, sun: '#fff2da', sunI: 2.1, fog: [140, 3700] as [number, number] };
const GRASS = '#5f7a3a';
/** The cloud's own light and shade, as the screen shows them. */
const LIT = new THREE.Color(1, 0.98, 0.94);
const DARK = new THREE.Color(0.62, 0.7, 0.83);

/**
 * The car park at Tiger Point, where the story scenes before and after the ride are told: the same
 * station, wire and valley of cloud as in the play (ropeSite.ts, ropeWorks.ts), behind the group.
 * Before, the yellow cabin hangs far out with six children in it; after, there is only the wire that is left.
 */
export class RopeStop implements Vista {
  readonly group = new THREE.Group();
  readonly sky = null;
  private readonly site: RopeSite;
  private readonly cabin = new THREE.Group();
  private readonly trolley = new THREE.Group();
  private readonly toSun = new THREE.Vector3();
  private readonly shades = [new THREE.Vector4(), new THREE.Vector4()];
  private readonly ring = { at: new THREE.Vector3(), k: 0 };

  /** `k`: the scene's own kit, for what stands near the people. */
  constructor(k: SetKit, mat: THREE.Material, glowMat: THREE.Material, fine: boolean, after: boolean, private readonly sun: THREE.DirectionalLight) {
    this.site = new RopeSite(fine);
    // (The plateau climbs a little from its edge; the car park was dug flat into it.)
    this.site.group.position.y = -0.3;
    this.group.position.set(OX, 0, OZ);
    const [b, glow, far] = [new GeoBuilder(), new GeoBuilder(), new GeoBuilder()];
    station(b, glow);
    pylons(far);
    farStation(far);
    // (What is left when it has parted runs from the first pylon to the other side.)
    wire(far, after ? PYLONS[0] : 0);
    const away = setMesh(far, mat);
    away.userData.backdrop = true;
    this.group.add(this.site.group, setMesh(b, mat), new THREE.Mesh(glow.build(), glowMat), away);
    if (!after) {
      const [cb, gb, tb] = [new GeoBuilder(), new GeoBuilder(), new GeoBuilder()];
      cabin(cb, gb);
      cabinDoor(cb, gb);
      trolley(tb);
      this.cabin.add(setMesh(cb, mat), atWindows(mat, !fine), panes(gb));
      this.cabin.position.set(0, wireY(CABIN), -CABIN);
      this.trolley.add(setMesh(tb, mat));
      this.trolley.position.set(0, wireY(2), -2);
      this.group.add(this.cabin, this.trolley);
      this.shades[0]!.set(0, wireY(CABIN) - 3.4, -CABIN, 2);
    }
    this.near(k);
  }

  /** The car park, the wall along the edge, and the bus the children came in. */
  private near(k: SetKit): void {
    const { b, rng } = k;
    // (Round the station, whose floor is a slab of its own.)
    for (const [x0, x1, z0, z1] of [[-39, 5.4, -12.7, 17], [5.4, 23, -3.1, 17]] as const) {
      const field = patchyGround({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0, nx: Math.round((x1 - x0) / 1.8), nz: Math.round((z1 - z0) / 1.7), seed: 83, y: 0.02, base: '#8d7556', dry: '#a89272', damp: '#6d5a40', surf: Surf.Generic });
      b.addBuilt(field, new THREE.Matrix4());
      field.dispose();
    }
    // The edge of the plateau behind them, from the station away to the left.
    const edge = (x: number, back: number): number => {
      let z = -4;
      while (z > -60 && onRim(x - OX, z - OZ) > back) z -= 0.25;
      return z;
    };
    b.surface = Surf.Rock;
    for (let x = 4.6; x > -40; x -= 1.5) {
      // Whitewashed posts with two pipes through them: people have leaned on it for forty years.
      const [z0, z1] = [edge(x, 1.4), edge(x - 1.5, 1.4)];
      b.box(0.24, 0.98, 0.24, x, 0.49, z0, '#e4ddcb');
      b.box(0.26, 0.14, 0.26, x, 0.86, z0, '#b8432c');
      const [len, yaw] = [Math.hypot(1.5, z1 - z0), Math.atan2(z1 - z0, 1.5)];
      for (const y of [0.42, 0.76]) b.box(len, 0.055, 0.055, x - 0.75, y, (z0 + z1) / 2, '#2f7f82', 0, yaw, 0);
    }
    const share = GeoBuilder.leafFine ? 1 : 0.25;
    const open = (x: number, z: number): boolean => onRim(x - OX, z - OZ) > 0.3 && !(x > 5 && x < 19 && z < -2.6);
    for (const [x0, x1, z0, z1, n] of [[-38, 5, -20, -8.6, 1500], [-34, 18, 5.2, 13, 900], [-34, -15.5, -8.6, 5, 420], [14, 22, -3, 5, 260]] as const) sward(b, rng, x0, x1, z0, z1, n * share, GRASS, open);
    for (let i = 0; i < 26; i++) {
      const [x, z] = [rng.range(-26, 4), rng.range(-19, -9.4)];
      if (open(x, z)) verge(b, rng, x - 0.6, x + 0.6, z - 0.4, z + 0.4, rng.int(3, 7));
    }
    b.surface = Surf.Leaf;
    for (let i = 0; i < 7; i++) shrub(b, rng, -30 + i * 4.4 + rng.range(-1, 1), edge(-30 + i * 4.4, 3) + rng.range(0, 0.8), rng.range(0.5, 0.9));
    b.surface = Surf.Rock;
    for (let i = 0; i < 12; i++) b.rock(rng.range(0.14, 0.3), 4.4 + rng.range(-0.4, 0.5), 0.05, -3.4 - i * 0.7, i % 2 ? '#7d776b' : '#6d685d', 0.7, i + 3, i);
    b.surface = Surf.Generic;
    const bus = new GeoBuilder();
    cityBus(bus, '#e8ad1e', 1, 7.4);
    const g = bus.build();
    b.addBuilt(g, new THREE.Matrix4().makeRotationY(1.9).setPosition(-18.5, 0, 2.6));
    g.dispose();
  }

  update(t: number, dt: number): void {
    // Six children, and none of them can sit still.
    this.cabin.rotation.z = 0.05 * Math.sin(t * 1.35);
    this.trolley.rotation.z = 0.025 * Math.sin(t * 1.7);
    this.toSun.copy(this.sun.position).normalize();
    this.site.update(t, dt, { lit: LIT, dark: DARK, sun: this.toSun }, this.shades, this.ring, 0.62 + 0.3 * Math.sin(t * 0.3));
  }

  dispose(): void {
    this.site.dispose();
  }
}
