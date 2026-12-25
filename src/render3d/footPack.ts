import * as THREE from 'three';
import { Companion } from '../systems/companion';
import { LeaveWalk, routeRound, type CarBox, type Point, type WayOut } from '../systems/leave';
import { boardPose, DOG_IN, dogBoard, doorOpen, SEATS, type Seat } from './boarding';
import { dangers } from '../systems/wolfLight';
import { type Member } from '../systems/family';
import { crouch, sneakArms } from './sneak';
import { guardHand, huddleHand, pointHand, shieldHand, shoveHand, wrenchSwing } from './stances';
import { popText } from './footSparks';
import type { Follower, Foot3D } from './foot3d';

/** The family and Sheru on foot: how they follow, hold hands, help and bite. */

/** Ground covered in one stride at a walk and at a gallop, before speed stretches it (metres). */
const DOG_STRIDE = { walk: 0.5, run: 1.0 };

/**
 * In the building Tanvi and Lara move like a family, not two people on a string: they walk
 * Raj's path round the furniture, Lara holding her mother's hand; Lara hides behind Tanvi when
 * a zombie comes near and Tanvi stands in front of her; standing about they look round. And they
 * help: Tanvi points out supplies and shoves a zombie off Raj; Lara warns him of one behind him.
 * The thinking is in systems/family.ts; f3 draws it and turns its calls into lines and shoves.
 */
