import * as THREE from 'three';
import { SENSE, type Danger } from '../systems/wolfLight';

/**
 * Danger, before it is seen: Sheru has the scent of it, and wavy marks stand round Raj on the side it
 * comes from, longer and brighter the nearer it is, and red and shivering when it is about to strike.
 * And over something worth having, a paw to show where Sheru is calling him.
 *
 * One flat picture about him that turns with the camera; the marks are drawn in its shader.
 */

const VERT = /* glsl */ `
uniform float uSize;
varying vec2 vP;
void main() {
  vP = position.xy;
  vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  v.xy += position.xy * uSize;
  gl_Position = projectionMatrix * v;
}`;
const FRAG = /* glsl */ `
#define MOST ${SENSE.most}
uniform vec3 uMark[MOST];
uniform float uTime;
varying vec2 vP;
void main() {
  float r = length(vP);
  if (r < 0.4 || r > 1.0) discard;
  float a = atan(vP.y, vP.x);
  vec3 sum = vec3(0.0);
  float dark = 0.0;
  for (int i = 0; i < MOST; i++) {
    float k = uMark[i].y;
    if (k <= 0.01) continue;
    float hot = uMark[i].z;
    float off = a - uMark[i].x;
    off = atan(sin(off), cos(off));
    // Three strokes side by side, the middle one longest, each a wave running outwards.
    for (int j = -1; j <= 1; j++) {
      float side = float(j);
      float mid = 1.0 - 0.32 * abs(side);
      float from = 0.5;
      float to = from + (0.16 + 0.3 * k) * mid;
      float wave = sin((r - uTime * (0.7 + hot)) * 46.0) * (0.018 + 0.012 * hot);
      float x = off * r - side * 0.125 - wave;
      float taper = smoothstep(from - 0.02, from + 0.05, r) * (1.0 - smoothstep(to - 0.09, to, r));
      float line = (1.0 - smoothstep(0.012, 0.026, abs(x))) * taper;
      float edge = (1.0 - smoothstep(0.02, 0.05, abs(x))) * taper;
      float on = min(1.0, k * 2.5);
      vec3 c = mix(vec3(1.0, 0.86, 0.45), vec3(1.0, 0.2, 0.1), hot);
      sum = max(sum, c * line * on * (0.8 + 0.4 * hot * sin(uTime * 30.0)));
      dark = max(dark, edge * on);
    }
  }
  if (dark < 0.01) discard;
  gl_FragColor = vec4(sum, dark * 0.62);
}`;

const PAW_FRAG = /* glsl */ `
uniform float uA, uTime;
varying vec2 vP;
float pad(vec2 p, vec2 at, vec2 r) { return 1.0 - smoothstep(0.86, 1.06, length((p - at) / r)); }
float paw(vec2 p) {
  float a = pad(p, vec2(0.0, -0.17), vec2(0.27, 0.21));
  a = max(a, pad(p, vec2(-0.34, 0.09), vec2(0.105, 0.15)));
  a = max(a, pad(p, vec2(0.34, 0.09), vec2(0.105, 0.15)));
  a = max(a, pad(p, vec2(-0.13, 0.28), vec2(0.11, 0.16)));
  return max(a, pad(p, vec2(0.13, 0.28), vec2(0.11, 0.16)));
}
void main() {
  float r = length(vP);
  float disc = 1.0 - smoothstep(0.68, 0.71, r);
  float rim = smoothstep(0.61, 0.64, r) * disc;
  float t = fract(uTime * 0.8);
  float pulse = (1.0 - smoothstep(0.0, 0.05, abs(r - 0.7 - t * 0.28))) * (1.0 - t);
  float on = paw(vP);
  vec3 gold = vec3(1.0, 0.76, 0.26);
  vec3 c = mix(vec3(0.07, 0.06, 0.08), gold, max(on, rim));
  float a = max(disc * 0.86, pulse) * uA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(gold, c, disc) * a, a);
}`;

/** Laid over the picture whatever stands in the way; the picture's own alpha (what is sky) is left alone. */
const OVER: THREE.ShaderMaterialParameters = {
  transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};

export class SenseMarks {
  private readonly mesh: THREE.Mesh;
  private readonly paw: THREE.Mesh;
  private readonly marks = Array.from({ length: SENSE.most }, () => new THREE.Vector3());
  private readonly u = { uSize: { value: 1 }, uTime: { value: 0 }, uMark: { value: this.marks } };
  private readonly pu = { uSize: { value: 0.3 }, uTime: { value: 0 }, uA: { value: 0 } };
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const plane = new THREE.PlaneGeometry(2, 2);
    this.mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...OVER, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u }));
    this.paw = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...OVER, vertexShader: VERT, fragmentShader: PAW_FRAG, uniforms: this.pu }));
    for (const m of [this.mesh, this.paw]) {
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 20;
      scene.add(m);
    }
  }

  /**
   * `list`: what is coming, in scene metres (x, z). `raj`: where he is. `far`: over his shoulder (the marks
   * go round his head) or from above (round the whole of him).
   */
  update(dt: number, time: number, list: ReadonlyArray<Danger>, ox: number, px: number, pz: number, camera: THREE.PerspectiveCamera, over: boolean): void {
    const at = this.mesh.position.set(px, over ? 1.58 : 0.95, pz);
    const d = camera.position.distanceTo(at);
    // The same size on the screen, near enough, wherever he is seen from.
    this.u.uSize.value = over ? d * Math.tan((camera.fov * Math.PI) / 360) * 0.36 : Math.max(1.5, d * Math.tan((camera.fov * Math.PI) / 360) * 0.3);
    this.u.uTime.value = time;
    camera.updateMatrixWorld();
    this.a.copy(at).applyMatrix4(camera.matrixWorldInverse);
    let on = false;
    for (let i = 0; i < SENSE.most; i++) {
      const m = this.marks[i]!;
      const z = list[i];
      if (z) {
        // Which way it is as the picture has it: across, and up the screen for further off.
        this.b.set(ox + z.x, over ? 1.0 : 0.95, -z.y).applyMatrix4(camera.matrixWorldInverse);
        const dx = this.b.x - this.a.x;
        const dy = over ? -(this.b.z - this.a.z) : this.b.y - this.a.y;
        m.x = Math.atan2(dy, dx);
        m.y += (0.25 + 0.75 * z.near - m.y) * Math.min(1, dt * 9);
        m.z += ((z.strike ? 1 : 0) - m.z) * Math.min(1, dt * 16);
      } else m.y = Math.max(0, m.y - dt * 4);
      on ||= m.y > 0.01;
    }
    this.mesh.visible = on;
  }

  /** The paw over what he has found, at (x, z); null: nothing. */
  call(dt: number, time: number, at: { x: number; z: number } | null, camera: THREE.PerspectiveCamera): void {
    const u = this.pu;
    u.uA.value += ((at ? 1 : 0) - u.uA.value) * Math.min(1, dt * 7);
    u.uTime.value = time;
    if (at) this.paw.position.set(at.x, 1.35 + Math.sin(time * 3) * 0.07, at.z);
    this.paw.visible = u.uA.value > 0.02;
    if (!this.paw.visible) return;
    const d = camera.position.distanceTo(this.paw.position);
    u.uSize.value = Math.min(1.1, d * Math.tan((camera.fov * Math.PI) / 360) * 0.085);
  }

  hide(): void {
    for (const m of this.marks) m.y = 0;
    this.pu.uA.value = 0;
    this.mesh.visible = this.paw.visible = false;
  }
}
