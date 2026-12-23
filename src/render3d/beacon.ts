import * as THREE from 'three';

/**
 * The camp's beacon on the last drives: a lamp on the camp's radio mast, far down the road,
 * turning like a lighthouse. The game camera looks down at the road and never sees the horizon,
 * so the beacon shows itself the way a lighthouse does at sea: its beam sweeps in over the road
 * from ahead, and a pool of its light slides across the tarmac.
 *
 * Two draw calls (beam and ground pool), both additive and outside the fog, so they read through
 * rain and haze. Nothing is drawn while it is off.
 */
const BEAM_LEN = 150;
/** How far ahead the mast stands while the camp is still beyond view. */
export const BEACON_AHEAD = 110;
const MAST_H = 34;

function beamTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  // Across: soft edges. Along: fades out towards the far tip (v = 0 at the lamp).
  const across = g.createLinearGradient(0, 0, 64, 0);
  across.addColorStop(0, 'rgba(255,255,255,0)');
  across.addColorStop(0.5, 'rgba(255,255,255,1)');
  across.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = across;
  g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in';
  const along = g.createLinearGradient(0, 0, 0, 256);
  along.addColorStop(0, 'rgba(0,0,0,1)');
  along.addColorStop(0.25, 'rgba(0,0,0,0.75)');
  along.addColorStop(0.7, 'rgba(0,0,0,0.4)');
  along.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = along;
  g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function poolTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,0.9)');
  r.addColorStop(0.45, 'rgba(255,255,255,0.4)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export class Beacon {
  readonly group = new THREE.Group();
  private readonly beam: THREE.Mesh;
  private readonly pool: THREE.Mesh;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly poolMat: THREE.MeshBasicMaterial;
  private on = 0;
  private want = 0;
  /** 0 by day, 1 at night: the beam is far stronger in the dark. */
  private dark = 1;
  private t = Math.random() * 10;
  /** Seconds per turn of the lamp. */
  private readonly period = 8;

  constructor(scene: THREE.Scene) {
    this.beamMat = new THREE.MeshBasicMaterial({
      map: beamTexture(), color: '#dff4ff', transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
    });
    // Two crossed planes along -z make a beam that reads from any angle.
    const a = new THREE.PlaneGeometry(1, 1, 1, 10);
    a.translate(0, -0.5, 0);
    // Narrow at the lamp and widening as it goes.
    const pa = a.getAttribute('position');
    for (let i = 0; i < pa.count; i++) pa.setX(i, pa.getX(i) * (0.07 - 0.93 * pa.getY(i)));
    a.rotateX(Math.PI / 2);
    const b = a.clone();
    b.rotateZ(Math.PI / 2);
    const geo = new THREE.BufferGeometry();
    const merged = [a, b];
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    let base = 0;
    for (const g of merged) {
      const p = g.getAttribute('position');
      const u = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
        uv.push(u.getX(i), u.getY(i));
      }
      const ix = g.getIndex()!;
      for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + base);
      base += p.count;
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    a.dispose();
    b.dispose();
    this.beam = new THREE.Mesh(geo, this.beamMat);
    // About 8 m across, seen from above or the side.
    this.beam.scale.set(11, 11, BEAM_LEN);
    this.beam.frustumCulled = false;
    this.beam.renderOrder = 4;

    this.poolMat = new THREE.MeshBasicMaterial({
      map: poolTexture(), color: '#cfeaff', transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false,
    });
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.poolMat);
    this.pool.rotation.x = -Math.PI / 2;
    this.pool.scale.set(10, 16, 1);
    this.pool.position.y = 0.06;
    this.pool.renderOrder = 3;
    this.pool.frustumCulled = false;

    this.group.add(this.beam, this.pool);
    this.group.visible = false;
    scene.add(this.group);
  }

  /** Turns the beacon on for the final drives. `night` makes it bright; by day it is faint. */
  set(on: boolean, night: boolean): void {
    this.want = on ? 1 : 0;
    this.dark = night ? 1 : 0.35;
    if (!on) {
      this.on = 0;
      this.group.visible = false;
    }
  }

  get active(): boolean {
    return this.want > 0;
  }

  /** 0..1: how squarely the beam points at the player right now (for a glow on the HUD). */
  facing = 0;

  /**
   * `camZ` is the player's z, `left` the metres still to drive. The mast stays BEACON_AHEAD
   * metres ahead until the camp is nearer than that, then comes towards the player for real.
   */
  update(dt: number, camZ: number, left: number, sideX: number): void {
    if (!this.want) return;
    this.t += dt;
    this.on = Math.min(1, this.on + dt * 0.5);
    this.group.visible = true;
    const ahead = Math.max(25, Math.min(BEACON_AHEAD, left));
    const mx = sideX;
    const mz = camZ - ahead;
    // The lamp turns; the beam points back up the road when the angle is 0.
    const ang = ((this.t / this.period) % 1) * Math.PI * 2;
    // Swing either side of the line from the mast to the road, so each pass crosses the SUV.
    const aim = Math.atan2(-mx, ahead);
    const off = Math.sin(ang) * 0.5;
    const yaw = aim + off;
    this.facing = Math.exp(-((off / 0.14) ** 2));
    this.beam.position.set(mx, MAST_H, mz);
    // Aim down the road so the beam meets the ground just behind the SUV: from the game camera,
    // which looks down at the road, it reads as a shaft of light falling in from ahead.
    const pitch = Math.atan2(MAST_H, Math.hypot(ahead + 10, mx));
    this.beam.rotation.set(-pitch, Math.PI + yaw, 0, 'YXZ');
    // Where the beam's middle would brush the road: a soft pool sliding across the lanes.
    const reach = Math.hypot(ahead, mx) - 2;
    this.pool.position.set(mx + Math.sin(yaw) * reach, 0.06, mz + Math.cos(yaw) * reach);
    const strength = this.on * this.dark;
    // A lighthouse beam pulses as it passes: brightest when it faces the player.
    this.beamMat.opacity = strength * (0.14 + 0.26 * this.facing);
    this.poolMat.opacity = strength * (0.1 + 0.5 * this.facing);
  }

  dispose(): void {
    this.beam.geometry.dispose();
    this.pool.geometry.dispose();
    this.beamMat.map?.dispose();
    this.poolMat.map?.dispose();
    this.beamMat.dispose();
    this.poolMat.dispose();
  }
}
