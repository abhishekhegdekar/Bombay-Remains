// How long the story plays, measured rather than guessed. Drives and on-foot levels run on the
// game's own rules (World and FootWorld, no graphics) with a bot at the wheel and on foot; scenes
// are timed from their words, or from the recording where a line has one; cut scenes from their length.
//
// Usage: node tools/playtime.mjs [--seeds 3] [--detail]
//   "steady"  someone who reads or hears every line, looks in the crates and helps at every camp job
//   "brisk"   someone who taps through the lines and takes the shortest way through everything
// Retries after a failed drive or stop, the garage, menus and Free Run are not counted.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const seeds = Number(args[args.indexOf('--seeds') + 1]) || 3;
const detail = args.includes('--detail');
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const load = (p) => vite.ssrLoadModule(p);
const { CAMPS, CAMP_ORDER, campaignNodes, chapterAt, ending, gatesLevel, legMetres, scaleLevel } = await load('/src/data/campaign.ts');
const { boardQuests } = await load('/src/data/quests.ts');
const { driveBeats } = await load('/src/data/beats.ts');
const { legRoad } = await load('/src/data/story.ts');
const { storyRules, storyVehicle } = await load('/src/data/upgrades.ts');
const { World } = await load('/src/systems/world.ts');
const { FootWorld, ZOMBIES } = await load('/src/systems/foot.ts');
const { flagsAllow, forkMetres, visibleLines } = await load('/src/systems/staging.ts');
const { laneCenter, obstacleHalfH, obstacleHalfW } = await load('/src/systems/collision.ts');
const { OBSTACLES } = await load('/src/data/obstacles.ts');
const { BALANCE: B } = await load('/src/data/balance.ts');
const { clipId } = await load('/src/audio/clipId.ts');

const STEP = 1 / 60;
/** Seconds for each cut scene (Cinematic.len). */
const score = await load('/src/audio/cineScore.ts');
const CINE = { prologue: (await load('/src/render3d/prologue.ts')).PROLOGUE_LEN, opening: 31, announce: 16, escape: score.ESCAPE_AT.end, arrival: score.ARRIVAL_AT.end, gates: score.GATES_AT.end, epilogue: 31 };
const CREDITS = 26.5;

// ---- Words ----
const clipSec = new Map();
const recorded = (l) => {
  const f = `src/assets/audio/voice/${clipId(l)}.mp3`;
  if (!clipSec.has(f)) clipSec.set(f, existsSync(f) ? Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])) : 0);
  return clipSec.get(f);
};
/** Seconds a line stays up: its recording, or silent reading at 180 words a minute, plus a tap. */
const lineSec = (l, style) => {
  const words = l.text.split(/\s+/).length;
  if (style === 'brisk') return 0.5 + words / 7;
  return Math.max(recorded(l), 0.7 + words / 3) + 0.5;
};
const talk = (lines, flags, style) => visibleLines(lines, flags).reduce((s, l) => s + lineSec(l, style), 0);

