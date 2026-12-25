import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { raySun } from './air';
import { SoftBloom } from './bloom';

/**
 * Light shafts from the sun, for High and Ultra: the sky's light smeared away from the sun across
 * the picture, so trees, towers and ridges cut it into rays.
 *
 * Which pixels are sky comes free: the sky dome writes alpha 0 and everything drawn over it writes
 * alpha 1 (smoke and glows fall in between), so there is no mask pass and no depth copy, and a
 * white car can never glow. The work is done at a quarter of the size in two short blurs, which
 * together look like one long one. The last step adds the rays and sets alpha back to 1.
 *
 * It runs only while the sun is ahead of the camera and the scene asks for rays (`setAir`).
 */

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const MASK = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uSun;
uniform float uAspect;
varying vec2 vUv;
void main() {
  vec4 s = texture2D(tSrc, vUv);
  vec2 d = (vUv - uSun) * vec2(uAspect, 1.0);
  float near = exp(-dot(d, d) * 1.6);
  gl_FragColor = vec4(s.rgb * s.rgb * (1.0 - s.a) * near, 1.0);
}
`;

const BLUR = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uSun;
uniform float uReach;
varying vec2 vUv;
void main() {
  vec2 stride = (uSun - vUv) * uReach / 10.0;
  // A quarter-step of noise hides the banding between samples.
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  float w = 1.0;
  float total = 0.0;
  for (int i = 0; i < 10; i++) {
    vec2 at = vUv + stride * (float(i) + n);
    sum += texture2D(tSrc, at).rgb * w;
    total += w;
    w *= 0.93;
  }
  gl_FragColor = vec4(sum / total, 1.0);
}
`;

const ADD = /* glsl */ `
uniform sampler2D tSrc;
uniform vec3 uColour;
uniform float uStrength;
varying vec2 vUv;
void main() { gl_FragColor = vec4(min(texture2D(tSrc, vUv).rgb * uColour * uStrength, 1.0), 1.0); }
`;

/** The finished picture on the screen: the scene, and the light over it as a screen blend, so nothing pale blows out. */
const WHOLE = /* glsl */ `
uniform sampler2D tSrc;
uniform sampler2D tRays;
uniform vec3 uColour;
uniform float uStrength;
uniform sampler2D tBloom;
uniform float uBloom;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tBloom, vUv).rgb * uBloom;
  if (uStrength > 0.0) c += texture2D(tRays, vUv).rgb * uColour * uStrength;
  c = min(c, 1.0);
  gl_FragColor = vec4(c + texture2D(tSrc, vUv).rgb * (1.0 - c), 1.0);
}
`;

const step = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

const ahead = new THREE.Vector3();
const at = new THREE.Vector3();

/**
 * Where the sun sits in the picture (0..1 each way, outside that when off screen) and how much of
 * its light reaches the lens: 1 looking at it, 0 from about 80 degrees off. Null when there are no
 * rays to draw.
 */
export function sunOnScreen(camera: THREE.Camera, dir: THREE.Vector3, out: THREE.Vector2): number {
  camera.getWorldDirection(ahead);
  const facing = ahead.dot(dir);
  const k = THREE.MathUtils.smoothstep(facing, 0.2, 0.75);
  if (k <= 0) return 0;
  at.setFromMatrixPosition(camera.matrixWorld).add(dir).project(camera);
  out.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5);
  // Far off screen the smear is too long to read as rays: fade it out.
  const off = Math.max(Math.abs(at.x), Math.abs(at.y)) - 1;
  return k * (1 - THREE.MathUtils.smoothstep(off, 0.2, 1.6));
}

/** How much of the bloom is added on High: full at night and indoors, less under a pale sunlit sky. */
const BLOOM = 0.3;
const BLOOM_SUNLIT = 0.15;

