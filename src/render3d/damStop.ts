import * as THREE from 'three';
import { DAM } from '../systems/footPlaces';
import { Bow } from './bow';
import type { SetKit } from './checkpoints';
import { DamSite, riverZ, type SiteAir } from './damSite';
import { damCrest } from './damTop';
import { shrub, sward, verge } from './flora';
import { GeoBuilder } from './geo';
import { patchyGround } from './peaks';
import { Surf } from './surfaces';

/** Where the near end of the dam comes to the road the SUV stands on, in the story scene's own metres. */
export const DAM_AT_STOP = [-2.5, -10.4] as const;
const [OX, OZ] = DAM_AT_STOP;

/** The light up there: at noon before, and low and warm when it is all over. */
export const DAM_LIGHT = {
  before: { sky: '#b4cadc', hemiSky: '#eaf2ff', hemiGround: '#6a5e48', hemi: 1.6, sun: '#fff4e0', sunI: 2, fog: [90, 1900] as [number, number] },
  after: { sky: '#d9cdbd', hemiSky: '#ffeedd', hemiGround: '#6e5c48', hemi: 1.5, sun: '#ffdca6', sunI: 2.2, fog: [90, 1900] as [number, number] },
} as const;
const GROUND = '#5b6e38';
const DEEP = new THREE.Color('#2f7fd6');
/** Towards a sun that stands low over the lake, so the rainbow stands over the gorge. */
const LOW_SUN = new THREE.Vector3(-0.86, 0.46, 0.2).normalize();

/**
 * The turn of the road at the near end of the dam, where the story scenes before and after the
 * mission are told: the same lake, wall and gorge as on foot (damSite.ts, damTop.ts), all of it
 * standing behind the group, with the dead on the low bridge before, and a clean bridge after.
 */
export class DamStop {
  readonly group = new THREE.Group();
  private readonly site: DamSite;
  private readonly bow: Bow | null;
  private readonly gates: number[];
  private readonly air: SiteAir;

  /** `k`: the scene's own kit, for what stands near the people. `stone`: what the dam is drawn in. */
  constructor(k: SetKit, stone: THREE.Material, fine: boolean, private readonly after: boolean, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, air: string) {
    this.site = new DamSite(fine, stone);
    this.group.position.set(OX, 0, OZ);
    this.group.add(this.site.group);
    this.air = { air: new THREE.Color(air), sky: new THREE.Color(air).lerp(DEEP, 0.45), sun, hemi };
    this.gates = DAM.gates.map(() => (after ? 0.5 : 0));
    this.bow = after ? new Bow(190, [150 + OX, riverZ(150) + OZ, 300]) : null;
    if (this.bow) this.bow.strength.value = 0.8;
    if (after) {
      this.site.gather(this.air, this.gates);
      this.site.clear();
    }
    this.near(k);
  }

  /** The rainbow stands where the camera has it, so it is not part of what moves with the dam. */
  get sky(): THREE.Object3D | null {
    return this.bow?.mesh ?? null;
  }

  /** The dam's own top, and the verge the group stands on. */
  private near(k: SetKit): void {
    const [top, lit] = [new GeoBuilder(), new GeoBuilder()];
    for (const q of damCrest(top, lit)) k.sign({ ...q, x: q.x + OX, z: q.z + OZ });
    const there = new THREE.Matrix4().makeTranslation(OX, 0, OZ);
    for (const [from, to] of [[top, k.b], [lit, k.glow]] as const) {
      const g = from.build();
      to.addBuilt(g, there);
      g.dispose();
    }
    const { b, rng } = k;
    const field = patchyGround({ x: -10, z: 8, width: 46, depth: 17.2, nx: 30, nz: 12, seed: 41, y: -0.02, base: GROUND, surf: Surf.Grass });
    b.addBuilt(field, new THREE.Matrix4());
    field.dispose();
    // Whitewashed stones between it and the road, long grass and flowers wherever nobody stands.
    b.surface = Surf.Rock;
    for (let i = 0; i < 30; i++) b.rock(0.17, -30 + i * 1.4, 0.05, -0.62, i % 2 ? '#e6e0d0' : '#d6cfbd', 0.7, i, i);
    const clear = (x: number, z: number): boolean => x < 11 && !(x > -2.2 && x < 9.6 && z > -0.3 && z < 4.6);
    const share = GeoBuilder.leafFine ? 1 : 0.25;
    sward(b, rng, -30, 11, -0.45, 0.35, 620 * share, '#5e7434', clear);
    sward(b, rng, -14, 11, 4.4, 12, 900 * share, '#5e7434', clear);
    sward(b, rng, -30, -2, 0.4, 9, 700 * share, '#5e7434', clear);
    for (let i = 0; i < 16; i++) {
      const [x, z] = [rng.range(-16, 10.5), rng.range(0.2, 12)];
      if (clear(x, z)) verge(b, rng, x - 0.5, x + 0.5, z - 0.4, z + 0.4, rng.int(3, 7));
    }
    // The ground falls away to the gorge on the right: bushes and stones along the edge of it.
    b.surface = Surf.Leaf;
    for (let i = 0; i < 13; i++) shrub(b, rng, 11.6 + rng.range(0, 2.4), -0.2 + i * 1.3 + rng.range(-0.4, 0.4), rng.range(0.5, 0.95));
    b.surface = Surf.Rock;
    for (let i = 0; i < 9; i++) b.rock(rng.range(0.25, 0.55), 10.7 + rng.range(-0.5, 0.5), 0.05, 0.6 + i * 1.7, i % 2 ? '#7d776b' : '#6d685d', 0.7, i + 3, i);
    b.surface = Surf.Generic;
  }

  update(t: number, dt: number, camera: THREE.Camera): void {
    this.site.update(t, dt, this.air, { gates: this.gates, siren: this.after, ebb: this.after ? 1 : 0 });
    this.bow?.update(camera, LOW_SUN);
  }

  dispose(): void {
    this.site.dispose();
  }
}
