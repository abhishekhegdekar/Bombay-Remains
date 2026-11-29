import { expect, it } from 'vitest';
import { VEHICLE_ORDER } from '../src/data/vehicles';
import { STEP } from '../src/core/loop';
import { VEHICLES, type VehicleId } from '../src/data/vehicles';
import { BALANCE as B } from '../src/data/balance';
import { World } from '../src/systems/world';
import { MAPS } from '../src/data/maps';
import { OBSTACLES } from '../src/data/obstacles';
import { laneCenter, obstacleHalfW, obstacleHalfH } from '../src/systems/collision';

/** A bot that misses a fraction of its dodges, like an average player, chasing nothing. */
function run(vid: VehicleId, mapId: string, seed: number, miss: number) {
  const V = VEHICLES[vid];
  const map = (MAPS as Record<string, any>)[mapId];
  const w = new World(V, seed, map.laneCount, map.mix);
  w.viewAhead = 46;
  w.reset(seed);
  const phw = (V.width * B.hitboxScale) / 2, phh = (V.length * B.hitboxScale) / 2;
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const danger = (lane: number): number => {
    let tMin = Infinity; const x = laneCenter(lane);
    for (const o of w.obstacles) {
      if (!o.active || o.hit || o.passed || o.down > 0 || OBSTACLES[o.kind].effect === 'slow') continue;
      if (Math.abs(o.x - x) >= obstacleHalfW(o.kind) + phw) continue;
      const gap = o.y - obstacleHalfH(o.kind) - (w.dist + phh);
      const t = gap <= 0 ? 0 : gap / Math.max(0.1, (1 - o.motion) * w.speed);
      if (o.y + obstacleHalfH(o.kind) > w.dist - phh) tMin = Math.min(tMin, t);
    }
    return tMin;
  };
  let skipUntil = 0;
  let i = 0;
  for (; i < 60 * 600 && w.alive; i++) {
    const tNow = i * STEP;
    if (tNow >= skipUntil && w.lanePos === w.targetLane && danger(w.targetLane) < 1.4) {
      if (rnd() < miss) skipUntil = tNow + 1.2;
      else {
        let best = w.targetLane, bestT = danger(best);
        for (let lane = 0; lane < w.laneCount; lane++) {
          const steps = Math.abs(lane - w.targetLane); let ok = true;
          for (let s = 1; s <= steps; s++) { const mid = w.targetLane + Math.sign(lane - w.targetLane) * s; if (danger(mid) < s * V.laneChangeTime + 0.05) ok = false; }
          const t = danger(lane);
          if (ok && t > bestT + 0.01) { best = lane; bestT = t; }
        }
        if (best !== w.targetLane) w.steer(best < w.targetLane ? -1 : 1);
      }
    }
    w.update(STEP); w.clearEvents();
  }
  return { sec: i * STEP, dist: w.dist, coins: w.coinCount, score: w.score };
}

it('coins: a new ride after a few runs, every ride in a few hours of play', () => {
  // An average player: misses about 1 dodge in 16 and drives the auto.
  let sec = 0;
  let coins = 0;
  const N = 12;
  for (let s = 1; s <= N; s++) {
    const r = run('auto', 'mumbai', s, 0.06);
    sec += r.sec;
    coins += r.coins + Math.floor(r.dist / B.distanceCoinMetres);
  }
  const perRun = coins / N;
  const perMin = (coins / sec) * 60;
  const prices = VEHICLE_ORDER.map((id) => VEHICLES[id].price).filter((p) => p > 0).sort((a, b) => a - b);
  // The first new ride takes 2 to 4 runs.
  expect(prices[0]! / perRun).toBeGreaterThanOrEqual(2);
  expect(prices[0]! / perRun).toBeLessThanOrEqual(4);
  // Every ride (ten of them since v2.0), bought one after another, takes 3 to 7 hours of driving.
  const hours = prices.reduce((a, b) => a + b, 0) / perMin / 60;
  expect(hours).toBeGreaterThan(3);
  expect(hours).toBeLessThan(7);
});
