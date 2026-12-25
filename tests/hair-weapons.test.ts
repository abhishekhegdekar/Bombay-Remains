import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HAIR_UV, hairFor, hairGeometry } from '../src/render3d/hair';
import { humanBody } from '../src/render3d/human';
import { Figure } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';
import { weaponModel } from '../src/render3d/weapons';

const plain = (kind: 'man' | 'woman' | 'girl', heavy = 0) => humanBody({ kind, heavy, lean: 0, muscle: 0 });
const boxOf = (g: THREE.BufferGeometry): THREE.Box3 => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);

describe('real hair', () => {
  it('sits on the head of every body it is worn by', () => {
    for (const [kind, style] of [['man', 'side'], ['man', 'curly'], ['woman', 'bun'], ['girl', 'ponytail']] as const) {
      const hb = plain(kind);
      const g = hairGeometry(style, hb, hb, '#1a1210', false)!;
      const box = boxOf(g);
      // It covers the crown and stays over the head, not off to a side.
      expect(box.max.y).toBeGreaterThan(1.76);
      expect(box.max.y).toBeLessThan(1.9);
      expect(Math.abs(box.max.x + box.min.x)).toBeLessThan(0.05);
      expect(g.getAttribute('uv').getX(0)).toBeGreaterThan(HAIR_UV - 0.01);
      g.dispose();
    }
  });

  it('widens with a heavier head and is lighter on Low', () => {
    const a = hairGeometry('short', plain('man'), plain('man'), '#111111', false)!;
    const b = hairGeometry('short', plain('man', 1), plain('man'), '#111111', false)!;
    const low = hairGeometry('short', plain('man'), plain('man'), '#111111', true)!;
    expect(boxOf(b).max.x).toBeGreaterThanOrEqual(boxOf(a).max.x);
    expect(low.getAttribute('position').count).toBeLessThan(a.getAttribute('position').count * 0.6);
  });

  it('leaves a bare head bare, and puts cropped hair under a hat', () => {
    expect(hairFor({ ...LOOKS.raj, hairStyle: 'bald' }, 'man')).toBeNull();
    expect(hairFor({ ...LOOKS.raj, hairStyle: 'police' }, 'man')).toBe('short');
    expect(hairFor({ ...LOOKS.raj, hairStyle: 'beret' }, 'woman')).toBe('bun');
    expect(hairFor({ ...LOOKS.raj, hairStyle: 'veil' }, 'woman')).toBeNull();
    expect(hairFor(LOOKS.raj, 'man')).not.toBeNull();
  });
});

describe('weapons in the hand', () => {
  it('are held at the origin and point forward', () => {
    for (const id of ['bat', 'machete', 'axe', 'pistol'] as const) {
      const g = weaponModel(id);
      const box = boxOf(g);
      expect(box.min.z).toBeLessThan(0);
      expect(box.max.z).toBeGreaterThan(id === 'pistol' ? 0.15 : 0.6);
      expect(g.getAttribute('uv')).toBeTruthy();
      const tris = (g.index?.count ?? g.getAttribute('position').count) / 3;
      expect(tris).toBeLessThan(2500);
      g.dispose();
    }
  });

  it('go through a hand that closes finger by finger, on a real wrist', () => {
    const f = new Figure({ ...LOOKS.raj, rightArm: true }, new THREE.MeshLambertMaterial({ vertexColors: true }));
    // The handle runs through the hand, below the wrist and in front of the palm.
    expect(f.holdR.y).toBeLessThan(-0.05);
    expect(f.holdR.y).toBeGreaterThan(-0.15);
    expect(f.handR.parent).toBe(f.foreR);
    f.setFingers('R', 0.7, 0.35, 0.95);
    for (let i = 0; i < 90; i++) f.pose({ phase: 0, stride: 0, time: i / 30 });
    const curl = Array.from(f.curl);
    expect(curl.some((c) => Math.abs(c - 0.35) < 0.1)).toBe(true);
    expect(curl.some((c) => Math.abs(c - 0.95) < 0.1)).toBe(true);
    f.dispose();
  });
});
