import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ChaseCam, cockpitEye, nextDriveView, nextFootView, seatKind, ShoulderCam, viewAheadFor, DRIVE_VIEWS } from '../src/render3d/views';
import { Cockpit } from '../src/render3d/cockpit';
import { VEHICLES, type VehicleId } from '../src/data/vehicles';
import { SaveStore, type StorageLike } from '../src/storage/save';

const IDS = Object.keys(VEHICLES) as VehicleId[];

describe('camera views', () => {
  it('cycles top, chase, cockpit and back; top and third on foot', () => {
    expect(nextDriveView('top')).toBe('chase');
    expect(nextDriveView('chase')).toBe('cockpit');
    expect(nextDriveView('cockpit')).toBe('top');
    expect(nextFootView('top')).toBe('third');
    expect(nextFootView('third')).toBe('top');
  });

  it('spawns rows further out in the low views, and as before in the top view', () => {
    expect(viewAheadFor('top')).toBe(46);
    for (const v of DRIVE_VIEWS) if (v !== 'top') expect(viewAheadFor(v)).toBeGreaterThan(80);
  });

  it('puts the driver right of centre in cars (right-hand drive) and in the middle on autos and bikes', () => {
    for (const id of IDS) {
      const e = cockpitEye(id);
      const d = VEHICLES[id];
      expect(Math.abs(e.z)).toBeLessThan(d.length / 2);
      expect(Math.abs(e.x)).toBeLessThan(d.width / 2);
      expect(e.y).toBeGreaterThan(1);
      if (seatKind(id) === 'car' || seatKind(id) === 'open') expect(e.x).toBeGreaterThan(0.2);
      else expect(e.x).toBe(0);
    }
  });

  it('chase camera sits behind and above the ride and looks down the road past it', () => {
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    ChaseCam.want({ x: 1, y: 0, z: -100, yaw: 0, speedK: 0, length: 4.6, height: 2.1 }, pos, look);
    expect(pos.z).toBeGreaterThan(-100 + 4.6 / 2);
    expect(pos.y).toBeGreaterThan(2.1);
    expect(look.z).toBeLessThan(-100);
    expect(pos.x).toBeCloseTo(1);
    // Faster: further back.
    const fast = new THREE.Vector3();
    ChaseCam.want({ x: 1, y: 0, z: -100, yaw: 0, speedK: 1, length: 4.6, height: 2.1 }, fast, look);
    expect(fast.z).toBeGreaterThan(pos.z);
  });

  it('chase camera trails a lane change and catches up', () => {
    const c = new ChaseCam();
    const t = { x: 0, y: 0, z: 0, yaw: 0, speedK: 0, length: 4, height: 1.7 };
    c.update(1 / 60, t);
    t.x = 3;
    c.update(1 / 60, t);
    expect(c.pos.x).toBeGreaterThan(0);
    expect(c.pos.x).toBeLessThan(3);
    for (let i = 0; i < 240; i++) c.update(1 / 60, t);
    expect(c.pos.x).toBeCloseTo(3, 1);
  });

  it('shoulder camera stays behind Raj and pulls in before a wall, never through it', () => {
    const s = new ShoulderCam();
    s.yaw = 0;
    s.update(1, 0, 0, () => false);
    expect(s.pos.z).toBeGreaterThan(3);
    // A wall 1.5 m behind Raj.
    const wall = (_x: number, z: number): boolean => z > 1.5;
    s.update(1 / 60, 0, 0, wall);
    expect(s.pos.z).toBeLessThan(1.5);
    expect(s.dist).toBeGreaterThanOrEqual(ShoulderCam.MIN);
    // Walking is relative to the camera: up goes where it looks.
    const o = { x: 0, z: 0 };
    s.toWorld(0, 1, o);
    expect(o.z).toBeCloseTo(-1);
    s.yaw = Math.PI / 2;
    s.toWorld(0, 1, o);
    expect(o.x).toBeCloseTo(-1);
    s.toWorld(1, 0, o);
    expect(o.z).toBeCloseTo(-1);
  });

  it('builds a cockpit for every ride, light enough for phones, and turns its wheel', () => {
    const mats = { interior: new THREE.MeshLambertMaterial(), paint: new THREE.MeshLambertMaterial(), glow: new THREE.MeshBasicMaterial() };
    for (const id of IDS) {
      const c = new Cockpit(id, undefined, mats);
      let tris = 0;
      c.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const g = m.geometry;
        tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
        expect(m.frustumCulled).toBe(false);
      });
      // v4.1: a modelled dashboard fills a third of the screen here, while the ride's outside is not drawn.
      expect(tris, id).toBeLessThan(18_000);
      expect(tris, id).toBeGreaterThan(300);
      const wheel = c.group.children.find((ch) => ch instanceof THREE.Group) as THREE.Group;
      c.update(0.5, 1);
      expect(Math.abs(wheel.rotation.z)).toBeGreaterThan(0.05);
      c.dispose();
    }
  });
});

class Mem implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

describe('view settings', () => {
  it('default to the classic top views and survive a bad save', () => {
    const st = new SaveStore(new Mem());
    const d = st.load();
    expect(d.settings.driveView).toBe('top');
    expect(d.settings.footView).toBe('top');
    d.settings.driveView = 'cockpit';
    d.settings.footView = 'third';
    st.save(d);
    const back = st.load();
    expect(back.settings.driveView).toBe('cockpit');
    expect(back.settings.footView).toBe('third');
  });
});
