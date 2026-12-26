import * as THREE from 'three';
import { bendPoint, roadCurve, roadHeading } from './bend';
import { passing, seeThrough } from './seeThrough';
import { ObstacleKind } from '../data/obstacles';
import { CHUNK_M } from './city';
import { VEHICLES } from '../data/vehicles';
import { RIVER_Y } from './sights';
import { lowViewFog } from './views';
import { Cockpit, screenShape } from './cockpit';
import { SHADOW_ONLY } from './shadows';
import type { Renderer3D, ViewMode } from './renderer3d';
import { into } from './roadKit';

/** The camera on the road: from above, behind the ride and in the driver’s seat, and the cockpit that goes with it. */

export function placeCamera(r3: Renderer3D, cam: number, px: number, mode: ViewMode, dt = 1 / 60): void {
  const c = r3.camera;
  const ph = r3.photo;
  seeThrough.on.value = 0;
  if (ph && mode === 'game') {
    c.fov = 40;
    c.updateProjectionMatrix();
    const tx = r3.auto.position.x;
    const tz = r3.auto.position.z;
    const flat = Math.cos(ph.pitch) * ph.dist;
    c.position.set(tx + Math.sin(ph.yaw) * flat, 0.6 + Math.sin(ph.pitch) * ph.dist, tz + Math.cos(ph.yaw) * flat);
    c.lookAt(tx, 0.8, tz);
    const fog = r3.scene.fog as THREE.Fog;
    clipToFog(c, fog);
    return;
  }
  if (mode === 'garage') {
    // Standing in the workshop, low and close, swaying a little while the ride turns. The card
    // takes the right of a wide screen or the bottom of a tall one, so the picture shifts clear.
    const tall = c.aspect < 1;
    const w = 1000 * c.aspect;
    c.fov = tall ? 40 : 30;
    c.near = 0.5;
    c.setViewOffset(w, 1000, tall ? 0 : w * 0.17, tall ? 215 : 20, w, 1000);
    const len = VEHICLES[r3.vehicleId].length;
    const room = c.aspect * (tall ? 0.96 : 0.6);
    const fit = (len * 0.5 + 0.35) / (Math.tan((c.fov * Math.PI) / 360) * room);
    const d = Math.max(tall ? 7.5 : 6.6, fit + len * 0.18);
    const a = 0.05 + Math.sin(r3.time * 0.17) * 0.09;
    const y = 1.5 + Math.sin(r3.time * 0.13 + 1) * 0.12 + (tall ? 0.35 : 0);
    c.position.set(px + Math.sin(a) * d, y, -cam + Math.cos(a) * d);
    c.lookAt(px, 0.82, -cam);
    const fog = r3.scene.fog as THREE.Fog;
    fog.near = 30;
    fog.far = 90;
    clipToFog(c, fog);
    return;
  }
  if (mode === 'game' && r3.driveView !== 'top') {
    placeLowCamera(r3, cam, px, dt);
    return;
  }
  r3.skyDome.mesh.visible = false;
  if (c.near !== 0.5) {
    c.near = 0.5;
    c.updateProjectionMatrix();
  }
  const menu = mode === 'menu';
  c.fov = menu ? 34 : 38 + r3.speedFx * 9;
  c.updateProjectionMatrix();
  // Angled view from above, behind and a little to the right: the 2.5D look. Each kind of road
  // has its own angle (see camFor), eased in over a second or two.
  const want = camFor(r3, cam);
  const ek = Math.min(1, dt * 1.1);
  const cp = r3.camProf;
  cp.yaw += (want.yaw - cp.yaw) * ek;
  cp.elev += (want.elev - cp.elev) * ek;
  cp.ahead += (want.ahead - cp.ahead) * ek;
  cp.dist += (want.dist - cp.dist) * ek;
  const yaw = menu ? 0.38 + Math.sin(r3.time * 0.15) * 0.12 : cp.yaw;
  const elev = menu ? 0.82 : cp.elev;
  // Pull back far enough that the road plus its footpaths fill the width on narrow phones.
  const halfH = Math.tan((c.fov * Math.PI) / 360);
  const needW = (menu ? 17 : 13.5) + (r3.roadW - 9);
  let dist = needW / 2 / (halfH * c.aspect);
  const wide = c.aspect > 1;
  dist = Math.max(menu ? 22 : wide ? 24 : 19, Math.min(menu ? 40 : 44, dist));
  if (!menu) dist *= cp.dist;
  // The camera follows lane changes a beat behind, and leans into them a touch.
  const wantX = menu ? 0 : px * 0.3;
  const ck = Math.min(1, dt * 7);
  const prevX = r3.camX;
  r3.camX += (wantX - r3.camX) * ck;
  if (Math.abs(r3.camX - wantX) > 6) r3.camX = wantX;
  const rollWant = menu ? 0 : Math.max(-0.03, Math.min(0.03, ((r3.camX - prevX) / Math.max(dt, 1e-3)) * -0.004));
  r3.camRoll += (rollWant - r3.camRoll) * ck;
  const lookX = r3.camX;
  const lookZ = -cam - (menu ? 16 : (wide ? 4 : 7) + cp.ahead);
  c.position.set(lookX + Math.sin(yaw) * Math.cos(elev) * dist, Math.sin(elev) * dist, lookZ + Math.cos(yaw) * Math.cos(elev) * dist);
  if (r3.shake > 0) {
    const [sx, sy] = jolt(r3.time);
    c.position.x += sx * r3.shake * 0.015;
    c.position.y += sy * r3.shake * 0.015;
  }
  c.lookAt(lookX, 0, lookZ);
  c.rotateZ(r3.camRoll);
  if (!menu) {
    // Keep the road round the ride clear of anything overhead (see seeThrough.ts).
    seeThrough.on.value = 1;
    passing.value.z = 0;
    seeThrough.box.value.set(0, r3.roadW / 2, -cam + 5, -cam - 24);
  }
  const fog = r3.scene.fog as THREE.Fog;
  const f = r3.map.fog;
  // Set-piece fog pulls in close around the SUV.
  const k = r3.fogK;
  fog.near = (dist + 18 * f - (1 - f) * 10) * (1 - k) + (dist - 6) * k;
  fog.far = (dist + 75 * f) * (1 - k) + (dist + 16) * k;
  clipToFog(c, fog);
  // Lightning: the whole scene goes white for a moment.
  r3.hemi.intensity = r3.map.light.hemi * (1 + r3.flashK * 2.5);
}

