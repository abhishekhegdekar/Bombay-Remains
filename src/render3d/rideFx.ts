import * as THREE from 'three';
import type { VehicleDef, VehicleId } from '../data/vehicles';
import { GeoBuilder } from './geo';
import { rideSkin } from './props';
import { disc, panel, scuff, type Face, type LampSet } from './panels';
import { Figure } from './rig';
import { zombieLook, zombiePose } from './zombieRig';

/**
 * Dressing on the player's ride that changes during a run: indicators that blink in lane
 * changes, damage that builds up as dents are lost, and the scrap armour plates bolted to
 * Raj's SUV as its armour is upgraded. Each piece is moulded to the ride's own skin and is only
 * shown or hidden, so it costs almost nothing per frame.
 */

/** Half the body's width at the doors, for the bumper that comes loose. */
const HALF_W: Partial<Record<VehicleId, number>> = {
  auto: 0.36, eauto: 0.36, hatch: 0.86, cab: 0.83, suv: 0.98, rig: 0.98, van: 0.96, jeep: 0.86,
};

/** Front bumper height and how far forward it sits. */
const BUMPER: Partial<Record<VehicleId, [number, number]>> = {
  auto: [0.36, -0.95], eauto: [0.36, -0.95], hatch: [0.32, -1.9], cab: [0.34, -2.14], suv: [0.44, -2.36], rig: [0.4, -2.5], van: [0.34, -2.48], jeep: [0.42, -1.99],
};

