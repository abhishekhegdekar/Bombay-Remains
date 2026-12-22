import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { ObstacleKind } from '../src/data/obstacles';
import { RIDE_PAINTS, VEHICLES, VEHICLE_ORDER, ridePaintColour, type VehicleId } from '../src/data/vehicles';
import { laneCenter } from '../src/systems/collision';
import { ABILITY, POWER_TIME, World } from '../src/systems/world';
import { BODY, VehicleBody } from '../src/systems/vehicleBody';
import { playerVehicleGeo } from '../src/render3d/props';
import { damageStage } from '../src/render3d/rideFx';

/** A fresh run on an empty road with one obstacle right in front of the ride. */
function road(id: VehicleId, kind: ObstacleKind, ahead = 1.5): { w: World; o: World['obstacles'][number] } {
  const w = new World(VEHICLES[id], 7);
  w.reset(7);
  for (const k of w.obstacles) k.active = false;
  const o = w.obstacles[0]!;
  Object.assign(o, { active: true, kind, x: laneCenter(w.lanePos), y: w.dist + ahead, hit: false, passed: false, motion: 0, down: 0, cleared: 0, variant: 0 });
  return { w, o };
}

const drive = (w: World, sec: number): void => {
  for (let t = 0; t < sec; t += STEP) {
    w.update(STEP);
    w.clearEvents();
  }
};

describe('ride abilities', () => {
  it('the bar fills with distance, faster on the electric auto, and starts half full', () => {
    const a = new World(VEHICLES.auto, 1);
    const e = new World(VEHICLES.eauto, 1);
    expect(a.charge).toBe(ABILITY.start);
    expect(a.useAbility()).toBe(false);
    for (const w of [a, e]) {
      w.invuln = 999;
      for (let i = 0; i < 60 * 4; i++) {
        w.invuln = 999;
        w.update(STEP);
        w.clearEvents();
      }
    }
    expect(e.charge).toBeGreaterThan(a.charge);
    // Topped up, it goes off once and empties.
    a.charge = 1;
    expect(a.useAbility()).toBe(true);
    expect(a.charge).toBe(0);
    expect(a.useAbility()).toBe(false);
  });

  it('jugaad turns a knock into a scrape: no dent, some speed lost', () => {
    const { w } = road('auto', ObstacleKind.Handcart);
    w.charge = 1;
    w.useAbility();
    const dents = w.dents;
    let scraped = false;
    for (let i = 0; i < 30; i++) {
      w.update(STEP);
      scraped ||= w.events.scrape;
      w.clearEvents();
    }
    expect(scraped).toBe(true);
    expect(w.dents).toBe(dents);
  });

  it('without the ability the same knock costs a dent', () => {
    const { w } = road('auto', ObstacleKind.Handcart);
    const dents = w.dents;
    drive(w, 0.5);
    expect(w.dents).toBe(dents - 1);
  });

  it('a wheelie rides over a large pothole, but not a car', () => {
    const hole = road('scooter', ObstacleKind.LargePothole);
    hole.w.charge = 1;
    hole.w.useAbility();
    drive(hole.w, 0.5);
    expect(hole.w.alive).toBe(true);
    const car = road('scooter', ObstacleKind.StoppedCar, 3);
    car.w.charge = 1;
    car.w.useAbility();
    drive(car.w, 0.6);
    expect(car.w.alive).toBe(false);
  });

  it('the SUV shoves a stopped car aside; the hatchback cannot', () => {
    const suv = road('suv', ObstacleKind.StoppedCar, 3);
    suv.w.charge = 1;
    suv.w.useAbility();
    const d = suv.w.dents;
    drive(suv.w, 0.6);
    expect(suv.w.dents).toBe(d);
    expect(suv.o.cleared).toBe(1);
    const hatch = road('hatch', ObstacleKind.StoppedCar, 3);
    const h = hatch.w.dents;
    drive(hatch.w, 0.6);
    expect(hatch.w.dents).toBe(h - 1);
  });

  it('the horn sends people and cows ahead off the road, but leaves cars', () => {
    const { w, o } = road('cab', ObstacleKind.Jaywalker, 20);
    const car = w.obstacles[1]!;
    Object.assign(car, { active: true, kind: ObstacleKind.StoppedCar, x: o.x, y: w.dist + 30, hit: false, passed: false, motion: 0, down: 0, cleared: 0 });
    w.charge = 1;
    w.useAbility();
    expect(w.events.scattered).toBe(1);
    expect(o.cleared).toBe(2);
    expect(car.cleared).toBe(0);
  });

  it('heavy rides plough through carts and barricades without a dent', () => {
    for (const id of ['suv', 'van', 'jeep'] as VehicleId[]) {
      const { w, o } = road(id, ObstacleKind.Barricade, 3);
      const d = w.dents;
      drive(w, 0.6);
      expect(w.dents, id).toBe(d);
      expect(o.cleared, id).toBe(1);
    }
  });

  it('the jeep steers as sharply in the rain; the hatchback slows down', () => {
    const wet = { fuel: false, ram: 0, gun: 0, tank: 1, grip: 0.7 };
    const jeep = new World(VEHICLES.jeep, 1);
    jeep.configure(VEHICLES.jeep, 3, { puddleRate: 0, specialRate: 0, specials: {} }, wet);
    const hatch = new World(VEHICLES.hatch, 1);
    hatch.configure(VEHICLES.hatch, 3, { puddleRate: 0, specialRate: 0, specials: {} }, wet);
    expect(jeep.laneTime).toBe(VEHICLES.jeep.laneChangeTime);
    expect(hatch.laneTime).toBeGreaterThan(VEHICLES.hatch.laneChangeTime);
  });

  it('the van keeps power-ups longer', () => {
    const w = new World(VEHICLES.van, 1);
    w.reset(1);
    const c = w.coins.find((x) => !x.active)!;
    Object.assign(c, { active: true, fuel: false, power: 'nitro', x: laneCenter(w.lanePos), y: w.dist + 0.2 });
    w.update(STEP);
    expect(w.powerT.nitro).toBeGreaterThan(POWER_TIME.nitro * 1.4);
  });
});