export function drawFamily(f3: Foot3D, dt: number): void {
  const fw = f3.world;
  const on = fw.level.layout === 'stairwell' || fw.level.layout === 'apartment';
  if (!on) {
    for (const f of f3.followers) f.fig.root.visible = false;
    f3.familyFor = null;
    return;
  }
  if (f3.familyFor !== fw.level) {
    // A new level: they start just behind Raj on free floor, never inside him.
    f3.familyFor = fw.level;
    f3.family.reset(f3.dogWorld, fw);
  }
  // At the SUV she has the bonnet up, and works under it while he keeps them off her.
  const job = fw.tasks.step;
  const fixing = !!f3.ride && fw.level.layout === 'apartment' && job?.kind === 'hold' && !fw.leave;
  f3.family.post = fixing ? f3.ride!.bench : null;
  f3.ride?.lift(fixing, dt);
  const out = [leaveWalk(f3, 'tanvi', f3.family.tanvi.brain, dt), leaveWalk(f3, 'lara', f3.family.lara.brain, dt)];
  if (!out[0] || !out[1]) {
    // Whoever has already set off for the car goes on by themselves; the other still follows.
    const keep = out.map((w) => (w ? { x: w.x, y: w.y, h: w.heading, s: w.speed } : null));
    f3.family.update(dt, f3.dogWorld, f3.leftAt ? { ...f3.leftAt, facing: fw.facing, moving: true } : fw, fw.zombies, fw.crates, f3.dogSeen);
    [f3.family.tanvi, f3.family.lara].forEach((m, i) => {
      const q = keep[i];
      if (!q) return;
      m.brain.x = q.x;
      m.brain.y = q.y;
      m.brain.heading = q.h;
      m.brain.speed = q.s;
    });
  } else {
    f3.family.calls.length = 0;
    f3.family.holding = false;
    for (const m of [f3.family.tanvi, f3.family.lara]) {
      m.mood = m.brain.speed > 0.1 ? 'walk' : 'idle';
      m.look = Number.NaN;
    }
  }
  for (const c of f3.family.calls) {
    if (c.kind === 'loot') popText(f3, 'Raj, there!', c.x, c.y, '#ffd27a');
    else if (c.kind === 'behind') popText(f3, 'Papa, behind you!', fw.x, fw.y, '#ffb0b0');
    else if (c.kind === 'cover') popText(f3, 'Lara, down. Behind here!', c.x, c.y, '#ffd27a');
    else if (c.kind === 'blow') {
      fw.strike(fw.zombies[c.index]!, 1, f3.family.tanvi.x, f3.family.tanvi.y);
      f3.addShake(5);
      f3.onWrench?.();
    } else {
      // (Her swing catches it before the wrench does: it reels, and does not bite.)
      fw.interfere(c.index, f3.family.tanvi.x, f3.family.tanvi.y, c.kind === 'swing' ? 0.5 : 1.1, c.kind === 'swing' ? 0.1 : 1.6);
      if (c.forRaj) popText(f3, 'Get away from him!', c.x, c.y, '#ffd27a');
      else if (c.kind === 'swing') popText(f3, 'Not my daughter!', c.x, c.y, '#ffd27a');
      if (c.kind === 'shove') f3.addShake(4);
    }
  }
  const ox = -fw.level.width / 2;
  const members = [f3.family.tanvi, f3.family.lara];
  f3.followers.forEach((f, i) => {
    const m = members[i]!;
    const moving = m.brain.speed > 0.3;
    // Face the way they walk; standing, turn the body part of the way to where they look.
    const want = Number.isNaN(m.look) ? m.brain.heading : m.look;
    let dA = want - f.face;
    dA = Math.atan2(Math.sin(dA), Math.cos(dA));
    const turn = dA * Math.min(1, dt * (moving ? 10 : 5));
    f.face += turn;
    f.turn += ((dt > 0 ? turn / dt : 0) - f.turn) * Math.min(1, dt * 8);
    f.x = m.x;
    f.y = m.y;
    const stride = Math.min(1, m.brain.speed / 3.2);
    f.stride += (stride - f.stride) * Math.min(1, dt * 8);
    // Catching up they break into a run. Lara is a child: quicker, shorter steps.
    f.run += (THREE.MathUtils.clamp((m.brain.speed - 3.4) / 1.6, 0, 1) - f.run) * Math.min(1, dt * 5);
    const cadence = i === 1 ? 1.22 : 1;
    f.phase += dt * 9 * cadence * (0.3 + f.stride * 0.7) * (0.6 + 0.4 * stride + 0.25 * f.run);
    const fig = f.fig;
    fig.root.visible = true;
    fig.root.position.set(ox + f.x, 0, -f.y);
    fig.root.rotation.y = Math.atan2(Math.cos(f.face), -Math.sin(f.face));
    const scared = m.mood === 'hide' ? 0.3 : m.mood === 'guard' ? 0.14 : 0.06;
    // Waiting about, they fidget (looking back, rubbing a neck); not while hiding or fighting.
    const calm = m.mood !== 'walk' && m.mood !== 'idle' && m.mood !== 'point' ? 0 : 0.85 * (1 - Math.max(f.arms.clasp, f.arms.hold));
    fig.pose({ phase: f.phase, stride: f.stride, time: f3.time + i * 1.7, lean: scared + (m.mood === 'shove' ? 0.25 : 0), run: f.run, turn: Number.isNaN(m.look) ? f.turn : 0, fidget: calm });
    // Bank into turns while walking, head level.
    const bank = THREE.MathUtils.clamp(-f.turn * 0.025, -0.12, 0.12) * f.stride;
    fig.torso.rotation.z += bank;
    fig.head.rotation.z -= bank * 0.7;
    // The head turns the rest of the way to where they look.
    if (!Number.isNaN(m.look)) {
      let h = m.look - f.face;
      h = Math.atan2(Math.sin(h), Math.cos(h));
      fig.head.rotation.y += Math.max(-1.1, Math.min(1.1, h));
    }
    f.arms.low += ((m.mood === 'cover' ? 1 : 0) - f.arms.low) * Math.min(1, dt * 7);
    crouch(fig, THREE.MathUtils.smoothstep(f.arms.low, 0, 1), f.stride, f.phase);
    familyArms(f3, m, i === 0, f, dt);
    const w = out[i];
    if (w && f3.ride && w.k > 0) {
      const seat: Seat = i ? SEATS.lara : SEATS.tanvi;
      fig.root.visible = boardPose(fig, fig.root, f3.ride, seat, w.k, fig.root.position.x, fig.root.position.z, fig.root.rotation.y) && !w.aboard;
    }
  });
  holdHands(f3);
}

/**
 * Arms on top of the walk: hand in hand, an arm out in front of Lara, hiding, pointing, shoving,
 * hands clasped while they wait. Each eases in and out, and the hands are placed rather than the
 * joints turned, so an arm never swings through a body or a hand through a hand.
 */
