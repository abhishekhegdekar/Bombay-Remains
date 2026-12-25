import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GeoBuilder } from '../src/render3d/geo';
import { bakeFigure, frozenFace } from '../src/render3d/posedBody';
import { blinking, EXPRESSIONS, Figure, sexOf, type Expression, type Look } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';
import { zombieLook } from '../src/render3d/zombieRig';
import { bodySpecFor } from '../src/render3d/dress';
import { NAMED } from '../src/render3d/namedLooks';
import { faceFor, stanceFor } from '../src/render3d/stage';
import { portrait } from '../src/ui/portraits';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

describe('one kind of people', () => {
  it('everyone in the game is a real human body: no other builder, and none made by hand out of balls and boxes', () => {
    const src = Object.entries(import.meta.glob('../src/render3d/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>);
    expect(src.length).toBeGreaterThan(100);
    const skins = /(ellipsoid|limb|box|tube|blob)\([^;\n]*'#(8a5a3c|a06a48|6f4630|b07a54|9fae94)'/;
    for (const [file, text] of src) {
      // (Rust is the one brown the task props share with skin.)
      expect(text.split('\n').filter((l) => skins.test(l) && !/RUST/.test(l)), file).toEqual([]);
    }
    const f = new Figure(LOOKS.guard as Look, new THREE.MeshLambertMaterial({ vertexColors: true }));
    expect(f.body).toBeTruthy();
    f.dispose();
  });
});

describe('named people', () => {
  it('Pujari Kulkarni is an old man in a priest\'s clothes, not a woman in a dupatta', () => {
    const look = NAMED['Pujari Kulkarni']!;
    expect(sexOf(look)).toBe('m');
    expect(bodySpecFor(look, sexOf(look)).kind).toBe('oldman');
    expect(look.extras).toEqual(expect.arrayContaining(['dhoti', 'uparna', 'tilak', 'whiskers']));
    // Nothing a priest wears makes a woman of whoever wears it.
    expect(sexOf({ ...look, sex: undefined })).toBe('m');
  });

  it('gives everyone the body their name says', () => {
    const women = ['Major Kavita', 'Dr Meera', 'Dr Farah', 'Sunita', 'Sister Agnes', 'Aaji', 'Asmita', 'Shalini', 'Nalini Miss',
      'Desai aunty', 'Sana', 'Priya', 'Meenu', 'Tara', 'Their mother', 'Latha', 'Rekha', 'Sonali', 'Kashibai', 'Patil kaki', 'Dona Philomena'];
    const wrong = Object.entries(NAMED).filter(([name, look]) => sexOf(look) !== (women.includes(name) ? 'f' : 'm')).map(([name]) => name);
    expect(wrong).toEqual([]);
  });

  it('a white-haired man has a white beard', () => {
    const look = NAMED['Keeper D’Souza']!;
    expect(bodySpecFor(look, sexOf(look)).kind).toBe('oldman');
  });
});

describe('Main characters', () => {
  it('gives full-detail people a moving face with six shapes, and none to crowds or the infected', () => {
    const raj = new Figure(LOOKS.raj, mat);
    const face = raj.face ?? raj.morphFace;
    expect(face).not.toBeNull();
    expect(face!.morphTargetInfluences).toHaveLength(6);
    if (raj.morphFace) {
      // Real bodies read their face shapes from one texture per body type, not a morph texture each.
      expect(face!.geometry.morphAttributes.position).toBeUndefined();
      expect(face!.geometry.getAttribute('aFaceI')).toBeDefined();
      const tanvi = new Figure(LOOKS.tanvi, mat);
      expect((tanvi.morphFace!.material as THREE.Material).userData.face.uFaceTex.value).toBe((new Figure(LOOKS.meera, mat).morphFace!.material as THREE.Material).userData.face.uFaceTex.value);
      // An open mouth moves the chin down when the face is baked.
      const still = frozenFace(face!);
      face!.morphTargetInfluences![4] = 1;
      const open = frozenFace(face!);
      const p0 = still.getAttribute('position');
      const p1 = open.getAttribute('position');
      let moved = 0;
      for (let i = 0; i < p0.count; i++) moved = Math.max(moved, p0.getY(i) - p1.getY(i));
      expect(moved).toBeGreaterThan(0.005);
      expect(open.getAttribute('aFaceI')).toBeUndefined();
      expect(face!.geometry.userData.face).toBeDefined();
    } else expect(face!.geometry.morphAttributes.position).toHaveLength(6);
    expect(new Figure(zombieLook('walker', 1), mat, mat).face).toBeNull();
  });

  it('eases into an expression and moves the mouth while talking', () => {
    const f = new Figure(LOOKS.tanvi, mat);
    f.setExpression('sad');
    for (let i = 0; i < 60; i++) f.pose({ phase: 0, stride: 0, time: i / 60 });
    const inf = (f.face ?? f.morphFace)!.morphTargetInfluences!;
    expect(inf[0]).toBeCloseTo(EXPRESSIONS.sad[0], 2);
    expect(inf[3]).toBeCloseTo(EXPRESSIONS.sad[3], 2);
    f.talk = 0.7;
    f.pose({ phase: 0, stride: 0, time: 2 });
    expect(inf[4]).toBeGreaterThan(0.3);
    f.setExpression('warm', true);
    expect(inf[2]).toBe(EXPRESSIONS.warm[2]);
    expect(f.expression).toBe('warm');
  });

  it('keeps every expression within the shape range', () => {
    for (const [name, w] of Object.entries(EXPRESSIONS) as Array<[Expression, readonly number[]]>) {
      expect(w, name).toHaveLength(5);
      for (const v of w) expect(v >= 0 && v <= 1, name).toBe(true);
    }
  });

  it('bakes a statue with its face frozen, not a morphing mesh', () => {
    const f = new Figure(LOOKS.lara, mat);
    f.setExpression('afraid', true);
    const g = frozenFace((f.face ?? f.morphFace)!);
    expect(Object.keys(g.morphAttributes)).toHaveLength(0);
    const b = new GeoBuilder();
    bakeFigure(new Figure(LOOKS.meera, mat), b, 0, 0, 0);
    expect(b.build().getAttribute('position').count).toBeGreaterThan(0);
  });

  it('dresses Kavita and Meera in their signature details, and keeps the triangle budget', () => {
    const tris = (f: Figure): number => {
      let n = 0;
      f.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.layers.test(new THREE.Layers())) n += (o as THREE.Mesh).geometry.getAttribute('position').count / 3; });
      return n;
    };
    expect(LOOKS.kavita.hairStyle).toBe('beret');
    expect(LOOKS.meera.extras).toEqual(expect.arrayContaining(['labcoat', 'stethoscope']));
    for (const look of [LOOKS.raj, LOOKS.tanvi, LOOKS.lara, LOOKS.kavita, LOOKS.meera]) {
      const f = new Figure({ ...look, rightArm: true }, mat);
      expect(tris(f)).toBeLessThan(16000);
    }
  });

  it('gives Low quality a coarser real body with the same face shapes', () => {
    const count = (f: Figure): number => {
      let n = 0;
      f.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && o.layers.test(new THREE.Layers())) n += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3; });
      return n;
    };
    const fine = new Figure(LOOKS.raj, mat);
    if (!fine.morphFace) return;
    GeoBuilder.leafFine = false;
    try {
      const low = new Figure(LOOKS.raj, mat);
      expect(count(low)).toBeLessThan(count(fine) * 0.7);
      expect(count(low)).toBeLessThan(7000);
      expect(low.morphFace).not.toBeNull();
    } finally {
      GeoBuilder.leafFine = true;
    }
  });

  it('picks faces for a line by mood, with Lara frightened when it is tense', () => {
    expect(faceFor('lara', 'raj', 'tense')).toBe('afraid');
    expect(faceFor('raj', 'raj', 'tense')).toBe('tense');
    expect(faceFor('tanvi', 'raj', 'warm')).toBe('warm');
    expect(faceFor('crew', 'raj', 'sad')).toBe('neutral');
    expect(faceFor('raj', 'tanvi', 'calm')).toBe('neutral');
  });

  it('lets the words colour the speaker\'s face, and only the speaker\'s', () => {
    expect(faceFor('raj', 'raj', 'tense', 'Get back in the car!')).toBe('angry');
    expect(faceFor('lara', 'lara', 'tense', 'Papa, run!')).toBe('afraid');
    expect(faceFor('tanvi', 'tanvi', 'calm', 'Where did the others go?')).toBe('curious');
    expect(faceFor('raj', 'raj', 'calm', 'Thank you for the water.')).toBe('warm');
    expect(faceFor('raj', 'raj', 'calm', 'We lost him at the bridge.')).toBe('sad');
    expect(faceFor('tanvi', 'raj', 'calm', 'Where did the others go?')).toBe('neutral');
  });

  it('keeps listeners ready when it is tense and children only clasp their hands or hold a strap', () => {
    for (let r = 0; r < 1; r += 0.05) {
      expect(['none', 'strap', 'hip', 'belt']).toContain(stanceFor('tense', r, false, true));
      expect(['none', 'clasp', 'strap']).toContain(stanceFor('calm', r, true, false));
      expect(stanceFor('warm', r, false, false)).not.toBe('hips');
    }
  });

  it('gives a talk at least five ways to stand, and seldom arms hanging', () => {
    const ways = Array.from({ length: 100 }, (_, i) => stanceFor('calm', i / 100, false, i % 2 === 0));
    expect(new Set(ways).size).toBeGreaterThanOrEqual(5);
    expect(ways.filter((w) => w === 'none').length).toBeLessThan(15);
  });

  it('blinks at no fixed beat, a few times every ten seconds', () => {
    let closes = 0;
    let was = false;
    const gaps: number[] = [];
    let last = 0;
    for (let t = 0; t < 60; t += 0.01) {
      const b = blinking(t);
      if (b && !was) {
        closes++;
        gaps.push(t - last);
        last = t;
      }
      was = b;
    }
    expect(closes).toBeGreaterThan(14);
    expect(closes).toBeLessThan(30);
    expect(Math.max(...gaps.slice(1)) - Math.min(...gaps.slice(1))).toBeGreaterThan(1);
  });

  it('shows the family, Sheru and Kavita as they stand in the scenes, by the same picture on the radio or in person', () => {
    for (const who of ['raj', 'tanvi', 'lara', 'sheru', 'kavita'] as const) expect(portrait(who)).toContain(`/${who}.webp`);
    expect(portrait('survivor', 'Major Kavita')).toBe(portrait('kavita'));
  });
});
