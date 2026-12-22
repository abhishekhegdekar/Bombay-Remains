import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * A soft bloom for High: light spills gently from lamps, fires, windows and the sky round the sun.
 *
 * The picture's bright parts are taken at a quarter size, halved three times and added back up
 * again, each step a few wide taps. The whole chain shades fewer pixels than an eighth of the
 * screen, and gives a wide, smooth glow with no box edges. (Ultra keeps its own, finer bloom.)
 */

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Only what is already near white on screen, eased in so nothing pops as it brightens. */
const BRIGHT = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uPx;
varying vec2 vUv;
vec3 lit(vec2 at) {
  vec3 c = texture2D(tSrc, at).rgb;
  float m = max(c.r, max(c.g, c.b));
  return c * smoothstep(0.68, 1.0, m);
}
void main() {
  gl_FragColor = vec4((lit(vUv + uPx) + lit(vUv - uPx) + lit(vUv + vec2(uPx.x, -uPx.y)) + lit(vUv + vec2(-uPx.x, uPx.y))) * 0.25, 1.0);
}
`;

const DOWN = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uPx;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + uPx).rgb + texture2D(tSrc, vUv - uPx).rgb;
  c += texture2D(tSrc, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tSrc, vUv + vec2(-uPx.x, uPx.y)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}
`;

const UP = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uPx;
varying vec2 vUv;
void main() {
  vec2 h = uPx * 0.5;
  vec3 c = texture2D(tSrc, vUv + vec2(-uPx.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(uPx.x, 0.0)).rgb;
  c += texture2D(tSrc, vUv + vec2(0.0, uPx.y)).rgb + texture2D(tSrc, vUv + vec2(0.0, -uPx.y)).rgb;
  c += 2.0 * (texture2D(tSrc, vUv + h).rgb + texture2D(tSrc, vUv - h).rgb);
  c += 2.0 * (texture2D(tSrc, vUv + vec2(h.x, -h.y)).rgb + texture2D(tSrc, vUv + vec2(-h.x, h.y)).rgb);
  gl_FragColor = vec4(c / 12.0, 1.0);
}
`;

const LEVELS = 4;

export class SoftBloom {
  private readonly targets: THREE.WebGLRenderTarget[] = [];
  private readonly mats: THREE.ShaderMaterial[];
  private readonly quad: FullScreenQuad;
  private w = 0;
  private h = 0;

  constructor() {
    for (let i = 0; i < LEVELS; i++) this.targets.push(new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, generateMipmaps: false }));
    const mat = (fragmentShader: string, add = false): THREE.ShaderMaterial => new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader, uniforms: { tSrc: { value: null }, uPx: { value: new THREE.Vector2() } },
      depthTest: false, depthWrite: false, toneMapped: false,
      ...(add ? { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : {}),
    });
    this.mats = [mat(BRIGHT), mat(DOWN), mat(UP, true)];
    this.quad = new FullScreenQuad(this.mats[0]);
  }

  /** The glow of a picture `w` by `h`, as a small texture to add over it. Leaves the target set. */
  run(gl: THREE.WebGLRenderer, src: THREE.Texture, w: number, h: number): THREE.Texture {
    const t = this.targets;
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      t.forEach((x, i) => x.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2))));
    }
    this.pass(gl, 0, src, w, h, t[0]!);
    for (let i = 1; i < LEVELS; i++) this.pass(gl, 1, t[i - 1]!.texture, t[i - 1]!.width, t[i - 1]!.height, t[i]!);
    for (let i = LEVELS - 1; i > 0; i--) this.pass(gl, 2, t[i]!.texture, t[i]!.width, t[i]!.height, t[i - 1]!);
    return t[0]!.texture;
  }

  private pass(gl: THREE.WebGLRenderer, k: number, src: THREE.Texture, w: number, h: number, to: THREE.WebGLRenderTarget): void {
    const m = this.mats[k]!;
    m.uniforms.tSrc!.value = src;
    (m.uniforms.uPx!.value as THREE.Vector2).set(1 / w, 1 / h);
    this.quad.material = m;
    gl.setRenderTarget(to);
    this.quad.render(gl);
  }

  dispose(): void {
    for (const t of this.targets) t.dispose();
    for (const m of this.mats) m.dispose();
    this.quad.dispose();
  }
}
