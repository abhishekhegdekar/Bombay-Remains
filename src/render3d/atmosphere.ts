import * as THREE from 'three';

/**
 * Soft light for the open-air scenes, in the spirit of games that paint with light (inspiration
 * only): a sky that deepens overhead and glows towards the sun, faint rays round the sun at dawn
 * and dusk, stars and a moon at night, and haloes round every lamp, fire and beacon.
 *
 * Both pieces are single draw calls built from plain shaders, with no render targets, so they
 * cost the same on a phone as anything else in the scene.
 */

export interface SkyLook {
  /** The horizon colour. Keep it equal to the fog colour so far things melt into the sky. */
  horizon: THREE.ColorRepresentation;
  /** Overhead. */
  zenith: THREE.ColorRepresentation;
  /** Sun or moon colour, and how strong its glow is (0..1). */
  sun: THREE.ColorRepresentation;
  glow: number;
  /** Unit vector towards the sun (or moon). */
  sunDir: THREE.Vector3;
  /** 0 by day, 1 at night: stars and a moon disc instead of a sun. */
  night: number;
  /** 0..1: light shafts round the sun (strongest low in the sky at dawn and dusk). */
  rays: number;
  /** 0..1: how much of the sky the puffy clouds cover (0 for none). */
  clouds?: number;
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Pinned to the far plane, so the sky never covers anything.
  gl_Position = p.xyww;
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uGlow;
uniform float uNight;
uniform float uRays;
uniform float uTime;
uniform float uClouds;
varying vec3 vDir;

float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float hash1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }

// One stylised cloud: a row of round puffs, tallest in the middle, cut flat along its base.
// p is in the cloud's own units (base at y = 0, about 2 wide). x: coverage (0..1); y: height in it.
vec2 puffs(vec2 p, float seed) {
  float m = 0.0;
  float top = 0.0;
  for (int k = 0; k < 5; k++) {
    float fk = float(k);
    float off = fk - 2.0;
    float r = (0.36 + 0.2 * hash1(seed + fk * 7.1)) * (1.0 - abs(off) * 0.2);
    vec2 c = vec2(off * 0.36 + (hash1(seed + fk * 3.3) - 0.5) * 0.14, r * 0.42);
    float e = 1.0 - length(p - c) / r;
    if (e > m) { m = e; top = (p.y - c.y + r) / (2.0 * r); }
  }
  return vec2(m * step(0.0, p.y), top);
}

// A ring of clouds round the horizon: "cells" slots, some filled, each at its own height and size.
vec4 cloudRing(float u, float el, float cells, float lo, float hi, float scale, float seed) {
  float x = u * cells;
  float best = 0.0;
  float top = 0.0;
  for (int j = -1; j <= 1; j++) {
    float cell = floor(x) + float(j);
    float id = mod(cell, cells) + seed;
    if (hash1(id) > uClouds) continue;
    float cx = cell + 0.5 + (hash1(id + 1.7) - 0.5) * 0.5;
    float base = mix(lo, hi, hash1(id + 2.9));
    float s = scale * (0.75 + 0.6 * hash1(id + 4.1));
    // One slot spans 2pi/cells radians; elevation is scaled the same so puffs stay round.
    vec2 p = vec2((x - cx) / s, (el - base) * cells / 6.2832 / s) * 1.4;
    vec2 c = puffs(p, id * 13.0);
    if (c.x > best) { best = c.x; top = c.y; }
  }
  return vec4(smoothstep(0.0, 0.05, best), top, best, 0.0);
}

