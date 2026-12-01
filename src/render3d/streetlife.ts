import * as THREE from 'three';
import { GeoBuilder } from './geo';

/**
 * Signs of life left in a dead street, for the main menu: shop signs in neon tube that still
 * buzz (one or two dying), and a few lit windows with someone standing behind the curtain.
 * Everything is one mesh and one draw; the flicker and the sway run in the vertex shader.
 *
 * Kinds, per vertex: 0 neon tube (glows, flickers), 1 lit window (glows, steady or TV blue),
 * 2 a silhouette in a window (dark, sways a little), 3 a sign's dark backing board.
 */
const VERT = /* glsl */ `
attribute float aKind;
attribute float aPhase;
attribute float aDying;
uniform float uTime;
varying vec3 vColour;
varying float vKind;
varying float vLight;
#include <fog_pars_vertex>
void main() {
  vec3 p = position;
  float t = uTime;
  float light = 1.0;
  if (aKind < 0.5) {
    // Neon buzz: a slight shimmer; a dying tube drops out in bursts.
    light = 0.9 + 0.1 * sin(t * 50.0 + aPhase * 7.0);
    if (aDying > 0.5) {
      float burst = step(0.62, fract(sin(floor(t * 7.0 + aPhase * 13.0) * 12.9898) * 43758.5453));
      float gap = step(0.86, fract(t * 0.17 + aPhase));
      light *= mix(1.0, 0.08, max(burst, gap));
    }
  } else if (aKind < 1.5) {
    // Windows: a lamp that wavers a little, or a television flickering blue.
    light = 0.92 + 0.08 * sin(t * 1.3 + aPhase * 5.0);
    if (aDying > 0.5) light = 0.55 + 0.25 * sin(t * 9.0 + aPhase) * sin(t * 3.1 + aPhase * 2.0) + 0.2 * step(0.5, fract(t * 0.6 + aPhase));
  } else if (aKind < 2.5) {
    // Someone at the window, shifting their weight; now and then they step away.
    p.x += sin(t * 0.7 + aPhase * 3.0) * 0.06;
    float away = smoothstep(0.78, 0.86, fract(t * 0.035 + aPhase)) * (1.0 - smoothstep(0.94, 1.0, fract(t * 0.035 + aPhase)));
    p.y -= away * 1.4;
  }
  vColour = color;
  vKind = aKind;
  vLight = light;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
varying vec3 vColour;
varying float vKind;
varying float vLight;
#include <fog_pars_fragment>
void main() {
  vec3 c = vColour;
  if (vKind < 1.5) c *= vLight * 1.6;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

export class StreetLife {
  private readonly b = new GeoBuilder();
  private readonly kind: number[] = [];
  private readonly phase: number[] = [];
  private readonly dying: number[] = [];
  private parts = 0;
  mesh: THREE.Mesh | null = null;
  private mat: THREE.ShaderMaterial | null = null;
  /** Where each sign and window glows, for haloes and road reflections: [x, y, z, size, colour]. */
  readonly lights: Array<[number, number, number, number, string]> = [];

  private mark(kind: number, phase: number, dying: boolean): void {
    this.kind.push(kind);
    this.phase.push(phase);
    this.dying.push(dying ? 1 : 0);
    this.parts++;
  }

  private box(w: number, h: number, d: number, x: number, y: number, z: number, col: string, kind: number, phase: number, dying: boolean, ry = 0): void {
    this.b.box(w, h, d, x, y, z, col, 0, ry, 0);
    this.mark(kind, phase, dying);
  }

  /**
   * A shop sign on a facade at x (facing the road on side -1 left or +1 right), running along z.
   * `shape` picks the tube pattern: a chemist's cross, a framed board with lines of "lettering",
   * or a vertical blade sign.
   */
  sign(x: number, y: number, z: number, side: -1 | 1, colour: string, shape: 'cross' | 'board' | 'blade', phase: number, dying = false): void {
    const fx = x - side * 0.08;
    const tube = 0.06;
    if (shape === 'cross') {
      this.box(0.06, 1.1, 1.1, x, y, z, '#121418', 3, phase, dying);
      this.box(tube, 0.8, 0.24, fx, y, z, colour, 0, phase, dying);
      this.box(tube, 0.24, 0.8, fx, y, z, colour, 0, phase, dying);
      this.lights.push([fx - side * 0.3, y, z, 1.6, colour]);
      return;
    }
    if (shape === 'blade') {
      // Sticks out from the wall towards the road, readable from down the street.
      const bx = x - side * 0.7;
      this.box(1.2, 2.2, 0.08, bx, y, z, '#121418', 3, phase, dying);
      for (const dz of [-0.06, 0.06]) {
        this.box(1.0, tube, tube, bx, y + 1.0, z + dz, colour, 0, phase, dying);
        this.box(1.0, tube, tube, bx, y - 1.0, z + dz, colour, 0, phase, dying);
        this.box(tube, 2.0, tube, bx - 0.5, y, z + dz, colour, 0, phase, dying);
        this.box(tube, 2.0, tube, bx + 0.5, y, z + dz, colour, 0, phase, dying);
        for (let i = 0; i < 4; i++) this.box(0.5, tube, tube, bx, y + 0.6 - i * 0.4, z + dz, colour, 0, phase + i * 0.1, dying && i === 2);
      }
      this.lights.push([bx, y, z, 2.0, colour]);
      return;
    }
    // A wide board over a shutter: a frame and two lines of blocky "letters".
    const w = 3.2;
    this.box(0.06, 0.9, w, x, y, z, '#121418', 3, phase, dying);
    for (const dy of [-0.4, 0.4]) this.box(tube, tube, w - 0.1, fx, y + dy, z, colour, 0, phase, dying);
    for (const dz of [-1, 1]) this.box(tube, 0.8, tube, fx, y, z + dz * (w / 2 - 0.05), colour, 0, phase, dying);
    let zz = z - w / 2 + 0.35;
    let i = 0;
    while (zz < z + w / 2 - 0.35) {
      const lw = 0.16 + ((i * 7) % 3) * 0.08;
      this.box(tube, 0.34, tube, fx, y + 0.08, zz, colour, 0, phase, dying && i % 4 === 1);
      if (i % 2 === 0) this.box(tube, tube, lw, fx, y + 0.24, zz + lw / 2, colour, 0, phase, dying && i % 4 === 1);
      if (i % 3 === 0) this.box(tube, tube, lw, fx, y - 0.08, zz + lw / 2, colour, 0, phase, dying && i % 4 === 1);
      zz += lw + 0.14;
      i++;
    }
    this.lights.push([fx - side * 0.3, y, z, 2.2, colour]);
  }

  /** A lit window at (x, y, z) on a facade, with or without someone standing in it. */
  window(x: number, y: number, z: number, side: -1 | 1, warm: boolean, person: boolean, phase: number): void {
    const col = warm ? '#e8a85a' : '#7aa0d8';
    this.box(0.04, 1.3, 1.0, x, y, z, col, 1, phase, !warm);
    if (person) {
      const px = x - side * 0.03;
      const pz = z + Math.sin(phase * 5) * 0.2;
      // Head and shoulders against the light.
      this.b.add(new THREE.SphereGeometry(0.15, 8, 6), '#0a0b0d', px, y + 0.18, pz);
      this.mark(2, phase, false);
      this.box(0.04, 0.6, 0.5, px, y - 0.3, pz, '#0a0b0d', 2, phase, false);
      this.box(0.04, 0.25, 0.14, px, y - 0.02, pz, '#0a0b0d', 2, phase, false);
    }
    this.lights.push([x - side * 0.2, y, z, 1.1, col]);
  }

  /** Builds the mesh; null when nothing was added. */
  build(): THREE.Mesh | null {
    if (!this.parts) return null;
    const parts = this.b.partCounts();
    const g = this.b.build();
    // Each added shape becomes a run of vertices: tag every vertex with its shape's kind.
    const n = g.getAttribute('position').count;
    const kind = new Float32Array(n);
    const phase = new Float32Array(n);
    const dying = new Float32Array(n);
    let v = 0;
    parts.forEach((count, i) => {
      kind.fill(this.kind[i]!, v, v + count);
      phase.fill(this.phase[i]!, v, v + count);
      dying.fill(this.dying[i]!, v, v + count);
      v += count;
    });
    g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aDying', new THREE.BufferAttribute(dying, 1));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      vertexColors: true,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    });
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = false;
    m.userData.ownsMaterial = true;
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
  }
}
