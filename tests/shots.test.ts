import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { closeUp, crane, DRIFT, LENS, MIN_HOLD, overShoulder, portraitFov, Reel, track, type CamPose } from '../src/render3d/shots';

const pose = (): CamPose => ({ pos: new THREE.Vector3(), look: new THREE.Vector3() });

describe('shot grammar', () => {
  it('lenses get longer from wide to close, and drones drift least', () => {
    expect(LENS.establish).toBeGreaterThan(LENS.track);
    expect(LENS.track).toBeGreaterThan(LENS.ots);
    expect(LENS.ots).toBeGreaterThan(LENS.close);
    expect(DRIFT.establish).toBeLessThan(DRIFT.close);
    // The old single lens: 45° landscape, 64° portrait.
    expect(portraitFov(45)).toBeCloseTo(64, 0);
    expect(portraitFov(80)).toBeLessThanOrEqual(70);
  });

  it('plays shots back to back and flags a cut only between shots', () => {
    const a = crane('establish', 2, [0, 10, 0], [0, 5, 0], [0, 0, -10], [0, 0, -10]);
    const b = closeUp('close', 1.5, () => [0, 1.6, 0], [0, 0, 1], 1.2);
    const reel = new Reel([a, b]);
    expect(reel.len).toBeCloseTo(3.5);
    const first = reel.at(0);
    expect(first.index).toBe(0);
    expect(first.cut).toBe(false);
    expect(reel.at(1.9).cut).toBe(false);
    const c = reel.at(2.1);
    expect(c.index).toBe(1);
    expect(c.cut).toBe(true);
    expect(c.local).toBeCloseTo(0.1);
    expect(reel.at(2.2).cut).toBe(false);
    // Past the end it holds the last frame of the last shot.
    const end = reel.at(9);
    expect(end.index).toBe(1);
    expect(end.u).toBe(1);
  });

  it('moves smoothly within a shot (no jumps frame to frame)', () => {
    const reel = new Reel([crane('establish', 4, [100, 30, 300], [10, 15, 70], [0, 10, 0], [0, 8, -20]), track(3, () => [0, 0, -5], [2, 1, -6], [3, 1.6, -9])]);
    const p = pose();
    const prev = new THREE.Vector3();
    for (let t = 0; t < reel.len; t += 1 / 60) {
      const a = reel.frame(t, p);
      if (t > 0 && !a.cut) expect(p.pos.distanceTo(prev)).toBeLessThan(2);
      prev.copy(p.pos);
    }
  });

  it('over the shoulder stands behind the listener, off to one side, and looks at the subject', () => {
    const head = new THREE.Vector3(0, 1.6, 0);
    const subject = new THREE.Vector3(0, 1.4, -10);
    const p = pose();
    overShoulder(2, () => head, () => subject, { side: 1, back: 0.8, out: 0.4 }).frame(0, 0, p);
    // Behind (the subject is towards -z) and to the right of the line.
    expect(p.pos.z).toBeGreaterThan(head.z);
    expect(p.pos.x).toBeGreaterThan(0.3);
    expect(p.look.equals(subject)).toBe(true);
    // The listener's head is in front of the camera but off the centre line: at the frame's edge.
    const toHead = head.clone().sub(p.pos).normalize();
    const toSubj = subject.clone().sub(p.pos).normalize();
    const angle = THREE.MathUtils.radToDeg(toHead.angleTo(toSubj));
    expect(angle).toBeGreaterThan(8);
    expect(angle).toBeLessThan(LENS.ots);
    // Mirrored for the other side.
    overShoulder(2, () => head, () => subject, { side: -1, back: 0.8, out: 0.4 }).frame(0, 0, p);
    expect(p.pos.x).toBeLessThan(-0.3);
  });

  it('in a narrow (portrait) frame it swings the aim so the listener stays in the edge of frame', () => {
    const head = new THREE.Vector3(0, 1.6, 0);
    const subject = new THREE.Vector3(-3, 1.3, -17);
    const p: CamPose = { ...pose(), narrow: true };
    overShoulder(2, () => head, () => subject, { side: 1, back: 1.15, out: 0.55 }).frame(0, 0, p);
    const flat = (v: THREE.Vector3): THREE.Vector3 => v.clone().sub(p.pos).setY(0).normalize();
    const off = flat(head).angleTo(flat(p.look));
    expect(off).toBeLessThanOrEqual(0.271);
    // Wide frames keep the aim on the subject.
    const w = pose();
    overShoulder(2, () => head, () => subject, { side: 1, back: 1.15, out: 0.55 }).frame(0, 0, w);
    expect(w.look.equals(subject)).toBe(true);
  });

  it('a close-up pushes in over the shot', () => {
    const shot = closeUp('close', 2, () => [0, 1.6, 0], [0, 0, 1], 1.5, { push: 0.4 });
    const p = pose();
    shot.frame(0, 0, p);
    const d0 = p.pos.distanceTo(new THREE.Vector3(0, 1.6, 0));
    shot.frame(1, 2, p);
    const d1 = p.pos.distanceTo(new THREE.Vector3(0, 1.6, 0));
    expect(d0).toBeCloseTo(1.5, 2);
    expect(d1).toBeLessThan(d0 - 0.3);
  });

  it('refuses a shot too short to read', () => {
    expect(MIN_HOLD).toBeGreaterThanOrEqual(1);
    expect(() => new Reel([closeUp('reaction', 0.4, () => [0, 1.6, 0], [0, 0, 1], 1)])).toThrow(/under/);
  });
});
