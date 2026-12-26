import * as THREE from 'three';
import type { FootTasks, Lift } from '../systems/footTasks';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/**
 * What a crank or a winch moves (systems/footTasks.ts, `moves`): a rolling shutter whose slats go up
 * into the box over the opening, or the two leaves of a gate that are hauled shut.
 */

const SLAT = 0.1;
/** The box a shutter rolls into, metres high. */
const BOX = 0.46;

export class LiftView {
  readonly root = new THREE.Group();
  /** 0..1 as it is on the screen: it follows the crank, and falls by itself. */
  private k: number;
  private readonly curtain: THREE.Mesh | null = null;
  private readonly leaves: THREE.Group[] = [];
  private readonly slats: number = 0;
  private readonly each: number = 0;

  constructor(private readonly lift: Lift, private readonly tasks: FootTasks, mat: THREE.Material, width: number, private readonly front: number) {
    this.k = tasks.liftK(lift);
    const { wide, high, at } = lift.def;
    this.root.position.set(at[0] - width / 2, 0, -at[1]);
    const b = new GeoBuilder();
    b.surface = Surf.None;
    const add = (g: THREE.BufferGeometry, to: THREE.Object3D): THREE.Mesh => {
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      to.add(m);
      return m;
    };
    if (lift.def.kind === 'gate') {
      // Two leaves of angle iron and sheet, hung on the posts either side.
      for (const s of [-1, 1]) {
        const leaf = new THREE.Group();
        leaf.position.x = s * (wide / 2);
        const g = new GeoBuilder();
        g.surface = Surf.None;
        const w = wide / 2 - 0.03;
        g.box(w, high - 0.12, 0.05, -s * w / 2, high / 2 + 0.03, 0, '#5a6a56');
        for (const y of [0.1, high - 0.02]) g.box(w, 0.08, 0.11, -s * w / 2, y, 0, '#3e4a3c');
        for (let i = 0; i <= 4; i++) g.box(0.06, high, 0.11, -s * (0.03 + (i / 4) * (w - 0.06)), high / 2 + 0.04, 0, '#3e4a3c');
        g.box(0.05, Math.hypot(w, high) * 0.92, 0.09, -s * w / 2, high / 2, 0, '#4a5846', 0, 0, s * Math.atan2(w, high));
        add(g.build(), leaf);
        this.root.add(leaf);
        this.leaves.push(leaf);
      }
      return;
    }
    // The box, its guides down both sides, and the curtain: slats from the bottom rail up.
    b.rbox(wide + 0.1, BOX, 0.34, 0, high + BOX / 2 - 0.02, 0, '#7d8289', 0.03, 1);
    for (const s of [-1, 1]) {
      b.box(0.09, high, 0.05, s * (wide / 2 - 0.02), high / 2, 0.06, '#5a5e66');
      b.box(0.09, high, 0.05, s * (wide / 2 - 0.02), high / 2, -0.06, '#5a5e66');
    }
    const box = add(b.build(), this.root);
    box.visible = high <= front;
    const c = new GeoBuilder();
    c.surface = Surf.Metal;
    this.slats = Math.ceil(high / SLAT) + 1;
    for (let i = 0; i < this.slats; i++) {
      const y = i * SLAT;
      if (i === 0) c.box(wide - 0.1, SLAT, 0.07, 0, y + SLAT / 2, 0, '#6a6e76');
      else {
        // Each slat is bowed: a face, and a dark seam where it hooks into the next.
        c.box(wide - 0.12, SLAT * 0.78, 0.035, 0, y + SLAT * 0.55, 0, i % 7 === 3 ? '#868b92' : '#8e939a');
        c.box(wide - 0.12, SLAT * 0.22, 0.02, 0, y + SLAT * 0.06, 0, '#565a61');
      }
    }
    const geo = c.build();
    this.each = (geo.index ? geo.index.count : geo.getAttribute('position')!.count) / (this.slats * 2 - 1);
    this.curtain = add(geo, this.root);
  }

  update(dt: number, time: number, shoulder: boolean): void {
    const want = this.tasks.liftK(this.lift);
    const falling = this.lift.def.kind === 'shutter' && want < this.k;
    this.k = want > this.k ? Math.min(want, this.k + dt * 0.7) : Math.max(want, this.k - dt * (falling ? 2.4 : 0.6));
    const turning = this.tasks.busy && this.k > 0 && this.k < 1 && want < 1;
    const jolt = turning ? Math.sin(time * 26) * 0.006 : 0;
    this.leaves.forEach((leaf, i) => (leaf.rotation.y = (i ? 1 : -1) * (1 - this.k) * 1.25 + jolt));
    const m = this.curtain;
    if (!m) return;
    const { high } = this.lift.def;
    // The last hand's breadth of it hangs out of the box when it is up.
    const up = this.k * (high - 0.14);
    m.position.set(jolt, up + this.lift.bang * Math.abs(Math.sin(time * 38)) * 0.02, this.lift.bang * Math.sin(time * 47) * 0.05);
    // From above only as much of a shutter in the front wall is drawn as there is of the wall.
    const top = shoulder ? high : Math.min(high, this.front);
    const n = Math.max(0, Math.min(this.slats, Math.ceil((top - up) / SLAT)));
    m.geometry.setDrawRange(0, n > 0 ? (n * 2 - 1) * this.each : 0);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
  }
}