export function familyArms(f3: Foot3D, m: Member, tanvi: boolean, f: Follower, dt: number): void {
  const { fig, arms } = f;
  const [mother, child] = f3.followers as [Follower, Follower];
  const ease = (from: number, on: boolean, rate: number): number => from + ((on ? 1 : 0) - from) * Math.min(1, dt * rate);
  arms.shove = ease(arms.shove, m.mood === 'shove', 16);
  arms.point = ease(arms.point, m.mood === 'point', 9);
  arms.guard = ease(arms.guard, m.mood === 'guard', 7);
  arms.hide = ease(arms.hide, m.mood === 'hide' || (!tanvi && m.mood === 'cover'), 7);
  arms.swing = ease(arms.swing, m.mood === 'swing', 20);
  arms.work = ease(arms.work, m.mood === 'work', 6);
  // Both faces must be turned roughly the same way, or an arm would have to reach round a back.
  const facing = Math.cos(mother.face - child.face) > 0.2;
  arms.hold = ease(arms.hold, f3.family.holding && facing && (m.mood === 'walk' || m.mood === 'idle'), 6);
  arms.clasp = ease(arms.clasp, m.mood === 'idle' && f.stride < 0.15 && !f3.family.holding, 3);
  const K = (k: number): number => (k < 0.01 ? 0 : THREE.MathUtils.smoothstep(k, 0, 1));

  // Which side the other one is on: 1 at f3 one's left (+x), -1 at the right.
  const other = tanvi ? child : mother;
  const side = Math.sign(Math.cos(f.face) * (other.y - f.y) - Math.sin(f.face) * (other.x - f.x)) || 1;
  const near = side > 0 ? 'R' : 'L';
  const far = side > 0 ? 'L' : 'R';
  fig.stance('clasp', K(arms.clasp));
  if (arms.hide > 0.01) for (const s of [-1, 1]) fig.hand(s < 0 ? 'L' : 'R', huddleHand(s, fig.trunk), K(arms.hide), [0.4, 0.6, 0.65]);
  if (arms.guard > 0.01) {
    fig.hand(near, shieldHand(side), K(arms.guard), [0.2, 0.15, 0.2]);
    fig.hand(far, guardHand(-side), K(arms.guard) * 0.8, [0.2, 0.1, 0.15]);
  }
  if (arms.point > 0.01) {
    const a = Math.atan2(Math.sin(m.pointAt - f.face), Math.cos(m.pointAt - f.face));
    if (m.mood === 'point') arms.pointA = THREE.MathUtils.clamp(a, -1.5, 1.5);
    fig.hand(arms.pointA < 0 ? 'L' : 'R', pointHand(arms.pointA), K(arms.point), [0.5, 0, 0.85]);
  }
  if (arms.shove > 0.01) for (const s of [-1, 1]) fig.hand(s < 0 ? 'L' : 'R', shoveHand(s), K(arms.shove), [0.1, 0.05, 0.05]);
  if (!tanvi) return;
  // Crouched behind something she keeps the wrench by her, ready.
  sneakArms(fig, K(arms.low), 0, 0, true);
  if (arms.swing > 0.01) {
    const u = 1 - m.gestureT / 0.7;
    const { right, left, twist } = wrenchSwing(m.mood === 'swing' ? u : 1);
    const k = K(arms.swing);
    fig.torso.rotation.y += twist * k;
    fig.torso.rotation.x += (0.12 + 0.22 * THREE.MathUtils.smoothstep(u, 0.2, 0.5)) * k;
    fig.hand('R', right, k);
    fig.hand('L', left, k, [0.3, 0.3, 0.35]);
  }
  if (arms.work > 0.01 && f3.ride) f3.ride.workAt(fig, K(arms.work), f3.time);
  // The wrench is on her belt until there is something to do with it.
  const out = arms.guard + arms.swing + arms.work + arms.low > 0.25;
  f3.wrench.mesh.visible = out;
  fig.setGrip('R', out ? 1 : 0);
}

