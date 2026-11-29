import * as THREE from 'three';
import type { World } from '../systems/world';
import { ghostLane } from '../systems/freeRun';
import { laneCenter } from '../systems/collision';
import { Figure, type Look } from './rig';

/**
 * What Free Run's systems look like on the road: a fare waving at the kerb on a green marker,
 * the fare's drop-off as a lit gate across the road, and a see-through ghost of your best run.
 */

const FARE_LOOK: Look = {
  skin: '#a06a48', hair: '#1e1712', hairStyle: 'bun', top: '#2e7d6b', top2: '#f2c230', topStyle: 'kurta',
  legs: '#3b3a45', shoes: '#3a2a1a', extras: ['satchel'], longSleeves: false,
};

const GREEN = '#3ad17a';

export class FreeRunFx {
  private readonly fareFig: Figure;
  private readonly fareRing: THREE.Mesh;
  private readonly gate = new THREE.Group();
  private ghost: THREE.Object3D | null = null;
  private ghostLanes: number[] | null = null;
  /** The word hunt letter: a glowing disc with the letter on it, drawn on a small canvas. */
  private readonly letterSprite: THREE.Sprite;
  private readonly letterCtx: CanvasRenderingContext2D | null;
  private readonly letterTex: THREE.CanvasTexture;
  private letterShown = '';
  private readonly ghostMat = new THREE.MeshBasicMaterial({ color: '#bfe4ff', transparent: true, opacity: 0.22, depthWrite: false });

  constructor(private readonly scene: THREE.Scene, mat: THREE.Material, roadW: number) {
    this.fareFig = new Figure(FARE_LOOK, mat);
    this.fareFig.root.visible = false;
    scene.add(this.fareFig.root);
    const ringGeo = new THREE.RingGeometry(0.7, 0.95, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.fareRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.fareRing.visible = false;
    scene.add(this.fareRing);
    this.buildGate(roadW);
    scene.add(this.gate);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    this.letterCtx = cv.getContext('2d');
    this.letterTex = new THREE.CanvasTexture(cv);
    this.letterTex.colorSpace = THREE.SRGBColorSpace;
    this.letterSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.letterTex, depthWrite: false }));
    this.letterSprite.scale.set(1.3, 1.3, 1);
    this.letterSprite.visible = false;
    scene.add(this.letterSprite);
  }

  /** The drop-off: two lit posts at the kerbs, a banner between them and a band on the road. */
  buildGate(roadW: number): void {
    for (const c of [...this.gate.children]) {
      this.gate.remove(c);
      (c as THREE.Mesh).geometry?.dispose();
    }
    const glow = new THREE.MeshBasicMaterial({ color: GREEN });
    const post = new THREE.BoxGeometry(0.22, 4.2, 0.22);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(post, glow);
      m.position.set(s * (roadW / 2 + 0.3), 2.1, 0);
      this.gate.add(m);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(roadW + 0.8, 0.5, 0.12), new THREE.MeshBasicMaterial({ color: '#1d6b3f' }));
    bar.position.y = 4.1;
    this.gate.add(bar);
    const band = new THREE.Mesh(
      new THREE.PlaneGeometry(roadW, 1.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    band.position.y = 0.04;
    this.gate.add(band);
    this.gate.visible = false;
  }

  /** The ghost follows your best run's lanes; null hides it. Rebuilt from the ride's model. */
  setGhost(lanes: number[] | null, ride: THREE.Object3D | null): void {
    this.ghostLanes = lanes && lanes.length > 2 ? lanes : null;
    if (this.ghost) {
      this.scene.remove(this.ghost);
      this.ghost = null;
    }
    if (!this.ghostLanes || !ride) return;
    const g = ride.clone(true);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = this.ghostMat;
        m.castShadow = false;
      }
    });
    g.visible = false;
    this.ghost = g;
    this.scene.add(g);
  }

  update(world: World, cam: number, time: number, roadW: number, show: boolean): void {
    // Fare: the first pickup marker on the road.
    let pick = null as World['coins'][number] | null;
    let drop = null as World['coins'][number] | null;
    for (const c of world.coins) {
      if (!c.active) continue;
      if (c.fare === 1 && (!pick || c.y < pick.y)) pick = c;
      if (c.fare === 2) drop = c;
    }
    const f = this.fareFig;
    f.root.visible = this.fareRing.visible = show && pick !== null;
    if (pick && show) {
      const x = pick.x - roadW / 2;
      f.root.position.set(x, 0, -pick.y);
      f.root.rotation.y = Math.PI * 0.85;
      // Waving the right arm overhead.
      f.armR.rotation.set(Math.PI * 0.85, 0, Math.sin(time * 9) * 0.35 - 0.2);
      this.fareRing.position.set(x, 0.05, -pick.y);
      this.fareRing.scale.setScalar(1 + Math.sin(time * 5) * 0.08);
    }
    this.gate.visible = show && drop !== null;
    if (drop && show) this.gate.position.set(0, 0, -drop.y);
    // Word hunt letter.
    const lc = world.coins.find((c) => c.active && c.letter);
    this.letterSprite.visible = show && lc !== undefined;
    if (lc && show) {
      if (lc.letter !== this.letterShown && this.letterCtx) {
        this.letterShown = lc.letter!;
        const g = this.letterCtx;
        g.clearRect(0, 0, 128, 128);
        g.fillStyle = '#ffc21a';
        g.beginPath();
        g.arc(64, 64, 58, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = 8;
        g.strokeStyle = '#fff4c8';
        g.stroke();
        g.fillStyle = '#15161a';
        g.font = '900 78px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(this.letterShown, 64, 70);
        this.letterTex.needsUpdate = true;
      }
      this.letterSprite.position.set(lc.x - roadW / 2, 1.1 + Math.sin(time * 3) * 0.15, -lc.y);
    }
    // Ghost.
    if (this.ghost && this.ghostLanes) {
      const lane = show && world.alive ? ghostLane(this.ghostLanes, cam) : null;
      this.ghost.visible = lane !== null;
      if (lane !== null) {
        this.ghost.position.set(laneCenter(lane) - roadW / 2, 0, -cam);
        this.ghostMat.opacity = 0.16 + Math.sin(time * 3) * 0.05;
      }
    }
  }
}
