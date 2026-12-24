import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CAMP_ORDER, campaignNodes, ending, type Scene } from '../src/data/campaign';
import type { BeatName } from '../src/render3d/blocking';
import type { CompanyName } from '../src/render3d/company';
import type { GeoBuilder } from '../src/render3d/geo';
import { NightRide, SUV_LEN } from '../src/render3d/nightRide';
import { passengerSeat } from '../src/render3d/seating';
import { StoryStage } from '../src/render3d/stage';
import { moodOf, pickShot, type Shot } from '../src/systems/staging';
import { edgePoints, skinPoints, Solid } from './inside';

// Nobody and nothing in a story scene may stand in anything else: every body is posed on every line,
// along its way if it is walking, and measured against everything solid in the set.

vi.mock('../src/render3d/post', async (real) => ({ ...(await real<object>()), present: () => undefined }));
vi.mock('../src/render3d/warm', async (real) => ({ ...(await real<object>()), warmScene: () => undefined }));

/** Boats and vehicles are kept out of the set as it is built, so that they can be measured against it. */
const { placed, apart } = vi.hoisted(() => {
  const placed: Array<{ name: string; geometry: unknown }> = [];
  /** Wraps a builder's `add…` function: its geometry goes to `placed` in place of the set. */
  const apart = async <A extends unknown[]>(add: (b: GeoBuilder, ...rest: A) => unknown, name: (rest: A) => string): Promise<(b: GeoBuilder, ...rest: A) => unknown> => {
    const geo = await import('../src/render3d/geo');
    return (_, ...rest) => {
      const b = new geo.GeoBuilder();
      const made = add(b, ...rest);
      placed.push({ name: name(rest), geometry: b.build() });
      return made;
    };
  };
  return { placed, apart };
});
vi.mock('../src/render3d/boats', async (real) => {
  const m = await real<typeof import('../src/render3d/boats')>();
  return { ...m, addBoat: await apart(m.addBoat, ([, look, x, , z]) => `${look.kind} at ${x}, ${z}`) };
});
vi.mock('../src/render3d/wrecks', async (real) => {
  const m = await real<typeof import('../src/render3d/wrecks')>();
  return { ...m, addWreck: await apart(m.addWreck, ([, , x, z, o]) => `${o.style} at ${x.toFixed(1)}, ${z.toFixed(1)}`) };
});

interface Body { root: THREE.Group }
interface Inside {
  scene: THREE.Scene;
  actors: Array<{ who: string; name?: string; extra?: string; fig: Body }>;
  dog: Body | null;
}

const gl = { shadowMap: { enabled: false }, toneMappingExposure: 1, domElement: { width: 1280, height: 720 }, render: () => undefined } as unknown as THREE.WebGLRenderer;
const NEAR = new THREE.Box3(new THREE.Vector3(-25, -3, -30), new THREE.Vector3(25, 6, 12));
/** How far a body may sink into what it sits on, leans on or holds, and how much of it. */
const [SOFT, SHARE] = [0.035, 0.012];