void main() {
  vec3 d = normalize(vDir);
  float up = clamp(d.y, -1.0, 1.0);
  // Overhead deepens; a soft band of haze sits on the horizon.
  // The sets only show the lowest part of the sky, so most of the deepening happens there.
  float k = 1.0 - clamp(up * 2.2, 0.0, 1.0);
  float t = 1.0 - k * k;
  vec3 col = mix(uHorizon, uZenith, t);
  float band = exp(-abs(up) * 9.0);
  col = mix(col, mix(uHorizon, uSun, 0.18 * uGlow), band * 0.35);
  // Glow round the sun: a wide warm wash and a tight bright core.
  float c = max(dot(d, uSunDir), 0.0);
  float wide = pow(c, 3.0);
  float mid = pow(c, 24.0);
  float core = pow(c, 400.0);
  col += uSun * (wide * 0.35 + mid * 0.5 + core * 1.6) * uGlow * (1.0 - uNight * 0.6);
  // Light shafts: bright and dark spokes fanning out from the sun, fading with distance.
  vec3 side = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)) + 1e-4);
  vec3 upv = cross(side, uSunDir);
  float a = atan(dot(d, upv), dot(d, side));
  float spokes = 0.5 + 0.5 * sin(a * 23.0 + sin(a * 7.0 + uTime * 0.05) * 2.0);
  spokes *= 0.5 + 0.5 * sin(a * 9.0 - uTime * 0.03);
  col += uSun * spokes * pow(c, 3.0) * 0.32 * uRays * step(0.0, up + 0.05);
  // Puffy stylised clouds, flat-bottomed, white on top and lavender beneath: a far ring low in the
  // haze and a nearer, larger ring above it. They drift very slowly.
  if (uClouds > 0.0) {
    float el = asin(clamp(up, -1.0, 1.0));
    float u = atan(d.z, d.x) / 6.2832 + 0.5;
    vec3 lit = mix(vec3(1.03, 1.01, 0.97), uSun, 0.3) * (1.0 - 0.84 * uNight);
    vec3 shade = mix(vec3(0.56, 0.61, 0.86), uHorizon, 0.2) * (1.0 - 0.72 * uNight);
    float toSun = pow(max(dot(d, uSunDir), 0.0), 4.0);
    for (int L = 0; L < 2; L++) {
      float fl = float(L);
      vec4 c = cloudRing(u + uTime * (0.0006 + fl * 0.0004), el, 13.0 + fl * 5.0, mix(0.12, 0.03, fl), mix(0.3, 0.1, fl), mix(1.0, 0.8, fl), fl * 100.0);
      if (c.x <= 0.0) continue;
      vec3 cc = mix(shade, lit, smoothstep(0.25, 0.75, c.y));
      // A bright rim where the sun is behind or beside the cloud.
      cc += uSun * toSun * (1.0 - smoothstep(0.0, 0.25, c.z)) * 0.6 * uGlow;
      // Far clouds sink into the horizon haze.
      cc = mix(cc, uHorizon, (0.25 + fl * 0.35) * (1.0 - smoothstep(0.0, 0.22, el)));
      col = mix(col, cc, c.x * (1.0 - 0.35 * uNight));
    }
  }
  // Night: stars that twinkle slowly, and a pale moon.
  if (uNight > 0.0) {
    vec3 cell = floor(d * 160.0);
    float s = hash(cell);
    float star = step(0.9965, s) * smoothstep(0.0, 0.25, up);
    star *= 0.6 + 0.4 * sin(uTime * (1.0 + s * 3.0) + s * 40.0);
    col += vec3(0.9, 0.94, 1.0) * star * uNight;
    float moon = smoothstep(0.99955, 0.9997, c);
    col = mix(col, vec3(0.92, 0.94, 0.86), moon * uNight);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A sky dome that follows the camera. Add `mesh` to the scene; call `update` each frame. */
export class SkyDome {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;

  constructor(look: SkyLook) {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
      uniforms: {
        uHorizon: { value: new THREE.Color() },
        uZenith: { value: new THREE.Color() },
        uSun: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uGlow: { value: 0 },
        uNight: { value: 0 },
        uRays: { value: 0 },
        uTime: { value: 0 },
        uClouds: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.mesh.userData.backdrop = true;
    this.mesh.userData.ownsMaterial = true;
    this.set(look);
  }

  set(look: SkyLook): void {
    const u = this.mat.uniforms;
    (u.uHorizon!.value as THREE.Color).set(look.horizon);
    (u.uZenith!.value as THREE.Color).set(look.zenith);
    (u.uSun!.value as THREE.Color).set(look.sun);
    (u.uSunDir!.value as THREE.Vector3).copy(look.sunDir).normalize();
    u.uGlow!.value = look.glow;
    u.uNight!.value = look.night;
    u.uRays!.value = look.rays;
    u.uClouds!.value = look.clouds ?? 0;
  }

  /** Sets how much of the sky the clouds cover (0..1). */
  setClouds(cover: number): void {
    this.mat.uniforms.uClouds!.value = cover;
  }

  /**
   * Retints the sky from a horizon colour each frame without allocating: the zenith is the horizon
   * pulled `deepen` of the way to `toward`. Used by cut scenes whose light changes as they play.
   */
  tint(horizon: THREE.Color, toward: THREE.Color, deepen: number, night?: number, glow?: number): void {
    const u = this.mat.uniforms;
    (u.uHorizon!.value as THREE.Color).copy(horizon);
    (u.uZenith!.value as THREE.Color).copy(horizon).lerp(toward, deepen);
    if (night !== undefined) u.uNight!.value = night;
    if (glow !== undefined) u.uGlow!.value = glow;
  }

  /** Moves the sun (or moon) and recolours it. */
  sunAt(dir: THREE.Vector3, colour?: THREE.Color, rays?: number): void {
    const u = this.mat.uniforms;
    (u.uSunDir!.value as THREE.Vector3).copy(dir).normalize();
    if (colour) (u.uSun!.value as THREE.Color).copy(colour);
    if (rays !== undefined) u.uRays!.value = rays;
  }

  update(camera: THREE.Camera, time: number): void {
    this.mesh.position.copy(camera.position);
    this.mat.uniforms.uTime!.value = time;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}

/** A sky that fits a time of day, built round the scene's fog colour. */
export function skyFor(time: 'night' | 'dawn' | 'day' | 'dusk', fog: THREE.ColorRepresentation): SkyLook {
  const horizon = new THREE.Color(fog);
  switch (time) {
    case 'dawn':
      return { horizon, zenith: horizon.clone().lerp(new THREE.Color('#5a6a9a'), 0.6), sun: '#ffc48a', glow: 1, sunDir: new THREE.Vector3(-0.45, 0.1, -0.9), night: 0, rays: 1, clouds: 0.5 };
    case 'dusk':
      return { horizon, zenith: horizon.clone().lerp(new THREE.Color('#2a2a5a'), 0.6), sun: '#ff9a6a', glow: 1, sunDir: new THREE.Vector3(0.45, 0.08, -0.9), night: 0, rays: 0.9, clouds: 0.5 };
    case 'night':
      return { horizon, zenith: horizon.clone().lerp(new THREE.Color('#05060c'), 0.75), sun: '#c8d4ff', glow: 0.35, sunDir: new THREE.Vector3(-0.35, 0.55, -0.75), night: 1, rays: 0, clouds: 0.35 };
    default:
      return { horizon, zenith: horizon.clone().lerp(new THREE.Color('#5a86c0'), 0.55), sun: '#fff4dc', glow: 0.7, sunDir: new THREE.Vector3(-0.45, 0.6, -0.65), night: 0, rays: 0.25, clouds: 0.6 };
  }
}

const HALO_VERT = /* glsl */ `
attribute vec4 aHalo;   // x, y, z, size
attribute vec3 aColour;
attribute float aFlicker;
uniform float uTime;
varying vec2 vUv;
varying vec3 vColour;
varying float vFade;
#include <fog_pars_vertex>
void main() {
  vUv = position.xy;
  float f = 1.0 - aFlicker * (0.18 + 0.12 * sin(uTime * 11.0 + aHalo.x * 3.1) + 0.08 * sin(uTime * 23.0 + aHalo.z));
  vColour = aColour * f;
  vec4 mv = modelViewMatrix * vec4(aHalo.xyz, 1.0);
  // Facing the camera, pulled a little towards it so the glow sits in front of the lamp.
  mv.xyz += normalize(-mv.xyz) * aHalo.w * 0.35;
  mv.xy += position.xy * aHalo.w;
  gl_Position = projectionMatrix * mv;
  vec4 mvPosition = mv;
  #include <fog_vertex>
  vFade = 1.0;
}
`;

const HALO_FRAG = /* glsl */ `
uniform float uStrength;
varying vec2 vUv;
varying vec3 vColour;
varying float vFade;
#include <fog_pars_fragment>
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  // A bright soft core and a long gentle falloff.
  float g = exp(-r * r * 5.0) * 0.75 + (1.0 - r) * (1.0 - r) * 0.35;
  gl_FragColor = vec4(vColour * g * uStrength * vFade, 1.0);
  #ifdef USE_FOG
    float fogDepth2 = vFogDepth;
    float k = smoothstep(fogNear, fogFar, fogDepth2);
    gl_FragColor.rgb *= 1.0 - k;
  #endif
}
`;

/** Soft glows round lights, all in one draw. Call `add` for each, then `build`. */
export class HaloLayer {
  private readonly items: number[] = [];
  mesh: THREE.Mesh | null = null;
  private mat: THREE.ShaderMaterial | null = null;

  add(x: number, y: number, z: number, size: number, colour: THREE.ColorRepresentation, flicker = 0): void {
    const c = new THREE.Color(colour);
    this.items.push(x, y, z, size, c.r, c.g, c.b, flicker);
  }

  get count(): number {
    return this.items.length / 8;
  }

  /** Builds the mesh (or null when nothing glows). `strength` scales every halo. */
  build(strength = 1): THREE.Mesh | null {
    const n = this.count;
    if (!n) return null;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    const halo = new Float32Array(n * 4);
    const col = new Float32Array(n * 3);
    const fl = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * 8;
      halo.set(this.items.slice(o, o + 4), i * 4);
      col.set(this.items.slice(o + 4, o + 7), i * 3);
      fl[i] = this.items[o + 7]!;
    }
    g.setAttribute('aHalo', new THREE.InstancedBufferAttribute(halo, 4));
    g.setAttribute('aColour', new THREE.InstancedBufferAttribute(col, 3));
    g.setAttribute('aFlicker', new THREE.InstancedBufferAttribute(fl, 1));
    g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: HALO_VERT,
      fragmentShader: HALO_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uStrength: { value: strength } }]),
    });
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = false;
    m.renderOrder = 5;
    m.userData.ownsMaterial = true;
    m.userData.backdrop = true;
    this.mesh = m;
    return m;
  }

  update(time: number): void {
    if (this.mat) this.mat.uniforms.uTime!.value = time;
  }

  dispose(): void {
    this.mesh?.geometry.dispose();
    this.mat?.dispose();
    this.mesh = null;
    this.mat = null;
    this.items.length = 0;
  }
}

