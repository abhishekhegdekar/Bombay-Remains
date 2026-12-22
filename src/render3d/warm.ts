import * as THREE from 'three';

/** What three.js keeps on its programs beyond the published types. */
interface Program {
  id: number;
  cacheKey: string;
  usedTimes: number;
  isReady?: () => boolean;
}

/** Shaders still linking, and when to stop waiting for them. */
let linking: Program[] = [];
let giveUp = 0;
/** The longest a scene waits for its shaders before drawing anyway, milliseconds. */
const PATIENCE = 6000;

/**
 * Compiles the shaders for everything in a scene, including meshes that are hidden now
 * (pools of zombies, power-ups, set pieces), so their first appearance doesn't stall a frame.
 * WebGLRenderer.compile only looks at visible objects, so hidden ones are shown for the call.
 * Hidden lamps stay hidden: a shader is written for the number of lamps that are lit, so counting
 * the dark ones too would compile a set that is never drawn with.
 *
 * The browser links them on its own threads. Until it is done `shadersPending` is true, and
 * `present` holds the picture instead of stopping the whole game to wait.
 */
export function warmScene(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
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
  } catch (err) {
    console.warn('Shader warm-up skipped', err);
  } finally {
    for (const o of hidden) o.visible = false;
    for (const o of dark) o.visible = true;
  }
  holdPrograms(gl);
  linking = ((gl.info.programs ?? []) as unknown as Program[]).filter((p) => p.isReady && !p.isReady());
  giveUp = performance.now() + PATIENCE;
}

/** True while the shaders of the scene just built are still being linked. */
export function shadersPending(): boolean {
  if (!linking.length) return false;
  linking = linking.filter((p) => !p.isReady!());
  if (performance.now() > giveUp) linking = [];
  return linking.length > 0;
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