// ---- Driving ----
function drive(n, flags, road, seed, style) {
  const map = legRoad(n.theme, n.time, n.danger, n.place);
  const V = { ...storyVehicle({}), dents: 99 };
  const goal = forkMetres(legMetres(n.km), road);
  const rules = storyRules({});
  const w = new World(V, seed, map.laneCount, map.mix);
  w.configure(V, map.laneCount, map.mix, { ...rules, tank: rules.tank * (goal / 1100), goal, startFuel: 1, road: true, parts: [], noise: 0, morale: 50, assist: true });
  w.viewAhead = 46;
  w.reset(seed);
  const phw = (V.width * B.hitboxScale) / 2;
  const phh = (V.length * B.hitboxScale) / 2;
  const danger = (lane) => {
    let t = Infinity;
    const x = laneCenter(lane);
    for (const o of w.obstacles) {
      if (!o.active || o.hit || o.passed || o.down > 0 || OBSTACLES[o.kind].effect === 'slow') continue;
      if (Math.abs(o.x - x) >= obstacleHalfW(o.kind) + phw) continue;
      const gap = o.y - obstacleHalfH(o.kind) - (w.dist + phh);
      if (gap < -4) continue;
      t = Math.min(t, Math.max(0, gap) / Math.max(1, w.speed * (1 - (o.motion ?? 0))));
    }
    return t;
  };
  let t = 0;
  let knocks = 0;
  while (t < 600) {
    const here = danger(w.targetLane);
    if (here < 1.3) {
      let best = w.targetLane;
      let bt = here;
      for (const d of [-1, 1]) {
        const l = w.targetLane + d;
        if (l < 0 || l >= w.laneCount) continue;
        const k = danger(l);
        if (k > bt + 0.2) {
          best = l;
          bt = k;
        }
      }
      if (best !== w.targetLane) w.steer(best < w.targetLane ? -1 : 1);
      w.throttle = bt < 0.7 ? -1 : 0;
    } else w.throttle = style === 'brisk' && here > 2.5 ? 1 : 0;
    w.update(STEP);
    if (w.events.hit) knocks++;
    t += STEP;
    if (w.events.arrived) break;
    w.clearEvents();
  }
  // The countdown, and the results card at the end.
  return { sec: t + 2.2 + (style === 'brisk' ? 3 : 8), knocks };
}

// ---- On foot ----
const CELL = 0.2;
/** A path on a grid round the shelves, as the next point to walk to. */
function nextStep(w, tx, ty) {
  const W = Math.ceil(w.level.width / CELL);
  const D = Math.ceil(w.level.depth / CELL);
  const at = (x, y) => Math.max(0, Math.min(D - 1, Math.floor(y / CELL))) * W + Math.max(0, Math.min(W - 1, Math.floor(x / CELL)));
  // (A crate is solid until it has been opened and stepped past, so the grid is made again as they go.)
  if (w.gridOf !== w.things.length) {
    w.gridOf = w.things.length;
    w.grid = Uint8Array.from({ length: W * D }, (_, i) => (w.blocked(((i % W) + 0.5) * CELL, (Math.floor(i / W) + 0.5) * CELL, 0.36) ? 0 : 1));
    w.fieldKey = '';
  }
  const free = w.grid;
  const goal = at(tx, ty);
  const start = at(w.x, w.y);
  if (goal === start) return [tx, ty];
  // Breadth first from the goal, so the first step from Raj's own cell is the way there.
  const key = `${goal}`;
  if (w.fieldKey !== key) {
    w.fieldKey = key;
    const f = (w.field = new Int32Array(W * D).fill(-1));
    const q = [goal];
    f[goal] = 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      const cx = c % W;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = Math.floor(c / W) + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= D) continue;
        const n = ny * W + nx;
        if (f[n] >= 0 || (!free[n] && Math.hypot((nx + 0.5) * CELL - tx, (ny + 0.5) * CELL - ty) > 0.9)) continue;
        f[n] = f[c] + 1;
        q.push(n);
      }
    }
  }
  const f = w.field;
  let best = null;
  let bd = Infinity;
  const cx = start % W;
  const cy = Math.floor(start / W);
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    if (Math.hypot(dx, dy) < 1.5) continue;
    const nx = cx + dx;
    const ny = cy + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= D) continue;
    const d = f[ny * W + nx];
    // Straight there without cutting a corner.
    if (d >= 0 && d + Math.hypot(dx, dy) * 0.4 < bd && (!free[start] || [0.33, 0.67].every((k) => free[Math.round(cy + dy * k) * W + Math.round(cx + dx * k)]))) {
      bd = d + Math.hypot(dx, dy) * 0.4;
      best = [(nx + 0.5) * CELL, (ny + 0.5) * CELL];
    }
  }
  return best ?? [tx, ty];
}

/** Another crowd when the bot wedges itself in a corner, where a player would just walk round. */
function foot(level, chapter, seed, style, pistol) {
  let r = walk(level, chapter, seed, style, pistol);
  for (let i = 1; !r.done && i < 5; i++) r = walk(level, chapter, seed + i * 997, style, pistol);
  return r;
}