/** Bare metal and scrapes, plates and bolts: one vertex-coloured material for the lot. */
const WORN = new THREE.MeshLambertMaterial({ vertexColors: true });
const DENT = '#4a463f';
const PRIMER = '#7d776a';
const SCRATCH = '#cfcabd';
const PLATE = '#6d6458';
const RUST = '#7a4a2c';
const BOLT = '#b8bcc0';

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
  private readonly plates: THREE.Object3D[] = [];
  private stage = -1;
  private armour = -1;
  /** Where smoke leaves the bonnet, in the ride's own frame (z ahead is negative). */
  readonly bonnetZ: number;

  constructor(readonly id: VehicleId, def: VehicleDef, lamps?: LampSet) {
    const amber = { color: '#7a4a10', emissive: '#ff9d1c', emissiveIntensity: 0.15 };
    this.left = new THREE.MeshLambertMaterial(amber);
    this.right = new THREE.MeshLambertMaterial(amber);
    this.bonnetZ = -def.length / 2 + Math.min(1, def.length * 0.2);
    if (lamps?.left) this.group.add(new THREE.Mesh(lamps.left, this.left));
    if (lamps?.right) this.group.add(new THREE.Mesh(lamps.right, this.right));
    const skin = rideSkin(id);
    const hw = HALF_W[id];
    if (skin && hw !== undefined) {
      // Scrapes down to the metal, lying in the panel itself: one more for each dent lost.
      const len = def.length;
      const auto = id === 'auto' || id === 'eauto';
      const spots: Array<[number, number, number]> = auto
        ? [[1, 0.64, -0.84], [-1, 0.62, -0.8], [-1, 0.56, -0.9]]
        : [[1, 0.62, len * 0.1], [-1, 0.68, -len * 0.16], [1, 0.6, -len * 0.42]];
      spots.forEach(([s, y, x], i) => {
        const side = skin.side(s);
        const d = this.worn((b) => {
          const add = (g: THREE.BufferGeometry, c: string): void => b.add(g, c, 0, 0, 0, 0, Math.PI / 2);
          add(scuff(side, x, y, 0.62, 0.26, i + 1, 0.026), PRIMER);
          add(scuff(side, x - 0.03, y - 0.01, 0.4, 0.15, i + 4, 0.029), DENT);
          for (let k = 0; k < 4; k++) add(panel(side, x + 0.08 * (k - 1.5), y + 0.05 - k * 0.035, 0.46 - k * 0.06, 0.007, { lift: 0.031, flat: true, round: 0, skew: 0.07 * (k - 1), nu: 3 }), SCRATCH);
        });
        this.dents.push(d);
      });
      const bp = BUMPER[id];
      if (bp) {
        // The valance under the bumper hangs off one side, scraping the road.
        const piv = this.worn((b) => {
          b.rbox(hw * 1.5, 0.1, 0.05, -hw * 0.75, 0, 0, '#2a2a2e', 0.02, 2);
          b.rbox(0.1, 0.02, 0.09, -hw * 1.4, 0.05, 0.02, '#55565a', 0.008, 1);
        });
        piv.position.set(hw * 0.85, bp[0], bp[1] - 0.02);
        piv.rotation.z = -0.2;
        this.bumper = piv;
      }
      if (!auto) {
        // A crumpled bonnet: scraped, creased paint with bright metal along the folds.
        const x = len / 2 - 0.5;
        this.crumple = this.worn((b) => {
          const add = (g: THREE.BufferGeometry, c: string): void => b.add(g, c, 0, 0, 0, 0, Math.PI / 2);
          add(scuff(skin.top, x, 0.12, 0.5, 0.9, 9, id === 'jeep' ? 0.04 : 0.016), PRIMER);
          add(scuff(skin.top, x + 0.03, 0.05, 0.3, 0.6, 12, id === 'jeep' ? 0.043 : 0.019), DENT);
          for (let k = 0; k < 3; k++) add(panel(skin.top, x - 0.1 + k * 0.1, 0.1, 0.012, 0.6 - k * 0.12, { lift: id === 'jeep' ? 0.046 : 0.022, flat: true, round: 0, nu: 1, nv: 4 }), SCRATCH);
        });
      }
    }
    if (id === 'rig') this.buildPlates(def);
    this.setDamage(0);
    this.setArmour(0);
  }

  /** One hidden mesh of worn metal parts. */
  private worn(build: (b: GeoBuilder) => void): THREE.Mesh {
    const b = new GeoBuilder();
    build(b);
    const m = new THREE.Mesh(b.build(), WORN);
    m.visible = false;
    this.group.add(m);
    return m;
  }

  /** Scrap plates bolted on, one set per armour level, each cut to lie on the panel under it. */
  private buildPlates(def: VehicleDef): void {
    const skin = rideSkin('rig')!;
    const plates = (build: (add: (face: Face, p: number, y: number, w: number, h: number, colour: string, lift?: number) => void, b: GeoBuilder) => void): void => {
      const m = this.worn((b) => build((face, p, y, w, h, colour, lift = 0.05) => {
        const add = (g: THREE.BufferGeometry, c: string): void => b.add(g, c, 0, 0, 0, 0, Math.PI / 2);
        add(panel(face, p, y, w, h, { lift, round: 0.05, nu: 4, nv: 2 }), colour);
        for (const a of [-1, 1]) for (const v of [-1, 1]) add(disc(face, p + a * (w / 2 - 0.055), y + v * (h / 2 - 0.055), 0.022, { lift: lift + 0.006, dome: 0.006, seg: 8 }), BOLT);
      }, b));
      m.castShadow = true;
      this.plates.push(m);
    };
    // Level 1: plates over the doors.
    plates((add) => {
      for (const s of [-1, 1]) {
        add(skin.side(s), 0.5, 0.8, 1.0, 0.48, PLATE);
        add(skin.side(s), -0.52, 0.78, 0.94, 0.44, RUST);
      }
    });
    // Level 2: a plate over the bonnet and bars over the windscreen.
    plates((add, b) => {
      add(skin.top, def.length / 2 - 0.62, 0, 0.72, 1.3, PLATE, 0.03);
      for (const x of [-0.54, -0.18, 0.18, 0.54]) b.tube([[x, 1.2, -1.2], [x, 1.5, -0.98], [x, 1.86, -0.7]], 0.018, '#26262a', 0.1, 6);
      b.tube([[-0.66, 1.5, -0.98], [0.66, 1.5, -0.98]], 0.018, '#26262a', 0, 6);
    });
    // Level 3: the tail and the wings plated too.
    plates((add) => {
      add(skin.rear, -0.56, 0.98, 0.42, 0.4, RUST, 0.03);
      add(skin.rear, 0.62, 0.98, 0.3, 0.4, PLATE, 0.03);
      for (const s of [-1, 1]) {
        add(skin.side(s), 2.06, 0.94, 0.3, 0.3, PLATE, 0.03);
        add(skin.side(s), -2.02, 0.94, 0.34, 0.34, PLATE, 0.03);
      }
    });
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

  /** Zombies hanging on to the SUV: one on each door, then one on the back. */
  private clingFigs: Figure[] | null = null;
  /** Makes them, hidden: a tenth of a second of work that must not land in the middle of a drive. */
  readyClingers(): void {
    if (this.id !== 'rig' || this.clingFigs) return;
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

  setClingers(n: number, time: number): void {
    if (this.id !== 'rig' || (n <= 0 && !this.clingFigs)) return;
    this.readyClingers();
    if (!this.clingFigs) return;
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
