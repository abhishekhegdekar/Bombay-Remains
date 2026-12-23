import * as THREE from 'three';
import { Rng } from '../core/rng';
import { glowTexture } from './boarding';
import { addBoat } from './boats';
import { CrowdBuilder, CrowdMode, crowdMesh } from './crowd';
import { GeoBuilder } from './geo';
import { passerbyLook } from './props';
import { Figure } from './rig';

/**
 * Ramdas's boat on the Krishna: seven children across, back alone, and the other seven, with a
 * lantern in the bow. Where it is comes from how far the step on the bank has got, so the last of
 * them step ashore as the time runs out.
 */

/** When each leg of the crossing begins and ends, as a part of the whole time on the bank. */
export const LEGS = { out: [0.03, 0.3], back: [0.35, 0.58], again: [0.66, 0.97] } as const;

const ease = (k: number): number => k * k * (3 - 2 * k);
const part = (k: number, [a, b]: readonly [number, number]): number => ease(Math.max(0, Math.min(1, (k - a) / (b - a))));

/** How far over the river the boat is (0 our bank, 1 the far one), and who is in it. */
export function crossing(k: number): { over: number; aboard: boolean; waiting: boolean; heading: 1 | -1 } {
  const home = part(k, LEGS.back);
  const again = part(k, LEGS.again);
  const over = part(k, LEGS.out) - home + again;
  const back = k > LEGS.out[1] && k < LEGS.again[0];
  return { over, aboard: k < (LEGS.out[1] + LEGS.back[0]) / 2 || k > (LEGS.back[1] + LEGS.again[0]) / 2, waiting: k < (LEGS.back[1] + LEGS.again[0]) / 2, heading: back ? -1 : 1 };
}

const VESTS = ['#f0701e', '#e8641e', '#f27c2a'];
const BOAT = { kind: 'canoe', paint: '#5a4028', trim: '#a07c4e', len: 6.4, afloat: true } as const;

export class Ferry {
  readonly root = new THREE.Group();
  private readonly boat = new THREE.Group();
  private readonly aboard: THREE.Mesh;
  private readonly waiting: THREE.Mesh;
  private readonly oars: THREE.Mesh[] = [];
  private readonly streak: THREE.Mesh;
  private readonly soft: THREE.MeshBasicMaterial;
  private readonly halo: THREE.SpriteMaterial;
  private readonly lit: THREE.MeshBasicMaterial;

