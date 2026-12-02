import * as THREE from 'three';
import type { VehicleDef, VehicleId } from '../data/vehicles';
import { Figure, zombieLook, zombiePose } from './rig';

/**
 * Dressing on the player's ride that changes during a run: indicators that blink in lane
 * changes, damage that builds up as dents are lost, and the scrap armour plates bolted to
 * Raj's SUV as its armour is upgraded. All of it is a handful of small boxes added to the
 * vehicle's group, shown or hidden, so it costs almost nothing per frame.
 */

/** Corner lamps: front (x, y, z) and rear (x, y, z), mirrored across the body. Nose at -z. */
const INDICATORS: Partial<Record<VehicleId, [number, number, number, number, number, number]>> = {
  auto: [0.32, 0.86, -1.29, 0.66, 0.66, 1.29],
  eauto: [0.32, 0.86, -1.29, 0.66, 0.66, 1.29],
  hatch: [0.76, 0.72, -1.87, 0.8, 0.82, 1.87],
  cab: [0.74, 0.7, -2.1, 0.76, 0.78, 2.11],
  suv: [0.88, 1.0, -2.29, 0.9, 0.96, 2.28],
  rig: [0.88, 1.0, -2.34, 0.9, 0.96, 2.33],
  van: [0.9, 1.02, -2.37, 0.92, 1.3, 2.42],
  jeep: [0.72, 0.85, -1.88, 0.78, 0.86, 1.87],
};

/** Half the body's width at the doors, where dents and plates sit. */
const HALF_W: Partial<Record<VehicleId, number>> = {
  auto: 0.69, eauto: 0.69, hatch: 0.86, cab: 0.83, suv: 0.98, rig: 0.98, van: 0.96, jeep: 0.86,
};

/** Front bumper height and how far forward it sits. */
const BUMPER: Partial<Record<VehicleId, [number, number]>> = {
  auto: [0.42, -1.47], eauto: [0.42, -1.47], hatch: [0.4, -1.9], cab: [0.42, -2.14], suv: [0.62, -2.36], rig: [0.4, -2.5], van: [0.44, -2.44], jeep: [0.45, -1.99],
};

/** Top of the bonnet (height, and how far forward), where a crumple shows from the street camera. */
const BONNET: Partial<Record<VehicleId, [number, number]>> = {
  auto: [1.06, -0.85], eauto: [1.06, -0.85], hatch: [0.94, -1.45], cab: [0.96, -1.62], suv: [1.22, -1.75], rig: [1.22, -1.8], van: [1.23, -1.85], jeep: [1.31, -1.15],
};

const DENT = new THREE.MeshLambertMaterial({ color: '#2c2a28', flatShading: true });
const SCRATCH = new THREE.MeshLambertMaterial({ color: '#c9c4b8' });
const BUMPER_MAT = new THREE.MeshLambertMaterial({ color: '#26262a', flatShading: true });
const PLATE = new THREE.MeshLambertMaterial({ color: '#6d6458', flatShading: true });
const RUST = new THREE.MeshLambertMaterial({ color: '#7a4a2c', flatShading: true });
const BOLT = new THREE.MeshLambertMaterial({ color: '#b8bcc0' });

/** How beaten up a ride looks: 0 clean, then more damage as dents go. */
export function damageStage(def: VehicleDef, dentsLeft: number): number {
  const lost = def.dents - dentsLeft;
  if (lost <= 0) return 0;
  if (def.dents > 1 && dentsLeft <= 1) return 3;
  return lost / def.dents >= 0.5 ? 2 : 1;
}

export class RideDressing {
  readonly group = new THREE.Group();
  private readonly left: THREE.MeshLambertMaterial;
  private readonly right: THREE.MeshLambertMaterial;
  private readonly dents: THREE.Object3D[] = [];
  private bumper: THREE.Object3D | null = null;
  private crumple: THREE.Object3D | null = null;
  private readonly plates: THREE.Group[] = [];
  private stage = -1;
  private armour = -1;
  /** Where smoke leaves the bonnet, in the ride's own frame (z ahead is negative). */
  readonly bonnetZ: number;

