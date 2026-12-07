import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Dog, Figure, LOOKS, faceZ, headShape, zombieLook } from '../src/render3d/rig';

const tris = (o: THREE.Object3D): number => {
  let n = 0;
  o.traverse((x) => {
    const g = (x as THREE.Mesh).geometry;
    // Shadow stand-ins are drawn only into shadow maps.
    if (g && x.layers.test(new THREE.Layers())) n += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  });
  return n;
};

describe('softer people', () => {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

  it('keeps every person within a phone-friendly triangle budget', () => {
    // Full-detail people (hands with fingers, locks of hair, a modelled face) stay under 16k
    // triangles; the infected, who come in crowds, under 11k.
    for (const look of [LOOKS.raj, LOOKS.tanvi, LOOKS.lara, zombieLook('walker', 3), zombieLook('brute', 1)]) {
      const f = new Figure(look, mat, mat);
      expect(tris(f.root)).toBeLessThan((look as { eyes?: string }).eyes ? 11000 : 16000);
      expect(tris(new Figure(look, mat, mat, true).root)).toBeLessThan(1500);
      f.dispose();
    }
    expect(tris(new Dog(mat).root)).toBeLessThan(6000);
  });

  it('builds the head and limbs from smooth shapes, not boxes', () => {
    const f = new Figure(LOOKS.tanvi, mat, mat);
    // A box has 24 vertices; a smooth person is made of far more than boxes would give.
    const body = f.body!;
    expect(body).toBeTruthy();
    expect(body.geometry.getAttribute('position').count).toBeGreaterThan(8000);
    f.dispose();
  });

  it('puts the face on the curve of the head', () => {
    const H = headShape(LOOKS.raj);
    const centre = faceZ(H, 0, 0.2);
    // The face is furthest forward in the middle and curves back towards the ears and the chin.
    expect(centre).toBeGreaterThan(0.13);
    expect(faceZ(H, 0.06, 0.2)).toBeLessThan(centre);
    expect(faceZ(H, 0, 0.04)).toBeLessThan(faceZ(H, 0, 0.1));
    expect(faceZ(H, 0.5, 0.2)).toBe(0);
    // A woman's jaw narrows more than a man's.
    expect(headShape(LOOKS.tanvi).taper).toBeGreaterThan(H.taper);
  });
});