function walk(level, chapter, seed, style, pistol) {
  const w = new FootWorld(seed, level);
  w.weapon = chapter >= 4 ? 'machete' : 'bat';
  w.assist = true;
  w.hasPistol = pistol;
  w.reset(seed, level);
  let t = 0;
  let stuck = 0;
  let hurt = 0;
  // A player who does not know the place walks slower than a bot that does, and stops to look.
  const pace = style === 'brisk' ? 1 : 0.8;
  while (t < 420 && !w.escaped) {
    let near = null;
    let nd = Infinity;
    for (const z of w.zombies) {
      if (!z.active || z.down > 0 || z.hp < 0) continue;
      const d = Math.hypot(z.x - w.x, z.y - w.y) - ZOMBIES[z.type].radius;
      if (d < nd) {
        nd = d;
        near = z;
      }
    }
    let mx = 0;
    let my = 0;
    let attack = false;
    let dodge = false;
    if (near && nd < 1.5 && w.stamina > 0.15) attack = true;
    if (near && near.lunge > 0 && nd < 1.2 && w.stamina > 0.4 && near.type === 'brute') dodge = true;
    // A steady player opens every crate on show before leaving; a brisk one only what is asked for.
    let goal = null;
    if (style !== 'brisk') {
      let bd = Infinity;
      for (const c of w.crates) {
        if (!c.active) continue;
        const d = Math.hypot(c.x - w.x, c.y - w.y);
        if (d < bd) {
          bd = d;
          goal = c;
        }
      }
      if (w.level.waves && w.exitOpen) goal = null;
    }
    goal ??= w.target();
    if (attack && nd < 1.1) {
      // Hold ground while it is in reach.
      mx = my = 0;
    } else if (goal) {
      const [px, py] = nextStep(w, goal.x, goal.y);
      const d = Math.hypot(goal.x - w.x, goal.y - w.y);
      const reach = w.exitOpen && goal === w.target() ? 0 : 0.7;
      if (d > reach) {
        const a = Math.atan2(py - w.y, px - w.x);
        mx = Math.cos(a) * pace;
        my = Math.sin(a) * pace;
      }
    }
    if (stuck > 1.2) {
      const a = seed * 7 + t * 3;
      mx = Math.cos(a);
      my = Math.sin(a);
      if (stuck > 1.7) stuck = 0;
    }
    const x0 = w.x;
    const y0 = w.y;
    w.update(STEP, mx, my, attack, dodge);
    if (Math.hypot(w.x - x0, w.y - y0) < 0.004 && Math.hypot(mx, my) > 0.3) stuck += STEP;
    else if (Math.hypot(mx, my) <= 0.3 || stuck < 1.2) stuck = Math.max(0, stuck - STEP * 2);
    else stuck += STEP;
    if (w.events.hurt) hurt++;
    w.clearEvents();
    t += STEP;
  }
  if (!w.escaped && args.includes('--debug')) console.log('stuck', level.layout, { x: w.x, y: w.y, found: w.found, open: w.exitOpen, target: w.target(), crates: w.crates.filter((c) => c.active).map((c) => [c.kind, c.x.toFixed(1), c.y.toFixed(1), c.search]), near: w.zombies.filter((z) => z.active && z.down === 0).map((z) => [z.type, z.x.toFixed(1), z.y.toFixed(1)]).slice(0, 6) });
  // The goal card at the start, a look round, Raj walking out, and the results.
  return { sec: t + (style === 'brisk' ? 7 : 16), hurt, done: w.escaped };
}