  constructor(readonly id: VehicleId, def: VehicleDef) {
    const amber = { color: '#7a4a10', emissive: '#ff9d1c', emissiveIntensity: 0.15 };
    this.left = new THREE.MeshLambertMaterial(amber);
    this.right = new THREE.MeshLambertMaterial(amber);
    this.bonnetZ = -def.length / 2 + Math.min(1, def.length * 0.2);
    const ind = INDICATORS[id];
    if (ind) {
      const geo = new THREE.BoxGeometry(0.12, 0.08, 0.05);
      const [fx, fy, fz, rx, ry, rz] = ind;
      for (const s of [-1, 1]) {
        const m = s < 0 ? this.left : this.right;
        const f = new THREE.Mesh(geo, m);
        f.position.set(s * fx, fy, fz - 0.02);
        const r = new THREE.Mesh(geo, m);
        r.position.set(s * rx, ry, rz + 0.02);
        this.group.add(f, r);
      }
    }
    const hw = HALF_W[id];
    if (hw !== undefined) {
      // Dents: dark crumpled patches with a bright scratch, one more for each dent lost.
      const len = def.length;
      const spots: Array<[number, number, number]> = [
        [1, 0.62, -len * 0.18],
        [-1, 0.7, len * 0.2],
        [1, 0.55, len * 0.3],
      ];
      for (const [s, y, z] of spots) {
        const d = new THREE.Group();
        const patch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.42), DENT);
        patch.rotation.x = 0.3;
        const scratch = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.55), SCRATCH);
        scratch.position.set(s * 0.012, 0.06, 0.05);
        scratch.rotation.x = -0.18;
        d.add(patch, scratch);
        d.position.set(s * (hw + 0.012), y, z);
        d.visible = false;
        this.group.add(d);
        this.dents.push(d);
      }
      const bp = BUMPER[id];
      if (bp) {
        // The bumper hangs off one side, scraping the road.
        const piv = new THREE.Group();
        piv.position.set(hw * 0.85, bp[0], bp[1] - 0.06);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.5, 0.12, 0.08), BUMPER_MAT);
        bar.position.x = -hw * 0.75;
        piv.add(bar);
        piv.rotation.z = -0.28;
        piv.visible = false;
        this.group.add(piv);
        this.bumper = piv;
      }
    }
    const bn = BONNET[id];
    if (bn) {
      // A crumpled bonnet: dark creased panels and a bright scrape, seen from above.
      const c = new THREE.Group();
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.4), DENT);
      a.rotation.set(0.12, 0.5, 0.06);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.3), DENT);
      b.position.set(-0.32, -0.01, 0.12);
      b.rotation.set(-0.1, -0.4, 0);
      const sc = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.03), SCRATCH);
      sc.position.set(0.1, 0.02, -0.12);
      sc.rotation.y = 0.35;
      c.add(a, b, sc);
      c.position.set(0.12, bn[0] + 0.01, bn[1]);
      c.visible = false;
      this.group.add(c);
      this.crumple = c;
    }
    if (id === 'rig') this.buildPlates(def);
    this.setDamage(0);
    this.setArmour(0);
  }

  /** Scrap plates bolted on, one set per armour level. */
  private buildPlates(def: VehicleDef): void {
    const hw = HALF_W.rig!;
    const bolts = (g: THREE.Group, w: number, h: number, x: number, y: number, z: number, side: boolean): void => {
      const geo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const m = new THREE.Mesh(geo, BOLT);
        if (side) m.position.set(x, y + (b * h) / 2.6, z + (a * w) / 2.4);
        else m.position.set(x + (a * w) / 2.4, y + 0.03, z + (b * h) / 2.6);
        g.add(m);
      }
    };
    const plate = (g: THREE.Group, mat: THREE.Material, sx: number, sy: number, sz: number, x: number, y: number, z: number, rx = 0, rz = 0): void => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      m.castShadow = true;
      g.add(m);
    };
    // Level 1: plates over the doors, a little crooked.
    const l1 = new THREE.Group();
    for (const s of [-1, 1]) {
      plate(l1, PLATE, 0.05, 0.5, 1.05, s * (hw + 0.04), 0.86, -0.35, 0.04 * s);
      plate(l1, RUST, 0.05, 0.46, 0.9, s * (hw + 0.04), 0.84, 0.75, -0.05 * s);
      bolts(l1, 1.05, 0.5, s * (hw + 0.07), 0.86, -0.35, true);
    }
    // Level 2: a plate over the bonnet and a grille over the windscreen.
    const l2 = new THREE.Group();
    plate(l2, PLATE, 1.5, 0.05, 0.9, 0, 1.25, -1.7, 0.08);
    bolts(l2, 1.5, 0.9, 0, 1.26, -1.7, false);
    for (const x of [-0.5, -0.17, 0.17, 0.5]) plate(l2, BUMPER_MAT, 0.04, 0.04, 0.7, x, 1.58, -1.0, 0.95);
    // Level 3: the rear and the wheel arches plated too.
    const l3 = new THREE.Group();
    plate(l3, RUST, 1.5, 0.62, 0.05, 0, 1.0, def.length / 2 + 0.03);
    bolts(l3, 1.5, 0.62, 0, 1.0, def.length / 2 + 0.06, false);
    for (const s of [-1, 1]) for (const z of [-1.45, 1.45]) plate(l3, PLATE, 0.06, 0.24, 0.9, s * (hw + 0.05), 0.92, z);
    for (const g of [l1, l2, l3]) {
      this.plates.push(g);
      this.group.add(g);
    }
  }

  setDamage(stage: number): void {
    if (stage === this.stage) return;
    this.stage = stage;
    this.dents.forEach((d, i) => (d.visible = stage >= 1 && i < stage));
    if (this.bumper) this.bumper.visible = stage >= 2;
    if (this.crumple) this.crumple.visible = stage >= 2;
  }

  /** Armour level 0..3 (Raj's SUV only). */
  setArmour(level: number): void {
    if (level === this.armour) return;
    this.armour = level;
    this.plates.forEach((g, i) => (g.visible = i < level));
  }

  /** Blinks the indicators on the side the ride is moving to (dir -1 left, 1 right, 0 off). */
  indicate(dir: number, time: number, night: boolean): void {
    const on = Math.floor(time * 3) % 2 === 0;
    const lit = night ? 3.2 : 2.2;
    this.left.emissiveIntensity = dir < 0 && on ? lit : 0.15;
    this.right.emissiveIntensity = dir > 0 && on ? lit : 0.15;
  }

  /** Zombies hanging on to the SUV: one on each door, then one on the back. Built on first use. */
  private clingFigs: Figure[] | null = null;
  setClingers(n: number, time: number): void {
    if (this.id !== 'rig') return;
    if (n <= 0 && !this.clingFigs) return;
    if (!this.clingFigs) {
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
      // Left door, right door, tailgate: feet off the ground, facing the body.
      const spots: Array<[number, number, number, number]> = [[-1.12, 0.25, -0.2, Math.PI / 2], [1.12, 0.25, 0.5, -Math.PI / 2], [0.2, 0.3, 2.55, Math.PI]];
      this.clingFigs = spots.map(([x, y, z, ry], i) => {
        const f = new Figure(zombieLook(i === 1 ? 'runner' : 'walker', 3 + i), mat, glow);
        f.root.position.set(x, y, z);
        f.root.rotation.y = ry;
        f.root.visible = false;
        this.group.add(f.root);
        return f;
      });
    }
    this.clingFigs.forEach((f, i) => {
      f.root.visible = i < n;
      if (i < n) {
        // Legs dragging, arms locked on, swinging with the bumps.
        // Legs trail behind and bump along; a walking stride here would cycle them in circles.
        zombiePose(f, 'walker', time * 6 + i * 2, time, { lunge: 1, stagger: 0, windup: 1, move: 0 });
        const bump = Math.sin(time * 9 + i * 1.7);
        f.legL.rotation.x = 0.55 + bump * 0.08;
        f.legR.rotation.x = 0.42 - bump * 0.08;
        f.shinL.rotation.x = 0.35;
        f.shinR.rotation.x = 0.5;
        f.root.rotation.z = Math.sin(time * 7 + i) * 0.08;
        f.torso.rotation.x = 0.35;
      }
    });
  }

  dispose(): void {
    this.clingFigs?.forEach((f) => f.dispose());
    this.clingFigs = null;
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    this.left.dispose();
    this.right.dispose();
  }
}
