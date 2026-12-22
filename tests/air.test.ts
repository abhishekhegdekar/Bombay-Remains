import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { airUniforms, clearAir, cloudShade, raySun, registerAir, setAir, setClouds } from '../src/render3d/air';
import { sunOnScreen } from '../src/render3d/godrays';

const camera = (): THREE.PerspectiveCamera => {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100);
  c.position.set(5, 2, -300);
  c.lookAt(5, 2, -400);
  c.updateMatrixWorld();
  return c;
};

describe('the air', () => {
  it('is cleared after a draw, so one scene never lights the next', () => {
    const u = airUniforms();
    setAir(new THREE.Vector3(0, 0, -1), new THREE.Color('#ffcc88'), 0.8, 1);
    setClouds(0.5, 12);
    expect((u.brAirSun!.value as Float32Array)[3]).toBeCloseTo(0.8);
    expect((u.brCloud!.value as Float32Array)[2]).toBeCloseTo(0.5);
    expect(raySun.strength).toBe(1);
    clearAir();
    expect((u.brAirSun!.value as Float32Array)[3]).toBe(0);
    expect((u.brCloud!.value as Float32Array)[2]).toBe(0);
    expect(raySun.strength).toBe(0);
  });

  it('is shared by every material made from the library', () => {
    registerAir();
    const copy = THREE.UniformsUtils.clone(THREE.ShaderLib.lambert!.uniforms) as Record<string, THREE.IUniform>;
    expect(copy.brAirSun!.value).toBe(airUniforms().brAirSun!.value);
  });

  it('casts cloud shadows on fair days only', () => {
    expect(cloudShade('clear', false)).toBeGreaterThan(cloudShade('drizzle', false));
    expect(cloudShade('rain', false)).toBe(0);
    expect(cloudShade('clear', true)).toBe(0);
  });
});

describe('light rays', () => {
  it('find the sun in the picture', () => {
    const at = new THREE.Vector2();
    expect(sunOnScreen(camera(), new THREE.Vector3(0, 0, -1), at)).toBeCloseTo(1);
    expect(at.x).toBeCloseTo(0.5);
    expect(at.y).toBeCloseTo(0.5);
    expect(sunOnScreen(camera(), new THREE.Vector3(0.3, 0.1, -1).normalize(), at)).toBeGreaterThan(0.5);
    expect(at.x).toBeGreaterThan(0.5);
  });

  it('are off with the sun behind or far to the side', () => {
    const at = new THREE.Vector2();
    expect(sunOnScreen(camera(), new THREE.Vector3(0, 0.2, 1).normalize(), at)).toBe(0);
    expect(sunOnScreen(camera(), new THREE.Vector3(1, 0, -0.1).normalize(), at)).toBe(0);
  });
});
