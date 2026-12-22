import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HAIR_UV, hairFor, hairGeometry } from '../src/render3d/hair';
import { HUMAN_BONES, humanBody } from '../src/render3d/human';
import { Figure, LOOKS } from '../src/render3d/rig';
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

  it('leaves hats and bare heads to the drawn styles', () => {
    expect(hairFor({ ...LOOKS.raj, hairStyle: 'bald' }, 'man')).toBeNull();
    expect(hairFor({ ...LOOKS.raj, hairStyle: 'police' }, 'man')).toBeNull();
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

  it('go through a fist built closed round them', () => {
    const open = humanBody({ kind: 'man', heavy: 0, lean: 0, muscle: 0 });
    const shut = humanBody({ kind: 'man', heavy: 0, lean: 0, muscle: 0, fist: 'R' });
    // The fingertips come up towards the palm; the left hand stays as it was.
    let lowOpen = Infinity;
    let lowShut = Infinity;
    for (let i = 0; i < open.n; i++) {
      const x = open.pos[i * 3]!;
      if (x < 0) expect(shut.pos[i * 3 + 1]).toBe(open.pos[i * 3 + 1]);
      if (open.bone[i] !== HUMAN_BONES.indexOf('fingersR')) continue;
      lowOpen = Math.min(lowOpen, open.pos[i * 3 + 1]!);
      lowShut = Math.min(lowShut, shut.pos[i * 3 + 1]!);
    }
    expect(lowShut).toBeGreaterThan(lowOpen + 0.03);
    const f = new Figure({ ...LOOKS.raj, rightArm: true, fist: 'R' }, new THREE.MeshLambertMaterial({ vertexColors: true }));
    expect(f.holdR.y).toBeLessThan(-0.25);
    f.dispose();
  });
});
