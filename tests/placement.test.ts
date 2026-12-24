import { STORY_SETS } from '../src/render3d/storySets';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { corners, overlaps, Placer, type Footprint } from '../src/render3d/placement';
import { addWreck, WRECK_STYLES, type WreckPose } from '../src/render3d/wrecks';
import { GeoBuilder } from '../src/render3d/geo';
import { Rng } from '../src/core/rng';
import { outbreakProps } from '../src/render3d/outbreak';
import { StoryStage, STAGE_CLEAR } from '../src/render3d/stage';
import type { SceneBg } from '../src/data/campaign';

const inside = (f: Footprint, x: number, z: number, slack: number): boolean => {
  const c = Math.cos(f.yaw);
  const s = Math.sin(f.yaw);
  const dx = x - f.x;
  const dz = z - f.z;
  // Back into the footprint's own frame (inverse of corners()).
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= f.hw + slack && Math.abs(lz) <= f.hl + slack;
};

describe('placement', () => {
  it('finds overlaps between turned rectangles, and none between apart ones', () => {
    const a: Footprint = { x: 0, z: 0, hw: 1, hl: 2, yaw: 0 };
    expect(overlaps(a, { x: 1.5, z: 0, hw: 1, hl: 2, yaw: 0 })).toBe(true);
    expect(overlaps(a, { x: 2.1, z: 0, hw: 1, hl: 2, yaw: 0 })).toBe(false);
    // Turned 90°, a long car reaches sideways.
    expect(overlaps(a, { x: 2.5, z: 0, hw: 1, hl: 2, yaw: Math.PI / 2 })).toBe(true);
    expect(overlaps(a, { x: 3.1, z: 0, hw: 1, hl: 2, yaw: Math.PI / 2 })).toBe(false);
    // Corners clear of each other at 45°.
    expect(overlaps({ x: 0, z: 0, hw: 1, hl: 1, yaw: Math.PI / 4 }, { x: 2.9, z: 0, hw: 1, hl: 1, yaw: Math.PI / 4 })).toBe(false);
  });

  it('turns corners the way Three.js turns objects', () => {
    const f: Footprint = { x: 0, z: 0, hw: 0, hl: 1, yaw: Math.PI / 2 };
    const o = new THREE.Object3D();
    o.rotation.y = f.yaw;
    o.updateMatrixWorld();
    const p = new THREE.Vector3(0, 0, 1).applyMatrix4(o.matrixWorld);
    const c = corners(f);
    expect(c.some(([x, z]) => Math.abs(x - p.x) < 1e-6 && Math.abs(z - p.z) < 1e-6)).toBe(true);
  });

  it('slides a piece along its row, and drops it when there is no room', () => {
    const p = new Placer();
    p.reserve({ x: 0, z: 0, hw: 1, hl: 2.5, yaw: 0 }, 'suv');
    const moved = p.place({ x: 0, z: 1, hw: 1, hl: 2, yaw: 0 }, 'car', { dx: 0, dz: 2, steps: 4 });
    expect(moved).not.toBeNull();
    expect(Math.abs(moved!.z)).toBeGreaterThan(4);
    const wall = new Placer();
    wall.reserve({ x: 0, z: 0, hw: 50, hl: 50, yaw: 0 }, 'all');
    expect(wall.place({ x: 0, z: 0, hw: 1, hl: 1, yaw: 0 }, 'car')).toBeNull();
  });
});

