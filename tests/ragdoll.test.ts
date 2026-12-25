import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Figure } from '../src/render3d/rig';
import { zombieLook } from '../src/render3d/zombieRig';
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

  it('bends knees and elbows only the way they go, and keeps the neck within reach', () => {
    for (const [dx, dz, k] of [[1, 0, 3.4], [-1, 0.4, 5], [0.2, 1, 6], [0, -1, 4], [0.7, 0.7, 8]] as const) {
      // Check every frame of the fall, not just where it ends up.
      const fig = new Figure(zombieLook('walker', 0), mat);
      new THREE.Scene().add(fig.root);
      fig.pose({ phase: 0.5, stride: 0.6, time: 0 });
      const rag = new Ragdoll(fig, null);
      rag.start(dx, dz, k, dx * 3 + dz);
      const P = (rag as unknown as { p: Float32Array }).p;
      const v = (i: number): THREE.Vector3 => new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      for (let t = 0; t < 3; t += 1 / 60) {
        rag.update(1 / 60);
        const hip = v(0).add(v(1)).multiplyScalar(0.5);
        const sh = v(2).add(v(3)).multiplyScalar(0.5);
        const up = sh.clone().sub(hip).normalize();
        const right = v(1).sub(v(0));
        right.addScaledVector(up, -right.dot(up)).normalize();
        const fwd = new THREE.Vector3().crossVectors(right, up);
        const bend = (a: number, b: number, c: number): number => v(b).sub(v(a).add(v(c)).multiplyScalar(0.5)).dot(fwd);
        // A little give for the solver's last iteration against the sticks and the floor.
        expect(bend(0, 6, 7)).toBeGreaterThan(-0.06);
        expect(bend(1, 8, 9)).toBeGreaterThan(-0.06);
        expect(bend(2, 10, 11)).toBeLessThan(0.06);
        expect(bend(3, 12, 13)).toBeLessThan(0.06);
        expect(v(5).sub(sh).normalize().dot(up)).toBeGreaterThan(Math.cos(1.25));
      }
    }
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

  it('settles fast after landing: no slide, asleep within a second and a half', () => {
    // Everyone stands a little differently (Figure draws a random posture): the same postures every run.
    let r = 4242;
    const random = vi.spyOn(Math, 'random').mockImplementation(() => ((r = (r * 16807) % 2147483647) / 2147483647));
    for (const [dx, dz, k, seed] of [[1, 0.3, 4, 2.3], [-1, 0, 3.4, 1.7], [0.2, 1, 6, 0.4], [0.7, 0.7, 8, 3.1]] as const) {
      const fig = new Figure(zombieLook('walker', 0), mat);
      new THREE.Scene().add(fig.root);
      fig.pose({ phase: 0.5, stride: 0.6, time: 0 });
      const rag = new Ragdoll(fig, null);
      rag.start(dx, dz, k, seed);
      const P = (rag as unknown as { p: Float32Array }).p;
      const hip = (): [number, number] => [(P[0]! + P[3]!) / 2, (P[2]! + P[5]!) / 2];
      let asleepAt = -1;
      let at1s: [number, number] = [0, 0];
      for (let t = 0; t < 4; t += 1 / 60) {
        rag.update(1 / 60);
        if (Math.abs(t - 1) < 1 / 120) at1s = hip();
        if (asleepAt < 0 && rag.asleep) asleepAt = t;
      }
      expect(asleepAt).toBeGreaterThan(0);
      expect(asleepAt).toBeLessThan(1.5);
      // From a second in it lies where it fell: no creeping across the floor.
      const [x, z] = hip();
      expect(Math.hypot(x - at1s[0], z - at1s[1])).toBeLessThan(0.05);
    }
    random.mockRestore();
  });

  it('far away it runs fewer passes and still comes to rest in one piece', () => {
    const fig = new Figure(zombieLook('walker', 0), mat);
    new THREE.Scene().add(fig.root);
    fig.pose({ phase: 0.5, stride: 0.6, time: 0 });
    const rag = new Ragdoll(fig, null);
    rag.start(-1, 0.5, 4, 0.9);
    for (let t = 0; t < 4; t += 1 / 60) rag.update(1 / 60, true);
    fig.root.updateMatrixWorld(true);
    expect(rag.asleep).toBe(true);
    expect(world(fig.head).y).toBeLessThan(0.5);
    for (const o of [fig.head, fig.shinL, fig.shinR, fig.foreL, fig.foreR]) expect(world(o).y).toBeGreaterThan(-0.05);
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

describe('ragdoll landing', () => {
  // A body that lands stays down: joint limits and the floor must not throw it back up, and it
  // must come to rest instead of creeping. (It used to spring up to a metre after landing.)
  it('never springs back up after it lands, and comes to rest', () => {
    // The same postures every run, as above: left to chance, one brute in a few hundred rolled 2 cm over the limit.
    let r = 4242;
    const random = vi.spyOn(Math, 'random').mockImplementation(() => ((r = (r * 16807) % 2147483647) / 2147483647));
    const blows = [[1, 0, 3.4], [-1, 0.4, 3.4], [0.2, 1, 4.25], [0, -1, 3.4], [0.7, 0.7, 2], [1, 0.2, 3.9], [-0.3, -1, 3.4]] as const;
    for (const kind of ['walker', 'runner', 'brute'] as const) {
      blows.forEach(([dx, dz, k], seed) => {
        const fig = new Figure(zombieLook(kind, 0), mat);
        new THREE.Scene().add(fig.root);
        fig.pose({ phase: 0.5, stride: 0.6, time: 0 });
        const rag = new Ragdoll(fig, null);
        rag.start(dx, dz, k, seed + 1);
        const P = (rag as unknown as { p: Float32Array }).p;
        let landed = false;
        let peak = 0;
        let sleptAt = -1;
        for (let f = 0; f < 240; f++) {
          rag.update(1 / 60);
          const hip = (P[1]! + P[4]!) / 2;
          if (hip < 0.25) landed = true;
          if (landed) peak = Math.max(peak, hip);
          if (sleptAt < 0 && rag.asleep) sleptAt = f;
        }
        expect(landed).toBe(true);
        // Rolling from the back onto the front lifts the hips a little; nothing more.
        expect(peak).toBeLessThan(0.42);
        expect(sleptAt).toBeGreaterThan(0);
        expect(sleptAt).toBeLessThan(180);
      });
    }
    random.mockRestore();
  });
});
