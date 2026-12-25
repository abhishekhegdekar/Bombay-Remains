import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/** Half the doorway, and how far round each leaf stands once it has been thrown open. */
const HALF = 1;
const OPEN = { left: -1.72, right: 1.42 } as const;
const WOOD = '#7a4a30';

/**
 * The front door of Raj's flat: two panelled leaves held by a steel bolt. Shut until somebody breaks
 * in (systems/footTasks.ts, `door`): it jumps in its frame at every blow, and at the last one the bolt
 * goes and both leaves fly open. It stands open from then on: it is the way out.
 */
export class FrontDoor {
  readonly group = new THREE.Group();
  private readonly leaves: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  private readonly bolt: THREE.Mesh;
  private readonly parts: THREE.BufferGeometry[] = [];
  /** Seconds since it gave (-1: it has not). */
  private gone = -1;

  constructor(depth: number, mat: THREE.Material) {
    const z = -depth;
    const mesh = (b: GeoBuilder): THREE.Mesh => {
      const g = b.build();
      this.parts.push(g);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    const frame = new GeoBuilder();
    frame.surface = Surf.Wood;
    for (const s of [-1, 1]) frame.box(0.1, 2.4, 0.16, s * (HALF - 0.03), 1.2, 0.06, '#4a2f1e');
    frame.box(HALF * 2 + 0.06, 0.12, 0.16, 0, 2.41, 0.06, '#4a2f1e');
    this.group.add(mesh(frame));
    this.group.position.z = z;
    const wide = HALF - 0.085;
    for (const [n, s] of [[0, 1], [1, -1]] as const) {
      const b = new GeoBuilder();
      b.surface = Surf.Wood;
      b.box(wide, 2.28, 0.05, (s * wide) / 2, 1.15, 0, WOOD);
      for (const y of [0.52, 1.2, 1.88]) for (const f of [-1, 1]) b.rbox(wide - 0.24, y === 1.2 ? 0.5 : 0.56, 0.018, (s * wide) / 2, y, f * 0.03, '#855236', 0.007, 1);
      b.surface = Surf.None;
      // Round knobs, a pull on the landing side, hinges, and on the right leaf the peephole and its chain.
      for (const f of [-1, 1]) b.ellipsoid(0.032, 0.032, 0.032, s * (wide - 0.09), 1.02, f * 0.055, '#c9a24a', 10);
      for (const y of [0.35, 1.15, 1.95]) b.box(0.03, 0.12, 0.062, s * 0.01, y, 0, '#8f959a');
      // The brackets the bolt runs through.
      for (const x of [0.12, 0.42]) b.rbox(0.05, 0.1, 0.05, s * (wide - x), 1.3, 0.05, '#9aa0a5', 0.008, 1);
      if (n === 1) {
        b.cylinder(0.022, 0.07, s * (wide * 0.5), 1.62, 0, '#c9a24a', 12, 0.022);
        for (let i = 0; i < 9; i++) b.ellipsoid(0.011, 0.016, 0.007, s * (wide - 0.06), 1.58 - i * 0.024, 0.04, '#b9bec2', 6);
      }
      const leaf = this.leaves[n];
      leaf.position.set(-s * (HALF - 0.08), 0, 0.07);
      leaf.add(mesh(b));
      this.group.add(leaf);
    }
    const bar = new GeoBuilder();
    bar.surface = Surf.Metal;
    bar.tube([[-0.46, 0, 0], [0.46, 0, 0]], 0.017, '#b4babf', 0, 8);
    bar.box(0.022, 0.09, 0.022, 0.3, -0.04, 0.015, '#b4babf');
    this.bolt = mesh(bar);
    this.group.add(this.bolt);
  }

  /** `open`: 0 shut to 1 wide open; `hit`: how hard it was just struck, 1 dying away to 0. */
  update(open: number, hit: number, dt: number): void {
    const jolt = open > 0 ? 0 : hit * hit;
    // It flies open, strikes the end of its swing and comes back a little.
    const u = open < 1 ? 1 - (1 - open) * (1 - open) : 1;
    if (open <= 0) this.gone = -1;
    else this.gone = this.gone < 0 ? 0 : this.gone + dt;
    const back = this.gone > 0.4 ? Math.exp(-(this.gone - 0.4) * 4) * Math.abs(Math.sin((this.gone - 0.4) * 9)) * 0.2 : 0;
    this.leaves[0].rotation.y = OPEN.left * (u - back) - jolt * 0.075;
    this.leaves[1].rotation.y = OPEN.right * (u - back * 0.7) + jolt * 0.06;
    // The bolt bends in its brackets, then drops to the floor and rolls to a stop.
    const t = Math.max(0, this.gone);
    if (this.gone < 0) {
      this.bolt.position.set(0, 1.3, 0.125 + jolt * 0.05);
      this.bolt.rotation.set(0, 0, jolt * 0.05);
    } else {
      const fall = Math.min(t, 0.62);
      this.bolt.position.set(-0.7 * fall, Math.max(0.02, 1.3 + 0.9 * fall - 4.9 * fall * fall), 0.125 + 1.9 * fall);
      this.bolt.rotation.set(fall * 7, fall * 2.4, (0.62 - fall) * 2.2);
    }
  }

  dispose(): void {
    for (const g of this.parts) g.dispose();
    this.parts.length = 0;
    this.group.removeFromParent();
  }
}
