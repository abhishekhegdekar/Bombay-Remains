/**
 * Raj's phone with a government alert on it: the same one buzzing on the bedside table in the first
 * scene and held in his hand in the courtyard. The screen is really written on, so it can be seen
 * close; the sender is a made-up state system with no real emblem or name.
 */
import * as THREE from 'three';
import { GeoBuilder } from './geo';
import type { Figure } from './rig';
import { Surf } from './surfaces';

export const PHONE = { w: 0.074, h: 0.156, d: 0.0085 } as const;

/** The alert as the phone shows it: a red bar, a warning sign, and the words. */
function paintScreen(clock: string, title: string, text: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  [c.width, c.height] = [256, 540];
  const g = c.getContext('2d')!;
  g.fillStyle = '#0d1322';
  g.fillRect(0, 0, 256, 540);
  g.fillStyle = '#dfe6f2';
  g.font = '600 20px system-ui, sans-serif';
  g.fillText(clock, 18, 30);
  g.fillRect(212, 16, 24, 12);
  g.font = '300 62px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(clock, 128, 112);
  g.textAlign = 'left';
  // The card.
  g.fillStyle = '#f7f3ec';
  g.beginPath();
  g.roundRect(12, 150, 232, 330, 16);
  g.fill();
  g.fillStyle = '#c4211a';
  g.beginPath();
  g.roundRect(12, 150, 232, 66, [16, 16, 0, 0]);
  g.fill();
  g.fillStyle = '#ffd34a';
  g.beginPath();
  g.moveTo(40, 166);
  g.lineTo(60, 200);
  g.lineTo(20, 200);
  g.fill();
  g.fillStyle = '#ffffff';
  g.font = '800 19px system-ui, sans-serif';
  title.split('|').forEach((l, i) => g.fillText(l, 70, 177 + i * 23));
  g.fillStyle = '#1b1a1e';
  g.font = '600 20px system-ui, sans-serif';
  let [line, y] = ['', 248];
  for (const w of text.split(' ')) {
    if (g.measureText(`${line} ${w}`).width > 204) {
      g.fillText(line, 26, y);
      [line, y] = ['', y + 28];
    }
    line = line ? `${line} ${w}` : w;
  }
  g.fillText(line, 26, y);
  return c;
}

export class AlertPhone {
  readonly group = new THREE.Group();
  private readonly screen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  constructor(mat: THREE.Material, clock: string, title: string, text: string) {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    b.rbox(PHONE.w, PHONE.h, PHONE.d, 0, 0, 0, '#15171c', 0.004, 2);
    b.rbox(PHONE.w + 0.0016, PHONE.h + 0.0016, PHONE.d * 0.5, 0, 0, 0, '#6a7078', 0.002, 1);
    for (const [x, y] of [[0.02, 0.058], [0.02, 0.04]] as const) b.add(new THREE.CylinderGeometry(0.0065, 0.0065, 0.002, 14), '#0a0b0d', x, y, -PHONE.d / 2 - 0.001, Math.PI / 2);
    const tex = new THREE.CanvasTexture(paintScreen(clock, title, text));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(PHONE.w - 0.005, PHONE.h - 0.006), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
    this.screen.position.z = PHONE.d / 2 + 0.0008;
    this.screen.userData.backdrop = true;
    this.group.add(new THREE.Mesh(b.build(), mat), this.screen);
  }

  /** How bright the screen is: 0 off, 1 full. */
  light(k: number): void {
    this.screen.material.color.setScalar(0.02 + 0.98 * k);
  }
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** Held up to be read: before the chest, the back of it along his fingers, its face up at his. */
const READ = { at: V(0.075, 0.31, 0.33), fingers: V(-0.78, 0.6, 0.18), palm: V(-0.06, 0.52, -0.85), pole: V(0.7, -1, -0.15) };

/** `f` holds the phone in the right hand and reads it, `k` 0 (arm down) to 1. The phone hangs on their torso. */
export function readPhone(f: Figure, phone: AlertPhone, k: number): void {
  const at = READ.at.clone().lerp(V(0.2, 0.06, 0.3), 1 - k);
  const palm = READ.palm.clone().lerp(V(-0.2, 0.9, -0.4), 1 - k).normalize();
  f.hand('R', { ...READ, at, palm }, 1, [0.42, 0.4, 0.46]);
  // Flat on the fingers, long side up, a little across the palm.
  const face = palm;
  const up = V(-0.12, 1, 0.3).addScaledVector(face, -V(-0.12, 1, 0.3).dot(face)).normalize();
  phone.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 0).crossVectors(up, face), up, face));
  phone.group.position.copy(at).addScaledVector(face, 0.006).addScaledVector(up, 0.02);
}
