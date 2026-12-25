import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bodiesKept, finishedBody, keepBodies } from '../src/render3d/bodyCache';
import { Figure, type Look } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';
import { zombieLook } from '../src/render3d/zombieRig';
import { warmScene } from '../src/render3d/warm';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

describe('places that open quickly', () => {
  it('gives the second person of a look the first one’s finished body', () => {
    keepBodies(0);
    keepBodies(40);
    const look = LOOKS.tanvi as Look;
    const a = new Figure(look, mat, mat);
    expect(bodiesKept()).toBe(1);
    const b = new Figure(look, mat, mat);
    expect(bodiesKept()).toBe(1);
    const [ga, gb] = [a.body!.geometry, b.body!.geometry];
    expect(gb).not.toBe(ga);
    // The same arrays, but buffers of their own, so freeing one leaves the other whole.
    for (const name of Object.keys(ga.attributes)) {
      expect(gb.getAttribute(name), name).not.toBe(ga.getAttribute(name));
      expect((gb.getAttribute(name) as THREE.BufferAttribute).array, name).toBe((ga.getAttribute(name) as THREE.BufferAttribute).array);
    }
    expect(gb.boundingSphere!.radius).toBeCloseTo(ga.boundingSphere!.radius);
    // The same joints in the same order, each figure's own.
    const names = (f: Figure): string[] => (f.body!.skeleton.bones as THREE.Object3D[]).map((o) => Object.entries(f).find(([, v]) => v === o)?.[0] ?? '?');
    expect(names(b)).toEqual(names(a));
    expect(b.body!.skeleton.bones[0]).not.toBe(a.body!.skeleton.bones[0]);
    b.pose({ phase: 1, stride: 1, time: 2 });
    expect(b.shadowStand).not.toBeNull();
    expect(b.face ?? b.morphFace).not.toBeNull();
  });

  it('keeps the eyes of the infected lit on a reused body', () => {
    const glow = new THREE.MeshBasicMaterial();
    const lit = (f: Figure): number => {
      let n = 0;
      f.root.traverse((o) => (n += (o as THREE.Mesh).material === glow ? 1 : 0));
      return n;
    };
    const a = new Figure(zombieLook('walker', 3), mat, glow);
    const b = new Figure(zombieLook('walker', 3 + 16), mat, glow);
    expect(lit(a)).toBeGreaterThan(0);
    expect(lit(b)).toBe(lit(a));
    // Not the same person without the glow.
    const c = new Figure(zombieLook('walker', 3), mat);
    expect(lit(c)).toBe(0);
  });

  it('drops the oldest bodies past its limit', () => {
    keepBodies(2);
    for (let i = 0; i < 4; i++) new Figure(zombieLook('runner', i), mat);
    expect(bodiesKept()).toBe(2);
    expect(finishedBody('nobody')).toBeUndefined();
    keepBodies(40);
  });

  it('warms shaders for the lamps that are lit, and puts everything back as it was', () => {
    const scene = new THREE.Scene();
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(), mat);
    hidden.visible = false;
    const room = new THREE.Group();
    room.visible = false;
    const lamp = new THREE.PointLight();
    room.add(lamp);
    const sun = new THREE.DirectionalLight();
    scene.add(hidden, room, sun);
    let seen = { mesh: false, lamps: 0 };
    const gl = {
      info: { programs: [] },
      compile: () => {
        seen = { mesh: hidden.visible, lamps: 0 };
        scene.traverseVisible((o) => (seen.lamps += (o as THREE.Light).isLight ? 1 : 0));
      },
    } as unknown as THREE.WebGLRenderer;
    warmScene(gl, scene, new THREE.PerspectiveCamera());
    expect(seen).toEqual({ mesh: true, lamps: 1 });
    expect([hidden.visible, room.visible, lamp.visible, sun.visible]).toEqual([false, false, true, true]);
  });
});