describe('new rides and the look', () => {
  it('every ride on sale has an ability, a price and a model within budget', () => {
    expect(VEHICLE_ORDER.length).toBe(10);
    for (const id of VEHICLE_ORDER) {
      const v = VEHICLES[id];
      expect(v.ability, id).toBeTruthy();
      if (id === 'auto' || id === 'eauto') continue;
      const n = playerVehicleGeo(id).getAttribute('position').count / 3;
      // Only one is ever drawn (parked ones are the thin versions), so a rounder body is affordable.
      // The jeep is open: its seats, cage and driver all show.
      expect(n, id).toBeLessThanOrEqual(id === 'jeep' ? 24_000 : 20_000);
    }
  });

  it('paint changes a ride but never the cab livery', () => {
    const red = RIDE_PAINTS.find((p) => p.id === 'red')!;
    expect(ridePaintColour(VEHICLES.hatch, 'red')).toBe(red.colour);
    expect(ridePaintColour(VEHICLES.hatch, 'stock')).toBeUndefined();
    expect(ridePaintColour(VEHICLES.cab, 'red')).toBeUndefined();
  });

  it('damage builds up as dents go', () => {
    const v = VEHICLES.suv;
    expect(damageStage(v, 4)).toBe(0);
    expect(damageStage(v, 3)).toBe(1);
    expect(damageStage(v, 2)).toBe(2);
    expect(damageStage(v, 1)).toBe(3);
    // A scooter has one dent: no smoking stage before the crash.
    expect(damageStage(VEHICLES.scooter, 1)).toBe(0);
  });

  it('the auto goes up on two wheels in a hard swerve; the hatchback stays flat', () => {
    const peak = (id: VehicleId): number => {
      const b = new VehicleBody();
      b.setVehicle(id);
      b.reset(0);
      let max = 0;
      for (let i = 0; i < 60; i++) {
        b.update(STEP, { x: i < 9 ? (i / 9) * 3 : 3, throttle: 0, speed: 20, alive: true });
        max = Math.max(max, Math.abs(b.roll));
      }
      return max;
    };
    expect(BODY.auto.rollMax).toBeGreaterThan(BODY.hatch.rollMax);
    expect(peak('auto')).toBeGreaterThan(peak('hatch') * 1.5);
    expect(peak('hatch')).toBeLessThan(0.13);
  });

  it('a wheelie lifts the nose', () => {
    const b = new VehicleBody();
    b.setVehicle('bike');
    b.reset(0);
    b.wheelie = true;
    for (let i = 0; i < 60; i++) b.update(STEP, { x: 0, throttle: 0, speed: 20, alive: true });
    expect(b.pitch).toBeGreaterThan(0.25);
  });
});