/** Where a knock has the camera at a moment, -1 to 1 each way: a quick swing, not a new place every picture. */
function jolt(t: number): [number, number] {
  return [Math.sin(t * 47) * 0.7 + Math.sin(t * 71 + 1.3) * 0.3, Math.sin(t * 53 + 0.6) * 0.7 + Math.sin(t * 83) * 0.3];
}

export function lowView(r3: Renderer3D): boolean {
  return r3.driveView !== 'top' && !r3.photo && !r3.inGarage;
}

/**
 * The chase and cockpit views: low behind the ride, or at the driver's eyes, looking down the
 * road to the horizon, with the sky above and the fog pushed out so the road ahead fades into haze.
 */
export function placeLowCamera(r3: Renderer3D, cam: number, px: number, dt: number): void {
  const c = r3.camera;
  const def = VEHICLES[r3.vehicleId];
  const a = r3.auto;
  const portrait = c.aspect < 1;
  let near = 0.3;
  const inside = r3.driveView === 'cockpit' && r3.cockpit;
  const g = r3.glance;
  g.update(dt, r3.lookX, r3.lookY, inside ? 1.25 : 0.9);
  if (r3.driveView === 'cockpit' && r3.cockpit) {
    a.updateMatrixWorld();
    const eye = a.localToWorld(r3.eyeTmp.copy(r3.cockpit.eye));
    // Look down the road a little below the horizon, where the potholes are, along most of the
    // nose's turn; take only a little of its pitch and roll (a head steadies itself).
    r3.fwdTmp.set(0, portrait ? -0.12 : -0.1, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a.rotation.y * 0.7 - roadCurve() * 9 + g.yaw);
    r3.fwdTmp.y += g.pitch - a.rotation.x * 0.35;
    c.position.copy(eye);
    c.lookAt(eye.x + r3.fwdTmp.x, eye.y + r3.fwdTmp.y, eye.z + r3.fwdTmp.z);
    c.rotateZ(a.rotation.z * 0.3);
    c.fov = (portrait ? 80 : 60) + r3.speedFx * 6;
    near = 0.05;
  } else {
    const height = r3.vehicleId === 'rig' ? 2.1 : ['scooter', 'bike', 'sportsbike'].includes(r3.vehicleId) ? 1.5 : 1.7;
    r3.chase.update(dt, { x: a.position.x, y: 0, z: a.position.z, yaw: a.rotation.y, speedK: r3.speedFx, length: def.length, height });
    // Look where the road goes: into the bend, not straight off its edge.
    const into = bendPoint(r3.fwdTmp.set(0, 0, a.position.z - 24)).x * 0.7;
    c.position.copy(r3.chase.pos);
    if (g.yaw || g.pitch) {
      // Round the ride, to see what is beside and behind it.
      const [sin, cos] = [Math.sin(g.yaw), Math.cos(g.yaw)];
      const turn = (p: THREE.Vector3): void => {
        const [dx, dz] = [p.x - a.position.x, p.z - a.position.z];
        p.x = a.position.x + dx * cos + dz * sin;
        p.z = a.position.z + dz * cos - dx * sin;
      };
      turn(c.position);
      c.position.y = Math.max(0.6, c.position.y - g.pitch * 4);
      r3.glanceTmp.set(r3.chase.look.x + into, r3.chase.look.y, r3.chase.look.z);
      turn(r3.glanceTmp);
      c.lookAt(r3.glanceTmp);
    } else       c.lookAt(r3.chase.look.x + into, r3.chase.look.y, r3.chase.look.z);
    c.fov = (portrait ? 72 : 56) + r3.speedFx * 8;
  }
  if (r3.shake > 0) {
    const [sx, sy] = jolt(r3.time);
    c.position.x += sx * r3.shake * 0.0075;
    c.position.y += sy * r3.shake * 0.0075;
  }
  if (c.near !== near) c.near = near;
  c.updateProjectionMatrix();
  seeThrough.on.value = 0;
  passing.value.set(c.position.x, a.position.z + def.length * 0.5, inside ? 0 : 1);
  r3.skyDome.mesh.visible = true;
  r3.skyDome.update(c, r3.time, roadHeading());
  const fog = r3.scene.fog as THREE.Fog;
  const f = r3.map.fog;
  const k = r3.fogK;
  const lf = lowViewFog(f, r3.quality === 'low');
  fog.near = lf.near * (1 - k) + 3 * k;
  fog.far = lf.far * (1 - k) + 26 * k;
  clipToFog(c, fog);
  r3.hemi.intensity = r3.map.light.hemi * (1 + r3.flashK * 2.5);
  void px;
  void cam;
}

