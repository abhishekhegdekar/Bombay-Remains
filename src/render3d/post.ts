import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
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
 * The Ultra profile's finish, for desktops with power to spare: ambient occlusion in creases and
 * under things, a gentle bloom on lamps and fires only (a high threshold, so floodlit stone never
 * blows out), and SMAA for clean edges. The colour grade is already in the materials (grade.ts).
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
  private readonly target: THREE.WebGLRenderTarget;
  private readonly sceneTarget: THREE.WebGLRenderTarget;
  private w = 0;
  private h = 0;
  private ratio = 0;

  constructor(private readonly gl: THREE.WebGLRenderer) {
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    this.target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(size.x, size.y) });
    this.composer = new EffectComposer(gl, this.target);
    const dummy = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera();
    this.scenePass = new RenderPass(dummy, cam);
    this.composer.addPass(this.scenePass);
    this.composer.addPass(this.rayPass);
    // The scene always renders into the composer's read buffer (render() keeps it on the same one),
    // so ambient occlusion reads that buffer's depth.
    this.sceneTarget = this.composer.readBuffer;
    // Let the materials finish their own colour (tone map, grade, sRGB, then fog) exactly as they do
    // on screen. three.js does that only for the screen or an XR target, so the scene target wears
    // that flag. Ultra then matches High's look, and the passes after it work on display colour.
    this.sceneTarget.texture.colorSpace = THREE.SRGBColorSpace;
    (this.sceneTarget as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    this.ao = new GTAOPass(dummy, cam, size.x, size.y, { depthTexture: this.sceneTarget.depthTexture ?? undefined });
    this.ao.blendIntensity = 0.8;
    this.ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1, scale: 1, samples: 12 });
    this.composer.addPass(this.ao);
    // Display colour runs 0 to 1, so only lamps, fires and headlights near white pass the threshold.
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.22, 0.35, 0.95));
    this.composer.addPass(new SMAAPass());
  }

  render(scene: THREE.Scene, camera: THREE.Camera, sunRays: ((target: THREE.WebGLRenderTarget) => void) | null): void {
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
    for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) t.depthTexture?.dispose();
    this.composer.dispose();
  }
}

let post: Post | null = null;
let ultra = false;
let rays: GodRays | null = null;
let raysOn = false;

/** Light shafts from the sun and a soft bloom: on for High and Ultra, off for Medium and Low. */
export function setRays(on: boolean): void {
  raysOn = on;
  if (!on) {
    rays?.dispose();
    rays = null;
  }
}

/** Turns the Ultra finish on or off. Off frees its render targets. */
export function setUltra(gl: THREE.WebGLRenderer, on: boolean): void {
  ultra = on;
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
 */
export function present(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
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
  if (ultra && post) post.render(scene, camera, strength > 0 ? (t) => rays!.over(gl, t, strength) : null);
  else {
    gl.render(scene, camera);
    if (rays) {
      // Count these passes with the scene's own draws, so the bench sees the whole frame.
      const reset = gl.info.autoReset;
      gl.info.autoReset = false;
      rays.overScreen(gl, strength);
      gl.info.autoReset = reset;
    }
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
