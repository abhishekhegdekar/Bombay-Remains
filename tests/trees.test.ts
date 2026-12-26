import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MAP_ORDER, MAPS } from '../src/data/maps';
import { buildBlock } from '../src/render3d/city';
import { Surf } from '../src/render3d/surfaces';
import { Solid } from './inside';

// Trees stand in the open: no crown grows through a wall and no trunk through a floor.

// The wood of a tree is marked as such, so that a crown is not found to be inside its own limbs.
vi.mock('../src/render3d/flora', async (real) => {
  const m = await real<typeof import('../src/render3d/flora')>();
  const { Surf: S } = await import('../src/render3d/surfaces');
  type Parts = { parts: THREE.BufferGeometry[] };
  const marked = <A extends unknown[]>(tree: (...a: A) => void) => (...a: A): void => {
    const { parts } = a[0] as Parts;
    const from = parts.length;
    tree(...a);
    for (const g of parts.slice(from)) {
      const surf = g.getAttribute('surf');
      for (let i = 0; i < surf.count; i++) if (surf.getX(i) !== S.Leaf) surf.setX(i, S.Wood);
    }
  };
  return { ...m, canopyTree: marked(m.canopyTree), palm: marked(m.palm), mastTree: marked(m.mastTree), gulmohar: marked(m.gulmohar), planeTree: marked(m.planeTree), winterTree: marked(m.winterTree), shrub: marked(m.shrub) };
});

const NEAR = new THREE.Box3(new THREE.Vector3(-26, 0.6, -60), new THREE.Vector3(26, 14, 4));

/** Grass, a tree's own wood, and rock, which things may grow out of. */
const NOT_BUILT = new Set<number>([Surf.Blade, Surf.Wood, Surf.Rock, Surf.Grass]);

/** The share of a block's leaves that are inside something built, by a hand's breadth or more, and where the worst is. */
function leavesInWalls(main: THREE.BufferGeometry): { share: number; at: string } {
  const [p, surf, ix] = [main.getAttribute('position'), main.getAttribute('surf'), main.index];
  const built: number[] = [];
  const leaves: THREE.Vector3[] = [];
  const n = ix ? ix.count : p!.count;
  for (let i = 0; i < n; i += 3) {
    const at = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k));
    if (surf!.getX(at[0]!) === Surf.Leaf) {
      const v = new THREE.Vector3().fromBufferAttribute(p!, at[0]!);
      if (NEAR.containsPoint(v) && v.y > 2 && i % 9 === 0) leaves.push(v);
    } else if (!NOT_BUILT.has(surf!.getX(at[0]!))) for (const a of at) built.push(p!.getX(a), p!.getY(a), p!.getZ(a));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(built, 3));
  const solid = new Solid();
  solid.add(new THREE.Mesh(g), NEAR);
  const inside = leaves.filter((v) => solid.depth(v) > 0.1);
  const w = inside[0];
  return { share: leaves.length ? inside.length / leaves.length : 0, at: w ? `${w.x.toFixed(1)}, ${w.y.toFixed(1)}, ${w.z.toFixed(1)}` : '' };
}

describe('trees by the road', () => {
  // (The ghats have rock and forest, and nothing built.)
  it.each(MAP_ORDER.filter((id) => id !== 'ghat'))('%s: none grows into a building', (id) => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const r = leavesInWalls(buildBlock(MAPS[id].style, seed * 97, 10).main);
      if (r.share > 0.004) bad.push(`block ${seed}: ${(r.share * 100).toFixed(1)}% at ${r.at}`);
    }
    expect(bad).toEqual([]);
    // Every leaf against every wall of twelve blocks: more than the usual five seconds on a busy machine.
  }, 30_000);
});
