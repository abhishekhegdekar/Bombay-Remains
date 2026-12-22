import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ObstacleKind } from '../src/data/obstacles';
import { BlobLayer } from '../src/render3d/blobs';
import { creep, RoadDead } from '../src/render3d/roadDead';
import type { World } from '../src/systems/world';

type Obstacle = World['obstacles'][number];
const zombie = (over: Partial<Obstacle>): Obstacle => ({ active: true, kind: ObstacleKind.Zombie, x: 4.5, y: 30, variant: 0, hit: false, passed: false, motion: 0, down: 0, fall: 1, push: 0, force: 1, cleared: 0, ...over }) as Obstacle;
const ROAD = 9;

describe('the dead on the road', () => {
  it('gives the near ones bodies and leaves the far ones to the crowd', () => {
    const dead = new RoadDead(4, ROAD);
    const blobs = new BlobLayer(16);
    const [near, far, horde] = [zombie({ y: 20 }), zombie({ y: 90 }), zombie({ y: 34, kind: ObstacleKind.Horde, variant: 1 })];
    blobs.begin();
    dead.update([far, horde, near], 0, 0, 1.95, 4.6, 1 / 60, 0, blobs, false);
    expect([near, horde, far].map((o) => dead.drawn(o))).toEqual([true, true, false]);
    expect(dead.group.children.filter((c) => c.visible).length).toBe(4);
    // A closer one takes the place of the horde further up.
    const close = zombie({ y: 12, variant: 3 });
    dead.update([far, horde, near, close], 0, 0, 1.95, 4.6, 1 / 60, 0.1, blobs, false);
    expect(dead.drawn(close)).toBe(true);
    expect(dead.drawn(horde)).toBe(false);
    dead.dispose();
  });

  it('walks each of them up to its own spot by the time the ride is there', () => {
    expect(creep(0)).toBe(0);
    const dead = new RoadDead(1, ROAD);
    const blobs = new BlobLayer(16);
    const o = zombie({ y: 40, x: 3 });
    let last = Infinity;
    for (let ride = 0; ride <= 40; ride += 0.5) {
      dead.update([o], 0, ride, 1.95, 4.6, 1 / 30, ride / 15, blobs, false);
      const at = dead.group.children[0]!.position;
      expect(at.x).toBeCloseTo(3 - ROAD / 2, 5);
      const off = -o.y - at.z;
      expect(off).toBeLessThanOrEqual(last);
      last = off;
    }
    expect(last).toBeCloseTo(0, 5);
    dead.dispose();
  });

  it('throws a rammed one clear of the ride and leaves it lying on the road', () => {
    for (const [push, force] of [[0, 1], [0.6, 1.8], [-0.4, 0.8]] as const) {
      const dead = new RoadDead(1, ROAD);
      const blobs = new BlobLayer(16);
      const o = zombie({ y: 30, push, force, fall: push < 0 ? -1 : 1 });
      let ride = 25;
      dead.update([o], 0, ride, 1.95, 4.6, 1 / 60, 0, blobs, false);
      o.down = 0.001;
      const hips = new THREE.Vector3();
      const fig = dead.group.children[0]!;
      for (let i = 0; i < 150; i++) {
        ride += 14 / 60;
        // Out of the pool's reach after a while: keep the ride near enough to see it settle.
        dead.update([o], 0, Math.min(ride, 42), 1.95, 4.6, 1 / 60, i / 60, blobs, false);
      }
      fig.updateMatrixWorld(true);
      const box = new THREE.Box3();
      fig.traverse((b) => (b as THREE.Bone).isBone && box.expandByPoint(b.getWorldPosition(hips)));
      expect(box.max.y).toBeLessThan(0.75);
      expect(box.min.x).toBeGreaterThan(-ROAD / 2 - 0.2);
      expect(box.max.x).toBeLessThan(ROAD / 2 + 0.2);
      dead.dispose();
    }
  });
});
