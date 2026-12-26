import type { Foot3D } from './foot3d';

export const POPUPS = 6;

/** What flies and pops up on foot: the muzzle flash, what a hit throws up (gore.ts), and the small words over heads. */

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
  if (!hitZombie) {
    f3.spray.scraps(tx, my, tz, -(tx - mx) / (len || 1), -(tz - mz) / (len || 1), 4, '#b8b0a0', 0, 0.025);
    f3.spray.dust(tx, my, tz, 0, 0, 2, 0.16, '#b8b0a0');
  }
}

/**
 * A hit lands on one of the dead: it jerks the way the blow went, and what comes off it goes that way
 * too. Dust and scraps of its clothes always, blood only with the setting on.
 */
export function hitFx(f3: Foot3D, x: number, y: number, kill: boolean): void {
  const fw = f3.world;
  const wx = x - fw.level.width / 2;
  const floor = -(f3.stairs?.down(y) ?? 0);
  const [ax, ay] = [x - fw.x, -(y - fw.y)];
  const l = Math.hypot(ax, ay) || 1;
  const [dx, dz] = [ax / l, ay / l];
  const n = fw.zombies.findIndex((z) => z.active && Math.hypot(z.x - x, z.y - y) < 0.05);
  const slot = f3.zombieAt(n);
  const high = fw.zombies[n]?.type === 'crawler' ? 0.45 : 1.25;
  const cloth = slot?.fig.look.top ?? '#6a6558';
  const { spray } = f3;
  // On the near side of it, where the weapon met it.
  const [px, pz] = [wx - dx * 0.18, -y - dz * 0.18];
  if (slot && !kill) {
    slot.hitT = 0;
    // From his right the first time, from his left the next.
    slot.hitSide = slot.hitSide > 0 ? -1 : 1;
  }
  spray.dust(px, floor + high, pz, dx, dz, kill ? 3 : 2, kill ? 0.3 : 0.22);
  spray.scraps(px, floor + high, pz, dx, dz, kill ? 4 : 2, cloth, floor);
  if (!f3.blood) return;
  spray.blood(px, floor + high, pz, dx, dz, kill ? 44 : 24, kill ? 1.15 : 0.85, floor);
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
