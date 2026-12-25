import * as THREE from 'three';
import type { Foot3D } from './foot3d';

export const POPUPS = 6;

/** What flies and pops up on foot: the muzzle flash, chips and splashes, pools, and the small words over heads. */

/**
 * A shot: the flash at the muzzle, a streak to where the round went, and a puff where it hit a
 * wall (a hit on a zombie gets the usual hit flecks).
 */
export function muzzle(f3: Foot3D, x: number, y: number, hitZombie: boolean): void {
  const fw = f3.world;
  const ox = -fw.level.width / 2;
  const f = fw.facing;
  const mx = ox + fw.x + Math.cos(f) * 0.72;
  const mz = -(fw.y + Math.sin(f) * 0.72);
  const my = 1.28;
  f3.flash.position.set(mx, my, mz);
  f3.flash.lookAt(ox + x, my, -y);
  f3.flash.rotation.z = Math.random() * Math.PI;
  const tx = ox + x;
  const tz = -y;
  const len = Math.hypot(tx - mx, tz - mz);
  f3.tracer.position.set(mx, my, mz);
  f3.tracer.lookAt(tx, hitZombie ? 1.1 : my, tz);
  f3.tracer.scale.set(1, 1, Math.max(0.1, len));
  f3.flashT = 0.07;
  f3.flash.visible = f3.tracer.visible = true;
  if (!hitZombie) for (let i = 0; i < 4; i++) spawnBit(f3, tx, 1.1, tz, '#b8b0a0', 0.5);
}

/** A hit lands: a few flecks fly (dust, or blood with the setting on). */
export function hitFx(f3: Foot3D, x: number, y: number, kill: boolean): void {
  const wx = x - f3.world.level.width / 2;
  const n = kill ? 10 : 5;
  for (let i = 0; i < n; i++) spawnBit(f3, wx, 1.2, -y, f3.blood ? (i % 3 ? '#8a0f12' : '#b0181a') : '#9a9080', 1);
  if (kill && f3.blood) {
    const p = f3.pools[f3.poolNext]!;
    f3.poolNext = (f3.poolNext + 1) % f3.pools.length;
    p.life = 1;
    p.m.position.set(wx + (Math.random() - 0.5) * 0.4, 0.012, -y - 0.3);
    p.m.scale.setScalar(0.2);
    p.m.visible = true;
  }
}

export function spawnBit(f3: Foot3D, x: number, yy: number, z: number, colour: string, power: number): void {
  const b = f3.bits[f3.bitNext]!;
  f3.bitNext = (f3.bitNext + 1) % f3.bits.length;
  b.m.position.set(x + (Math.random() - 0.5) * 0.3, yy, z + (Math.random() - 0.5) * 0.3);
  b.v.set((Math.random() - 0.5) * 3 * power, (1 + Math.random() * 2.5) * power, (Math.random() - 0.5) * 3 * power);
  (b.m.material as THREE.MeshLambertMaterial).color.set(colour);
  b.life = 0.6 + Math.random() * 0.4;
  b.m.visible = true;
}

export function updateBits(f3: Foot3D, dt: number): void {
  for (const b of f3.bits) {
    if (b.life <= 0) continue;
    b.life -= dt;
    b.v.y -= 12 * dt;
    b.m.position.addScaledVector(b.v, dt);
    if (b.m.position.y < 0.05) {
      b.m.position.y = 0.05;
      b.v.set(0, 0, 0);
    }
    (b.m.material as THREE.MeshLambertMaterial).opacity = Math.min(1, b.life * 2);
    b.m.rotation.x += dt * 8;
    if (b.life <= 0) b.m.visible = false;
  }
  for (const p of f3.pools) {
    if (p.life <= 0) continue;
    p.life -= dt / 9;
    p.m.scale.setScalar(Math.min(0.9, p.m.scale.x + dt * 1.2));
    (p.m.material as THREE.MeshLambertMaterial).opacity = Math.min(0.85, p.life * 2);
    if (p.life <= 0 || !f3.blood) p.m.visible = false;
  }
}

export function popText(f3: Foot3D, text: string, x: number, y: number, colour: string): void {
  // Said by the same person a moment after something else: it takes the place of what they said.
  f3.popPos.forEach((p, k) => { if (Math.hypot(p.x - x + f3.world.level.width / 2, p.z + y) < 0.9) f3.popLife[k] = Math.min(f3.popLife[k]!, 0.001); });
  const i = f3.popNext;
  f3.popNext = (i + 1) % POPUPS;
  const el = f3.popEls[i]!;
  el.textContent = text;
  el.style.color = colour;
  el.style.fontSize = '20px';
  el.hidden = false;
  f3.popWide[i] = 0;
  f3.popLife[i] = 1;
  f3.popPos[i]!.set(x - f3.world.level.width / 2, 2.2, -y);
}

export function hidePopups(f3: Foot3D): void {
  for (const el of f3.popEls) el.hidden = true;
  f3.popLife.fill(0);
}

export function updatePopups(f3: Foot3D, dt: number): void {
  for (let i = 0; i < POPUPS; i++) {
    const el = f3.popEls[i]!;
    let life = f3.popLife[i]!;
    if (life <= 0) continue;
    life -= dt / 1.1;
    f3.popLife[i] = life;
    if (life <= 0) {
      el.hidden = true;
      continue;
    }
    f3.tmp.copy(f3.popPos[i]!);
    if (f3.stairs) f3.tmp.y -= f3.stairs.down(-f3.tmp.z);
    f3.tmp.project(f3.camera);
    // Behind the camera it comes out mirrored: to the near edge instead. The whole of it stays on the screen.
    const back = f3.tmp.z > 1 ? -1 : 1;
    const half = (f3.popWide[i] ||= el.offsetWidth / 2) + 8;
    const x = Math.max(half, Math.min(f3.w - half, (f3.tmp.x * back * 0.5 + 0.5) * f3.w));
    const y = Math.max(24, Math.min(f3.h - 24, (-f3.tmp.y * back * 0.5 + 0.5) * f3.h)) - (1 - life) * 50;
    el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    el.style.opacity = String(Math.min(1, life * 2.5));
  }
}
