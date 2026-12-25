import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GeoBuilder } from '../src/render3d/geo';
import { hairGeometry, skull } from '../src/render3d/hair';
import { drawHat } from '../src/render3d/hats';
import { humanBody } from '../src/render3d/human';
import { Dog } from '../src/render3d/dogRig';
import { Figure } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';
import { zombieLook } from '../src/render3d/zombieRig';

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
      f.dispose();
    }
    expect(tris(new Dog(mat).root)).toBeLessThan(6500);
  });

  it('builds the head and limbs from smooth shapes, not boxes', () => {
    const f = new Figure(LOOKS.tanvi, mat, mat);
    // A box has 24 vertices; a smooth person is made of far more than boxes would give.
    const body = f.body!;
    expect(body).toBeTruthy();
    expect(body.geometry.getAttribute('position').count).toBeGreaterThan(8000);
    f.dispose();
  });

  it('gives every hairstyle and hat a shape of its own, on this skull', () => {
    const body = humanBody({ kind: 'woman', heavy: 0, lean: 0, muscle: 0, low: false });
    const s = skull(body);
    const seen = new Set<number>();
    for (const style of ['bun', 'ponytail', 'braid', 'braids', 'french', 'long', 'bangs'] as const) {
      const g = hairGeometry(style, body, body, '#1a1210', false)!;
      const p = g.getAttribute('position');
      seen.add(p.count);
      g.computeBoundingBox();
      // On the head, not over it, and nothing of it in front of the nose.
      expect(g.boundingBox!.max.y).toBeLessThan(s.crown + 0.04);
      expect(g.boundingBox!.max.z).toBeLessThan(s.z1 + 0.05);
      for (let i = 0; i < p.array.length; i++) expect(Number.isFinite(p.array[i]!)).toBe(true);
    }
    expect(seen.size).toBe(7);
    for (const hairStyle of ['cap', 'police', 'topi', 'gandhi', 'beret', 'headcloth', 'turban', 'veil', 'helmet'] as const) {
      const b = new GeoBuilder();
      drawHat(b, { ...LOOKS.raj, hairStyle }, s, body.joints.neck!, false);
      const g = b.build();
      g.computeBoundingBox();
      expect(g.boundingBox!.max.y, hairStyle).toBeGreaterThan(s.crown);
      expect(g.boundingBox!.max.y, hairStyle).toBeLessThan(s.crown + 0.08);
    }
  });
});