/** Mother and daughter hand in hand: where their hands meet, between the two, with a small swing. */
export function holdHands(f3: Foot3D): void {
  const [t, l] = f3.followers as [Follower, Follower];
  const k = Math.min(t.arms.hold, l.arms.hold);
  if (k < 0.01 || !t.fig.root.visible || !l.fig.root.visible) return;
  const K = THREE.MathUtils.smoothstep(k, 0, 1);
  const dx = l.fig.root.position.x - t.fig.root.position.x;
  const dz = l.fig.root.position.z - t.fig.root.position.z;
  const d = Math.hypot(dx, dz) || 1;
  const across = new THREE.Vector3(dx / d, 0, dz / d);
  const ahead = new THREE.Vector3(Math.cos(t.face), 0, -Math.sin(t.face));
  const swing = Math.sin(t.phase) * 0.05 * t.stride;
  // Nearer the mother than the child: her arm hangs, the child's reaches.
  const at = new THREE.Vector3(t.fig.root.position.x, 0.775, t.fig.root.position.z).addScaledVector(across, Math.min(0.3, d * 0.55)).addScaledVector(ahead, 0.05 + swing);
  const ofT = Math.sign(-Math.sin(t.face) * (l.x - t.x) + Math.cos(t.face) * (l.y - t.y)) || 1;
  const ofL = Math.sign(-Math.sin(l.face) * (t.x - l.x) + Math.cos(l.face) * (t.y - l.y)) || 1;
  const down = new THREE.Vector3(0, -1, 0);
  t.fig.handOn(ofT > 0 ? 'R' : 'L', {
    at: at.clone().addScaledVector(across, -0.006),
    fingers: down.clone().addScaledVector(across, 0.35).addScaledVector(ahead, 0.1),
    palm: across.clone().multiplyScalar(0.8).addScaledVector(ahead, -0.6),
    pole: across.clone().multiplyScalar(0.35).addScaledVector(ahead, -1),
  }, K, [0.45, 0.55, 0.6]);
  l.fig.handOn(ofL > 0 ? 'R' : 'L', {
    at: at.clone().addScaledVector(across, 0.006).add(new THREE.Vector3(0, -0.004, 0)),
    fingers: across.clone().multiplyScalar(-1).add(new THREE.Vector3(0, 0.55, 0)).addScaledVector(ahead, 0.25),
    palm: across.clone().multiplyScalar(-0.5).addScaledVector(ahead, 0.9),
    pole: across.clone().multiplyScalar(0.4).add(new THREE.Vector3(0, -1, 0)).addScaledVector(ahead, -0.4),
  }, K, [0.5, 0.65, 0.7]);
}

/** A fresh Sheru for a level, and what there is in it for his nose. */
export function resetSheru(f3: Foot3D): void {
  const fw = f3.world;
  f3.jobs.reset();
  f3.aura.clear();
  f3.sense.hide();
  f3.quietFor = 9;
  f3.mind.reset(f3.dogWorld, fw, 1 + ((fw.level.width * 31 + fw.level.depth * 7 + fw.shelves.length * 13) | 0));
  f3.smells = fw.crates.map((c) => ({ x: c.x, y: c.y, kind: 'crate', active: c.active }));
  // Pillars, posts, trees and the corners of parked cars. Not in the temple yard.
  if (fw.level.layout !== 'temple') {
    for (const sh of fw.shelves) {
      if (sh.kind === 24) continue;
      const small = sh.hw < 0.42 && sh.hh < 0.42;
      f3.smells.push({ x: sh.x + (small ? 0 : sh.hw - 0.25), y: sh.y + (small ? 0 : sh.hh - 0.25), kind: 'post', active: true });
    }
  }
}

/**
 * When a zombie lunges at Raj near him, Sheru grabs its leg and holds it back for a moment (then
 * needs a rest).
 */
export function sheruBite(f3: Foot3D, dt: number): void {
  const fw = f3.world;
  const d = f3.dog;
  f3.biteCd = Math.max(0, f3.biteCd - dt);
  f3.biting = Math.max(0, f3.biting - dt);
  if (f3.biteCd > 0) return;
  fw.zombies.forEach((z, i) => {
    if (f3.biteCd > 0 || !z.active || z.down > 0 || z.lunge <= 0) return;
    if (Math.hypot(z.x - d.x, z.y - d.y) > 1.7 || Math.hypot(z.x - fw.x, z.y - fw.y) > 2.4) return;
    fw.interfere(i, d.x, d.y, 1.8, 0.25);
    f3.biteCd = 14;
    f3.biting = 1.2;
    d.heading = Math.atan2(z.y - d.y, z.x - d.x);
    popText(f3, 'Sheru!', z.x, z.y, '#ffd27a');
    f3.onBark?.('bark');
  });
}

