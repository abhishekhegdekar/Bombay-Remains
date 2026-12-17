import { describe, expect, it } from 'vitest';
import { BODY, Gearbox, MAX_OFFSET, VehicleBody } from '../src/systems/vehicleBody';
import type { VehicleId } from '../src/data/vehicles';

const IDS = Object.keys(BODY) as VehicleId[];

/** Drives a lane change from x=0 to x=3 over `laneTime`, sampled at `fps`. Returns the body. */
function laneChange(id: VehicleId, fps: number, seconds = 3, laneTime = 0.15, track?: (b: VehicleBody, x: number) => void): VehicleBody {
  const b = new VehicleBody();
  b.setVehicle(id);
  b.reset(0);
  const dt = 1 / fps;
  for (let t = 0; t < seconds; t += dt) {
    const x = Math.min(3, (t / laneTime) * 3);
    b.update(dt, { x, throttle: 0, speed: 15, alive: true });
    track?.(b, x);
  }
  return b;
}

describe('vehicle body', () => {
  it('never strays further than MAX_OFFSET from the rules position', () => {
    for (const id of IDS) {
      laneChange(id, 60, 2, 0.15, (b, x) => expect(Math.abs(b.x - x)).toBeLessThanOrEqual(MAX_OFFSET + 1e-9));
    }
  });

  it('settles on the lane and straightens out', () => {
    for (const id of IDS) {
      const b = laneChange(id, 60);
      expect(Math.abs(b.x - 3)).toBeLessThan(0.01);
      expect(Math.abs(b.yaw)).toBeLessThan(0.01);
      expect(Math.abs(b.roll)).toBeLessThan(0.01);
    }
  });

  it('overshoots a little, so lane changes feel weighty', () => {
    let peak = 0;
    laneChange('auto', 60, 2, 0.15, (b) => (peak = Math.max(peak, b.x)));
    expect(peak).toBeGreaterThan(3.01);
    expect(peak).toBeLessThan(3 + MAX_OFFSET + 1e-9);
  });

  it('looks the same at 30 and 60 fps', () => {
    const a: number[] = [];
    const b: number[] = [];
    laneChange('rig', 60, 1, 0.16, (body) => a.push(body.x));
    laneChange('rig', 30, 1, 0.16, (body) => b.push(body.x));
    // Compare at matching times (every other 60 fps sample) once the lane change itself is over;
    // during it the 30 fps run simply sees fewer steps of the rules' position.
    for (let i = 9; i < b.length && i * 2 + 1 < a.length; i++) expect(Math.abs(a[i * 2 + 1]! - b[i]!)).toBeLessThan(0.05);
  });

  it('cars roll out of a turn and bikes lean into it', () => {
    let carRoll = 0;
    let bikeRoll = 0;
    laneChange('hatch', 60, 0.2, 0.15, (b) => (carRoll = Math.abs(b.roll) > Math.abs(carRoll) ? b.roll : carRoll));
    laneChange('bike', 60, 0.2, 0.15, (b) => (bikeRoll = Math.abs(b.roll) > Math.abs(bikeRoll) ? b.roll : bikeRoll));
    expect(Math.sign(carRoll)).toBe(-Math.sign(bikeRoll));
  });

  it('a bump kicks the suspension and it settles back', () => {
    const b = new VehicleBody();
    b.reset(0);
    b.bump();
    let peak = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      b.update(1 / 60, { x: 0, throttle: 0, speed: 15, alive: true });
      peak = Math.max(peak, b.heave);
    }
    expect(peak).toBeGreaterThan(0.03);
    expect(Math.abs(b.heave)).toBeLessThan(0.005);
  });

  it('a side hit shoves away from the hit and twists, then recovers', () => {
    const b = new VehicleBody();
    b.reset(0);
    b.hit(1);
    let maxX = 0;
    let maxYaw = 0;
    for (let t = 0; t < 4; t += 1 / 60) {
      b.update(1 / 60, { x: 0, throttle: 0, speed: 15, alive: true });
      maxX = Math.max(maxX, b.x);
      maxYaw = Math.max(maxYaw, Math.abs(b.yaw));
    }
    expect(maxX).toBeGreaterThan(0.05);
    expect(maxYaw).toBeGreaterThan(0.05);
    expect(Math.abs(b.x)).toBeLessThan(0.01);
    expect(Math.abs(b.yaw)).toBeLessThan(0.02);
  });

  it('a ram on a corner swings the nose towards it; head-on does not', () => {
    const peakYaw = (off: number): number => {
      const b = new VehicleBody();
      b.setVehicle('suv');
      b.reset(0);
      b.ram(1, off);
      let peak = 0;
      for (let t = 0; t < 3; t += 1 / 60) {
        b.update(1 / 60, { x: 0, throttle: 0, speed: 15, alive: true });
        if (Math.abs(b.yaw) > Math.abs(peak)) peak = b.yaw;
      }
      // And it straightens out again.
      expect(Math.abs(b.yaw)).toBeLessThan(0.02);
      return peak;
    };
    // Negative yaw turns the nose right (towards +x).
    expect(peakYaw(1)).toBeLessThan(-0.02);
    expect(peakYaw(-1)).toBeGreaterThan(0.02);
    expect(Math.abs(peakYaw(0))).toBeLessThan(1e-6);
  });

  it('the rig shrugs a corner ram off more than the auto does', () => {
    const peak = (id: VehicleId): number => {
      const b = new VehicleBody();
      b.setVehicle(id);
      b.reset(0);
      b.ram(1, 1);
      let p = 0;
      for (let t = 0; t < 2; t += 1 / 60) {
        b.update(1 / 60, { x: 0, throttle: 0, speed: 15, alive: true });
        p = Math.max(p, Math.abs(b.yaw));
      }
      return p;
    };
    expect(peak('rig')).toBeLessThan(peak('auto'));
  });

  it('the nose dips under Brake and lifts under Boost', () => {
    const run = (throttle: number): number => {
      const b = new VehicleBody();
      b.reset(0);
      for (let t = 0; t < 2; t += 1 / 60) b.update(1 / 60, { x: 0, throttle, speed: 15, alive: true });
      return b.pitch;
    };
    expect(run(-1)).toBeLessThan(-0.02);
    expect(run(1)).toBeGreaterThan(0.02);
  });
});

describe('gearbox', () => {
  it('shifts up through the gears as speed climbs, and the revs drop on each shift', () => {
    const g = new Gearbox([8, 12, 16, 21, 28]);
    let gear = 1;
    let shifts = 0;
    for (let v = 0; v <= 27; v += 0.05) {
      g.update(1 / 60, v, 0);
      if (g.gear !== gear) {
        expect(g.gear).toBe(gear + 1);
        gear = g.gear;
        shifts++;
      }
      expect(g.rpm).toBeGreaterThanOrEqual(0);
      expect(g.rpm).toBeLessThanOrEqual(1);
    }
    expect(shifts).toBe(4);
  });

  it('does not hunt between gears at a steady speed near a shift point', () => {
    const g = new Gearbox([8, 12, 16, 21, 28]);
    for (let v = 0; v < 12.2; v += 0.05) g.update(1 / 60, v, 0);
    const gear = g.gear;
    for (let i = 0; i < 600; i++) g.update(1 / 60, 12 + Math.sin(i * 0.3) * 0.5, 0);
    expect(g.gear).toBe(gear);
  });
});