/** Every story scene once, with the stop it is at and whether its mission is already behind it. */
function scenes(road: (typeof CAMP_ORDER)[number], seen: Set<string>): Array<{ i: number; place: string; scene: Scene; after: boolean }> {
  const nodes = campaignNodes(road);
  return nodes.flatMap((n, i) => {
    if (n.kind !== 'scene' || n.scene.bg === 'ride') return [];
    const key = `${n.scene.bg}|${n.scene.company}|${n.scene.lines.map((l) => l.text).join('|')}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const before = nodes[i - 1];
    return [{ i, place: n.place, scene: n.scene, after: !!before && (before.kind === 'foot' || before.kind === 'place') && before.place === n.place }];
  });
}

/** A mesh that something can run into: not a shadow, a glow, a sheet of water or a person. */
function solidMesh(o: THREE.Object3D): o is THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material> & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean };
  const paint = m.material as THREE.Material & { isMeshBasicMaterial?: boolean; isShaderMaterial?: boolean };
  return !!m.isMesh && !m.isSkinnedMesh && !m.isInstancedMesh && !paint.transparent && !paint.isMeshBasicMaterial && !paint.isShaderMaterial;
}

/** What of a body is in something, as a line for the report; null when it is clear. */
function stuck(root: THREE.Object3D, solid: Solid): string | null {
  let [all, inside, deep] = [0, 0, 0];
  let where = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o as THREE.SkinnedMesh).isSkinnedMesh) return;
    for (const p of skinPoints(o as THREE.SkinnedMesh, 400)) {
      all++;
      const d = solid.depth(p);
      if (d < SOFT) continue;
      inside++;
      if (d > deep) [deep, where] = [d, p];
    }
  });
  return inside / Math.max(1, all) > SHARE ? `${((100 * inside) / all).toFixed(0)}% inside, ${deep.toFixed(2)} m deep at ${where.toArray().map((n) => n.toFixed(2)).join(', ')}` : null;
}

function audit(place: string, scene: Scene, after: boolean): string[] {
  const found = new Map<string, string>();
  placed.length = 0;
  const stage = new StoryStage(gl);
  const s = stage as unknown as Inside;
  stage.resize(1280, 720);
  stage.build(scene.bg, scene.time ?? 'day', {
    dog: true, survivor: scene.lines.find((l) => l.who === 'survivor')?.name ?? null, crew: 2, place, after,
    company: scene.company as CompanyName, beats: scene.lines.flatMap((l) => (l.beat as BeatName | undefined) ?? []),
  });
  s.scene.updateMatrixWorld(true);
  const people = new Set<THREE.Object3D>([...s.actors.map((a) => a.fig.root), ...(s.dog ? [s.dog.root] : [])]);
  const set: THREE.Mesh[] = [];
  const collect = (o: THREE.Object3D): void => {
    if (people.has(o) || !o.visible) return;
    if (solidMesh(o)) set.push(o);
    o.children.forEach(collect);
  };
  collect(s.scene);
  const solid = new Solid();
  for (const m of set) solid.add(m, NEAR);

  // Boats and vehicles against the set and each other.
  const things = placed.map(({ name, geometry }) => {
    const mesh = new THREE.Mesh(geometry as THREE.BufferGeometry);
    const own = new Solid();
    own.add(mesh, NEAR);
    return { name, mesh, own, box: new THREE.Box3().setFromObject(mesh) };
  });
  const bump = (name: string, points: THREE.Vector3[], into: Solid): void => {
    const deep = points.filter((p) => p.y > 0.1 && into.depth(p) > SOFT);
    if (deep.length > 0) found.set(name, `${name} at ${deep[0]!.toArray().map((n) => n.toFixed(2)).join(', ')}`);
  };
  const around = set.flatMap((m) => edgePoints(m, 0.12, things.map((t) => t.box)));
  for (const t of things) {
    const points = edgePoints(t.mesh, 0.12);
    bump(`${t.name} is in the set`, points, solid);
    bump(`the set is in ${t.name}`, around.filter((p) => t.box.containsPoint(p)), t.own);
    for (const other of things) if (other !== t && other.box.intersectsBox(t.box)) bump(`${t.name} is in ${other.name}`, points, other.own);
  }
  for (const t of things) solid.add(t.mesh, NEAR);

  // Everybody, on every line.
  let last: Shot = 'wide';
  scene.lines.forEach((l, q) => {
    const mood = moodOf(l);
    last = l.enter ? 'wide' : pickShot(q, l.who, mood, last);
    stage.speak(l.who, mood, last, l.act, l.text, l.beat as BeatName | undefined, l.name);
    const measured = new Map<string, THREE.Vector3>();
    for (let step = 1; step <= 40; step++) {
      stage.draw(0.1);
      if (step < 40 && step % 3) continue;
      s.scene.updateMatrixWorld(true);
      for (const { name, root } of [...s.actors.map((a) => ({ name: a.extra ?? a.name ?? a.who, root: a.fig.root })), ...(s.dog ? [{ name: 'Sheru', root: s.dog.root }] : [])]) {
        // Whoever stays put is measured once, when the line has settled.
        const from = measured.get(name);
        measured.set(name, root.position.clone());
        if (step < 40 && (!from || from.distanceTo(root.position) < 0.04)) continue;
        const key = `${name} on line ${q}`;
        const how = root.visible && !found.has(key) ? stuck(root, solid) : null;
        if (how) found.set(key, `${key} (${l.beat ?? 'no beat'}): ${how}`);
      }
    }
  });
  stage.dispose();
  return [...found.values()];
}

describe('nothing goes through anything in a story scene', () => {
  const seen = new Set<string>();
  for (const road of CAMP_ORDER) for (const { i, place, scene, after } of scenes(road, seen)) {
    it(`${road} ${i}: ${place}`, () => expect(audit(place, scene, after)).toEqual([]), 60_000);
  }

  it('the evenings after, at their fullest', () => {
    const e = ending(3, 0, 'north', ['Sunita'], ['note', 'lights', 'chotu', 'tower', 'medicine', 'signal', 'road'], 99);
    expect(audit(e.title, { bg: 'camp', company: 'home', lines: e.lines } as Scene, false)).toEqual([]);
  }, 120_000);

  it('the night drive: Sheru lies on the back seat, not in it, and clear of the ones in front', () => {
    const scene = new THREE.Scene();
    const ride = new NightRide(scene, new THREE.MeshLambertMaterial({ vertexColors: true }), new THREE.MeshBasicMaterial(), undefined, 'coast', { top: '#8090c0', low: '#141826', ground: '#0c0c10', night: true });
    // The cushion, the back it leans on, and the backs of the seats in front, from where people sit on them.
    const [front, bench] = [passengerSeat('suv', SUV_LEN, 0, 0), passengerSeat('suv', SUV_LEN, 1, 0)];
    const { suv, dog } = ride as unknown as { suv: THREE.Group; dog: Body };
    for (const [who, beat] of [['narrator', 'highway'], ['narrator', 'dozing'], ['raj', 'flash'], ['lara', 'pressed'], ['sheru', 'growl'], ['tanvi', 'eyes']] as const) {
      ride.line(who, beat, () => 'neutral');
      for (let t = 0; t < 4; t += 0.1) ride.update(0.1, t, t);
      suv.position.set(0, 0, 0);
      suv.rotation.set(0, 0, 0);
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3();
      dog.root.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && box.union(new THREE.Box3().setFromPoints(skinPoints(o as THREE.SkinnedMesh, 400))));
      expect(box.min.y, beat).toBeGreaterThan(bench.hipY - 0.085 - 0.07);
      expect(box.min.z, beat).toBeGreaterThan(front.hipZ + 0.2);
      // (His tail may press into the back of the seat, but not come out behind it.)
      expect(box.max.z, beat).toBeLessThan(bench.hipZ + 0.3);
    }
  });
});
