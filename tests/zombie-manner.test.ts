import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ROADBLOCK } from '../src/data/campaign';
import { Figure } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';
import { FootWorld, zombiePace, zombieSurge, type Zombie } from '../src/systems/foot';

const fake = (type: Zombie['type'], variant: number): Zombie => ({ type, variant }) as Zombie;

describe('how the infected come', () => {
  it('gives each its own pace, close to its kind', () => {
    const paces = Array.from({ length: 12 }, (_, i) => zombiePace(fake('walker', i)));
    expect(new Set(paces.map((p) => p.toFixed(3))).size).toBeGreaterThan(10);
    expect(Math.min(...paces)).toBeGreaterThanOrEqual(0.88);
    expect(Math.max(...paces)).toBeLessThanOrEqual(1.12);
  });

  it('surges and drags without getting faster overall', () => {
    const z = fake('walker', 3);
    const cycle = (Math.PI * 2) / 1.3;
    let sum = 0;
    for (let i = 0; i < 400; i++) sum += zombieSurge(z, (i / 400) * cycle);
    expect(sum / 400).toBeCloseTo(1, 2);
    expect(zombieSurge(fake('runner', 3), 1.7)).toBe(1);
  });

  it('stops and stares for a beat on first seeing Raj, then comes', () => {
    const fw = new FootWorld(3, ROADBLOCK);
    for (const z of fw.zombies) z.active = false;
    const z = fw.zombies.find((q) => q.type === 'walker') ?? fw.zombies[0]!;
    // In the open to one side, clear of the barrier in the middle of the road.
    fw.x = fw.prevX = fw.level.width / 2 - 5;
    Object.assign(z, { active: true, type: 'walker', seen: false, hunt: 0, alert: 0, lunge: 0, stagger: 0, x: fw.x, y: fw.y + 4, facing: -Math.PI / 2 });
    // (It takes it a moment to be sure, longer the further off he is.)
    for (let t = 0; t < 1.5 && !z.seen; t += 1 / 60) fw.update(1 / 60, 0, 0, false);
    expect(z.seen).toBe(true);
    expect(z.alert ?? 0).toBeGreaterThan(0.2);
    const y0 = z.y;
    for (let t = 0; t < 0.2; t += 1 / 60) fw.update(1 / 60, 0, 0, false);
    expect(z.y).toBeCloseTo(y0, 3);
    for (let t = 0; t < 1.6; t += 1 / 60) fw.update(1 / 60, 0, 0, false);
    expect(z.y).toBeLessThan(y0 - 0.3);
  });
});

describe('people with habits', () => {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const f = new Figure(LOOKS.student, mat, mat);

  it('can limp on either leg', () => {
    const rock = (right: boolean): number => {
      f.pose({ phase: Math.PI / 2, stride: 1, time: 1, limp: 1, limpRight: right });
      return f.hips.rotation.z;
    };
    expect(rock(false)).not.toBeCloseTo(rock(true), 3);
  });

  it('fidgets only when asked to', () => {
    const range = (fidget: number): number => {
      // The furthest any joint strays: a look back, a rubbed neck or a wiped brow all count.
      let far = 0;
      for (let t = 0; t < 120; t += 0.25) {
        f.pose({ phase: 0, stride: 0, time: t, fidget });
        far = Math.max(far, Math.abs(f.head.rotation.y), Math.abs(f.foreR.rotation.x), Math.abs(f.foreL.rotation.x));
      }
      return far;
    };
    expect(range(1)).toBeGreaterThan(range(0) + 0.3);
  });
});