  /** `x`, `z`: where it lies at our bank; `reach`: how far off the other bank is. */
  constructor(mat: THREE.Material, private readonly x: number, private readonly z: number, private readonly reach: number) {
    const rng = new Rng(77);
    const hull = new GeoBuilder();
    addBoat(hull, rng, BOAT, 0, 0, 0, 0);
    const wood = new THREE.Mesh(hull.build(), mat);
    this.boat.add(wood);
    const child = (to: CrowdBuilder, cx: number, cz: number, ry: number): void => {
      const look = passerbyLook(rng, true);
      const f = new Figure({ ...look, height: rng.range(0.6, 0.72), build: 0.95, top: VESTS[rng.int(0, 2)]!, topStyle: 'tshirt', extras: [], hair: '#1e1712' }, mat, undefined, 'crowd');
      to.add(f, cx, cz, ry, { mode: CrowdMode.Idle, seed: rng.range(0, 1) });
    };
    const was = Figure.crowdDetail;
    Figure.crowdDetail = was === 'box' ? 'few' : 'mid';
    const seven = new CrowdBuilder();
    for (let i = 0; i < 7; i++) child(seven, i % 2 ? 0.27 : -0.27, -1.9 + i * 0.52, Math.PI + rng.range(-0.5, 0.5));
    const rest = new CrowdBuilder();
    for (let i = 0; i < 7; i++) child(rest, [-2.2, -1.6, -1.05, 1.05, 1.6, 2.2, 2.75][i]!, 2.85 + (i % 2) * 0.5, Math.PI + rng.range(-0.7, 0.7));
    const man = new CrowdBuilder();
    man.add(new Figure({ ...passerbyLook(rng, true), sex: 'm', hair: '#c8c4bc', hairStyle: 'short', height: 0.98, top: '#5a7a96', topStyle: 'kurta', legs: '#d9d4c7', extras: [] }, mat, undefined, 'crowd'), 0, 2.2, Math.PI, { mode: CrowdMode.Idle, seed: 0.4 });
    Figure.crowdDetail = was;
    this.aboard = crowdMesh(seven.build());
    this.waiting = crowdMesh(rest.build());
    const rower = crowdMesh(man.build());
    // They sit: the legs are down in the hull.
    this.aboard.position.y = rower.position.y = -0.34;
    this.boat.add(this.aboard, rower);
    const oar = new GeoBuilder();
    oar.add(new THREE.CylinderGeometry(0.028, 0.028, 2.3, 6), '#a07a4a', 0.95, 0, 0, 0, 0, Math.PI / 2);
    oar.rbox(0.5, 0.035, 0.18, 2.1, 0, 0, '#8a6540', 0.012, 1);
    const oarGeo = oar.build();
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(oarGeo, mat);
      m.position.set(s * 0.35, 0.62, 1.7);
      m.rotation.y = s > 0 ? 0 : Math.PI;
      this.oars.push(m);
      this.boat.add(m);
    }
    // The lantern on its pole in the bow, and its light lying on the water.
    const tex = glowTexture();
    this.lit = new THREE.MeshBasicMaterial({ color: '#ffdc98' });
    const soft = { color: '#ffb860', map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false } as const;
    this.soft = new THREE.MeshBasicMaterial(soft);
    this.halo = new THREE.SpriteMaterial(soft);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8).scale(1, 1.3, 1), this.lit);
    lamp.position.set(0, 1.25, -2.7);
    const glow = new THREE.Sprite(this.halo);
    glow.scale.setScalar(1.7);
    glow.position.copy(lamp.position);
    this.streak = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 9).rotateX(-Math.PI / 2), this.soft);
    this.streak.renderOrder = 3;
    this.boat.add(lamp, glow);
    this.waiting.position.set(x, 0, z);
    this.root.add(this.boat, this.waiting, this.streak);
  }

  /** `k`: how far the time on the bank has run, 0 before it begins and 1 once it is over. `children`: they have their jackets. */
  update(k: number, time: number, children: boolean): void {
    const c = crossing(k);
    const going = c.over > 0.001 && c.over < 0.999;
    const x = this.x + Math.sin(c.over * Math.PI) * 1.4 - c.over * 3;
    const z = this.z - c.over * this.reach;
    this.boat.position.set(x, -0.02 + Math.sin(time * 1.3) * 0.035, z);
    this.boat.rotation.set(Math.sin(time * 1.1) * 0.015, c.heading > 0 ? 0.1 : Math.PI + 0.1, Math.sin(time * 0.9) * 0.03);
    this.aboard.visible = children && c.aboard;
    this.waiting.visible = children && c.waiting;
    for (const [i, o] of this.oars.entries()) {
      const a = time * 3.1;
      const s = i ? 1 : -1;
      o.rotation.z = -0.24 + (going ? Math.max(0, Math.sin(a)) * 0.3 : 0);
      o.rotation.y = (s > 0 ? 0 : Math.PI) + (going ? Math.cos(a) * 0.45 * s : 0);
    }
    this.streak.position.set(x, 0.06, z - 1.5 * c.heading);
    this.halo.opacity = 0.8 + Math.sin(time * 7.3) * 0.05 + Math.sin(time * 11.9) * 0.04;
    this.soft.opacity = this.halo.opacity * 0.6;
  }

  dispose(): void {
    this.root.removeFromParent();
    const seen = new Set<THREE.BufferGeometry>();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) seen.add(o.geometry as THREE.BufferGeometry);
    });
    for (const g of seen) g.dispose();
    for (const m of [this.aboard, this.waiting]) (m.material as THREE.Material).dispose();
    this.soft.map?.dispose();
    for (const m of [this.lit, this.soft, this.halo]) m.dispose();
  }
}
