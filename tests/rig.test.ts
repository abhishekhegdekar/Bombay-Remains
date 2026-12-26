import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GeoBuilder } from '../src/render3d/geo';
import { bakeFigure } from '../src/render3d/posedBody';
import { Dog } from '../src/render3d/dogRig';
import { Figure, wornLook, type Look } from '../src/render3d/rig';
import { LOOKS, SURVIVOR_LOOKS } from '../src/render3d/familyLooks';
import { seatFamily } from '../src/render3d/seatedFamily';
import { zombieLook, zombiePose } from '../src/render3d/zombieRig';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

describe('Characters', () => {
  it('builds every look with jointed limbs', () => {
    for (const [name, look] of Object.entries(LOOKS)) {
      const f = new Figure(look, mat, mat);
      // One skinned body; the knee hangs from the hip, and every joint is a bone of the skin.
      expect(f.legL.children, name).toContain(f.shinL);
      expect(f.body, name).not.toBeNull();
      for (const j of [f.torso, f.head, f.armL, f.foreL, f.legL, f.legR]) expect(f.body!.skeleton.bones, name).toContain(j);
      // A shin under a long skirt has no skin of its own, but the shoe on its ankle moves with it.
      const bones = f.body!.skeleton.bones as THREE.Object3D[];
      for (const [shin, foot] of [[f.shinL, f.footL], [f.shinR, f.footR]] as const) expect(bones.includes(shin) || bones.includes(foot), name).toBe(true);
      expect(f.footL.parent, name).toBe(f.shinL);
      expect(f.head.children.length + (f.morphFace ? 1 : 0), name).toBeGreaterThan(0);
      f.pose({ phase: 1, stride: 1, time: 2, reach: 0.5, limp: 0.5, slump: 0.5 });
      expect(Number.isFinite(f.legL.rotation.x)).toBe(true);
      expect(f.legL.rotation.x).not.toBe(f.legR.rotation.x);
    }
    expect(SURVIVOR_LOOKS).toHaveLength(4);
  });

  it('leaves the right arm off when a weapon takes its place', () => {
    const raj = new Figure(LOOKS.raj, mat);
    expect(raj.armR.children.length).toBe(0);
    expect(raj.body!.skeleton.bones).not.toContain(raj.armR);
    expect(raj.body!.skeleton.bones).toContain(raj.armL);
    expect(raj.armL.children).toContain(raj.foreL);
  });

  it('bends the knees as each leg swings through, and the elbows a little', () => {
    const f = new Figure(LOOKS.tanvi, mat);
    f.pose({ phase: Math.PI, stride: 1, time: 0 });
    expect(f.shinL.rotation.x).toBeGreaterThan(0.8);
    // (The leg that carries gives a little as the body passes over it.)
    expect(f.shinR.rotation.x).toBeLessThan(0.45);
    expect(f.foreL.rotation.x).toBeLessThan(0);
    f.pose({ phase: 0, stride: 0, time: 0 });
    expect(f.shinL.rotation.x).toBe(0);
  });

  it('blinks now and then, and never bakes a shut eye into a statue', () => {
    const f = new Figure(LOOKS.lara, mat);
    let shut = 0;
    for (let i = 0; i < 400; i++) {
      f.pose({ phase: 0, stride: 0, time: i / 60 });
      let lids = false;
      f.head.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.visible) lids = true; });
      // Real bodies blink with a face shape instead of a lid mesh.
      if (f.morphFace) lids = f.morphFace.morphTargetInfluences![5]! >= 1;
      if (f.morphFace ? lids : !lids) shut++;
    }
    expect(shut).toBeGreaterThan(0);
    expect(shut).toBeLessThan(40);
    const open = new GeoBuilder();
    const g = new Figure(LOOKS.lara, mat);
    bakeFigure(g, open, 0, 0, 0);
    expect(open.build().getAttribute('position').count).toBeGreaterThan(0);
  });

  it('wears the road in: a worn look builds more detail than a fresh one', () => {
    const count = (f: Figure): number => {
      let n = 0;
      f.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) n += (o as THREE.Mesh).geometry.getAttribute('position').count; });
      return n;
    };
    const fresh = count(new Figure(LOOKS.raj, mat));
    const worn = count(new Figure(wornLook(LOOKS.raj, 1), mat));
    expect(worn).toBeGreaterThan(fresh);
    expect(wornLook(LOOKS.raj, 0)).toBe(LOOKS.raj);
  });

  it('seats the family and hides survivors until they join', () => {
    const g = new THREE.Group();
    const seats = seatFamily(g, mat);
    expect(seats.survivors.every((s) => !s.visible)).toBe(true);
    // Six people, a dog and their luggage: a mesh each.
    expect(g.children.length).toBe(8);
  });

  it('poses Sheru', () => {
    const d = new Dog(mat);
    d.pose(1, 1, 1, 0.3);
    expect(Number.isFinite(d.head.quaternion.x)).toBe(true);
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

describe('One-mesh characters', () => {
  const mat = new THREE.MeshLambertMaterial();
  it('draw the body as one skinned mesh, and free it all (bone texture too) on dispose', () => {
    for (const look of [LOOKS.raj, LOOKS.tanvi, LOOKS.lara, zombieLook('walker', 2)]) {
      const f = new Figure(look, mat, mat);
      let meshes = 0;
      f.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible && o !== f.contact && o.layers.test(new THREE.Layers())) meshes++; });
      // Body, face and glowing eyes at most (eyelids only show in a blink), plus the living's
      // contact patch. The shadow stand-in is never drawn by the camera.
      expect(meshes).toBeLessThanOrEqual(3);
      expect(f.contact !== null).toBe(!(look as Look).eyes);
      const geos = new Set<THREE.BufferGeometry>();
      // The contact patch's plane is shared by every figure and must outlive this one.
      f.root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry && !m.userData.shared) geos.add(m.geometry); });
      const freed = new Set<THREE.BufferGeometry>();
      for (const g of geos) g.addEventListener('dispose', () => freed.add(g));
      let bones = false;
      const sk = f.body!.skeleton;
      const d = sk.dispose.bind(sk);
      sk.dispose = () => { bones = true; d(); };
      f.dispose();
      expect(freed.size).toBe(geos.size);
      expect(bones).toBe(true);
    }
  });

  it('bends: a raised arm moves its hand, as the separate parts did', () => {
    const f = new Figure(LOOKS.raj, mat);
    const g0 = new GeoBuilder();
    const a = new Figure(LOOKS.tanvi, mat);
    bakeFigure(a, g0, 0, 0, 0);
    const rest = g0.build().getAttribute('position');
    const g1 = new GeoBuilder();
    const b = new Figure(LOOKS.tanvi, mat);
    b.armL.rotation.x = -2.6;
    bakeFigure(b, g1, 0, 0, 0);
    const up = g1.build().getAttribute('position');
    let top0 = -Infinity;
    let top1 = -Infinity;
    for (let i = 0; i < rest.count; i++) top0 = Math.max(top0, rest.getY(i));
    for (let i = 0; i < up.count; i++) top1 = Math.max(top1, up.getY(i));
    // The hand goes up past the top of the head (her bun and pencil reach about 1.84 m).
    expect(top1).toBeGreaterThan(top0 + 0.05);
    f.dispose();
  });

  it('casts its shadow through a cheap stand-in on the same bones, which the camera never draws', () => {
    const f = new Figure(LOOKS.raj, mat, mat);
    const stand = f.shadowStand!;
    expect(stand).toBeTruthy();
    expect(stand.castShadow).toBe(true);
    expect(f.body!.castShadow).toBe(false);
    expect(stand.skeleton).toBe(f.body!.skeleton);
    expect(stand.layers.test(new THREE.Layers())).toBe(false);
    const n = (m: THREE.Mesh): number => (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
    expect(n(stand)).toBeLessThan(n(f.body!) / 6);
    f.dispose();
  });
});
