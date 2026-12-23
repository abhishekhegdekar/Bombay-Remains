import * as THREE from 'three';
import type { SkyDome } from './atmosphere';

/** What the night becomes: the air at the horizon, the sky over it, and the two lights. */
const DAWN = {
  air: new THREE.Color('#c79a86'), top: new THREE.Color('#3f4f86'), night: new THREE.Color('#05060c'),
  hemi: new THREE.Color('#ffdcc4'), ground: new THREE.Color('#54463a'), sun: new THREE.Color('#ffb878'), moonlit: new THREE.Color('#c8d4ff'),
} as const;
const HIGH = new THREE.Vector3(-0.35, 0.55, -0.75);
const LOW = new THREE.Vector3(-0.42, 0.02, -0.9);

/** How many egrets, how fast they fly (m/s), and how far they go over the camp before the next lot. */
const EGRETS = 13;
const PACE = 7;
const WAY = 170;

/**
 * Egrets leaving their roost at first light, in a loose skein over the camp: pale from above, dark
 * against the sky. One mesh whose corners are moved each frame.
 */
export class Egrets {
  readonly mesh: THREE.Mesh;
  private readonly at: Float32Array;
  private t = 0;

  constructor() {
    const geo = new THREE.BufferGeometry();
    // Two triangles of body and three a wing, each seen from above and the same one seen from below.
    const corners = EGRETS * 8 * 6;
    this.at = new Float32Array(corners * 3);
    const col = new Float32Array(corners * 3);
    const [above, below] = [new THREE.Color('#e6d2c2'), new THREE.Color('#2b2430')];
    for (let i = 0; i < corners; i++) (i % 6 < 3 ? above : below).toArray(col, i * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.mesh.frustumCulled = false;
  }

  update(dt: number): void {
    this.t += dt;
    const lap = Math.floor((this.t * PACE) / WAY);
    const gone = (this.t * PACE) % WAY;
    // Out of the sunrise, low over the tents and away behind him; each skein to one side of the last,
    // and none of them over the middle, where he is fighting.
    this.mesh.position.set(-36 + (lap % 2 ? 0 : 17) + gone * 0.36, 5.4 + Math.sin(this.t * 0.3) * 0.4, -92 + gone * 0.93);
    this.mesh.rotation.y = Math.atan2(0.36, 0.93);
    let n = 0;
    const tri = (a: readonly number[], b: readonly number[], c: readonly number[]): void => {
      for (const p of [a, b, c, a, c, b]) for (const v of p) this.at[n++] = v;
    };
    for (let i = 0; i < EGRETS; i++) {
      const arm = i % 2 ? 1 : -1;
      const back = Math.ceil(i / 2);
      const x = arm * back * 0.85 + Math.sin(i * 7.3) * 0.35;
      const z = -back * 1.1 + Math.sin(i * 4.1 + this.t * 0.4) * 0.45;
      const y = Math.sin(i * 2.7 + this.t * 0.7) * 0.45;
      const beat = Math.sin(this.t * 11 - back * 0.7 + i * 0.4);
      const elbow = y + beat * 0.07 + 0.03;
      const tip = y + Math.sin(this.t * 11 - back * 0.7 + i * 0.4 - 0.6) * 0.2;
      // Beak to breast, breast to the feet trailing behind.
      tri([x, y + 0.02, z + 0.3], [x + 0.05, y, z + 0.06], [x - 0.05, y, z + 0.06]);
      tri([x - 0.05, y, z + 0.06], [x + 0.05, y, z + 0.06], [x, y - 0.02, z - 0.36]);
      for (const q of [1, -1]) {
        const root = [x + q * 0.03, y, z + 0.1];
        const rear = [x + q * 0.03, y, z - 0.09];
        const bend = [x + q * 0.2, elbow, z + 0.15];
        const under = [x + q * 0.22, elbow, z - 0.07];
        const end = [x + q * 0.46, tip, z - 0.02];
        // (Turned over on the left, so the pale side stays up.)
        const [a, b] = q > 0 ? [0, 1] : [1, 0];
        const both = (u: number[], v: number[], w: number[]): void => tri(u, [v, w][a]!, [v, w][b]!);
        both(root, bend, rear);
        both(bend, under, rear);
        both(bend, end, under);
      }
    }
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/**
 * The end of the longest night: over the length of a step the air greys, then warms, the stars go
 * out, and the sun comes up behind the camp. Starts from whatever night the level was lit with, and
 * can go back to it (Raj goes down, and the last minute starts again).
 */
export class Sunrise {
  private on = false;
  private readonly air0 = new THREE.Color();
  private readonly hemi0 = new THREE.Color();
  private readonly ground0 = new THREE.Color();
  private readonly moon0 = new THREE.Color();
  private readonly zenith = new THREE.Color();
  private readonly dir = new THREE.Vector3();
  private readonly tone = new THREE.Color();
  private fog0 = 0;
  private egrets: Egrets | null = null;

  constructor(private readonly scene: THREE.Scene, private readonly hemi: THREE.HemisphereLight, private readonly moon: THREE.DirectionalLight) {}

  /** A level was built, with its own light. */
  reset(): void {
    this.on = false;
    this.egrets?.dispose();
    this.egrets = null;
  }

  /** `k`: 0 night, 1 the sun is up. Call after the lights have been set for the frame. */
  update(dt: number, k: number, air: THREE.Color, sky: SkyDome | null, fog: THREE.Fog): void {
    if (!this.on) {
      if (k <= 0) return;
      this.on = true;
      this.air0.copy(air);
      this.hemi0.copy(this.hemi.color);
      this.ground0.copy(this.hemi.groundColor);
      this.moon0.copy(this.moon.color);
      this.fog0 = fog.far;
    }
    // The grey comes first, the colour in the second half.
    const grey = THREE.MathUtils.smoothstep(k, 0, 0.8);
    const warm = THREE.MathUtils.smoothstep(k, 0.35, 1);
    air.copy(this.air0).lerp(this.tone.set('#5a6684'), grey * 0.8).lerp(DAWN.air, warm * 0.9);
    this.hemi.color.copy(this.hemi0).lerp(DAWN.hemi, warm);
    this.hemi.groundColor.copy(this.ground0).lerp(DAWN.ground, warm);
    this.hemi.intensity *= 1 + grey * 0.55;
    this.moon.color.copy(this.moon0).lerp(DAWN.sun, warm);
    this.moon.intensity *= 1 + warm * 0.85;
    fog.far = this.fog0 + warm * 16;
    if (sky) {
      this.zenith.copy(DAWN.night).lerp(DAWN.top, grey);
      sky.tint(air, this.zenith, 0.75 - warm * 0.1, 1 - grey, 0.35 + warm * 0.45);
      sky.sunAt(this.dir.copy(k < 0.35 ? HIGH : LOW).setY(k < 0.35 ? HIGH.y : LOW.y + warm * 0.1), this.tone.copy(DAWN.moonlit).lerp(DAWN.sun, warm), warm * 0.9);
    }
    if (k > 0.42 && !this.egrets) this.scene.add((this.egrets = new Egrets()).mesh);
    if (this.egrets) {
      this.egrets.mesh.visible = k > 0.42;
      this.egrets.update(dt);
    }
    if (k <= 0) this.on = false;
  }
}
