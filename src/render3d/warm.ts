import * as THREE from 'three';

/** What three.js keeps on its programs beyond the published types. */
interface Program {
  id: number;
  cacheKey: string;
  usedTimes: number;
  isReady?: () => boolean;
  getUniforms(): unknown;
}

/** Shaders still linking, and when to stop waiting for them. */
let linking: Program[] = [];
/** Shaders linked but never drawn with: three.js reads their inputs the first time, a millisecond or more each. */
let unread: Program[] = [];
const read = new WeakSet<Program>();
let giveUp = 0;
/** The longest a scene waits for its shaders before drawing anyway, milliseconds. */
const PATIENCE = 6000;

/**
 * Compiles the shaders for everything in a scene, including meshes that are hidden now
 * (pools of zombies, power-ups, set pieces), so their first appearance doesn't stall a frame.
 * WebGLRenderer.compile only looks at visible objects, so hidden ones are shown for the call.
 * Hidden lamps stay hidden: a shader is written for the number of lamps that are lit, so counting
 * the dark ones too would compile a set that is never drawn with. `casters`: kinds of thing that will
 * cast a shadow here but are only made when one comes along.
 *
 * The browser links them on its own threads. Until it is done `shadersPending` is true, and
 * `present` holds the picture instead of stopping the whole game to wait.
 */
export function warmScene(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, casters: readonly THREE.Mesh[] = []): void {
  const hidden: THREE.Object3D[] = [];
  const dark: THREE.Object3D[] = [];
  const visit = (o: THREE.Object3D, shown: boolean): void => {
    // Glows, halos and light shafts are light, not matter: they cast no shadow. Each one that did
    // cost a draw in the shadow pass and stamped a dark disc under a lamp.
    const m = o as THREE.Mesh;
    if (m.isMesh && m.castShadow && glowing(m.material)) m.castShadow = false;
    const lit = shown && o.visible;
    if ((o as THREE.Light).isLight) {
      if (!lit && o.visible) dark.push(o);
    } else if (!o.visible) hidden.push(o);
    for (const c of o.children) visit(c, lit);
  };
  visit(scene, true);
  for (const o of hidden) o.visible = true;
  for (const o of dark) o.visible = false;
  try {
    gl.compile(scene, camera);
    warmShadows(gl, scene, camera, casters);
  } catch (err) {
    console.warn('Shader warm-up skipped', err);
  } finally {
    for (const o of hidden) o.visible = false;
    for (const o of dark) o.visible = true;
  }
  holdPrograms(gl);
  const all = (gl.info.programs ?? []) as unknown as Program[];
  linking = all.filter((p) => p.isReady && !p.isReady());
  unread = all.filter((p) => !read.has(p));
  sendAhead(geometriesOf(scene));
  giveUp = performance.now() + PATIENCE;
}

/** The side of a surface drawn into the shadow map for each side it is drawn with, as three.js picks it. */
const SHADOW_SIDE: Record<number, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
/** One of each kind of thing that casts a shadow, by the shader its shadow is drawn with. */
const shades = new Map<string, THREE.Mesh>();
const none = new THREE.BufferGeometry();
let shadeTarget: THREE.WebGLRenderTarget | null = null;

/**
 * Shadows are drawn with shaders of their own, which WebGLRenderer.compile knows nothing of: the first
 * zombie to walk into the light stopped the picture while the shader of his shadow was made.
 */
function warmShadows(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, casters: readonly THREE.Mesh[]): void {
  if (!gl.shadowMap.enabled) return;
  const now = new THREE.Scene();
  const seen = new Set<string>();
  const add = (m: THREE.Mesh): void => {
    if (!m.isMesh || !m.castShadow || !m.geometry.getAttribute('position')) return;
    const mat = Array.isArray(m.material) ? m.material[0]! : m.material;
    // (Cut-out materials get a shader each from three.js; there are few, and they are there from the start.)
    if (mat.alphaTest > 0) return;
    const side = mat.shadowSide ?? SHADOW_SIDE[mat.side]!;
    const own = m.customDepthMaterial;
    const skinned = (m as THREE.SkinnedMesh).isSkinnedMesh;
    const many = (m as THREE.InstancedMesh).isInstancedMesh;
    const key = `${own?.uuid ?? ''}|${side}|${skinned}|${many && !!(m as THREE.InstancedMesh).instanceColor}|${many}|${!!m.geometry.getAttribute('normal')}`;
    if (seen.has(key)) return;
    seen.add(key);
    let s = own ? undefined : shades.get(key);
    if (!s) {
      const depth = own ?? new THREE.MeshDepthMaterial();
      if (skinned) s = new THREE.SkinnedMesh(m.geometry, depth);
      else if (many) {
        const i = new THREE.InstancedMesh(m.geometry, depth, 1);
        i.instanceColor = (m as THREE.InstancedMesh).instanceColor;
        s = i;
      } else s = new THREE.Mesh(m.geometry, depth);
      if (!own) shades.set(key, s);
    }
    s.geometry = m.geometry;
    (s.material as THREE.Material).side = side;
    now.add(s);
  };
  scene.traverse((o) => add(o as THREE.Mesh));
  casters.forEach(add);
  // As they are drawn: into a target of their own, with no fog.
  const fog = scene.fog;
  const target = gl.getRenderTarget();
  shadeTarget ??= new THREE.WebGLRenderTarget(1, 1);
  scene.fog = null;
  gl.setRenderTarget(shadeTarget);
  try {
    gl.compile(now, camera, scene);
  } finally {
    scene.fog = fog;
    gl.setRenderTarget(target);
    now.clear();
    // (Kept for their shaders, not for the shapes of a place long gone.)
    for (const s of shades.values()) s.geometry = none;
  }
}

