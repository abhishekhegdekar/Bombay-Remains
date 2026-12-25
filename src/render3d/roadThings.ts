import * as THREE from 'three';
import { HOLE_DRAWN } from './potholes';
import { blobStrength } from './blobs';
import { Toss } from '../systems/toss';
import { weld } from './weld';
import type { PowerKind, World } from '../systems/world';
import { OBSTACLES, ObstacleKind, POTHOLE_KINDS } from '../data/obstacles';
import { CHUNK_M } from './city';
import { ANIMATED_KINDS, TRAFFIC_KINDS, buildObstacleGeos } from './props';
import { VEHICLES } from '../data/vehicles';
import { creep } from './roadDead';
import { crowdDepthMaterial, crowdHitMaterials, crowdMaterial } from './crowd';
import { lowView } from './roadCamera';
import type { Renderer3D } from './renderer3d';
import { CHUNK_POOL, ZOMBIE_AIR, KNOCKABLE, DUST, DEBRIS, blockVariant, roadVariant } from './roadKit';

/** What lies and stands on the road each frame: coins, potholes, traffic, the dead, wrecks and stains. */

export function placeCoins(r3: Renderer3D, cam: number): void {
  const coins = r3.world.coins;
  const used: Record<PowerKind, number> = { magnet: 0, shield: 0, double: 0, nitro: 0, chest: 0 };
  for (const k of Object.keys(r3.powerPool) as PowerKind[]) for (const g of r3.powerPool[k]) g.visible = false;
  const w = r3.world;
  r3.shieldBubble.visible = w.shield && w.alive;
  if (r3.shieldBubble.visible) (r3.shieldBubble.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(r3.time * 6) * 0.06;
  r3.nitroFlame.visible = w.powerT.nitro > 0 && w.alive;
  if (r3.nitroFlame.visible) r3.nitroFlame.scale.set(1, 1, 0.8 + Math.random() * 0.5);
  // From the low views pickups stand right in the sightline to the road: there they are smaller,
  // sit lower, and turn to see-through gold (coinFade) so the potholes behind them still show.
  const low = r3.lowK;
  const lift = -0.22 * low;
  const pickK = 1 - 0.18 * low;
  r3.coinFade.uniforms.uLow.value = low;
  r3.coinMat.emissiveIntensity = 0.8 - 0.3 * low;
  for (let i = 0; i < coins.length; i++) {
    const c = coins[i]!;
    const can = r3.canMeshes[i]!;
    // Fares and drop-offs are drawn by FreeRunFx.
    const show = !r3.inGarage && c.active && !c.fare && !c.letter && c.y < cam + r3.world.viewAhead + 10;
    can.visible = show && c.fuel;
    if (can.visible) {
      can.position.set(c.x - r3.roadW / 2, 0.75 + lift + Math.sin(r3.time * 3 + c.y) * 0.12, -c.y);
      can.scale.setScalar(pickK);
      can.rotation.y = r3.time * 1.6;
    }
    const m = r3.coinMeshes[i]!;
    m.visible = show && !c.fuel && !c.power;
    if (show && c.power) {
      const g = r3.powerPool[c.power][used[c.power]++];
      if (g) {
        g.visible = true;
        g.position.set(c.x - r3.roadW / 2, 0, -c.y);
        const icon = g.children[1]!;
        icon.position.y = 1.0 + lift + Math.sin(r3.time * 3 + c.y) * 0.15;
        g.scale.setScalar(pickK);
        icon.rotation.y = r3.time * 2;
        const ring = g.children[0]!;
        ring.scale.setScalar(1 + Math.sin(r3.time * 5) * 0.08);
      }
    }
    if (!m.visible) continue;
    m.position.set(c.x - r3.roadW / 2, 0.75 + lift + Math.sin(r3.time * 4 + c.y) * 0.1, -c.y);
    m.scale.setScalar(1 - 0.36 * low);
    m.rotation.y = r3.time * 3 + c.y * 0.4;
  }
}

export function placePotholes(r3: Renderer3D, cam: number, dt: number): void {
  const obs = r3.world.obstacles;
  r3.roadBlobs.begin();
  const hz = r3.holes;
  r3.lowK += ((lowView(r3) ? 1 : 0) - r3.lowK) * 0.15;
  hz.uniforms.uLowView.value = r3.lowK;
  hz.uniforms.uTime.value = r3.time;
  hz.uniforms.uSun.value.copy(r3.sun.position).sub(r3.sun.target.position).normalize();
  hz.uniforms.uSky.value.copy(r3.hemi.color);
  // The markers and paint throw the headlamps back at night, and a little of them in murk.
  hz.uniforms.uGlow.value = r3.map.light.night ? 1 : THREE.MathUtils.clamp((1.6 - r3.sun.intensity) * 0.3, 0, 0.35);
  hz.begin();
  if (r3.dead) {
    r3.dead.group.visible = !r3.inGarage;
    const def = VEHICLES[r3.vehicleId];
    if (!r3.inGarage) r3.dead.update(obs, r3.auto.position.x, cam, def.width, def.length, dt, r3.time, r3.roadBlobs, r3.quality === 'high');
  }
  for (let i = 0; i < obs.length; i++) {
    const o = obs[i]!;
    const m = r3.slots[i]!;
    const show = !r3.inGarage && o.active && o.y > cam - 30 && o.y < cam + r3.world.viewAhead + 10;
    m.group.visible = show;
    if (!show) continue;
    m.prop.visible = !r3.dead?.drawn(o);
    m.prop.geometry = obstacleShapes(r3, o.kind)[o.variant] ?? m.prop.geometry;
    // People and zombies are crowds: the shader moves their limbs, and their shadows with them.
    const animated = ANIMATED_KINDS.has(o.kind);
    // A zombie knocked down gets materials of its own for the slot, so its limbs can go limp.
    const knocked = animated && o.down > 0;
    if (knocked) m.hit ??= crowdHitMaterials();
    m.prop.material = knocked ? m.hit!.mat : animated ? crowdMaterial() : TRAFFIC_KINDS.has(o.kind) ? r3.trafficMat : o.kind === ObstacleKind.Cow ? r3.cowMat : r3.stoodMat;
    m.prop.customDepthMaterial = knocked ? m.hit!.depth : animated ? crowdDepthMaterial() : undefined;
    m.group.position.set(o.x - r3.roadW / 2, 0, -o.y);
    if (POTHOLE_KINDS.has(o.kind)) {
      const d = OBSTACLES[o.kind];
      const kind = o.kind === ObstacleKind.Puddle ? 'puddle' : o.kind === ObstacleKind.LargePothole ? 'large' : 'small';
      hz.add(o.x - r3.roadW / 2, -o.y, d.w * HOLE_DRAWN, d.h * HOLE_DRAWN, kind, o.variant * 13 + Math.floor(o.y), r3.auto.position.x, r3.auto.position.z);
    }
    // Cows stand at an angle; bikes wobble a little.
    let ry = 0;
    let rx = 0;
    let rz = 0;
    if (o.kind === ObstacleKind.Cow) ry = ((o.variant * 7 + Math.floor(o.y)) % 5) * 0.35 - 0.7;
    else if (o.kind === ObstacleKind.Biker || o.kind === ObstacleKind.DeliveryBike) ry = Math.sin(r3.time * 3 + o.y) * 0.05;
    else if (o.kind === ObstacleKind.Zombie || o.kind === ObstacleKind.Horde) {
      if (o.down === 0) r3.splatted.delete(o);
      else if (r3.blood && !r3.splatted.has(o)) {
        r3.splatted.add(o);
        splat(r3, o.x - r3.roadW / 2, -o.y);
      }
      if (o.down > 0) {
        // Rammed: thrown up and ahead of the bumper, tumbling, then it lands flat and slides to
        // rest, and stays down until the road behind takes it off screen (blood only with the setting on).
        const t = o.down;
        const air = Math.min(t, ZOMBIE_AIR);
        const landed = t >= ZOMBIE_AIR;
        const k = Math.min(1, t / 0.35);
        const u = air / ZOMBIE_AIR;
        // Tips over backwards through the air, over-rotating a little mid-flight, and comes down
        // flat on its back: no snap at the landing. The limbs go limp in the shader (uCrowdHit).
        // Where the blow landed sets the direction: struck on one side, the body is thrown out
        // that way and spins about its feet; struck square, it goes straight ahead. How hard (the
        // speed at impact) sets how far and how high. A shot body barely leaves the ground.
        const push = o.push ?? o.fall * 0.5;
        const force = o.force ?? 1;
        const spin = push * (0.6 + 0.5 * force);
        rx = -1.5 * u - Math.sin(Math.PI * u) * 0.8 * Math.min(1, force);
        rz = o.fall * k * 0.6 + (landed ? 0 : Math.sin(air * 9) * 0.25 * Math.min(1, force));
        ry = o.fall * k * 0.3 + spin * k;
        // Thrown, it slides on and loses speed to friction: fast at first, easing to a stop with no
        // creep at the end (the exponential reaches rest within a second and a half).
        const slide = 1 - Math.exp(-t * 3.2);
        m.group.position.x += push * slide * (0.6 + 1.6 * force);
        m.group.position.z -= slide * (1.2 + 2.6 * force);
        // Lying on its back the body is about a hand thick. It lands with a short, heavy settle
        // (the dead do not bounce), then lies still.
        const after = Math.max(0, t - ZOMBIE_AIR);
        const hop = Math.min(1, 0.35 + 0.65 * force);
        m.group.position.y = landed ? 0.12 + 0.05 * Math.exp(-after * 12) * Math.sin(Math.min(Math.PI, after * 14)) : (3.4 * air - 7.4 * air * air) * hop + 0.12 * u;
        m.hit?.hit.value.set(t, o.fall || 1, ZOMBIE_AIR, 1);
      } else {
        // Staggering shuffle: the legs and lolling heads are in the crowd shader; the group drifts
        // and turns a little as it lurches about.
        const ph = r3.time * 2.2 + o.y;
        rz = Math.sin(ph) * 0.03;
        ry = Math.sin(ph * 0.5) * 0.2;
        m.group.position.x += Math.sin(ph * 0.5) * 0.12;
        m.group.position.z -= creep(o.y - cam);
      }
    }
    // Carts, barricades and roadworks that get hit (or ploughed with nitro) are knocked aside along
    // an arc and slide to rest. Cosmetic only: the rules already let the vehicle through.
    if (o.cleared === 2) {
      // Scurries off to the nearer kerb at a horn blast.
      let kn = r3.knocked.get(o);
      if (!kn) {
        kn = { t0: r3.time, dir: o.x < r3.roadW / 2 ? -1 : 1 };
        r3.knocked.set(o, kn);
      }
      const all = r3.time - kn.t0;
      const t = Math.min(1.4, all);
      const edge = kn.dir < 0 ? -0.6 - o.x : r3.roadW + 0.6 - o.x;
      m.group.position.x += edge * (1 - Math.pow(1 - t / 1.4, 2));
      if (all < 1.4 || o.kind !== ObstacleKind.Jaywalker) {
        ry += kn.dir * Math.min(1, t * 3) * 1.3;
        if (o.kind !== ObstacleKind.Cow) m.group.position.y += Math.abs(Math.sin(t * 14)) * 0.06;
      } else {
        // On the footpath: walk on up the road, glancing back at the ride now and then.
        const w = all - 1.4;
        m.group.position.x += kn.dir * Math.min(0.5, w * 0.8);
        m.group.position.z -= w * 1.25;
        // Baked facing: even variants look up the road, odd ones back down it.
        const turn = Math.min(1, w * 2.5);
        const along = o.variant % 2 ? Math.PI : 0;
        const glance = Math.max(0, Math.sin(w * 1.7 + o.y)) ** 6 * 1.2 * kn.dir;
        ry += kn.dir * 1.3 * (1 - turn) + (along + glance) * turn;
        m.group.position.y += Math.abs(Math.sin(w * 7)) * 0.03;
      }
    } else if (KNOCKABLE.has(o.kind) || o.cleared === 1) {
      if (!o.hit) r3.knocked.delete(o);
      else {
        let kn = r3.knocked.get(o);
        if (!kn) {
          const away = o.x - (r3.world.lanePos + 0.5) * (r3.world.roadWidth / r3.world.laneCount);
          kn = { t0: r3.time, dir: away === 0 ? (o.y % 2 < 1 ? 1 : -1) : Math.sign(away) };
          r3.knocked.set(o, kn);
        }
        // Light clutter flies, tumbles and bounces (systems/toss.ts); a shoved car just slews aside.
        const light = KNOCKABLE.has(o.kind);
        if (light) {
          kn.toss ??= new Toss(kn.dir, r3.world.speed, (o.y * 0.37) % 1);
          const toss = kn.toss;
          const hard = toss.step(r3.time - (kn.last ?? kn.t0));
          kn.last = r3.time;
          m.group.position.x += toss.x;
          m.group.position.y += toss.y;
          m.group.position.z += toss.z;
          ry += toss.yaw;
          rz += toss.roll;
          // A puff of road dust where it lands.
          if (hard) {
            const gx = m.group.position.x + r3.roadW / 2;
            for (let i = 0; i < 4; i++) {
              const a = Math.random() * Math.PI * 2;
              r3.spawn(gx, -m.group.position.z, 0.1, Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0.8 + Math.random(), 0.45, 0.3 + Math.random() * 0.2, i === 0 ? DEBRIS : DUST);
            }
          }
        } else {
          const t = Math.min(1.6, r3.time - kn.t0);
          const slide = 1 - Math.exp(-t * 3);
          m.group.position.x += kn.dir * slide * 2.2;
          m.group.position.z -= slide * 1.2;
          ry += kn.dir * slide * 0.7;
          rz += kn.dir * Math.min(1, t / 0.3) * 0.06;
        }
      }
    }
    // Yaw last, about the world's up: a thrown body spins round on the road and still lies flat,
    // instead of rolling onto its side. (Nothing else here tips on x, so for them it is the same.)
    m.group.rotation.set(rx, ry, rz, 'YXZ');
    // Off the road it stands on the kerb or the footpath.
    const ground = r3.groundAt(m.group.position.x, m.group.position.z);
    if (!r3.dead?.drawn(o)) groundBlob(r3, o, m.group.position, ry, rx, ground);
    m.group.position.y += ground;
  }
  r3.roadBlobs.end();
  hz.end();
}

/** The soft patch under a person, zombie or cow on the road: under its feet, or under its body once down. */
export function groundBlob(r3: Renderer3D, o: World['obstacles'][number], p: THREE.Vector3, ry: number, rx: number, ground = 0): void {
  const k = o.kind;
  const people = k === ObstacleKind.Zombie || k === ObstacleKind.Jaywalker;
  if (!people && k !== ObstacleKind.Horde && k !== ObstacleKind.Cow) return;
  const shadowMap = r3.quality === 'high';
  if (k === ObstacleKind.Cow) {
    const lying = o.variant >= 3;
    r3.roadBlobs.add(p.x, ground + 0.03, p.z, lying ? 1.5 : 1.15, lying ? 2.2 : 2.3, blobStrength(shadowMap) * 0.9, ry);
    return;
  }
  // Lying down, the body spreads from the feet the way it tipped (rx < 0 lays it towards -z), so the patch does too.
  const flat = Math.min(1, Math.abs(rx) / 1.5);
  const lift = Math.max(0, p.y - 0.12 * flat);
  const st = blobStrength(shadowMap, lift);
  const sx = 0.7 + flat * 0.25;
  const sz = 0.6 + flat * 1.3;
  const back = Math.sign(rx) * flat * 0.75;
  const c = Math.cos(ry);
  const sn = Math.sin(ry);
  const at = (dx: number, dz: number): void => {
    const wx = dx * c + dz * sn;
    const wz = -dx * sn + dz * c;
    r3.roadBlobs.add(p.x + wx, ground + 0.03, p.z + wz, sx, sz, st, ry);
  };
  if (k === ObstacleKind.Horde) {
    at(-1.15, 0.15 + back);
    at(0.05, -0.3 + back);
    at(1.15, 0.25 + back);
  } else at(0, back);
}

export function obstacleShapes(r3: Renderer3D, kind: ObstacleKind): THREE.BufferGeometry[] {
  const had = r3.obstacleGeos[kind];
  if (had) return had;
  const key = `${kind}|${r3.roadW}|${r3.quality}`;
  let list = r3.madeShapes.get(key);
  if (!list) {
    list = (buildObstacleGeos(r3.roadW, [kind])[kind] ?? []).map((g) => (g.index ? g : weld(g)));
    r3.madeShapes.set(key, list);
  }
  r3.obstacleGeos[kind] = list;
  return list;
}

export function splat(r3: Renderer3D, x: number, z: number): void {
  const s = r3.splats[r3.splatNext]!;
  r3.splatNext = (r3.splatNext + 1) % r3.splats.length;
  s.m.position.set(x, 0.03, z);
  s.m.rotation.y = Math.random() * 0.6 - 0.3;
  s.life = 1;
  s.m.visible = true;
}

export function fadeSplats(r3: Renderer3D, dt: number): void {
  for (const s of r3.splats) {
    if (s.life <= 0) continue;
    s.life -= dt / 8;
    (s.m.material as THREE.MeshLambertMaterial).opacity = Math.min(0.85, s.life * 2);
    if (s.life <= 0) s.m.visible = false;
  }
}

export function lightFires(r3: Renderer3D): void {
  r3.roadFires.update(r3.time);
  r3.roadFires.refill((put) => {
    if (r3.inGarage) return;
    for (const c of r3.chunks) for (let i = 0; i < c.fires.length; i += 4) put(c.fires[i]!, c.fires[i + 1]!, c.fires[i + 2]! + c.block.position.z, c.fires[i + 3]!);
    r3.skySmoke.fires(put);
  });
}

export function placeChunks(r3: Renderer3D, cam: number): void {
  const first = Math.floor((cam - 40) / CHUNK_M);
  for (let k = first; k < first + CHUNK_POOL; k++) {
    const c = r3.chunks[((k % CHUNK_POOL) + CHUNK_POOL) % CHUNK_POOL]!;
    if (c.k === k) continue;
    c.k = k;
    const g = r3.sightBlock(k) ?? r3.blockGeos[blockVariant(k)]!;
    const shape = (s: THREE.BufferGeometry): THREE.BufferGeometry => (s.getAttribute('position') ? s : r3.empty);
    c.block.geometry = g.main;
    c.glow.geometry = shape(g.glow);
    c.pools.geometry = shape(g.pools);
    c.signs.geometry = shape(g.signs);
    c.water.geometry = shape(g.water);
    c.crowd.geometry = shape(g.crowd);
    c.fires = g.fires;
    c.verge = g.verge;
    c.road.material = r3.roadMats[roadVariant(k)]!;
    for (const m of [c.block, c.glow, c.pools, c.signs, c.road, c.water, c.crowd]) m.position.z = -k * CHUNK_M;
  }
  // In steps of its own rows, so its corners stay put on the winding road.
  r3.ground.position.z = -Math.floor(cam / 12) * 12;
}