// ---- The whole story ----
function play(camp, style, seed) {
  const list = campaignNodes(camp);
  const flags = [];
  const crew = [];
  let road = null;
  let pistol = false;
  const sum = { drive: 0, foot: 0, talk: 0, cine: CINE.prologue, jobs: 0, menus: 0 };
  const rows = [];
  const add = (kind, what, sec) => {
    sum[kind] += sec;
    rows.push([kind, what, sec]);
  };
  list.forEach((n, i) => {
    if (n.skipIf?.some((f) => flags.includes(f))) return;
    const ch = chapterAt(camp, i)[0];
    if (n.kind === 'scene') {
      if (n.cine) add('cine', n.cine, CINE[n.cine]);
      else if (n.chapter?.[0] === 6) add('cine', 'arrival', CINE.arrival);
      let sec = talk(n.scene.lines, flags, style);
      if (n.scene.choice) {
        const open = n.scene.choice.options.filter((o) => flagsAllow(o, flags));
        // The kinder answer where there is one (never the one that skips a stop), as most players do.
        const o = open.find((q) => q.kind) ?? open[Math.min(1, open.length - 1)];
        sec += (style === 'brisk' ? 1.5 : 5) + talk(o.reply, flags, style);
        for (const f of [o.flag, ...(o.flags ?? [])]) if (f) flags.push(f);
        if (o.crew) crew.push(o.crew);
        if (o.road) road = o.road;
      }
      add('talk', n.place, sec);
    } else if (n.kind === 'drive') {
      const r = drive(n, flags, road, seed * 31 + i, style);
      add('drive', n.place, r.sec);
      add('menus', 'route map', style === 'brisk' ? 2 : 6);
    } else if (n.kind === 'foot') {
      const lv = n.level.layout === 'gates' ? gatesLevel(crew.length) : scaleLevel(n.level, ch);
      const r = foot(lv, ch, seed * 17 + i, style, pistol);
      if (n.level.pistol) pistol = true;
      if (n.level.clue) flags.push(n.level.clue.flag);
      add('foot', `${n.place} (${n.level.layout})${r.done ? '' : ' UNFINISHED'}`, r.sec);
      add('menus', 'route map', style === 'brisk' ? 2 : 6);
    } else if (n.kind === 'garage') add('menus', 'workshop', style === 'brisk' ? 8 : 45);
    else if (n.kind === 'choose') add('menus', 'choose a road', style === 'brisk' ? 4 : 20);
    else if (n.kind === 'gate') {
      add('cine', 'gates', CINE.gates);
      add('talk', 'at the gate', talk(ending(crew.length, 3, camp, crew).gate, flags, style));
    } else if (n.kind === 'hub') {
      for (const q of boardQuests(CAMPS[camp].name, flags)) {
        if (style === 'brisk' && !q.required) continue;
        const r = foot(q.level, 7, seed * 13 + q.id.length, style, pistol);
        add('jobs', `${q.title}${r.done ? '' : ' UNFINISHED'}`, r.sec + talk(q.intro, flags, style) + talk(q.outro, flags, style) + (style === 'brisk' ? 3 : 8));
      }
    } else if (n.kind === 'end') {
      const quests = style === 'brisk' ? ['lights', 'fence'] : boardQuests('', flags).map((q) => q.id);
      add('talk', 'the last night', talk(ending(crew.length, 3, camp, crew, quests, 14).lines, flags, style));
      add('cine', 'epilogue', CINE.epilogue);
      add('menus', 'credits', style === 'brisk' ? 0 : CREDITS);
    }
  });
  const total = Object.values(sum).reduce((a, b) => a + b, 0);
  return { total, sum, rows };
}

const mm = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const out = [];
for (const camp of CAMP_ORDER) {
  for (const style of ['steady', 'brisk']) {
    const runs = Array.from({ length: seeds }, (_, i) => play(camp, style, i + 1));
    const avg = (f) => runs.reduce((s, r) => s + f(r), 0) / runs.length;
    const row = { camp, style, total: avg((r) => r.total) };
    for (const k of Object.keys(runs[0].sum)) row[k] = avg((r) => r.sum[k]);
    out.push(row);
    if (detail && style === 'steady') for (const [k, what, sec] of runs[0].rows) console.log(`  ${mm(sec).padStart(6)}  ${k.padEnd(6)} ${what}`);
  }
}
console.log(['road', 'style', 'total', 'drives', 'on foot', 'talk', 'cut scenes', 'camp jobs', 'menus'].map((x) => x.padEnd(10)).join(''));
for (const r of out) console.log([r.camp, r.style, mm(r.total), mm(r.drive), mm(r.foot), mm(r.talk), mm(r.cine), mm(r.jobs), mm(r.menus)].map((x) => String(x).padEnd(10)).join(''));
await vite.close();
