import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Marks that lie on the ground: damp and trodden patches, oil, rain puddles, tyre ruts. Each has an
 * uneven outline and fades out at its edge, so the ground shows through and nothing ends in a hard
 * line the way a flat disc does. Every mark of a place is one mesh and one draw.
 */
export interface Stain {
  x: number;
  z: number;
  /** Half its length and width before it is turned by `ry`. */
  rx: number;
  rz: number;
  ry?: number;
  col: THREE.ColorRepresentation;
  /** How strong it is in the middle, 0..1. */
  a: number;
  /** Standing water: it holds the sky, more the flatter you look at it. */
  water?: boolean;
  /** How far out the fade starts, 0..1 (default 0.45; water 0.9). */
  edge?: number;
}

/** A pair of ruts or a trail of something: a soft strip along a line on the ground. */
export interface Trail {
  pts: ReadonlyArray<readonly [x: number, z: number]>;
  w: number;
  col: THREE.ColorRepresentation;
  a: number;
}

const SIDES = 26;

/** The outline's wobble: how far out it is at an angle, 1 on average. */
function wobble(t: number, seed: number, k: number): number {
  return 1 + k * (0.13 * Math.sin(t * 2 + seed) + 0.09 * Math.sin(t * 3 + seed * 2.3) + 0.06 * Math.sin(t * 5 + seed * 4.1));
}

function finish(pos: number[], rgba: number[], wet: number[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
  g.setAttribute('aWater', new THREE.Float32BufferAttribute(wet, 1));
  g.setIndex(index);
  return g;
}

function patch(s: Stain, y: number): THREE.BufferGeometry {
  const c = new THREE.Color(s.col);
  const seed = s.x * 3.7 + s.z * 9.1;
  const edge = s.edge ?? (s.water ? 0.9 : 0.45);
  const rings: Array<[number, number]> = [[edge * 0.6, s.a], [edge, s.a], [(edge + 1) / 2, s.a * 0.42], [1, 0]];
  const [cs, sn] = [Math.cos(s.ry ?? 0), Math.sin(s.ry ?? 0)];
  const pos: number[] = [s.x, y, s.z];
  const rgba: number[] = [c.r, c.g, c.b, s.a];
  const index: number[] = [];
  for (const [r, a] of rings) for (let i = 0; i < SIDES; i++) {
    const t = (i / SIDES) * Math.PI * 2;
    // Water finds the low places: its shore runs in and out more than the edge of a stain.
    const k = r * wobble(t, seed, r * (s.water ? 1.9 : 1));
    const [u, v] = [Math.cos(t) * s.rx * k, Math.sin(t) * s.rz * k];
    pos.push(s.x + u * cs + v * sn, y, s.z - u * sn + v * cs);
    rgba.push(c.r, c.g, c.b, a);
  }
  for (let i = 0; i < SIDES; i++) {
    const n = (i + 1) % SIDES;
    index.push(0, 1 + n, 1 + i);
    for (let q = 0; q < rings.length - 1; q++) {
      const [a0, b0] = [1 + q * SIDES + i, 1 + q * SIDES + n];
      index.push(a0, b0, a0 + SIDES, b0, b0 + SIDES, a0 + SIDES);
    }
  }
  return finish(pos, rgba, new Array<number>(pos.length / 3).fill(s.water ? 1 : 0), index);
}

function strip(s: Trail, y: number): THREE.BufferGeometry {
  const c = new THREE.Color(s.col);
  const pos: number[] = [];
  const rgba: number[] = [];
  const index: number[] = [];
  const n = s.pts.length;
  s.pts.forEach(([x, z], i) => {
    const [ax, az] = s.pts[Math.max(0, i - 1)]!;
    const [bx, bz] = s.pts[Math.min(n - 1, i + 1)]!;
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const [nx, nz] = [-(bz - az) / l, (bx - ax) / l];
    const end = Math.min(1, Math.min(i, n - 1 - i) / 2);
    for (const [k, a] of [[-0.5, 0], [-0.22, 1], [0.22, 1], [0.5, 0]] as const) {
      pos.push(x + nx * s.w * k, y, z + nz * s.w * k);
      rgba.push(c.r, c.g, c.b, a * end * s.a);
    }
    if (i < n - 1) for (let k = 0; k < 3; k++) {
      const a0 = i * 4 + k;
      index.push(a0, a0 + 1, a0 + 4, a0 + 1, a0 + 5, a0 + 4);
    }
  });
  return finish(pos, rgba, new Array<number>(pos.length / 3).fill(0), index);
}

/** One mesh of all of them, or null for none. `sky` is what still water shows. */
export function stainMesh(stains: readonly Stain[], trails: readonly Trail[], sky: THREE.ColorRepresentation, y = 0.012): THREE.Mesh | null {
  if (!stains.length && !trails.length) return null;
  // Each a hair above the last, so two that cross never fight over the same height.
  let k = 0;
  const up = (): number => y + k++ * 0.0004;
  const parts = [...trails.map((t) => strip(t, up())), ...stains.map((s) => patch(s, up()))];
  const geo = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  const uSky = { value: new THREE.Color(sky) };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSky = uSky;
    shader.vertexShader = `attribute float aWater;\nvarying float vWater;\nvarying vec2 vStainAt;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWater = aWater;\nvStainAt = position.xz;');
    shader.fragmentShader = `uniform vec3 uSky;\nvarying float vWater;\nvarying vec2 vStainAt;\n${shader.fragmentShader}`.replace(
      '#include <opaque_fragment>',
      `if (vWater > 0.0) {
        // Still water: the bright low sky far off, the darker sky overhead near your feet, both broken
        // by ripples too small to see one by one.
        vec3 toEye = normalize(vViewPosition);
        float lowLook = 1.0 - abs(dot(toEye, normalize(normal)));
        vec2 at = vStainAt;
        float rip = sin(at.x * 7.0 + sin(at.y * 5.0) * 1.4) * sin(at.y * 11.0 + sin(at.x * 3.0) * 1.8);
        float up = clamp(1.0 - lowLook + rip * 0.05, 0.0, 1.0);
        vec3 mirror = uSky * mix(1.25, 0.42, smoothstep(0.08, 0.62, up));
        outgoingLight = mix(outgoingLight, mirror, vWater * (0.35 + 0.6 * pow(lowLook, 1.6)));
      }
      #include <opaque_fragment>`,
    );
  };
  mat.customProgramCacheKey = () => 'stains-2';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.userData.noCast = true;
  mesh.userData.ownsMaterial = true;
  return mesh;
}
