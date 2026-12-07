import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GeoBuilder } from '../src/render3d/geo';
import { bakeFigure, EXPRESSIONS, Figure, frozenFace, LOOKS, zombieLook, type Expression } from '../src/render3d/rig';
import { faceFor } from '../src/render3d/stage';
import { portrait } from '../src/ui/portraits';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

describe('Main characters', () => {
  it('gives full-detail people a moving face with six shapes, and none to crowds or the infected', () => {
    const raj = new Figure(LOOKS.raj, mat);
    expect(raj.face).not.toBeNull();
    expect(raj.face!.geometry.morphAttributes.position).toHaveLength(6);
    expect(raj.face!.morphTargetInfluences).toHaveLength(6);
    expect(new Figure(LOOKS.raj, mat, undefined, true).face).toBeNull();
    expect(new Figure(zombieLook('walker', 1), mat, mat).face).toBeNull();
  });

  it('eases into an expression and moves the mouth while talking', () => {
    const f = new Figure(LOOKS.tanvi, mat);
    f.setExpression('sad');
    for (let i = 0; i < 60; i++) f.pose({ phase: 0, stride: 0, time: i / 60 });
    const inf = f.face!.morphTargetInfluences!;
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
    const g = frozenFace(f.face!);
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

  it('picks faces for a line by mood, with Lara frightened when it is tense', () => {
    expect(faceFor('lara', 'raj', 'tense')).toBe('afraid');
    expect(faceFor('raj', 'raj', 'tense')).toBe('tense');
    expect(faceFor('tanvi', 'raj', 'warm')).toBe('warm');
    expect(faceFor('crew', 'raj', 'sad')).toBe('neutral');
    expect(faceFor('raj', 'tanvi', 'calm')).toBe('neutral');
  });

  it('draws Kavita in her beret whether she is on the radio or in person', () => {
    expect(portrait('kavita')).toContain('#7a1f2b');
    expect(portrait('survivor', 'Major Kavita')).toContain('#7a1f2b');
    expect(portrait('survivor', 'Dr Meera')).toContain('#4f86a6');
  });
});