describe('wrecks', () => {
  const poses: WreckPose[] = ['parked', 'ditch', 'side', 'roof', 'burnt'];
  it('keep the whole car (body and wheels) inside the ground they claim, at any turn', () => {
    for (const style of WRECK_STYLES) {
      for (const pose of poses) {
        for (const yaw of [0, 0.4, -1.2, Math.PI / 2 + 0.12]) {
          const b = new GeoBuilder();
          const glow = new GeoBuilder();
          const f = addWreck(b, glow, new Rng(7), 3, -4, { style, pose, yaw, door: 0, night: true });
          const pos = b.build().getAttribute('position');
          let out = 0;
          let minY = Infinity;
          for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            minY = Math.min(minY, y);
            // Ground litter (glass, soot) and the earth heaped at a ditched nose lie outside on purpose.
            if (y < 0.3) continue;
            if (!inside(f, pos.getX(i), pos.getZ(i), 0.12)) out++;
          }
          expect(out, `${style} ${pose} yaw ${yaw}`).toBe(0);
          // Sitting on the ground, not floating or sunk (a ditched one dips its nose).
          expect(minY, `${style} ${pose}`).toBeGreaterThan(pose === 'ditch' ? -0.75 : -0.2);
          expect(minY, `${style} ${pose}`).toBeLessThan(0.1);
        }
      }
    }
  }, 30_000);

  it('are different from each other, not copies', () => {
    const sig = (seed: number): number => {
      const b = new GeoBuilder();
      addWreck(b, new GeoBuilder(), new Rng(seed), 0, 0, { style: 'sedan', pose: 'parked', yaw: 0, door: 1, night: false });
      return b.build().getAttribute('position').count;
    };
    expect(new Set([1, 2, 3, 4, 5, 6].map(sig)).size).toBeGreaterThan(1);
  });
});

describe('roadside dressing', () => {
  it('never puts two wrecks (or a wreck and a parked taxi) on the same ground', () => {
    for (const terrain of ['city', 'highway', 'ghat', 'coast'] as const) {
      for (let seed = 1; seed < 120; seed++) {
        const placer = new Placer();
        if (seed % 3 === 0) placer.reserve({ x: 6.1, z: -8, hw: 0.95, hl: 2.15, yaw: 0 }, 'taxi');
        outbreakProps(new GeoBuilder(), new GeoBuilder(), new Rng(seed), terrain, 5, 8, seed % 2 === 0, [], placer);
        const all = placer.all;
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) expect(overlaps(all[i]!, all[j]!), `${terrain} seed ${seed}: ${all[i]!.tag} / ${all[j]!.tag}`).toBe(false);
        }
      }
    }
  }, 30_000);
});

describe('story sets', () => {
  const fakeGl = { shadowMap: { enabled: false } } as unknown as THREE.WebGLRenderer;
  const sets: SceneBg[] = ['night', 'building', 'garage', 'toll', 'road', 'radio', 'ghat', 'pump', 'camp', 'dawn', 'godown', 'clinic', 'flyover', 'bridge', 'jetty', 'church', ...STORY_SETS];
  it('park nothing on the SUV, the people or the camera space', () => {
    for (const bg of sets) {
      for (const time of ['day', 'night'] as const) {
        const stage = new StoryStage(fakeGl);
        stage.build(bg, time, { dog: true, survivor: 'Sister Agnes', crew: 2 });
        const parked = stage.placer.all.filter((p) => p.tag === 'wreck');
        // Buildings and other fixed pieces must stand clear of the SUV, the people and the camera too.
        const fixed = stage.placer.all.filter((p) => p.tag !== 'wreck' && !STAGE_CLEAR.some((c) => c.tag === p.tag));
        for (const p of fixed) for (const c of STAGE_CLEAR) expect(overlaps(p, c.f), `${bg} ${time}: ${p.tag} on the ${c.tag}`).toBe(false);
        for (const p of parked) for (const q of fixed) expect(overlaps(p, q), `${bg}: wreck parked in the ${q.tag}`).toBe(false);
        for (const p of parked) {
          for (const c of STAGE_CLEAR) expect(overlaps(p, c.f), `${bg} ${time}: wreck on the ${c.tag}`).toBe(false);
          for (const q of parked) if (q !== p) expect(overlaps(p, q), `${bg}: two wrecks overlap`).toBe(false);
        }
        stage.dispose();
      }
    }
    // Builds thirty-two full sets: a few seconds on its own, more when the suite runs in parallel.
  }, 60000);
});