export class GodRays {
  private bloom: SoftBloom | null = null;
  private readonly a: THREE.WebGLRenderTarget;
  private readonly b: THREE.WebGLRenderTarget;
  private readonly sun = new THREE.Vector2();
  private readonly mask = step(MASK, { tSrc: { value: null }, uSun: { value: this.sun }, uAspect: { value: 1 } });
  private readonly blur = step(BLUR, { tSrc: { value: null }, uSun: { value: this.sun }, uReach: { value: 0 } });
  private readonly add = step(
    ADD,
    { tSrc: { value: null }, uColour: { value: raySun.colour }, uStrength: { value: 0 } },
    // Screen blend, so rays never blow out a pale sky; alpha goes back to 1.
    { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor },
  );
  private readonly whole = step(WHOLE, { tSrc: { value: null }, tRays: { value: null }, uColour: { value: raySun.colour }, uStrength: { value: 0 }, tBloom: { value: null }, uBloom: { value: 0 } });
  private readonly quad = new FullScreenQuad(this.mask);

  constructor() {
    const opts = { depthBuffer: false, generateMipmaps: false };
    this.a = new THREE.WebGLRenderTarget(4, 4, opts);
    this.b = new THREE.WebGLRenderTarget(4, 4, opts);
  }

  /** How strong this frame's rays are; 0 means nothing to draw. Call before the scene is drawn. */
  aim(camera: THREE.Camera): number {
    return raySun.strength > 0.01 ? raySun.strength * sunOnScreen(camera, raySun.dir, this.sun) : 0;
  }

  /**
   * The picture `src`, put on the screen with its rays (if any) and a soft bloom, in one pass: the dots on
   * the screen are written once and never read back.
   */
  toScreen(gl: THREE.WebGLRenderer, src: THREE.Texture, w: number, h: number, strength: number): void {
    const clear = gl.autoClear;
    gl.autoClear = false;
    this.bloom ??= new SoftBloom();
    const u = this.whole.uniforms;
    u.tBloom!.value = this.bloom.run(gl, src, w, h);
    u.uBloom!.value = raySun.strength > 0 ? BLOOM_SUNLIT : BLOOM;
    if (strength > 0) this.smear(gl, src, w, h);
    u.tRays!.value = this.a.texture;
    u.uStrength!.value = strength;
    this.pass(gl, this.whole, src, null);
    gl.autoClear = clear;
  }

  /** Adds the rays to a picture in a target (the Ultra chain). */
  over(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, strength: number): void {
    const clear = gl.autoClear;
    gl.autoClear = false;
    this.smear(gl, target.texture, target.width, target.height);
    this.add.uniforms.uStrength!.value = strength;
    this.pass(gl, this.add, this.a.texture, target);
    gl.setRenderTarget(null);
    gl.autoClear = clear;
  }

  /** The sky's light near the sun, smeared away from it, into `a`. */
  private smear(gl: THREE.WebGLRenderer, src: THREE.Texture, w: number, h: number): void {
    const qw = Math.max(1, w >> 2);
    const qh = Math.max(1, h >> 2);
    if (this.a.width !== qw || this.a.height !== qh) {
      this.a.setSize(qw, qh);
      this.b.setSize(qw, qh);
    }
    this.mask.uniforms.uAspect!.value = w / h;
    this.pass(gl, this.mask, src, this.a);
    this.blur.uniforms.uReach!.value = 0.85;
    this.pass(gl, this.blur, this.a.texture, this.b);
    this.blur.uniforms.uReach!.value = 0.1;
    this.pass(gl, this.blur, this.b.texture, this.a);
  }

  private pass(gl: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, src: THREE.Texture, to: THREE.WebGLRenderTarget | null): void {
    mat.uniforms.tSrc!.value = src;
    this.quad.material = mat;
    gl.setRenderTarget(to);
    this.quad.render(gl);
  }

  dispose(): void {
    this.a.dispose();
    this.b.dispose();
    this.bloom?.dispose();
    for (const m of [this.mask, this.blur, this.add, this.whole]) m.dispose();
    this.quad.dispose();
  }
}