const STREAK_VERT = /* glsl */ `
attribute vec4 aStreak;  // x, z, width, length
attribute vec3 aColour;
attribute float aFlicker;
uniform float uTime;
varying vec2 vUv;
varying vec3 vColour;
#include <fog_pars_vertex>
void main() {
  // position.x runs across the streak (-1..1), position.y along it from the light (0) to the camera (1).
  vUv = position.xy;
  float f = 1.0 - aFlicker * (0.18 + 0.12 * sin(uTime * 11.0 + aStreak.x * 3.1) + 0.08 * sin(uTime * 23.0 + aStreak.y));
  vColour = aColour * f;
  vec3 p = vec3(aStreak.x + position.x * aStreak.z, 0.03, aStreak.y + position.y * aStreak.w);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const STREAK_FRAG = /* glsl */ `
uniform float uStrength;
uniform float uTime;
varying vec2 vUv;
varying vec3 vColour;
#include <fog_pars_fragment>
void main() {
  float across = exp(-vUv.x * vUv.x * 3.0);
  float along = pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.08, vUv.y);
  // Rain breaks the reflection into ripples that crawl towards the camera.
  float ripple = 0.8 + 0.2 * sin(vUv.y * 24.0 - uTime * 2.0 + sin(vUv.x * 5.0 + uTime) * 1.5);
  float g = across * along * ripple;
  gl_FragColor = vec4(vColour * g * uStrength, 1.0);
  #ifdef USE_FOG
    gl_FragColor.rgb *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
}
`;

/**
 * Lights caught in a wet road: a long soft streak on the ground from each light towards the
 * camera, broken by rain ripples. All streaks are one draw. Streaks run along +z, so the camera
 * should look down -z.
 */
export class StreakLayer {
  private readonly items: number[] = [];
  mesh: THREE.Mesh | null = null;
  private mat: THREE.ShaderMaterial | null = null;

  add(x: number, z: number, width: number, length: number, colour: THREE.ColorRepresentation, flicker = 0): void {
    const c = new THREE.Color(colour);
    this.items.push(x, z, width, length, c.r, c.g, c.b, flicker);
  }

  get count(): number {
    return this.items.length / 8;
  }

  build(strength = 1): THREE.Mesh | null {
    const n = this.count;
    if (!n) return null;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    const s = new Float32Array(n * 4);
    const col = new Float32Array(n * 3);
    const fl = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * 8;
      s.set(this.items.slice(o, o + 4), i * 4);
      col.set(this.items.slice(o + 4, o + 7), i * 3);
      fl[i] = this.items[o + 7]!;
    }
    g.setAttribute('aStreak', new THREE.InstancedBufferAttribute(s, 4));
    g.setAttribute('aColour', new THREE.InstancedBufferAttribute(col, 3));
    g.setAttribute('aFlicker', new THREE.InstancedBufferAttribute(fl, 1));
    g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: STREAK_VERT,
      fragmentShader: STREAK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uStrength: { value: strength } }]),
    });
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = false;
    m.renderOrder = 4;
    m.userData.ownsMaterial = true;
    m.userData.backdrop = true;
    this.mesh = m;
    return m;
  }

  update(time: number): void {
    if (this.mat) this.mat.uniforms.uTime!.value = time;
  }

  dispose(): void {
    this.mesh?.geometry.dispose();
    this.mat?.dispose();
    this.mesh = null;
    this.mat = null;
    this.items.length = 0;
  }
}
