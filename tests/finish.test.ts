import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { captureGlass } from '../src/render3d/cars';
import { addRoadDirt, addSteelGlint, glintUniforms, GlassMaterial } from '../src/render3d/finish';
import { playerVehicleGeo } from '../src/render3d/props';
import { SceneRide } from '../src/render3d/sceneRide';
import { captureWheels, WheelRig, wheelTravel } from '../src/render3d/wheels';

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
    for (const id of ['scooter', 'bike']) expect(captureGlass(() => playerVehicleGeo(id)).glass, id).toBeNull();
  });

  it('gives scenes a ride with one glass mesh that owns its material, and wheels', () => {
    const ride = new SceneRide('rig', undefined, new THREE.MeshLambertMaterial(), { top: '#8090a0', low: '#c0b0a0', ground: '#404040' });
    const glass = ride.glass;
    const panes = ride.group.children.filter((o) => (o as THREE.Mesh).material === glass);
    expect(panes.length).toBe(1);
    expect(panes[0]!.userData.ownsMaterial).toBe(true);
    expect(ride.wheels.count).toBeGreaterThanOrEqual(4);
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