/** The light about him, the marks of what is coming for Raj, and the paw over what he has found. */
export function drawWolf(f3: Foot3D, dt: number, ox: number, px: number, pz: number): void {
  const fw = f3.world;
  const film = f3.film;
  const wolf = f3.jobs.wolf;
  const c = f3.camera;
  const on = f3.hasDog && !fw.escaped;
  const want = !on ? 0 : film ? film.light : wolf.lit ? 1 : wolf.ready ? 0.3 : 0;
  f3.aura.update(dt, f3.time, want, film ? film.big : wolf.lit, c, f3.gl.domElement.height);
  if (!on || film || !fw.alive) {
    f3.sense.hide();
    return;
  }
  dangers(fw, fw.zombies, f3.near);
  f3.sense.update(dt, f3.time, f3.near, ox, px, pz, c, f3.footView === 'third');
  const box = f3.jobs.called;
  f3.sense.call(dt, f3.time, box ? { x: ox + box.x, z: -box.y } : null, c);
  // The first of them after a quiet while, and one about to strike from behind: he says so.
  f3.alarmT = Math.max(0, f3.alarmT - dt);
  const first = f3.near[0];
  if (!first) {
    f3.quietFor += dt;
    return;
  }
  const back = f3.near.some((z) => z.strike && Math.cos(Math.atan2(z.y - fw.y, z.x - fw.x) - fw.facing) < -0.2);
  if (f3.alarmT <= 0 && (f3.quietFor > 2.5 || back) && !wolf.lit) {
    f3.alarmT = back ? 3 : 5;
    f3.mind.bark = 0.5;
    f3.onBark?.('bark');
    f3.onAlarm?.();
  }
  f3.quietFor = 0;
}