export function dropCockpit(r3: Renderer3D): void {
  r3.cockpit?.dispose();
  r3.cockpit = null;
}

/**
 * Shows the cockpit (dashboard, wheel, bonnet) and hides the ride's outside, which keeps casting
 * its shadow from the shadow-only layer; or puts the outside back.
 */
export function syncCockpit(r3: Renderer3D, on: boolean, steer: number, dt: number): void {
  // Turning a phone or resizing the window can change which dash layout fits.
  const shape = screenShape(r3.camera.aspect);
  if (on && r3.cockpit && r3.cockpit.shape !== shape) dropCockpit(r3);
  if (on && !r3.cockpit) {
    r3.cockpit = new Cockpit(r3.vehicleId, r3.vehiclePaint, { interior: r3.cockpitMat, paint: r3.paintMat, glow: r3.glowMat, person: r3.propMat }, shape);
    r3.auto.add(r3.cockpit.group);
    r3.warmNext = true;
  }
  if (r3.cockpit) {
    r3.cockpit.group.visible = on;
    if (on) {
      const L = r3.map.light;
      r3.cockpit.screen.setSky(L.hemiSky, L.sky, !!L.night, r3.map.style.terrain);
      r3.cockpit.update(dt, steer, r3.dash);
    }
  }
  if (on === r3.outsideHidden) return;
  r3.outsideHidden = on;
  const keep = r3.cockpit?.group;
  r3.auto.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || o === r3.auto) return;
    let p: THREE.Object3D | null = o;
    while (p && p !== keep) p = p.parent;
    if (p) return;
    if (on) {
      m.userData.layerMask = m.layers.mask;
      // A shadow caster stays in the shadow pass; anything else simply goes.
      if (m.castShadow) m.layers.set(SHADOW_ONLY);
      else m.layers.disableAll();
    } else if (m.userData.layerMask !== undefined) {
      m.layers.mask = m.userData.layerMask as number;
      delete m.userData.layerMask;
    }
  });
}

