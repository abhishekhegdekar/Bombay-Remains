import { describe, expect, it } from 'vitest';
import { CAMPS, campaignNodes, type CampId } from '../src/data/campaign';
import { questsFor } from '../src/data/quests';
import { ROAD_EVENTS } from '../src/systems/roadTrip';
import { namedLook, VOICES } from '../src/render3d/stage';
import { portraitKey } from '../src/ui/portraitKey';
import { portrait } from '../src/ui/portraits';
import * as THREE from 'three';
import { Figure, sexOf } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';

/** Every name a survivor line is spoken under, anywhere in the story. */
function speakers(): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (o.who === 'survivor' && typeof o.name === 'string') out.add(o.name);
      Object.values(o).forEach(walk);
    }
  };
  for (const camp of Object.keys(CAMPS) as CampId[]) {
    walk(campaignNodes(camp));
    walk(questsFor(CAMPS[camp].name));
  }
  walk(ROAD_EVENTS);
  return out;
}

describe('named people', () => {
  const names = [...speakers()];

  it('finds the people met on the road and in the camps', () => {
    for (const n of ['Sister Agnes', 'Anwar', 'Mr Pinto', 'Sergeant Bhosale', 'Ganpat the fisherman', 'Dr Meera', 'Havaldar More']) expect(names).toContain(n);
  });

  it('every one of them has their own 3D look', () => {
    // Camp names sign some radio lines; a camp is not a person on the set.
    const people = names.filter((n) => !VOICES.has(n) && !/^(Camp|Naval Camp) /.test(n));
    for (const n of people) expect(namedLook(n), n).not.toBeNull();
  });

  it('every one of them has their own portrait, and no two share one', () => {
    const people = names.filter((n) => !/^(Camp|Naval Camp) /.test(n));
    const keys = new Map<string, string>();
    for (const n of people) {
      const k = portraitKey(n);
      expect(k, n).not.toBe('stranger');
      const other = keys.get(k);
      if (other) expect(other, `${n} and ${other} share a portrait`).toBe(n);
      keys.set(k, n);
      // A picture of the 3D person; only the radio is a drawing. Made by tools/bake-faces.mjs.
      expect(portrait('survivor', n), n).toContain(k === 'radio' ? '<svg' : `/${k}.webp`);
    }
  });

  it('dresses men and women differently: no two named people share an outfit', () => {
    const people = names.filter((n) => !VOICES.has(n) && namedLook(n));
    const sig = new Map<string, string>();
    for (const n of people) {
      const l = namedLook(n)!;
      const s = `${l.hairStyle}|${l.topStyle}|${l.top}`;
      expect(sig.get(s), `${n} dressed like ${sig.get(s)}`).toBeUndefined();
      sig.set(s, n);
    }
  });
});

describe('men and women', () => {
  const F = ['Sister Agnes', 'Sunita', 'Dr Farah', 'Dr Meera', 'Major Kavita'];
  const M = ['Anwar', 'Mr Pinto', 'Sergeant Bhosale', 'Ganpat the fisherman', 'Sewadar ji', 'The father', 'Havaldar More', 'Naik Pawar', 'Bhau', 'Joseph'];
  it('every named person has the right body shape', () => {
    for (const n of F) expect(sexOf(namedLook(n)!), n).toBe('f');
    for (const n of M) expect(sexOf(namedLook(n)!), n).toBe('m');
    expect(sexOf(LOOKS.tanvi)).toBe('f');
    expect(sexOf(LOOKS.raj)).toBe('m');
  });

  it('a woman is built narrower at the shoulders than a man in the same clothes', () => {
    const mat = new THREE.MeshLambertMaterial();
    const width = (sex: 'f' | 'm'): number => {
      const f = new Figure({ ...LOOKS.student, sex, rightArm: true }, mat);
      f.root.updateMatrixWorld(true);
      return Math.abs(f.armR.getWorldPosition(new THREE.Vector3()).x - f.armL.getWorldPosition(new THREE.Vector3()).x);
    };
    expect(width('f')).toBeLessThan(width('m') * 0.92);
  });
});