/** Sheru where his mind has taken him, in the mood it is in. */
export function drawSheru(f3: Foot3D, dt: number): void {
  const fw = f3.world;
  const home = !f3.hasDog;
  f3.sheru.root.visible = !home;
  if (home) return;
  const ox = -fw.level.width / 2;
  const m = f3.mind;
  const lw = leaveWalk(f3, 'sheru', f3.dog, dt);
  if (fw.escaped) f3.jobs.reset();
  if (f3.film) f3.film.dog(dt);
  if (f3.film) f3.biting = 0;
  else if (f3.jobs.busy) f3.biting = Math.max(0, f3.biting - dt);
  else if (!fw.escaped) sheruBite(f3, dt);
  else f3.biting = 0;
  if (lw) {
    m.state = 'heel';
    m.look = Number.NaN;
    m.bark = 0;
    m.wag = 1.1;
  } else if (f3.film) {
    // (The scene has him.)
  } else if (f3.jobs.update(dt, fw, f3.dogWorld)) {
    // At what he was asked to do.
    if (f3.jobs.hold > 0) f3.biting = 0.1;
    for (const [x, y] of f3.jobs.struck) {
      f3.aura.burst(ox + x, -y);
      f3.addShake(5);
      f3.onStrike?.(x, y);
    }
    for (const c of m.calls) {
      if (c.kind === 'find') popText(f3, 'Woof!', c.x, c.y, '#ffd27a');
      f3.onBark?.(c.kind === 'growl' ? 'growl' : 'bark');
    }
  } else if (f3.biting > 0) f3.dog.speed = 0;
  else {
    fw.crates.forEach((c, i) => {
      const s = f3.smells[i];
      if (s) s.active = c.active;
    });
    f3.dogNear.length = 0;
    if (!fw.escaped) {
      for (const z of fw.zombies) if (z.active) f3.dogNear.push({ x: z.x, y: z.y, active: true, down: z.down, lunge: z.lunge, seen: !!z.seen, fast: z.type === 'runner' });
    }
    const raj = f3.leftAt ? { ...f3.leftAt, facing: fw.facing, moving: true } : fw;
    m.update(dt, f3.dogWorld, raj, f3.dogNear, f3.smells, f3.dogSeen);
    for (const c of m.calls) {
      if (c.kind === 'find') popText(f3, 'Woof!', c.x, c.y, '#ffd27a');
      f3.onBark?.(c.kind === 'growl' ? 'growl' : 'bark');
    }
  }
  const moved = f3.dog.speed;
  const ease = (from: number, to: number, rate: number): number => from + (to - from) * Math.min(1, dt * rate);
  const M = f3.mood;
  const at = Math.hypot(m.x - f3.dogLast.x, m.y - f3.dogLast.y);
  f3.dogLast.x = m.x;
  f3.dogLast.y = m.y;
  f3.dogStride = ease(f3.dogStride, Math.min(1, moved / 1.1), 9);
  M.run = ease(M.run, THREE.MathUtils.clamp((moved - 3.9) / 1.4, 0, 1), 6);
  // Paws keep to the ground: a stride covers more of it the faster he goes.
  const cover = THREE.MathUtils.lerp(DOG_STRIDE.walk + moved * 0.22, DOG_STRIDE.run + moved * 0.18, M.run);
  f3.dogPhase += (Math.min(at, 0.6) / cover) * Math.PI * 2;
  const calm = f3.biting <= 0 && moved < 0.2;
  const errand = m.state === 'sniff' || m.state === 'find';
  M.sit = ease(M.sit, calm && m.state === 'sit' ? 1 : 0, 4);
  M.lie = ease(M.lie, calm && m.state === 'lie' ? 1 : 0, 2.6);
  M.sniff = ease(M.sniff, errand && (moved < 1.5 || m.state === 'sniff') && Number.isNaN(m.look) ? 1 : m.state === 'heel' && moved > 0.5 && moved < 2.6 && Math.sin(f3.time * 0.5) > 0.6 ? 0.8 : 0, 4);
  M.alert = ease(M.alert, m.state === 'warn' || m.state === 'guard' ? 1 : m.state === 'scout' && calm ? 0.45 : 0, 7);
  M.growl = ease(M.growl, f3.biting > 0 || m.state === 'cower' ? 1 : m.state === 'guard' ? 0.75 : m.state === 'warn' ? 0.45 : 0, 6);
  M.mark = ease(M.mark, m.state === 'mark' && calm && m.t > 0.5 ? 1 : 0, 5);
  M.wag = ease(M.wag, m.wag, 4);
  // The head turns to what he looks at; the body follows by itself where it wants to.
  const look = Number.isNaN(m.look) ? 0 : Math.atan2(Math.sin(m.look - f3.dog.heading), Math.cos(m.look - f3.dog.heading));
  M.look = ease(M.look, THREE.MathUtils.clamp(look, -1.3, 1.3), 5);
  const dog = f3.sheru.root;
  dog.position.set(ox + f3.dog.x, f3.jobs.air, -f3.dog.y);
  f3.dogFace = Math.atan2(Math.cos(f3.dog.heading), -Math.sin(f3.dog.heading));
  let a = f3.dogFace - dog.rotation.y;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  dog.rotation.y += a * Math.min(1, dt * (f3.jobs.wolf.lit ? 22 : 10));
  f3.sheru.act({
    phase: f3.dogPhase, stride: f3.dogStride, run: M.run, time: f3.time, bark: m.bark, wag: M.wag,
    sit: M.sit, lie: M.lie, sniff: M.sniff, alert: M.alert * (1 - M.growl * 0.5), growl: M.growl, mark: M.mark,
    shake: m.shake > 0 ? Math.min(1, m.shake * 4) : 0, look: M.look, nod: m.state === 'lie' ? 0.12 : 0, howl: f3.film?.howl ?? 0,
  });
  // Tugging at a leg: the whole dog jerks back and forth.
  if (f3.biting > 0) dog.rotation.y += Math.sin(f3.time * 26) * 0.12;
  // In the air his nose comes up and then goes down onto it.
  dog.rotation.x = f3.jobs.air > 0 ? (f3.jobs.rising ? -0.3 : 0.28) * Math.min(1, f3.jobs.air * 2) : 0;
  if (lw && f3.ride && lw.k > 0) dog.visible = dogBoard(f3.sheru, f3.ride, SEATS.sheru, lw.k, dog.position.x, dog.position.z, dog.rotation.y) && !lw.aboard;
}

/**
 * One of the others leaving after Raj: they follow his trail as before until they are where he
 * left from, then walk to their own door (or on out behind him). Null until then.
 */
