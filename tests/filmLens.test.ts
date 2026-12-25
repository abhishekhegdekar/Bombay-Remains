import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Cinematic, type CineKind } from '../src/render3d/cinematic';
import { Clutter } from '../src/render3d/clutter';

// The camera of a cut scene may not stand inside a wall, a car or a tree, nor have one right up against it.

vi.mock('../src/render3d/post', async (real) => ({ ...(await real<object>()), present: () => undefined }));
vi.mock('../src/render3d/warm', async (real) => ({ ...(await real<object>()), warmScene: () => undefined }));

/** Signs and screens are painted on a canvas; here nobody looks at them. */
const pen: unknown = new Proxy(() => undefined, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : pen), apply: () => pen, set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen }) });

const gl = { shadowMap: { enabled: false }, toneMappingExposure: 1, capabilities: { getMaxAnisotropy: () => 1, isWebGL2: true }, domElement: { width: 1280, height: 720 }, render: () => undefined } as unknown as THREE.WebGLRenderer;
const KINDS: CineKind[] = ['prologue', 'opening', 'announce', 'escape', 'arrival', 'gates', 'epilogue'];

/** How many of its half seconds are filmed from as low as the things that stand there, at least. */
const LOW: Partial<Record<CineKind, number>> = { opening: 3 };

describe('the camera of the films', () => {
  it.each(KINDS)('%s: never stands in anything', (kind) => {
    const film = new Cinematic(gl);
    film.start(kind, { crew: 3, campName: 'Vengurla', everyone: true });
    const { scene, camera } = film as unknown as { scene: THREE.Scene; camera: THREE.PerspectiveCamera };
    const bad: string[] = [];
    let looked = 0;
    const ahead = new THREE.Vector3();
    for (let t = 0; t < 120 && film.active; t += 0.5) {
      for (let i = 0; i < 5 && film.active; i++) film.draw(0.1);
      if (!film.active) break;
      scene.updateMatrixWorld(true);
      const { x, y, z } = camera.position;
      if (y > 3.4) continue;
      const c = new Clutter(scene, x, z, 0.7);
      looked++;
      ahead.set(0, 0, -0.3).applyQuaternion(camera.quaternion);
      if (c.at(x, y, z) || c.at(x + ahead.x, y + ahead.y, z + ahead.z)) bad.push(film.time.toFixed(1));
    }
    film.dispose();
    expect(looked, 'moments looked at').toBeGreaterThan(LOW[kind] ?? 5);
    expect(bad, 'seconds at which something is in the lens').toEqual([]);
  }, 60_000);
});
