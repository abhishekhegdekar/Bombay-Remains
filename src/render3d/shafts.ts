import * as THREE from 'three';

/**
 * Light shafts indoors: dusty beams under every ceiling fitting and through windows, all in one
 * additive draw.
 *
 * A shaft is a frustum from a ring at its source (a lamp shade, a tube, a window) to a wider ring
 * where it fades out. It glows most near the source and fades along its length, and its sides
 * fade where they turn edge-on, so it reads as a volume of lit dust rather than a cone of glass.
 * Slow dust drifts through it and a few motes twinkle. Each shaft follows one light's level
 * (uLevel[light]), so a dying tube's beam stutters with it and the police lights' shafts at the
 * window alternate red and blue.
 *
 * WebGL can't trace light, so this is the classic game answer: fake volumes placed where the light
 * would scatter. It costs one draw call, and nothing on Low, where it is not built.
 */
export const SHAFT_LIGHTS = 8;

export interface ShaftSpec {
  /** Source centre (scene coordinates). */
  from: THREE.Vector3;
  /** Where the shaft has faded out. */
  to: THREE.Vector3;
  /** Half-sizes of the source ring along its two axes. */
  r0: [number, number];
  /** Half-sizes of the far ring. */
  r1: [number, number];
  /** Ring sides: 4 for a window, 10 or so for a lamp. */
  sides: number;
  colour: THREE.ColorRepresentation;
  /** Which light's level drives it (index into uLevel). */
  light: number;
  /** Overall strength, 1 = default. */
  strength?: number;
}

const VERT = /* glsl */ `
attribute float aV;
attribute float aLight;
uniform float uLevel[${SHAFT_LIGHTS}];
varying float vV;
varying float vEdge;
varying float vLevel;
varying float vNear;
varying vec3 vW;
varying vec3 vCol;
void main() {
  vV = aV;
  vCol = color;
  int li = int(aLight + 0.5);
  float lv = 0.0;
  for (int i = 0; i < ${SHAFT_LIGHTS}; i++) if (i == li) lv = uLevel[i];
  vLevel = lv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  vec3 n = normalize(normalMatrix * normal);
  vEdge = abs(dot(n, normalize(-mv.xyz)));
  // Fade out when the camera is inside or right against a shaft, or it fills the screen.
  vNear = smoothstep(0.8, 2.6, -mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uStrength;
varying float vV;
varying float vEdge;
varying float vLevel;
varying float vNear;
varying vec3 vW;
varying vec3 vCol;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  float along = smoothstep(0.0, 0.1, vV) * pow(1.0 - vV, 1.35);
  float edge = pow(vEdge, 1.7);
  // Slow rolling dust.
  float dust = 0.72 + 0.28 * sin(vW.x * 2.3 + uTime * 0.31) * sin(vW.y * 1.7 - uTime * 0.23) * sin(vW.z * 2.1 + uTime * 0.17);
  // Motes: one in a few hundred cells lit, drifting slowly down.
  vec3 c = vW * 11.0 + vec3(0.0, uTime * 0.5, 0.0);
  vec3 f = fract(c) - 0.5;
  float h = hash(floor(c));
  float mote = step(0.994, h) * smoothstep(0.2, 0.04, length(f.xy)) * (0.5 + 0.5 * sin(uTime * 2.0 + h * 60.0));
  float a = uStrength * vLevel * vNear * (along * edge * dust * 0.22 + mote * along * edge * 0.9);
  gl_FragColor = vec4(vCol * a, 1.0);
  #include <colorspace_fragment>
}
`;

const tmpU = new THREE.Vector3();
const tmpV = new THREE.Vector3();
const tmpA = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const SIDE = new THREE.Vector3(1, 0, 0);

/** Builds the geometry for a set of shafts: rings at both ends joined by smooth sides. */
export function shaftGeometry(list: ReadonlyArray<ShaftSpec>): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const av: number[] = [];
  const al: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (const s of list) {
    tmpA.subVectors(s.to, s.from).normalize();
    // Two axes across the shaft.
    tmpU.crossVectors(tmpA, Math.abs(tmpA.y) > 0.9 ? SIDE : UP).normalize();
    tmpV.crossVectors(tmpA, tmpU).normalize();
    c.set(s.colour).multiplyScalar(s.strength ?? 1);
    const base = pos.length / 3;
    const n = Math.max(3, s.sides);
    for (let end = 0; end < 2; end++) {
      const o = end ? s.to : s.from;
      const [ru, rv] = end ? s.r1 : s.r0;
      for (let k = 0; k <= n; k++) {
        // Square rings put their corners on the diagonals, so a window's shaft has flat sides.
        const t = (k / n) * Math.PI * 2 + (n === 4 ? Math.PI / 4 : 0);
        const cu = Math.cos(t) * (n === 4 ? Math.SQRT2 : 1);
        const sv = Math.sin(t) * (n === 4 ? Math.SQRT2 : 1);
        pos.push(o.x + tmpU.x * cu * ru + tmpV.x * sv * rv, o.y + tmpU.y * cu * ru + tmpV.y * sv * rv, o.z + tmpU.z * cu * ru + tmpV.z * sv * rv);
        col.push(c.r, c.g, c.b);
        av.push(end);
        al.push(s.light);
      }
    }
    for (let k = 0; k < n; k++) {
      const a0 = base + k, a1 = base + k + 1, b0 = base + n + 1 + k, b1 = base + n + 2 + k;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aV', new THREE.Float32BufferAttribute(av, 1));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(al, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class LightShafts {
  readonly mesh: THREE.Mesh;
  readonly uniforms = {
    uTime: { value: 0 },
    uStrength: { value: 1 },
    uLevel: { value: new Array<number>(SHAFT_LIGHTS).fill(1) },
  };

  constructor(list: ReadonlyArray<ShaftSpec>) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, vertexColors: true,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(shaftGeometry(list), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** Sets one light's level (0 off, 1 full). */
  level(i: number, v: number): void {
    if (i >= 0 && i < SHAFT_LIGHTS) this.uniforms.uLevel.value[i] = v;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** A downward cone under a ceiling fitting. */
export function lampShaft(x: number, z: number, top: number, colour: THREE.ColorRepresentation, light: number, wide = 2.2, strength = 1): ShaftSpec {
  return {
    from: new THREE.Vector3(x, top, z), to: new THREE.Vector3(x, 0.02, z),
    r0: [0.32, 0.32], r1: [wide, wide], sides: 10, colour, light, strength,
  };
}
