import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { clearAir, skyAlpha } from './air';
import { GodRays } from './godrays';
import { sendSome, shadersPending } from './warm';

/** The sun's light shafts, added to the finished scene before the passes that follow it. */
class RayPass extends Pass {
  draw: ((target: THREE.WebGLRenderTarget) => void) | null = null;
  constructor() {
    super();
    this.needsSwap = false;
  }
  override render(_gl: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    this.draw?.(read);
  }
}

/**
 * A camera's soft background behind the people of a story scene: whatever is well beyond the focus
 * blurs a little more with every metre. The people in front never bleed into it, because only
 * points that are themselves behind the focus are averaged.
 */
class SoftFar extends Pass {
  focus = 0;
  private readonly quad: FullScreenQuad;
  private readonly mat: THREE.ShaderMaterial;
  /**
   * Drawn aside and copied back: the chain's other buffer is the one whose depth this reads, and a
   * buffer can't be read and written at once.
   */
  private readonly aside = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly copy = new FullScreenQuad(new THREE.ShaderMaterial({ ...CopyShader, uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), depthTest: false, depthWrite: false, toneMapped: false }));

  constructor(depth: THREE.Texture) {
    super();
    this.needsSwap = false;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tPic: { value: null }, tDepth: { value: depth }, uNear: { value: 0.1 }, uFar: { value: 400 }, uFocus: { value: 5 }, uPx: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 vAt;\nvoid main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        varying vec2 vAt;
        uniform sampler2D tPic, tDepth;
        uniform float uNear, uFar, uFocus;
        uniform vec2 uPx;
        float blurAt(vec2 p) {
          float d = uNear * uFar / (uFar - texture2D(tDepth, p).x * (uFar - uNear));
          return smoothstep(uFocus + 1.6, uFocus * 2.0 + 16.0, d);
        }
        void main() {
          vec4 c = texture2D(tPic, vAt);
          float b = blurAt(vAt);
          if (b < 0.02) { gl_FragColor = c; return; }
          vec3 sum = c.rgb;
          float n = 1.0;
          for (int i = 0; i < 22; i++) {
            float k = float(i) + 0.5;
            float a = k * 2.399963;
            vec2 p = vAt + vec2(cos(a), sin(a)) * sqrt(k / 22.0) * uPx * b;
            vec3 s = texture2D(tPic, p).rgb;
            // Lamps stay bright discs instead of fading out.
            float w = min(1.0, blurAt(p) * 4.0) * (1.0 + 3.0 * pow(max(s.r, max(s.g, s.b)), 6.0));
            sum += s * w;
            n += w;
          }
          gl_FragColor = vec4(sum / n, c.a);
        }`,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  override setSize(w: number, h: number): void {
    // A disc about one part in ninety of the picture's height.
    (this.mat.uniforms.uPx!.value as THREE.Vector2).set(h / 90 / w, 1 / 90);
    this.aside.setSize(w, h);
  }

  aim(camera: THREE.Camera, focus: number): void {
    const c = camera as THREE.PerspectiveCamera;
    this.enabled = focus > 0;
    this.mat.uniforms.uNear!.value = c.near;
    this.mat.uniforms.uFar!.value = c.far;
    this.mat.uniforms.uFocus!.value = focus;
  }

  override render(gl: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    this.mat.uniforms.tPic!.value = read.texture;
    gl.setRenderTarget(this.aside);
    this.quad.render(gl);
    (this.copy.material as THREE.ShaderMaterial).uniforms.tDiffuse!.value = this.aside.texture;
    gl.setRenderTarget(read);
    this.copy.render(gl);
  }

  override dispose(): void {
    this.mat.dispose();
    this.quad.dispose();
    (this.copy.material as THREE.Material).dispose();
    this.copy.dispose();
    this.aside.dispose();
  }
}

/**
 * Creases are for what is near: a corner's shade is a metre and a half wide, less than a dot far off, where
 * all it did was speckle the skyline and the sea. It fades out by 80 m, and nothing is worked out beyond.
 * The place of each dot is taken from the middle of the depth picture's dot it reads, so that shading drawn
 * at half the size doesn't take flat ground for a slope.
 */
function nearShadeOnly(mat: THREE.ShaderMaterial): void {
  mat.defines.FRAGMENT_OUTPUT = 'vec4(vec3(mix(ao, 1.0, smoothstep(45.0, 80.0, -viewPos.z))), 1.0)';
  const swap = (from: string, to: string): void => {
    if (!mat.fragmentShader.includes(from)) throw new Error(`three.js changed its shader: ${from}`);
    mat.fragmentShader = mat.fragmentShader.replace(from, to);
  };
  swap('float depth = getDepth(vUv.xy);', 'vec2 depthSize = vec2(textureSize(tDepth, 0));\nvec2 at = (floor(vUv * depthSize) + 0.5) / depthSize;\nfloat depth = getDepth(at);');
  swap('vec3 viewPos = getViewPosition(vUv, depth);', 'vec3 viewPos = getViewPosition(at, depth);\nif (viewPos.z < -80.0) discard;');
  swap('vec3 viewNormal = getViewNormal(vUv);', 'vec3 viewNormal = getViewNormal(at);');
}

/**
 * The Ultra profile's finish, for desktops with power to spare: deep ambient occlusion in creases
 * and under things, a glow round lamps and fires (a high threshold, so floodlit stone never
 * blows out), a soft background behind people who talk, and SMAA for clean edges. The colour grade is already in the materials (grade.ts).
 *
 * All four scene renderers (drives, story sets, on foot, cut scenes) share one WebGLRenderer and
 * draw through `present()`, so Ultra reaches every scene. With Ultra off, `present()` is a plain
 * `render()` and costs nothing.
 *
 * Ambient occlusion reads the depth buffer of the main render (normals rebuilt from depth), not a
 * second geometry pass: crowds and figures are posed in their vertex shaders, and a separate
 * normal pass with an override material would draw them unposed.
 */
class Post {
  private readonly composer: EffectComposer;
  private readonly scenePass: RenderPass;
  private readonly rayPass = new RayPass();
  private readonly ao: GTAOPass;
  private readonly far: SoftFar;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly sceneTarget: THREE.WebGLRenderTarget;
  private w = 0;
  private h = 0;
  private ratio = 0;

  constructor(private readonly gl: THREE.WebGLRenderer) {
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    // Half floats: lamps go well past white, and the glow is made of that.
    this.target = displaySheet(size.x, size.y, { type: THREE.HalfFloatType, internalFormat: null, depthTexture: new THREE.DepthTexture(size.x, size.y) });
    this.composer = new EffectComposer(gl, this.target);
    const dummy = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera();
    this.scenePass = new RenderPass(dummy, cam);
    this.composer.addPass(this.scenePass);
    this.composer.addPass(this.rayPass);
    // The scene always renders into the composer's read buffer (render() keeps it on the same one),
    // so ambient occlusion reads that buffer's depth.
    this.sceneTarget = this.composer.readBuffer;
    // The colour in it is finished (see displaySheet): Ultra matches High's look, and the passes after work on
    // display colour. (The composer may have picked its own copy of the target, without that flag.)
    (this.sceneTarget as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    this.ao = new GTAOPass(dummy, cam, size.x, size.y, { depthTexture: this.sceneTarget.depthTexture ?? undefined });
    this.ao.blendIntensity = 1;
    // On a sharp screen half the steps do: its dots are too small for the eye to tell.
    const sharp = devicePixelRatio >= 1.5;
    this.ao.updateGtaoMaterial({ radius: 1.5, distanceExponent: 1.2, thickness: 1.4, scale: 1.15, samples: sharp ? 8 : 16 });
    if (sharp) this.ao.updatePdMaterial({ samples: 8 });
    this.ao.output = GTAOPass.OUTPUT.Off;
    this.ao.needsSwap = false;
    const shade = this.ao.render.bind(this.ao);
    // Laid over the picture where it is, not over a copy of it.
    this.ao.render = (r, write, read, dt, mask) => {
      shade(r, write, read, dt, mask);
      const own = this.ao as unknown as { blendMaterial: THREE.ShaderMaterial; pdRenderTarget: THREE.WebGLRenderTarget; _renderPass(r: THREE.WebGLRenderer, m: THREE.Material, t: THREE.WebGLRenderTarget): void };
      own.blendMaterial.uniforms.intensity!.value = this.ao.blendIntensity;
      own.blendMaterial.uniforms.tDiffuse!.value = own.pdRenderTarget.texture;
      own._renderPass(r, own.blendMaterial, read);
    };
    nearShadeOnly(this.ao.gtaoMaterial);
    // Soft by nature, and by far the dearest pass: on a sharp screen a quarter of the dots looks the same.
    const aoSize = this.ao.setSize.bind(this.ao);
    this.ao.setSize = (w, h) => {
      // (By the screen, not by the picture's own size: that one steps down when frames come late.)
      const part = sharp ? 0.5 : 1;
      aoSize(Math.ceil(w * part), Math.ceil(h * part));
    };
    this.composer.addPass(this.ao);
    this.far = new SoftFar(this.sceneTarget.depthTexture!);
    this.composer.addPass(this.far);
    // Display colour runs 0 to 1, so only lamps, fires, headlights and glints near white pass the threshold.
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.42, 0.55, 0.88));
    this.composer.addPass(new SMAAPass());
  }

  render(scene: THREE.Scene, camera: THREE.Camera, sunRays: ((target: THREE.WebGLRenderTarget) => void) | null, focus = 0): void {
    this.far.aim(camera, focus);
    this.rayPass.draw = sunRays;
    const size = this.gl.getSize(new THREE.Vector2());
    const ratio = this.gl.getPixelRatio();
    if (size.x !== this.w || size.y !== this.h || ratio !== this.ratio) {
      this.w = size.x;
      this.h = size.y;
      this.ratio = ratio;
      this.composer.setPixelRatio(ratio);
      this.composer.setSize(size.x, size.y);
    }
    this.scenePass.scene = scene;
    this.scenePass.camera = camera;
    this.ao.scene = scene;
    this.ao.camera = camera;
    // The chain swaps buffers an odd number of times, so the read buffer flips frame to frame.
    if (this.composer.readBuffer !== this.sceneTarget) this.composer.swapBuffers();
    this.composer.render();
  }

  dispose(): void {
    this.far.dispose();
    for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) t.depthTexture?.dispose();
    this.composer.dispose();
  }
}

/**
 * What High draws a scene on, before the last pass puts it on the screen with its glow. The smooth edges (four
 * samples a dot) are made here, not on the screen's own canvas. Chips in phones and in Apple's Macs draw a
 * picture tile by tile in fast memory of their own: this way the samples never leave it, where reading the
 * canvas back half way through a frame sent them all out to the slow memory and in again.
 */
class Sheet {
  w = 0;
  h = 0;
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly size = new THREE.Vector2();
  private readonly copy = new FullScreenQuad(new THREE.ShaderMaterial({ ...CopyShader, uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), depthTest: false, depthWrite: false, toneMapped: false }));

  get picture(): THREE.Texture {
    return this.target!.texture;
  }

  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    gl.getDrawingBufferSize(this.size);
    if (this.size.x !== this.w || this.size.y !== this.h) {
      this.w = this.size.x;
      this.h = this.size.y;
      this.target ??= displaySheet(this.w, this.h, { samples: 4, resolveDepthBuffer: false });
      this.target.setSize(this.w, this.h);
    }
    gl.setRenderTarget(this.target);
    dropDepth(gl);
    gl.render(scene, camera);
  }

  toScreen(gl: THREE.WebGLRenderer): void {
    (this.copy.material as THREE.ShaderMaterial).uniforms.tDiffuse!.value = this.picture;
    gl.setRenderTarget(null);
    this.copy.render(gl);
  }

  dispose(): void {
    this.target?.dispose();
    (this.copy.material as THREE.Material).dispose();
    this.copy.dispose();
  }
}

const dropping = new WeakSet<WebGL2RenderingContext>();
/**
 * The depth of a target with several samples a dot is thrown away before its colours are put together. three.js
 * only ever does so on one headset, and everywhere else the chip writes all of it out for nobody to read.
 */
function dropDepth(gl: THREE.WebGLRenderer): void {
  const ctx = gl.getContext() as WebGL2RenderingContext;
  if (dropping.has(ctx)) return;
  dropping.add(ctx);
  const blit = ctx.blitFramebuffer.bind(ctx);
  ctx.blitFramebuffer = (...a) => {
    if (a[8] === ctx.COLOR_BUFFER_BIT && a[0] === a[4] && a[2] === a[6]) ctx.invalidateFramebuffer(ctx.READ_FRAMEBUFFER, [ctx.DEPTH_ATTACHMENT]);
    blit(...a);
  };
}

/**
 * A target for finished colour. The materials do their own tone map, grade and sRGB exactly as they do on
 * screen, which three.js allows only for the screen or an XR target, so it wears that flag. Eight bits a
 * colour, as the screen has, named outright or three.js would take one that turns the colour to sRGB twice.
 */
function displaySheet(w: number, h: number, more: THREE.RenderTargetOptions = {}): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, internalFormat: 'RGBA8', generateMipmaps: false, ...more });
  t.texture.colorSpace = THREE.SRGBColorSpace;
  (t as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
  return t;
}

/** For the tests' own look at the Ultra chain (tools/apple/profile.js). */
export const postNow = (): Post | null => post;
export const sheetNow = (): Sheet | null => sheet;

let sheet: Sheet | null = null;
let smooth = false;
let post: Post | null = null;
let ultra = false;
let rays: GodRays | null = null;
let raysOn = false;

/** Light shafts from the sun and a soft bloom: on for High and Ultra, off for Medium and Low. Smooth edges: off for Low only. */
export function setRays(on: boolean, smoothEdges = on): void {
  raysOn = on;
  smooth = smoothEdges;
  if (!smooth) {
    sheet?.dispose();
    sheet = null;
  }
  if (!on) {
    rays?.dispose();
    rays = null;
  }
}

/** Turns the Ultra finish on or off. Off frees its render targets. */
export function setUltra(gl: THREE.WebGLRenderer, on: boolean): void {
  ultra = on;
  if (on) {
    sheet?.dispose();
    sheet = null;
  }
  if (on && !post) post = new Post(gl);
  if (!on && post) {
    post.dispose();
    post = null;
  }
}

export function ultraOn(): boolean {
  return ultra;
}

/**
 * Draws a scene: through the Ultra chain when it is on, else straight to the screen. While a new
 * place's shaders are still linking it draws nothing (see warm.ts); the last picture stays up.
 * `focus` is how far off the people are that the picture is about: on Ultra, what lies well behind them is soft.
 */
export function present(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, focus = 0): void {
  if (shadersPending()) {
    clearAir();
    sendSome(gl);
    return;
  }
  let strength = 0;
  if (raysOn) {
    rays ??= new GodRays();
    camera.updateMatrixWorld();
    strength = rays.aim(camera);
    if (strength <= 0.01) strength = 0;
  }
  skyAlpha.value = strength > 0 ? 0 : 1;
  if (ultra && post) post.render(scene, camera, strength > 0 ? (t) => rays!.over(gl, t, strength) : null, focus);
  else {
    const edges = gl.getContextAttributes()?.antialias === true;
    if (rays || (smooth && !edges)) {
      // Count these passes with the scene's own draws, so the bench sees the whole frame.
      const reset = gl.info.autoReset;
      gl.info.autoReset = false;
      gl.info.reset();
      sheet ??= new Sheet();
      sheet.draw(gl, scene, camera);
      if (rays) rays.toScreen(gl, sheet.picture, sheet.w, sheet.h, strength);
      else sheet.toScreen(gl);
      gl.info.autoReset = reset;
    } else gl.render(scene, camera);
  }
  clearAir();
  sendSome(gl);
}

/** Shadow map size for a scene's key light: 4096 on Ultra, 2048 on desktops, 1024 on phones. */
export function shadowRes(coarse: boolean): number {
  return ultra ? 4096 : coarse ? 1024 : 2048;
}

/** Shadow blur radius: Ultra's finer map takes a wider kernel, for the same soft edge with less shimmer. */
export function shadowSoft(radius: number): number {
  return ultra ? radius * 1.6 : radius;
}
