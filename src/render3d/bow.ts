import * as THREE from 'three';

/**
 * A rainbow: some 42 degrees round the point straight across from the sun, wherever it is looked at from,
 * so it always stands where a real one would. It is drawn on a ring a set way off, and the hills
 * nearer than that hide it. `spray` says where in the world there is water in the air to make it from.
 */
export class Bow {
  readonly mesh: THREE.Mesh;
  /** 0 none to 1 as bright as they get. */
  readonly strength = { value: 0 };
  private readonly away = new THREE.Vector3();

  /** `far`: metres off. `spray`: the middle of the wet air (x, z), and how far out from it there is any. */
  constructor(private readonly far: number, spray: readonly [x: number, z: number, r: number]) {
    const inner = Math.tan((39.6 * Math.PI) / 180);
    const outer = Math.tan((43.2 * Math.PI) / 180);
    const geo = new THREE.RingGeometry(inner, outer, 96, 1);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      // Light laid on light; the picture's alpha is left alone (it says what is sky).
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { uK: this.strength, uR: { value: new THREE.Vector2(inner, outer) }, uSpray: { value: new THREE.Vector3(...spray) } },
      vertexShader: /* glsl */ `
varying float vR; varying vec3 vAt;
void main() {
  vR = length(position.xy);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vAt = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fragmentShader: /* glsl */ `
uniform float uK; uniform vec2 uR; uniform vec3 uSpray;
varying float vR; varying vec3 vAt;
void main() {
  // Violet inside to red outside.
  float k = (vR - uR.x) / (uR.y - uR.x);
  vec3 c = vec3(
    smoothstep(0.52, 0.8, k) + 0.4 * smoothstep(0.24, 0.1, k),
    smoothstep(0.3, 0.52, k) * smoothstep(0.86, 0.62, k),
    smoothstep(0.52, 0.28, k));
  float edge = smoothstep(0.02, 0.2, k) * smoothstep(0.98, 0.84, k);
  float wet = smoothstep(uSpray.z, uSpray.z * 0.35, distance(vAt.xz, uSpray.xy));
  gl_FragColor = vec4(c * edge * wet * uK * 0.2, 1.0);
}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.scale.setScalar(far);
    this.mesh.userData.backdrop = true;
  }

  /** `sun`: towards the sun. */
  update(camera: THREE.Camera, sun: THREE.Vector3): void {
    this.mesh.visible = this.strength.value > 0.003;
    this.away.copy(sun).normalize().multiplyScalar(-1);
    this.mesh.position.copy(camera.position).addScaledVector(this.away, this.far);
    this.mesh.lookAt(camera.position);
  }
}
