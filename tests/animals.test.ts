import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { roadCow, sarja } from '../src/render3d/cow';
import { GeoBuilder } from '../src/render3d/geo';
import { Dog } from '../src/render3d/dogRig';

const size = (g: THREE.BufferGeometry): THREE.Box3 => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe('cows', () => {
  it('stand and lie on the road, at the size of a cow, on High and Low', () => {
    for (const low of [false, true]) for (let v = 0; v < 6; v++) {
      const box = size(roadCow(v, low));
      expect(box.min.y).toBeGreaterThan(-0.03);
      expect(box.min.y).toBeLessThan(0.06);
      expect(box.max.y).toBeGreaterThan(v < 3 ? 1.6 : 1);
      expect(box.max.y).toBeLessThan(v < 3 ? 2.1 : 1.5);
      expect(box.max.z - box.min.z).toBeGreaterThan(2.2);
    }
  });

  it('can be put into a story picture with everything else', () => {
    const b = new GeoBuilder();
    b.box(1, 1, 1, 0, 0, 0, '#ffffff');
    b.addBuilt(sarja(false), new THREE.Matrix4());
    expect(b.build().getAttribute('position').count).toBeGreaterThan(3000);
  });
});

describe('dogs', () => {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  /** How far below the nose the chin is. */
  const chin = (d: Dog): number => {
    d.root.updateMatrixWorld(true);
    const at = d.skinIn(d.root).filter((p) => p.z > 0.66);
    return Math.max(...at.map((p) => p.y)) - Math.min(...at.map((p) => p.y));
  };

  it('opens his mouth to bark and to growl', () => {
    const d = new Dog(mat);
    d.act({ time: 1 });
    const shut = chin(d);
    d.act({ time: 1, bark: 0.12 });
    expect(chin(d)).toBeGreaterThan(shut + 0.012);
  });

  it('only Sheru wears a collar', () => {
    const corners = (d: Dog): number => d.skin.geometry.getAttribute('position').count;
    const coat = { coat: '#c89a62', light: '#ecd6ae', saddle: '#a87a48' };
    expect(corners(new Dog(mat, { ...coat, stray: true }))).toBeLessThan(corners(new Dog(mat, coat)));
  });
});