/**
 * The camera for the road under the ride. City streets: the classic high angle. Highway: a
 * little lower, to show the open country. Ghat: lower still and from the cliff side, looking
 * across the road and down the drop to the valley. Coast: from the land side, out over the
 * sea. On a bridge: low and wide, the water and the bridges beside it in view. With a horde
 * ahead: higher and further back, to see the way through.
 */
export function camFor(r3: Renderer3D, cam: number): { yaw: number; elev: number; ahead: number; dist: number } {
  const k = Math.floor(cam / CHUNK_M);
  const onBridge = nearBridge(r3, k, 2, 0);
  // The river lies well below the deck, so the ground plane drops while a bridge is in view.
  const river = nearBridge(r3, k, 6, 2);
  if (r3.map.style.terrain !== 'ghat') r3.ground.position.y = river ? RIVER_Y - 0.05 : -0.03;
  const t = r3.map.style.terrain;
  const p = onBridge
    ? { yaw: 0.5, elev: 0.66, ahead: 2, dist: 1.04 }
    : t === 'ghat'
      ? { yaw: -0.4, elev: 0.7, ahead: 1, dist: 1.04 }
      : t === 'coast'
        ? { yaw: 0.42, elev: 0.78, ahead: 2, dist: 1.02 }
        : t === 'highway'
          ? { yaw: 0.26, elev: 0.82, ahead: 2, dist: 1.03 }
          : { yaw: 0.3, elev: 0.92, ahead: 0, dist: 1 };
  let horde = 0;
  for (const o of r3.world.obstacles) {
    if (!o.active || o.kind !== ObstacleKind.Horde) continue;
    const ahead = o.y - cam;
    if (ahead > 0 && ahead < 70) horde = 1;
  }
  if (horde) {
    p.elev = Math.min(1.0, p.elev + 0.1);
    p.dist *= 1.08;
  }
  return p;
}

/**
 * The sky is the fog colour, so anything past the fog's far end draws as plain sky.
 * Clipping the camera there skips those draws (a chunk or two of buildings) for free.
 */
export function clipToFog(c: THREE.PerspectiveCamera, fog: THREE.Fog): void {
  const far = fog.far + 2;
  if (Math.abs(c.far - far) < 0.25) return;
  c.far = far;
  c.updateProjectionMatrix();
}

/** True on (or `before` blocks ahead of, or `after` past) a bridge over a river. */
export function nearBridge(r3: Renderer3D, k: number, before: number, after: number): boolean {
  for (const sg of r3.sights) {
    if (sg.kind !== 'vashi' && sg.kind !== 'savitri' && sg.kind !== 'kali') continue;
    const at = into(sg, k, before);
    if (at >= -before && at < sg.geos.length + after) return true;
  }
  return false;
}
