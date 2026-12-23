import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildBlock, CHUNK_M } from '../src/render3d/city';
import { MAPS } from '../src/data/maps';
import { legRoad } from '../src/data/story';
import { tiersOf } from '../src/render3d/farShape';
import { findFights } from '../tools/zfight';

/** Overlaps under ~15 cm square are logged; anything this big fails (it reads as a flickering patch). */
const MIN_AREA = 0.02;
const FAIL_AREA = 0.08;
const CELLS: Array<[number, number, number, number]> = [[0, 0, 0.25, 0.25]];

/** The road plane and the ground plane, as the renderer places them. */
function fixed(roadW: number): Array<{ name: string; geo: THREE.BufferGeometry }> {
  const road = new THREE.PlaneGeometry(roadW, CHUNK_M).rotateX(-Math.PI / 2).translate(0, 0, -CHUNK_M / 2);
  const ground = new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2).translate(0, -0.03, -CHUNK_M / 2);
  return [{ name: 'road', geo: road }, { name: 'ground', geo: ground }];
}

/** What is drawn of a block at one time: its fine parts from close by, or their rough copies from far off. */
function drawn(geo: THREE.BufferGeometry, [from, to]: readonly [number, number]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute((geo.getAttribute('position').array as Float32Array).slice(from * 3, to * 3), 3));
  return g;
}

function check(label: string, style: Parameters<typeof buildBlock>[0], roadW: number): string[] {
  const out: string[] = [];
  for (let s = 0; s < 4; s++) {
    const g = buildBlock(style, 1000 + s * 77, roadW, CELLS);
    const tiers = tiersOf(g.main)!;
    const beside = (name: string, main: THREE.BufferGeometry) => [...fixed(roadW), { name, geo: main }, { name: 'glow', geo: g.glow }, { name: 'signs', geo: g.signs }, { name: 'water', geo: g.water }];
    // Faces pointing down are never seen from the game's cameras, which all look from above.
    for (const f of [...findFights(beside('main', drawn(g.main, tiers.near))), ...findFights(beside('far', drawn(g.main, tiers.far)))]) {
      if (f.normal[1] < -0.5) continue;
      // Ends of a block, where it meets the next one: the neighbour's end face covers them.
      if (Math.abs(f.normal[2]) > 0.99 && (Math.abs(f.at[2]) < 0.05 || Math.abs(f.at[2] + CHUNK_M) < 0.05)) continue;
      // Slivers smaller than a 15 cm square are a pixel or two from the game camera.
      if (f.area < MIN_AREA) continue;
      out.push(`${label}#${s} ${f.a}/${f.b} n=${f.normal} at=${f.at} area=${f.area.toFixed(3)}`);
    }
  }
  return out;
}

describe('no z-fighting', () => {
  const cases: Array<[string, Parameters<typeof buildBlock>[0], number]> = [];
  for (const [id, m] of Object.entries(MAPS)) cases.push([id, m.style, 9 + (m.laneCount - 3) * 3]);
  for (const t of ['city', 'highway', 'ghat', 'coast'] as const) cases.push([`story-${t}`, legRoad(t, 'night', 0.5, t).style, 9]);
  for (const [label, style, w] of cases) {
    it(label, () => {
      const f = check(label, style, w);
      if (f.length) {
        // Group by place (to 0.5 m) so each culprit shows once with its total area.
        const g = new Map<string, { n: number; area: number; line: string }>();
        for (const line of f) {
          const m = /at=([-\d.]+),([-\d.]+),([-\d.]+) area=([\d.]+)/.exec(line)!;
          const k = line.split(' ')[0] + ' ' + [m[1], m[2], m[3]].map((x) => Math.round(Number(x) * 2) / 2).join(',');
          const e = g.get(k) ?? { n: 0, area: 0, line };
          e.n++;
          e.area += Number(m[4]);
          g.set(k, e);
        }
        console.log([...g.values()].sort((a, b) => b.area - a.area).slice(0, 25).map((e) => `${e.area.toFixed(2)} m2 x${e.n}  ${e.line}`).join('\n') + `\n${f.length} total`);
      }
      const big = f.filter((line) => Number(/area=([\d.]+)/.exec(line)![1]) >= FAIL_AREA);
      expect(big).toEqual([]);
      // Each case builds and compares every face of a stretch of city, and the first one also
      // pays for warming up the geometry code: 1.6 s here, but 5.4 s on a slow CI runner, past
      // vitest's 5 s default. The check is about faces, not speed, so give it room.
    }, 30_000);
  }
});
