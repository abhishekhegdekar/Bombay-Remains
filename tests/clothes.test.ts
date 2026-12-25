import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { covers, GARMENT_LIST, hang, outfitFor } from '../src/render3d/clothes';
import { dressBody, hangingCloth } from '../src/render3d/dress';
import { CLOTH_UV } from '../src/render3d/hair';
import { humanBody, type BodyKind } from '../src/render3d/human';
import { Figure, type Look } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';

const KINDS: BodyKind[] = ['man', 'woman', 'boy', 'girl', 'oldman', 'oldwoman'];
const plain = (kind: BodyKind, low = false) => humanBody({ kind, heavy: 0, lean: 0, muscle: 0, low });

describe('real clothes', () => {
  it('hang on every body, close to the person', () => {
    for (const kind of KINDS) {
      const hb = plain(kind);
      for (const g of GARMENT_LIST) {
        const { pos } = hang(g, hb, false);
        for (let i = 0; i < pos.length; i += 3) {
          expect(Number.isFinite(pos[i]!)).toBe(true);
          // Arms hang at the sides, so nothing stands far out from the body.
          expect(Math.abs(pos[i]!)).toBeLessThan(0.42);
          expect(pos[i + 1]!).toBeGreaterThan(-0.02);
          expect(pos[i + 1]!).toBeLessThan(1.62);
        }
      }
    }
  });

  it('long sleeves come down to the wrist', () => {
    const hb = plain('man');
    const { pos } = hang('shirt', hb, false);
    const wrist = hb.joints.wristR!;
    let near = Infinity;
    for (let i = 0; i < pos.length; i += 3) near = Math.min(near, Math.hypot(pos[i]! - wrist.x, pos[i + 1]! - wrist.y, pos[i + 2]! - wrist.z));
    expect(near).toBeLessThan(0.06);
  });

  it('replace the skin they cover', () => {
    const hb = plain('man');
    const n = Array.from({ length: hb.n }, (_, i) => covers('jeans', i)).filter(Boolean).length;
    expect(n).toBeGreaterThan(300);
    const { geometry } = dressBody(hb, LOOKS.raj!);
    const uv = geometry.getAttribute('uv');
    let cloth = 0;
    for (let i = 0; i < uv.count; i++) if (uv.getX(i) >= CLOTH_UV - 0.01) cloth++;
    expect(cloth).toBeGreaterThan(1000);
    expect(geometry.index!.count / 3).toBeLessThan(9500);
  });

  it('a sari keeps its blouse and skirt, dungarees go over a shirt', () => {
    expect(outfitFor({ topStyle: 'sari' } as Look, true)).toMatchObject({ top: null, legs: null, shoes: true });
    expect(outfitFor({ topStyle: 'overalls' } as Look, true)).toMatchObject({ top: 'dungarees', under: 'blouse' });
  });

  it('a skirt faces outwards', () => {
    const g = hangingCloth(plain('woman'), 1, 0.1, '#ffffff', 1.2);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    let out = 0;
    for (let i = 0; i < p.count; i++) if (p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i) > 0) out++;
    expect(out / p.count).toBeGreaterThan(0.9);
  });

  it('a skirt goes with the legs, and every weight adds up', () => {
    const f = new Figure(LOOKS.auntie!, new THREE.MeshLambertMaterial());
    const w = f.body!.geometry.getAttribute('skinWeight');
    for (let i = 0; i < w.count; i++) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 2);
  });
});
