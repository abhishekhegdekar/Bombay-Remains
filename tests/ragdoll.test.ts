import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Figure, zombieLook } from '../src/render3d/rig';
import { Ragdoll, RagdollPool } from '../src/render3d/ragdoll';

const mat = new THREE.MeshLambertMaterial();

function knocked(dx: number, dz: number, strength = 3.4, seconds = 4, bounds?: (x: number, z: number) => [number, number]): { fig: Figure; rag: Ragdoll } {
  const fig = new Figure(zombieLook('walker', 0), mat);
  new THREE.Scene().add(fig.root);
  fig.root.position.set(0, 0, 0);
  fig.pose({ phase: 0.5, stride: 0.6, time: 0 });
  const rag = new Ragdoll(fig, bounds ?? null);
  rag.start(dx, dz, strength, 1.7);
  for (let t = 0; t < seconds; t += 1 / 60) rag.update(1 / 60);
  fig.root.updateMatrixWorld(true);
  return { fig, rag };
}

const world = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());

describe('ragdoll', () => {
  it('falls over and comes to rest on the floor', () => {
    const { fig, rag } = knocked(1, 0);
    expect(rag.asleep).toBe(true);
    // Lying down: the head is near the floor, not 1.6 m up.
    expect(world(fig.head).y).toBeLessThan(0.5);
    for (const o of [fig.head, fig.shinL, fig.shinR, fig.foreL, fig.foreR]) expect(world(o).y).toBeGreaterThan(-0.05);
  });

  it('is thrown the way it was hit', () => {
    const right = knocked(1, 0);
    const left = knocked(-1, 0);
    expect(world(right.fig.legL).x).toBeGreaterThan(0.3);
    expect(world(left.fig.legL).x).toBeLessThan(-0.3);
  });

  it('keeps its limbs attached (joint rotations stay finite)', () => {
    const { fig } = knocked(0.3, -1, 5);
    for (const g of [fig.hips, fig.head, fig.armL, fig.armR, fig.legL, fig.legR, fig.shinL, fig.shinR, fig.foreL, fig.foreR]) {
      const q = g.quaternion;
      expect(Number.isFinite(q.x + q.y + q.z + q.w)).toBe(true);
      expect(Math.abs(q.length() - 1)).toBeLessThan(1e-3);
    }
  });

  it('stays inside walls', () => {
    const wall = (x: number, z: number): [number, number] => [Math.min(0.5, x), z];
    const { fig } = knocked(1, 0, 6, 4, wall);
    for (const o of [fig.legL, fig.legR, fig.head, fig.shinL, fig.shinR, fig.foreL, fig.foreR]) expect(world(o).x).toBeLessThan(0.75);
  });

  it('can be put back on its feet for a reused slot', () => {
    const { fig } = knocked(1, 0);
    fig.resetJoints();
    expect(fig.hips.quaternion.equals(new THREE.Quaternion())).toBe(true);
    expect(fig.hips.position.length()).toBe(0);
  });

  it('caps live bodies by freezing the oldest', () => {
    const pool = new RagdollPool(2);
    const rags = [0, 1, 2].map(() => knocked(1, 0, 3, 0).rag);
    for (const r of rags) pool.add(r);
    expect(pool.count).toBe(2);
    expect(rags[0]!.asleep).toBe(true);
    expect(rags[2]!.asleep).toBe(false);
  });
});
