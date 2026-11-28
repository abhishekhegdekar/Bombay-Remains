import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GeoBuilder } from '../src/render3d/geo';
import { bakeFigure, Dog, Figure, LOOKS, SURVIVOR_LOOKS, seatFamily, zombieLook, zombiePose } from '../src/render3d/rig';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

describe('Characters', () => {
  it('builds every look with jointed limbs', () => {
    for (const [name, look] of Object.entries(LOOKS)) {
      const f = new Figure(look, mat, mat);
      expect(f.legL.children.length, name).toBe(1);
      expect(f.head.children.length, name).toBeGreaterThan(0);
      f.pose({ phase: 1, stride: 1, time: 2, reach: 0.5, limp: 0.5, slump: 0.5 });
      expect(Number.isFinite(f.legL.rotation.x)).toBe(true);
      expect(f.legL.rotation.x).not.toBe(f.legR.rotation.x);
    }
    expect(SURVIVOR_LOOKS).toHaveLength(4);
  });

  it('leaves the right arm off when a weapon takes its place', () => {
    const raj = new Figure(LOOKS.raj, mat);
    expect(raj.armR.children.length).toBe(0);
    expect(raj.armL.children.length).toBe(1);
  });

  it('seats the family and hides survivors until they join', () => {
    const g = new THREE.Group();
    const seats = seatFamily(g, mat);
    expect(seats.survivors.every((s) => !s.visible)).toBe(true);
    expect(g.children.length).toBe(7);
  });

  it('poses Sheru', () => {
    const d = new Dog(mat);
    d.pose(1, 1, 1, 0.3);
    expect(Number.isFinite(d.head.rotation.x)).toBe(true);
  });
});

describe('Zombies', () => {
  it('gives each type its own body and 8 outfits in all', () => {
    const tops = new Set<string>();
    for (let v = 0; v < 8; v++) tops.add(zombieLook('walker', v).topStyle + zombieLook('walker', v).top);
    expect(tops.size).toBe(8);
    expect(zombieLook('brute', 0).build).toBeGreaterThan(zombieLook('walker', 0).build!);
    expect(zombieLook('runner', 0).build).toBeLessThan(1);
    expect(zombieLook('runner', 1).eyes).toBeTruthy();
  });

  it('rears back before a lunge, then throws forward', () => {
    const f = new Figure(zombieLook('runner', 0), mat);
    zombiePose(f, 'runner', 0, 0, { lunge: 0.3, stagger: 0, windup: 0.35 });
    const back = f.torso.rotation.x;
    zombiePose(f, 'runner', 0, 0, { lunge: 0.02, stagger: 0, windup: 0.35 });
    expect(f.torso.rotation.x).toBeGreaterThan(back);
  });

  it('bakes a posed zombie into road geometry', () => {
    const b = new GeoBuilder();
    bakeFigure(new Figure(zombieLook('walker', 3), mat), b, 0, 0, 0);
    expect(b.build().getAttribute('position').count).toBeGreaterThan(300);
  });
});
