/**
 * The light at Jaitapur in the talk at the foot of it (company.ts). First it turns by its motor, over
 * the sea and the headland, until the line on which it fails; later it burns yellow and stands still,
 * lit and aimed by hand, over the three boats that came in by it.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { TOP } from '../systems/climb';
import { HaloLayer } from './atmosphere';
import { addBoat } from './boats';
import { GeoBuilder } from './geo';
import { relayTower } from './relayTower';
import { Shaft } from './shaft';
import type { PropKit } from './stopProps';
import { LENS } from './storySets';
import { Surf } from './surfaces';

const [X, Y, Z] = LENS;

/** A lit lens: the glass, the glow round it, and its shafts. */
class Lit {
  readonly group = new THREE.Group();
  readonly shafts: Shaft[];
  private readonly halo = new HaloLayer();
  private readonly glass: THREE.Mesh;
  private readonly from = new THREE.Vector3(X, Y, Z);
  private readonly to = new THREE.Vector3();

  constructor(private readonly tone: THREE.Color, size: number, shafts: number) {
    this.glass = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 12), new THREE.MeshBasicMaterial({ color: tone.clone().lerp(new THREE.Color('#ffffff'), 0.6), fog: false }));
    this.glass.position.copy(this.from);
    this.glass.userData.ownsMaterial = this.glass.userData.backdrop = true;
    this.halo.add(X, Y, Z + 1.3, size, tone, 0);
    this.shafts = Array.from({ length: shafts }, () => new Shaft(0.3));
    this.group.add(this.glass, this.halo.build(1)!, ...this.shafts.map((s) => s.mesh));
    for (const s of this.shafts) s.mesh.userData.ownsMaterial = true;
  }

  /** Shaft `i` out along `a` (0 is out to sea) and down by `dip`, `k` as strong as it gets. */
  aim(i: number, a: number, dip: number, k: number): void {
    const reach = 120;
    this.to.set(X + Math.sin(a) * reach, Y - dip * reach, Z - Math.cos(a) * reach);
    this.shafts[i]!.set(this.from, this.to, 9, this.tone, k);
  }

  /** 0 is out: a red wire, and then nothing. */
  burn(k: number): void {
    this.glass.visible = k > 0.01;
    this.halo.strength(k);
  }
}

/** Turning by its motor, two shafts back to back, until it fails. */
export function beacon(k: PropKit): void {
  const lit = new Lit(new THREE.Color('#fff0c4'), 6, 2);
  k.add(lit.group);
  let out = false;
  k.every((t, line, beat) => {
    if (beat === 'lightout') out = true;
    // It shudders twice, and is gone; the lens runs on a little, dark.
    const left = !out ? 1 : beat === 'lightout' && line < 1.5 ? [1, 0.35, 0.9, 0.25, 0.7, 0.1][Math.floor(line * 4)]! : 0;
    const a = t * 0.55;
    // (Edge on to the eye it would be a wall of white.)
    for (const i of [0, 1]) lit.aim(i, a + i * Math.PI, 0.012, 0.5 * left);
    lit.burn(left);
  });
}

/** The relay tower on its hill beyond the wire. On the line that says so its beacon turns, and lights come on down the valley. */
export function relay(k: PropKit): void {
  const [at, size] = [new THREE.Vector3(-13, -36, 92), 0.62];
  const own = new GeoBuilder();
  relayTower(own);
  // Dark against the night, and clear of the mist, which would have had all of it at this distance.
  const tower = new THREE.Mesh(own.build(), new THREE.MeshBasicMaterial({ color: '#4a5066', fog: false }));
  tower.position.copy(at);
  tower.scale.setScalar(size);
  const lamp = new HaloLayer();
  lamp.add(at.x, at.y + (TOP + 15) * size, at.z, 10, '#ffe2b0', 0);
  const valley = new HaloLayer();
  for (let i = 0; i < 18; i++) valley.add(-62 + i * 6 + Math.sin(i * 5.1) * 2.3, 3.2 + ((i * 7) % 5) * 0.8, 74 + ((i * 11) % 7) * 2, 1.7, i % 3 ? '#ffc070' : '#ffe2b0', 0.1);
  const [lit, lights] = [lamp.build(1)!, valley.build(0)!];
  for (const m of [lit, lights]) (m.material as THREE.ShaderMaterial).fog = false;
  tower.userData.ownsMaterial = tower.userData.backdrop = true;
  for (const m of [tower, lit, lights]) k.add(m);
  k.every((t, line, beat) => {
    const on = beat === 'homeTower';
    tower.visible = lit.visible = lights.visible = on;
    if (!on) return;
    lamp.strength(0.4 + 0.9 * Math.max(0, Math.cos(t * 1.4)) ** 3);
    valley.strength(Math.min(1.2, line / 2.5));
  });
}

/** Three boats in the lee of the rocks, their lamps lit, and the old burner standing over them. */
export function landing(k: PropKit): void {
  const lit = new Lit(new THREE.Color('#ffbe62'), 5.4, 1);
  k.add(lit.group);
  k.every((t) => {
    const breath = 0.86 + Math.sin(t * 2.3) * 0.05 + Math.sin(t * 5.7) * 0.03;
    lit.aim(0, -0.42 + Math.sin(t * 0.21) * 0.06, 0.055, 0.6 * breath);
    lit.burn(breath);
  });
  const rng = new Rng(77);
  const sea = -2.4;
  for (const [x, z, yaw, paint, trim, len] of [[-10.6, -42, 1.9, '#2e6fb7', '#f2c230', 7.4], [-2.6, -45.5, 1.25, '#1f6b5a', '#e8e0cc', 8.6], [-16.8, -47, 2.3, '#a8342a', '#f2e6c8', 6.4]] as const) {
    addBoat(k.b, rng, { kind: 'trawler', paint, trim, len, afloat: true }, x, sea, z, yaw);
    k.b.surface = Surf.None;
    k.b.cylinder(0.03, 2.4, x, sea + 1.9, z, '#4a3826', 8);
    k.glow.ellipsoid(0.12, 0.16, 0.12, x + 0.12, sea + 2.9, z, '#ffd08a', 10);
    k.halo(x + 0.12, sea + 2.9, z + 0.3, 2.2, '#ffb45a', 0.4);
  }
  k.b.surface = Surf.Generic;
}
