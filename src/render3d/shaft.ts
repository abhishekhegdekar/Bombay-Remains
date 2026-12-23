import * as THREE from 'three';

/** A shaft of light from a big lamp, `lens` metres wide where it leaves it. It is laid on what is behind it, and leaves the picture's alpha alone. */
export class Shaft {
  readonly mesh: THREE.Mesh;
  private readonly u = { uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3(0, 0, -100) }, uLens: { value: 0 }, uWide: { value: 14 }, uTone: { value: new THREE.Color() }, uK: { value: 0 } };

  constructor(lens = 0.62) {
    this.u.uLens.value = lens;
    // A soft strip that always lies flat to the eye: from beside it a shaft, from behind it a haze.
    const g = new THREE.PlaneGeometry(2, 1, 10, 36).translate(0, 0.5, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: this.u,
      vertexShader: /* glsl */ `
uniform vec3 uFrom; uniform vec3 uTo; uniform float uLens; uniform float uWide; varying vec2 vAt;
void main() {
  // (Closer together near the lens, where it widens fastest on the screen.)
  float along = position.y * position.y;
  vAt = vec2(position.x, along);
  vec3 p = mix(uFrom, uTo, along);
  vec3 side = normalize(cross(uTo - uFrom, cameraPosition - p));
  p += side * position.x * mix(uLens, uWide * 1.25, along);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform vec3 uTone; uniform float uK; varying vec2 vAt;
void main() {
  float across = exp(-vAt.x * vAt.x * 3.2) * (1.0 - vAt.x * vAt.x);
  float a = uK * (0.62 * pow(1.0 - vAt.y, 5.0) + 0.3 - 0.16 * vAt.y) * smoothstep(0.0, 0.01, vAt.y) * (1.0 - smoothstep(0.86, 1.0, vAt.y));
  gl_FragColor = vec4(uTone * a * across, 1.0);
}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.userData.backdrop = true;
  }

  set(from: THREE.Vector3, to: THREE.Vector3, wide: number, tone: THREE.Color, k: number): void {
    this.u.uFrom.value.copy(from);
    this.u.uTo.value.copy(to);
    this.u.uWide.value = wide;
    this.u.uTone.value.copy(tone);
    this.u.uK.value = k;
    this.mesh.visible = k > 0.002;
  }
}
