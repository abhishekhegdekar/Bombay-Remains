import * as THREE from 'three';

/**
 * Reading potholes from a low eye.
 *
 * From the top view a pothole is a dark blot seen square on. From the chase or cockpit view the
 * same blot lies almost edge-on 20 m down the road: it shrinks to a sliver the colour of the
 * asphalt round it and is gone. Real potholes read at that angle because their broken lip catches
 * the light and the hole behind it falls into shadow.
 *
 * So in the low views every pothole and puddle gets one more decal on top: a ragged pale lip and
 * a darker hollow inside it (a puddle's lip catches the sky, a little blue), stretched a touch
 * along the road against the foreshortening. Past the car and into the fog it fades out; in the
 * stretch where you have to decide (about 12 to 40 m ahead) the lip brightens slightly and breathes.
 *
 * One instanced draw, unlit, premultiplied alpha. Hit boxes are untouched.
 */
export const HAZARD_MAX = 64;

const VERT = /* glsl */ `
varying vec2 vUv;
varying float vDepth;
varying vec3 vInst;
void main() {
  vUv = uv;
  vInst = instanceColor;
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform float uOn;
uniform float uFar;
uniform float uRim;
uniform float uTime;
varying vec2 vUv;
varying float vDepth;
varying vec3 vInst;
void main() {
  vec2 q = (vUv - 0.5) * 2.0;
  float d = length(q);
  float seed = vInst.b * 40.0;
  float a = atan(q.y, q.x);
  // A ragged edge: a few lumps and chips, different for every hole.
  float e = d + 0.05 * sin(a * 5.0 + seed) + 0.035 * sin(a * 11.0 + seed * 1.7) + 0.02 * sin(a * 23.0 + seed * 3.1);
  float hollow = (1.0 - smoothstep(0.4, 0.75, e)) * 0.6;
  float lip = smoothstep(0.6, 0.74, e) * (1.0 - smoothstep(0.88, 1.0, e));
  // Where you decide: brighter, breathing slowly.
  float zone = smoothstep(9.0, 14.0, vDepth) * (1.0 - smoothstep(34.0, 46.0, vDepth));
  float lipK = lip * (0.85 + zone * (0.3 + 0.12 * sin(uTime * 4.0 + seed)));
  vec3 lipCol = mix(vec3(0.86, 0.82, 0.74), vec3(0.72, 0.84, 0.96), vInst.g) * uRim;
  float fade = uOn * vInst.r * smoothstep(3.0, 7.0, vDepth) * (1.0 - smoothstep(uFar * 0.55, uFar * 0.9, vDepth));
  float alpha = clamp(max(hollow, lipK * 0.9), 0.0, 1.0) * fade;
  gl_FragColor = vec4(lipCol * min(1.0, lipK) * 0.9 * fade, alpha);
  #include <colorspace_fragment>
}
`;

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpC = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export class HazardMarks {
  readonly mesh: THREE.InstancedMesh;
  readonly uniforms = {
    uOn: { value: 0 },
    uFar: { value: 120 },
    uRim: { value: 1 },
    uTime: { value: 0 },
  };
  private n = 0;

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms,
      transparent: true, depthWrite: false, premultipliedAlpha: true,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, HAZARD_MAX);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(HAZARD_MAX * 3), 3);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  begin(): void {
    this.n = 0;
  }

  /**
   * One hole at road (x, z), `w` across and `h` along the road (metres, the obstacle's size).
   * `stretch` lengthens it along the road; `puddle` gives it a wet, sky-coloured lip.
   */
  add(x: number, z: number, w: number, h: number, stretch: number, puddle: boolean, seed: number, strength = 1): void {
    if (this.n >= HAZARD_MAX) return;
    tmpP.set(x, 0.04, z);
    tmpQ.setFromAxisAngle(UP, 0);
    tmpS.set(w * 1.12, 1, h * 1.12 * stretch);
    this.mesh.setMatrixAt(this.n, tmpM.compose(tmpP, tmpQ, tmpS));
    this.mesh.setColorAt(this.n, tmpC.setRGB(strength, puddle ? 1 : 0, (seed % 97) / 97));
    this.n++;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0 && this.uniforms.uOn.value > 0.001;
    if (this.n) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  get count(): number {
    return this.n;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
