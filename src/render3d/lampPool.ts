import * as THREE from 'three';

/**
 * Many lamps in a scene, lit by a few. Every material works out every point light for every pixel,
 * wherever the lamp stands, so a set with twenty of them (six places of a cut scene side by side)
 * cost a phone twenty times over; and a lamp switched on or off changes their number, which has
 * every material compile again in the middle of the picture. So the scene's own lamps are put out
 * for good and only say what light there would be, and a fixed few follow the ones that matter to
 * the picture just now: at once on a cut, with a short fade while the camera moves.
 *
 * `userData.power` on a lamp that flashes: what it reaches at its brightest, so it has a place kept.
 */
export class LampPool {
  private readonly lit: THREE.PointLight[] = [];
  private readonly from: Array<THREE.PointLight | null> = [];
  private readonly fade: number[] = [];
  private readonly eye = new THREE.Vector3(NaN, 0, 0);

  constructor(private readonly scene: THREE.Scene, private readonly lamps: readonly THREE.PointLight[], most: number) {
    for (const l of lamps) l.visible = false;
    for (let i = 0; i < Math.min(most, lamps.length); i++) {
      const l = new THREE.PointLight('#ffffff', 0, 10, 1.5);
      scene.add(l);
      this.lit.push(l);
      this.from.push(null);
      this.fade.push(0);
    }
  }

  /** Takes over every point light in a scene that has just been built. */
  static over(scene: THREE.Scene, most: number): LampPool {
    const all: THREE.PointLight[] = [];
    scene.traverse((o) => {
      if ((o as THREE.PointLight).isPointLight) all.push(o as THREE.PointLight);
    });
    return new LampPool(scene, all, most);
  }

  /** Call once the camera and the lamps are where they will be drawn. */
  update(camera: THREE.Camera, dt: number): void {
    if (!this.lit.length) return;
    camera.getWorldDirection(look);
    const cut = !(this.eye.distanceTo(camera.position) < 1.5 + dt * 40);
    this.eye.copy(camera.position);
    ranked.length = 0;
    for (const l of this.lamps) {
      const k = this.worth(l);
      if (k > 0) ranked.push([l, k]);
    }
    ranked.sort((a, b) => b[1] - a[1]);
    const want = ranked.slice(0, this.lit.length).map((r) => r[0]);
    for (let i = 0; i < this.lit.length; i++) {
      const slot = this.lit[i]!;
      const has = this.from[i];
      if (has && want.includes(has)) {
        this.fade[i] = Math.min(1, this.fade[i]! + dt * 4);
      } else {
        // Somebody else needs this one: down first, unless the picture has just cut.
        this.fade[i] = cut ? 0 : Math.max(0, this.fade[i]! - dt * 4);
        if (this.fade[i] === 0) {
          const next = want.find((l) => !this.from.includes(l)) ?? null;
          this.from[i] = next;
          if (next && cut) this.fade[i] = 1;
        }
      }
      const l = this.from[i];
      if (!l) {
        slot.intensity = 0;
        continue;
      }
      l.getWorldPosition(slot.position);
      slot.color.copy(l.color);
      slot.distance = l.distance;
      slot.decay = l.decay;
      slot.intensity = l.intensity * this.fade[i]!;
    }
  }

  /** How much a lamp does for what the camera looks at. */
  private worth(l: THREE.PointLight): number {
    for (let p: THREE.Object3D | null = l.parent; p && p !== this.scene; p = p.parent) if (!p.visible) return 0;
    const power = Math.max(l.intensity, (l.userData.power as number | undefined) ?? 0);
    if (power <= 0) return 0;
    l.getWorldPosition(at);
    // Far off in the picture it still counts for something: a gate lit across the harbour.
    let best = power / (400 + at.distanceToSquared(this.eye)) / 12;
    for (const d of [2, 9, 22]) {
      const far = spot.copy(this.eye).addScaledVector(look, d).distanceTo(at);
      const reach = l.distance || 60;
      if (far > reach + 6) continue;
      best = Math.max(best, power / (9 + far * far) / (1 + d * 0.06));
    }
    return best;
  }

  dispose(): void {
    for (const l of this.lit) this.scene.remove(l);
  }
}

const look = new THREE.Vector3();
const at = new THREE.Vector3();
const spot = new THREE.Vector3();
const ranked: Array<[THREE.PointLight, number]> = [];