/** True while the shaders of the scene just built are still being linked. */
export function shadersPending(): boolean {
  const now = performance.now();
  if (linking.length) {
    linking = linking.filter((p) => !p.isReady!());
    if (now > giveUp) linking = [];
    if (linking.length) return true;
  }
  // Then their inputs, a few at a time: all at once they stopped the first picture of a new place.
  while (unread.length && performance.now() - now < 4) {
    const p = unread.pop()!;
    if (read.has(p) || p.usedTimes <= 0) continue;
    read.add(p);
    p.getUniforms();
  }
  return unread.length > 0;
}

/** Shapes not yet on the graphics chip, and those already sent. */
const waiting: THREE.BufferGeometry[] = [];
const sent = new WeakSet<THREE.BufferGeometry>();
/** Bytes, and shapes, sent in one frame. */
const LOAD = 1.6e6;
const LOADS = 10;

function geometriesOf(scene: THREE.Scene): THREE.BufferGeometry[] {
  const all: THREE.BufferGeometry[] = [];
  scene.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (g?.isBufferGeometry) all.push(g);
  });
  return all;
}

/**
 * Queues shapes to go to the graphics chip a few each frame. Left alone, each goes the moment it is
 * first seen, so a cut to a new place, or a block coming into view, sent twenty megabytes in one frame.
 */
export function sendAhead(shapes: Iterable<THREE.BufferGeometry>): void {
  for (const g of shapes) {
    if (sent.has(g) || !g.getAttribute('position')) continue;
    sent.add(g);
    waiting.push(g);
    g.addEventListener('dispose', forget);
  }
}

/** Left before it was sent, or taken off the chip: it may be queued again if it comes back. */
function forget(e: { target: THREE.BufferGeometry }): void {
  sent.delete(e.target);
  e.target.removeEventListener('dispose', forget);
  const i = waiting.indexOf(e.target);
  if (i >= 0) waiting.splice(i, 1);
}

let porch: { scene: THREE.Scene; camera: THREE.Camera; target: THREE.WebGLRenderTarget; slots: THREE.Mesh[] } | null = null;

/** Sends the next few, by drawing none of them into a single pixel. Called after every picture. */
export function sendSome(gl: THREE.WebGLRenderer): void {
  if (!waiting.length) return;
  if (!porch) {
    const mat = new THREE.MeshBasicMaterial();
    const slots = Array.from({ length: LOADS }, () => new THREE.Mesh(new THREE.BufferGeometry(), mat));
    const scene = new THREE.Scene();
    for (const m of slots) {
      m.frustumCulled = false;
      scene.add(m);
    }
    porch = { scene, camera: new THREE.Camera(), target: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), slots };
  }
  let bytes = 0;
  const batch: Array<[THREE.BufferGeometry, number, number]> = [];
  for (const m of porch.slots) {
    const g = bytes < LOAD ? waiting.shift() : undefined;
    m.visible = !!g;
    if (!g) continue;
    for (const k in g.attributes) bytes += (g.attributes[k] as THREE.BufferAttribute).array?.byteLength ?? 0;
    batch.push([g, g.drawRange.start, g.drawRange.count]);
    g.setDrawRange(0, 0);
    m.geometry = g;
  }
  const was = gl.getRenderTarget();
  const count = gl.info.autoReset;
  gl.info.autoReset = false;
  gl.setRenderTarget(porch.target);
  gl.render(porch.scene, porch.camera);
  gl.setRenderTarget(was);
  gl.info.autoReset = count;
  for (const [g, start, n] of batch) g.setDrawRange(start, n);
}

/** Programs compiled so far this session, by key; those met twice are kept. */
const met = new Set<string>();
const held = new Set<number>();
/** The most programs kept alive after nothing uses them. */
const HOLD = 120;
let lastId = -1;

/**
 * Keeps shaders that come back. Leaving a place frees its materials, and with them their programs,
 * so the next place linked the same ones again: about two in five of all links in a story run. A
 * program met a second time is held for the rest of the session.
 */
export function holdPrograms(gl: THREE.WebGLRenderer): void {
  const list = (gl.info.programs ?? []) as unknown as Program[];
  let newest = lastId;
  for (const p of list) {
    if (p.id <= lastId || held.has(p.id)) continue;
    if (met.has(p.cacheKey) && held.size < HOLD) {
      p.usedTimes++;
      held.add(p.id);
    }
    met.add(p.cacheKey);
    newest = Math.max(newest, p.id);
  }
  lastId = newest;
}

/** An unlit see-through or additive material: a glow, never a solid. */
function glowing(mat: THREE.Material | THREE.Material[]): boolean {
  const all = Array.isArray(mat) ? mat : [mat];
  return all.every((x) => (x as THREE.MeshBasicMaterial).isMeshBasicMaterial && (x.transparent || x.blending === THREE.AdditiveBlending));
}
