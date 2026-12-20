import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { captureGlass } from '../src/render3d/cars';
import { addRoadDirt, addSteelGlint, glintUniforms, GlassMaterial } from '../src/render3d/finish';
import { playerVehicleGeo, vehicleMeshes } from '../src/render3d/props';
import { captureWheels, WheelRig, wheelTravel } from '../src/render3d/wheels';
import { StreetLife } from '../src/render3d/streetlife';
import { StreakLayer } from '../src/render3d/atmosphere';

const verts = (g: THREE.BufferGeometry | null): number => g?.getAttribute('position').count ?? 0;
const rest = { lift: 0, pitch: 0, roll: 0 };

describe('see-through glass and an open cabin', () => {
  it('splits the windows out of cars built from body profiles', () => {
    for (const id of ['rig', 'suv', 'hatch', 'cab']) {
      const { result, glass } = captureGlass(() => playerVehicleGeo(id));
      expect(verts(glass), id).toBeGreaterThan(0);
      expect(verts(result), id).toBeGreaterThan(0);
    }
  });

  it('builds the cabin inside only while the glass is split out', () => {
    const solid = playerVehicleGeo('rig');
    const { result } = captureGlass(() => playerVehicleGeo('rig'));
    // Seats, dashboard, steering wheel and pillars replace the solid cabin block.
    expect(verts(result)).toBeGreaterThan(verts(solid));
    // Without capture nothing is left behind for the next car.
    const { glass } = captureGlass(() => null);
    expect(glass).toBeNull();
  });

  it('leaves rides without proper glass as they were', () => {
    for (const id of ['scooter', 'bike', 'sportsbike', 'van', 'jeep']) expect(captureGlass(() => playerVehicleGeo(id)).glass, id).toBeNull();
  });

  it('gives scenes a body mesh and a glass mesh that owns its material', () => {
    const mat = new THREE.MeshLambertMaterial();
    const glass = new GlassMaterial();
    const meshes = vehicleMeshes('rig', undefined, mat, glass);
    expect(meshes.length).toBe(2);
    expect(meshes[0]!.material).toBe(mat);
    expect(meshes[1]!.material).toBe(glass);
    expect(meshes[1]!.userData.ownsMaterial).toBe(true);
    expect(glass.transparent).toBe(true);
    expect(glass.depthWrite).toBe(false);
  });

  it('reflects more street light at night', () => {
    const g = new GlassMaterial();
    g.setSky('#ffffff', '#888888', false);
    const day = g.uniforms.uLamps!.value as number;
    g.setSky('#101820', '#05080c', true);
    expect(g.uniforms.uLamps!.value).toBeGreaterThan(day);
  });
});

describe('road dirt', () => {
  it('chains onto the material and clamps the amount', () => {
    const mat = new THREE.MeshPhongMaterial();
    let before = 0;
    mat.onBeforeCompile = () => before++;
    const dirt = addRoadDirt(mat);
    expect(mat.customProgramCacheKey()).toContain('dirt');
    const shader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: THREE.ShaderLib.phong.vertexShader,
      fragmentShader: THREE.ShaderLib.phong.fragmentShader,
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(before).toBe(1);
    expect(shader.vertexShader).toContain('vDirtPos = position');
    expect(shader.fragmentShader).toContain('uDirt');
    dirt.set(5);
    expect(shader.uniforms.uDirt!.value).toBe(1);
    dirt.set(-1);
    expect(shader.uniforms.uDirt!.value).toBe(0);
  });
});

describe('flat tyre', () => {
  it('squashes one rear wheel onto its rim and pumps it back up', () => {
    const { wheels } = captureWheels(() => playerVehicleGeo('hatch'));
    const rig = new WheelRig(wheels, new THREE.MeshBasicMaterial(), wheelTravel('hatch'));
    rig.update(1 / 60, 0, 0, rest);
    const heights = () => rig.group.children.map((c) => +c.position.y.toFixed(4));
    const up = heights();
    rig.setFlat(true);
    rig.update(1 / 60, 0, 0, rest);
    expect(rig.isFlat).toBe(true);
    const flat = heights();
    const changed = flat.filter((y, i) => y !== up[i]);
    expect(changed.length).toBe(1);
    expect(rig.group.children.filter((c) => c.scale.y < 1).length).toBe(1);
    rig.setFlat(false);
    rig.update(1 / 60, 0, 0, rest);
    expect(heights()).toEqual(up);
    expect(rig.group.children.every((c) => c.scale.y === 1)).toBe(true);
  });
});

describe('menu street life', () => {
  it('tags every vertex with its kind and builds in one mesh', () => {
    const life = new StreetLife();
    life.sign(8, 3.6, 0, 1, '#3dff8a', 'cross', 0);
    life.sign(-8, 3.6, -10, -1, '#ff3d7a', 'board', 0.3, true);
    life.window(8, 7, -5, 1, true, true, 0.5);
    const m = life.build()!;
    const kind = m.geometry.getAttribute('aKind');
    expect(kind.count).toBe(m.geometry.getAttribute('position').count);
    const kinds = new Set(Array.from(kind.array as Float32Array));
    expect([...kinds].sort()).toEqual([0, 1, 2, 3]);
    const dying = Array.from(m.geometry.getAttribute('aDying').array as Float32Array);
    expect(dying.some((d) => d === 1)).toBe(true);
    expect(life.lights.length).toBe(3);
    life.dispose();
    expect(life.mesh).toBeNull();
  });

  it('draws every road reflection in one instanced draw', () => {
    const s = new StreakLayer();
    expect(s.build()).toBeNull();
    s.add(1, -5, 0.5, 10, '#ff8a3a', 1);
    s.add(-2, -20, 0.6, 12, '#3a6aff');
    const m = s.build()!;
    expect((m.geometry as THREE.InstancedBufferGeometry).instanceCount).toBe(2);
    expect((m.material as THREE.ShaderMaterial).blending).toBe(THREE.AdditiveBlending);
    s.dispose();
    expect(s.count).toBe(0);
  });
});

describe('garage roof beams', () => {
  it('are built apart and cut away along the view of the ride', async () => {
    const { buildShowroom, cutLineOfSight } = await import('../src/render3d/showroom');
    const geo = buildShowroom();
    expect(verts(geo.trusses)).toBeGreaterThan(0);
    const mat = new THREE.MeshLambertMaterial();
    const aim = cutLineOfSight(mat, 3);
    const shader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: THREE.ShaderLib.lambert.vertexShader,
      fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('discard');
    aim.set(1, 2, 3);
    expect((shader.uniforms.uCutTarget!.value as THREE.Vector3).toArray()).toEqual([1, 2, 3]);
  });
});

describe('steel glint on weapons', () => {
  it('chains onto the material and reflects only grey steel strongly', () => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    let before = 0;
    m.onBeforeCompile = () => { before++; };
    addSteelGlint(m);
    expect(m.customProgramCacheKey()).toContain('steel');
    const shader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: THREE.ShaderLib.lambert.vertexShader,
      fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
    };
    m.onBeforeCompile(shader as never, null as never);
    expect(before).toBe(1);
    expect(shader.uniforms.uGlintDir).toBe(glintUniforms.uGlintDir);
    expect(shader.vertexShader).toContain('vGlintN = normalize');
    expect(shader.fragmentShader).toContain('float steel');
    expect(shader.fragmentShader).toContain('#include <opaque_fragment>');
  });
});