export function leaveWalk(f3: Foot3D, who: 'tanvi' | 'lara' | 'sheru', b: Companion, dt: number): LeaveWalk | null {
  const fw = f3.world;
  if (!fw.leave) return null;
  if (!f3.leftAt) f3.leftAt = { x: fw.leave.x, y: fw.leave.y, alive: true };
  let w = f3.leaving.get(who);
  if (!w) {
    if (Math.hypot(b.x - f3.leftAt.x, b.y - f3.leftAt.y) > 2.7 || !leavers(f3).includes(who)) return null;
    const seat = SEATS[who];
    const back = fw.level.exitBack ? 1 : -1;
    const line = fw.level.exitBack ? fw.level.depth : 0;
    const ride = f3.ride && fw.level.layout !== 'gates' ? f3.ride : null;
    const slot = who === 'tanvi' ? -0.7 : who === 'lara' ? 0.1 : 0.8;
    const out: WayOut = ride ? ride.way(seat) : { x: fw.level.width / 2 + slot - 0.5, y: line + back * 1.6, face: null, board: false };
    const box: CarBox | null = ride ? ride.box : null;
    const from: Point = [b.x, b.y];
    const door: Point = [ride && !fw.way?.door ? b.x : fw.level.width / 2 + slot * 0.6, line + back * 0.45];
    const past = (out.y - line) * back > 0;
    const path = past ? [door, ...routeRound(door, [out.x, out.y], box)] : routeRound(from, [out.x, out.y], box);
    w = new LeaveWalk({ x: b.x, y: b.y, heading: b.heading, speed: b.speed }, path, out, who === 'sheru' ? 5.2 : who === 'lara' ? 3.4 : 3.2);
    f3.leaving.set(who, w);
  }
  w.update(dt);
  b.x = w.x;
  b.y = w.y;
  b.heading = w.heading;
  b.speed = w.speed;
  if (w.k > 0 && f3.ride) {
    f3.ride.setDoor(SEATS[who], doorOpen(w.k));
    if (w.k >= (who === 'sheru' ? DOG_IN : 1)) f3.rideSeats[who === 'tanvi' ? 1 : who === 'lara' ? 2 : 3]!.visible = true;
  }
  return w;
}

export function leavers(f3: Foot3D): Array<'tanvi' | 'lara' | 'sheru'> {
  const l = f3.world.level.layout;
  if (l === 'stairwell' || l === 'apartment') return ['tanvi', 'lara'];
  if (l === 'flat' || l === 'camp' || l === 'gates' || f3.world.level.alone) return [];
  return ['sheru'];
}

/** The family's places in the SUV as the level starts: who waits inside, who is on foot. */
export function resetRide(f3: Foot3D): void {
  const fw = f3.world;
  f3.leaving.clear();
  f3.leftAt = null;
  f3.ride?.shutAll();
  f3.headMat.opacity = 0;
  const [raj, tanvi, lara, sheru] = f3.rideSeats;
  if (f3.ride && raj && tanvi && lara && sheru) {
    raj.visible = false;
    tanvi.visible = !f3.rideHome;
    lara.visible = !f3.rideHome && !fw.level.alone;
    // Sheru is out with Raj, except at home, where he hasn't joined them yet.
    sheru.visible = false;
  }
  // Where Raj goes once the level is done.
  if (f3.ride && fw.level.layout !== 'gates') fw.way = { out: f3.ride.way(SEATS.raj), car: f3.ride.box, door: fw.level.layout === 'mall' || fw.level.layout === 'ward' };
  // (At the gates that is the gate itself, once the generator runs.)
  else if (fw.level.layout === 'camp' || fw.level.layout === 'gates') {
    fw.way = { out: { x: fw.level.width / 2, y: fw.level.exitBack ? fw.level.depth - 0.9 : 0.8, face: null, board: false }, car: null };
  } else if (f3.annex) {
    // Out on the landing Raj turns to the stairs; in the lobby he walks on in.
    const [x, y] = fw.level.layout === 'flat' ? [1.75, fw.level.depth + 1.45] : [0.7, fw.level.depth + 2.7];
    fw.way = { out: { x: fw.level.width / 2 + x, y, face: fw.level.layout === 'flat' ? 0 : null, board: false }, car: null, door: true };
  } else fw.way = null;
}
