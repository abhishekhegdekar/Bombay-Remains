import * as THREE from 'three';

/**
 * Potholes as real holes in the road.
 *
 * The road is one flat plane, so a hole cannot be cut into it. Instead every pothole and puddle is
 * a single decal whose shader marches the view ray down into a bowl of known depth (parallax
 * occlusion). Seen from the chase or cockpit eye the near wall drops out of sight and the far wall
 * rises into view, lit by the sun on one side and in shade on the other, the way a real hole reads
 * 20 m down the road. From the top view the same decal shows the floor, the walls in light and
 * shade, and a ring of crumbled asphalt round the lip.
 *
 * Every hole gets its own ragged outline, depth and amount of water from its seed. One instanced
 * draw for all of them, lit by the scene (Lambert), fogged, and graded like everything else.
 * Hit boxes are untouched: the drawn hole is the obstacle's size.
 */
export const HOLE_MAX = 64;
/** The drawn hole as a share of the obstacle's size (the hit box is 0.78 of it). */
export const HOLE_DRAWN = 0.92;
/** How far the crumbled apron reaches past the lip, as a share of the hole's size. */
export const APRON = 1.38;

export type HoleKind = 'small' | 'large' | 'puddle';
const KIND_CODE: Record<HoleKind, number> = { small: 0, large: 1, puddle: 2 };

const VERT_HEAD = /* glsl */ `
attribute vec4 aHole;
varying vec4 vHole;
varying vec3 vPW;
varying vec2 vHoleUv;
`;

const VERT_BODY = /* glsl */ `
vHole = aHole;
vHoleUv = uv;
#ifdef USE_INSTANCING
vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
`;

const FRAG_HEAD = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uSky;
uniform float uTime;
uniform float uLowView;
varying vec4 vHole;
varying vec3 vPW;
varying vec2 vHoleUv;

float hHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hHash(i), hHash(i + vec2(1.0, 0.0)), f.x), mix(hHash(i + vec2(0.0, 1.0)), hHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Distance from the centre in units of this hole's ragged radius: 1 is the lip.
float holeE(vec2 p, float s) {
  float a = atan(p.y, p.x);
  float r = 0.86 + 0.08 * sin(a * 2.0 + s) + 0.05 * sin(a * 3.0 + s * 1.9) + 0.03 * sin(a * 7.0 + s * 3.3) + 0.016 * sin(a * 13.0 + s * 5.1);
  return length(p) / r;
}
// Depth below the road (metres) at p: steep broken walls, a lumpy floor.
float holeDepth(vec2 p, float s, float D) {
  float e = holeE(p, s);
  float wall = 1.0 - smoothstep(0.58, 1.0, e);
  float lumps = 0.82 + 0.18 * hNoise(p * 3.1 + s);
  return D * wall * lumps;
}
`;

const FRAG_BODY = /* glsl */ `
{
  vec2 half_ = vHole.xy;
  float seed = vHole.z;
  float kind = vHole.w;
  float puddle = step(1.5, kind);
  float D = kind > 0.5 && kind < 1.5 ? 0.15 : (puddle > 0.5 ? 0.07 : 0.11);
  vec2 p0 = (vHoleUv - 0.5) * 2.0 * ${APRON.toFixed(2)};
  vec3 R = normalize(vPW - cameraPosition);
  float down = max(-R.y, 0.08);
  // Hole-space step per metre of depth. p.y grows toward -Z (the far side of the hole).
  vec2 dp = vec2(R.x / half_.x, -R.z / half_.y) / down;
  // March the ray down into the bowl; refine the crossing once.
  const int STEPS = 20;
  float dStep = D / float(STEPS);
  float d = 0.0;
  vec2 p = p0;
  float prevGap = -holeDepth(p0, seed, D);
  for (int i = 0; i < STEPS; i++) {
    if (prevGap >= 0.0) break;
    float nd = d + dStep;
    vec2 np = p0 + dp * nd;
    float gap = nd - holeDepth(np, seed, D);
    if (gap >= 0.0) {
      float k = prevGap / (prevGap - gap);
      d = mix(d, nd, k);
      p = p0 + dp * d;
      prevGap = 0.0;
      break;
    }
    d = nd; p = np; prevGap = gap;
  }
  float e0 = holeE(p0, seed);
  float e = holeE(p, seed);

  // Normal of the bowl where the ray landed, from the depth gradient.
  float ex = 0.03;
  float gx = (holeDepth(p + vec2(ex, 0.0), seed, D) - holeDepth(p - vec2(ex, 0.0), seed, D)) / (2.0 * ex * half_.x);
  float gz = (holeDepth(p + vec2(0.0, ex), seed, D) - holeDepth(p - vec2(0.0, ex), seed, D)) / (2.0 * ex * half_.y);
  // Depth grows downward, so the surface height is -depth: normal = (dDepth/dx, 1, -dDepth/dz).
  vec3 n = normalize(vec3(gx, 1.0, -gz));
  float sunK = clamp(dot(n, normalize(uSun)), 0.0, 1.0);
  float flatK = clamp(dot(vec3(0.0, 1.0, 0.0), normalize(uSun)), 0.05, 1.0);
  float light = clamp(sunK / flatK, 0.35, 1.35);

  float depthK = d / D;
  // Colours are linear: the road round a hole is about 0.05.
  vec2 pm = p * half_;
  float grain = hNoise(pm * 7.0 + seed) * 0.6 + hNoise(pm * 19.0 - seed) * 0.4;

  // Broken asphalt in the walls: dark binder with layers, lighter stone where it crumbled.
  vec3 wallCol = mix(vec3(0.030, 0.028, 0.028), vec3(0.085, 0.078, 0.07), smoothstep(0.45, 0.9, grain));
  wallCol *= 0.85 + 0.2 * sin(d * 150.0 + grain * 2.0);
  // Packed mud and loose gravel on the floor, darker the deeper it sits.
  vec3 floorCol = mix(vec3(0.016, 0.013, 0.011), vec3(0.045, 0.038, 0.03), grain);
  floorCol = mix(floorCol, vec3(0.09, 0.085, 0.08), smoothstep(0.7, 0.8, hNoise(pm * 26.0 + seed * 3.0)) * 0.8);
  float wallness = smoothstep(0.5, 0.85, e) * (1.0 - smoothstep(0.98, 1.02, e));
  vec3 col = mix(floorCol, wallCol, wallness);
  float ao = 1.0 - 0.55 * depthK;
  col *= light * ao;
  // The broken top edge of the asphalt layer catches the light all round the hole.
  float lip = smoothstep(0.9, 0.97, e) * (1.0 - smoothstep(0.985, 1.01, e));
  col = mix(col, vec3(0.085, 0.08, 0.075) * clamp(light, 0.6, 1.3), lip * 0.8);

  // Water lies in the bottom of puddles and of some holes, and mirrors the sky.
  float wet = max(puddle, step(0.62, fract(seed * 0.137)));
  float level = D * mix(0.62, 0.22, puddle);
  float inWater = wet * step(D - level, d) * step(e, 0.9);
  if (inWater > 0.5) {
    float fres = 0.12 + 0.8 * pow(1.0 - down, 4.0);
    float rip = 0.03 * sin(uTime * 2.3 + (p.x * half_.x + p.y * half_.y) * 9.0 + seed);
    vec3 murk = vec3(0.018, 0.016, 0.013);
    col = mix(murk, uSky, clamp(fres + rip, 0.0, 1.0));
  }

  // The apron: crumbled, lighter asphalt round the lip, a few chips and hairline cracks.
  float outside = step(1.0, e0) * step(prevGap, 0.0001) * step(d, 0.0001);
  float apron = 1.0 - smoothstep(1.0, ${APRON.toFixed(2)} * 0.97, e0);
  float chip = smoothstep(0.74, 0.8, hNoise(p0 * half_ * 6.0 + seed * 2.0)) * (1.0 - smoothstep(1.0, 1.16, e0));
  float crackA = atan(p0.y, p0.x) * 3.0 + seed;
  float crack = (1.0 - smoothstep(0.0, 0.08, abs(fract(crackA * 0.5 + hNoise(p0 * 2.0 + seed) * 0.6) - 0.5))) * step(0.6, hNoise(vec2(floor(crackA), seed)));
  vec3 apronCol = mix(vec3(0.03, 0.028, 0.03), vec3(0.11, 0.105, 0.1), chip);
  apronCol = mix(apronCol, vec3(0.008), crack * 0.8);
  float apronA = apron * (0.28 + 0.5 * chip + 0.45 * crack) * (1.0 - puddle * 0.6);
  // A wet rim darkens round a puddle.
  apronCol = mix(apronCol, vec3(0.012, 0.012, 0.014), puddle);
  apronA = max(apronA, puddle * apron * 0.45);

  col = mix(col, apronCol, outside);
  float alpha = mix(1.0, apronA, outside);
  // Low eyes read the lip by the light it catches: lift the sunlit far wall a little.
  col *= 1.0 + uLowView * 0.25 * wallness * step(0.0, n.z) * (1.0 - outside);
  diffuseColor.rgb = col;
  diffuseColor.a *= alpha;
}
`;

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class PotholeDecals {
  readonly mesh: THREE.InstancedMesh;
  readonly uniforms = {
    uSun: { value: new THREE.Vector3(0.3, 0.85, 0.42) },
    uSky: { value: new THREE.Color('#a9c3d6') },
    uTime: { value: 0 },
    uLowView: { value: 0 },
  };
  private readonly hole: THREE.InstancedBufferAttribute;
  private n = 0;

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.hole = new THREE.InstancedBufferAttribute(new Float32Array(HOLE_MAX * 4), 4);
    this.hole.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aHole', this.hole);
    const mat = new THREE.MeshLambertMaterial({
      color: '#ffffff', transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_BODY}`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
        .replace('#include <map_fragment>', `#include <map_fragment>\n${FRAG_BODY}`);
    };
    mat.customProgramCacheKey = () => 'pothole-pom-1';
    this.mesh = new THREE.InstancedMesh(geo, mat, HOLE_MAX);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
  }

  begin(): void {
    this.n = 0;
  }

  /** One hole at road (x, z), `w` across and `h` along the road (metres, the obstacle's drawn size). */
  add(x: number, z: number, w: number, h: number, kind: HoleKind, seed: number): void {
    if (this.n >= HOLE_MAX) return;
    tmpP.set(x, 0.034, z);
    tmpQ.setFromAxisAngle(UP, 0);
    tmpS.set(w * APRON, 1, h * APRON);
    this.mesh.setMatrixAt(this.n, tmpM.compose(tmpP, tmpQ, tmpS));
    // Seeds spread over a few radians so outlines differ.
    this.hole.setXYZW(this.n, w / 2, h / 2, ((seed * 2.399) % 6.283) + 0.5, KIND_CODE[kind]);
    this.n++;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.hole.needsUpdate = true;
    }
  }

  get count(): number {
    return this.n;
  }

  /** The hole data of instance `i`: half width, half length, seed, kind code. */
  holeAt(i: number): [number, number, number, number] {
    return [this.hole.getX(i), this.hole.getY(i), this.hole.getZ(i), this.hole.getW(i)];
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
