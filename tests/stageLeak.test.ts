import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { StoryStage } from '../src/render3d/stage';

describe('story sets', () => {
  it('free the old lights (and their shadow maps) when the next set is built', () => {
    const fakeGl = { shadowMap: { enabled: true } } as unknown as THREE.WebGLRenderer;
    const stage = new StoryStage(fakeGl);
    stage.build('road', 'day', { dog: false, survivor: 'Anwar', crew: 0 });
    const lights: THREE.Light[] = [];
    stage.scene.traverse((o) => (o as THREE.Light).isLight && lights.push(o as THREE.Light));
    expect(lights.length).toBeGreaterThan(0);
    const freed = new Set<THREE.Light>();
    for (const l of lights) {
      const d = l.dispose.bind(l);
      l.dispose = () => {
        freed.add(l);
        d();
      };
    }
    stage.build('radio', 'night', { dog: true, survivor: null, crew: 1 });
    for (const l of lights) expect(freed.has(l), l.type).toBe(true);
    stage.dispose();
    // Two whole sets are built for this: slow on a busy machine.
  }, 30_000);
});
