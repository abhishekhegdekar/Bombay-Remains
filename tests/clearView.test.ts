import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { dropCells, inCells } from '../src/render3d/cells';
import { Clutter } from '../src/render3d/clutter';
import { tiersOf } from '../src/render3d/farShape';
import { addPassing, passing } from '../src/render3d/seeThrough';
import { soundsLast } from '../tools/one-file';

// What keeps the picture clear and light: things that fade as the camera passes them, the finder of a
// clear spot for a film, levels cut into squares, and the order the one-file download arrives in.

const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material = new THREE.MeshLambertMaterial()): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};

describe('a spot that is really clear', () => {
  const root = new THREE.Group();
  root.add(box(0, -0.05, 0, 20, 0.1, 20), box(2, 1, 0, 0.4, 2, 3), box(-2, 1, 0, 0.4, 2, 3, new THREE.MeshLambertMaterial({ transparent: true })));
  const hidden = box(0, 1, 2, 3, 2, 0.4);
  hidden.visible = false;
  root.add(hidden);
  const c = new Clutter(root, 0, 0, 8);
  it('sees a wall in the way, and not glass, the floor or what is hidden', () => {
    const eye = new THREE.Vector3(0, 1.2, 0);
    expect(c.sees(eye, new THREE.Vector3(4, 1.2, 0))).toBeLessThan(0.6);
    expect(c.sees(eye, new THREE.Vector3(-4, 1.2, 0))).toBe(1);
    expect(c.sees(eye, new THREE.Vector3(0, 1.2, 4))).toBe(1);
  });
  it('knows where somebody can stand', () => {
    expect(c.stands(2, 0.5, 0.4, 1.8)).toBe(true);
    expect(c.stands(0, 0, 0.8, 1.8)).toBe(false);
  });
});

describe('a bus the camera goes past', () => {
  it('fades by the place of the lens, in any material that asks for it', () => {
    const mat = new THREE.MeshLambertMaterial();
    const key = mat.customProgramCacheKey();
    addPassing(mat);
    expect(mat.customProgramCacheKey()).not.toBe(key);
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    expect(Object.values(shader.uniforms)).toContain(passing);
    expect(shader.fragmentShader).toContain('discard');
  });
});

describe('a level cut into squares', () => {
  const pos: number[] = [];
  for (let i = 0; i < 6000; i++) {
    const [x, z] = [(i * 7.31) % 60, (i * 3.77) % 40];
    pos.push(x, 0, z, x + 0.2, 0, z, x, 0.3, z);
  }
  const geo = (): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  };
  it('loses nothing, and keeps every square small', () => {
    const g = inCells(geo(), new THREE.MeshLambertMaterial(), 20);
    expect(g.children.length).toBeGreaterThan(4);
    let n = 0;
    for (const m of g.children as THREE.Mesh[]) {
      n += m.geometry.getAttribute('position').count;
      expect(m.geometry.boundingSphere!.radius).toBeLessThan(24);
    }
    expect(n).toBe(pos.length / 3);
    dropCells(g);
    expect(g.children.length).toBe(0);
  });
  it('keeps the fine, the casting and the rough parts apart in every square', () => {
    const src = geo();
    // fine 0..6000, the rest to 9000, casting to 15000, rough copies to 18000
    src.userData.tiers = { near: [0, 15000], far: [6000, 18000], cast: [9000, 18000] };
    const sum = [0, 0, 0];
    for (const m of inCells(src, new THREE.MeshLambertMaterial(), 20).children as THREE.Mesh[]) {
      const t = tiersOf(m.geometry)!;
      expect(t.far[1]).toBe(m.geometry.getAttribute('position').count);
      expect(t.near[0]).toBe(0);
      [t.near, t.far, t.cast].forEach(([a, b], i) => (sum[i]! += b - a));
    }
    expect(sum).toEqual([15000, 12000, 9000]);
  });
});

describe('the one-file download', () => {
  it('sends styles, page and game first, the menu music next and the rest of the sounds last', async () => {
    const p = soundsLast();
    const load = p.load as (this: unknown, id: string) => Promise<string | null>;
    const fs = { readFile: async () => new Uint8Array([1, 2, 3]) };
    for (const f of ['bed/camp.mp3', 'music/zeta.m4a', 'sfx/click.mp3', 'music/motions.m4a']) await load.call({ fs }, `/x/src/assets/audio/${f}?url`);
    expect(await load.call({ fs }, '/x/src/main.ts')).toBeNull();
    const page = { type: 'asset', source: '<html><head><style>a</style><script type="module" crossorigin>game()</script></head><body><p>page</p></body></html>' };
    const run = (p.generateBundle as { handler: (o: unknown, b: unknown) => void }).handler;
    run.call({ error: (m: string) => { throw new Error(m); } }, {}, { 'index.html': page });
    const order = ['<style>', '<p>page', 'game()', 'clip:sfx/click', 'clip:music/motions', 'clip:bed/camp', 'clip:music/zeta', '</body>'].map((s) => page.source.indexOf(s));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(page.source).toContain('<script async type="module"');
  });
});
