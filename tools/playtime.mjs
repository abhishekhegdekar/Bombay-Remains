// How long the story plays, measured rather than guessed. Drives and on-foot levels run on the
// game's own rules (World and FootWorld, no graphics) with a bot at the wheel and on foot; scenes
// are timed from their words, or from the recording where a line has one; cut scenes from their length.
//
// Usage: node tools/playtime.mjs [--seeds 3] [--detail]
//   "steady"  someone who reads or hears every line, looks in the crates and helps at every camp job
//   "brisk"   someone who taps through the lines and takes the shortest way through everything
// The bot on foot is tools/footBot.ts. Retries after a failed drive and Free Run are not counted.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const seeds = Number(args[args.indexOf('--seeds') + 1]) || 3;
const detail = args.includes('--detail');
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const load = (p) => vite.ssrLoadModule(p);
const { CAMPS, CAMP_ORDER, campaignNodes, chapterAt, ending, legMetres, stopLevel } = await load('/src/data/campaign.ts');
const { boardQuests } = await load('/src/data/quests.ts');
const { driveBeats } = await load('/src/data/beats.ts');
const { legRoad } = await load('/src/data/story.ts');
const { storyRules, storyVehicle } = await load('/src/data/upgrades.ts');
const { World } = await load('/src/systems/world.ts');
const { FootWorld } = await load('/src/systems/foot.ts');
const { BRISK, STEADY, playFoot } = await load('/tools/footBot.ts');
const { SURE, EASY, playLamp } = await load('/tools/lampBot.ts');
const { STEADY: ON_WIRE, LOOSE, playRide } = await load('/tools/rideBot.ts');
const { flagsAllow, forkMetres, visibleLines } = await load('/src/systems/staging.ts');
const { laneCenter, obstacleHalfH, obstacleHalfW } = await load('/src/systems/collision.ts');
const { OBSTACLES } = await load('/src/data/obstacles.ts');
const { BALANCE: B } = await load('/src/data/balance.ts');
const { clipId } = await load('/src/audio/clipId.ts');

const STEP = 1 / 60;
/** Seconds for each cut scene (Cinematic.len). */
const score = await load('/src/audio/cineScore.ts');
const CINE = { prologue: (await load('/src/render3d/prologue.ts')).PROLOGUE_LEN, opening: score.OPENING_AT.end, announce: score.ANNOUNCE_AT.end, escape: score.ESCAPE_AT.end, arrival: score.ARRIVAL_AT.end, gates: score.GATES_AT.end, dam: score.DAM_AT.end, lamp: score.LAMP_AT.end, rope: score.ROPE_AT.end, epilogue: 31 };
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
function foot(level, chapter, seed, style, pistol) {
  const w = new FootWorld(seed, level);
  w.weapon = chapter >= 4 ? 'machete' : 'bat';
  w.assist = true;
  w.hasPistol = pistol;
  w.reset(seed, level);
  const r = playFoot(w, style === 'brisk' ? BRISK : STEADY, seed);
  if (!r.done) console.log(`stuck in ${level.layout} (${style}, seed ${seed}): ${r.at}`);
  // The goal card at the start, a look round, Raj walking out, and the results.
  return { sec: r.sec + (style === 'brisk' ? 7 : 16), hurt: r.hurt, done: r.done };
}

// ---- The places with rules of their own ----
function place(id, style) {
  const r = id === 'lamp' ? playLamp(style === 'brisk' ? EASY : SURE) : playRide(style === 'brisk' ? LOOSE : ON_WIRE);
  if (!r.done) console.log(`stuck at the ${id} (${style})`);
  // The goal card, the countdown, a look round, and the moment before the cut scene.
  return { sec: r.secs + (style === 'brisk' ? 8 : 16), done: r.done };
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
      const lv = stopLevel(n, ch, crew.length);
      const r = foot(lv, ch, seed * 17 + i, style, pistol);
      if (n.level.pistol) pistol = true;
      if (n.level.clue) flags.push(n.level.clue.flag);
      add('foot', `${n.place} (${n.level.layout})${r.done ? '' : ' UNFINISHED'}`, r.sec);
      add('menus', 'route map', style === 'brisk' ? 2 : 6);
    } else if (n.kind === 'place') {
      const r = place(n.play, style);
      add('foot', `${n.place} (${n.play})${r.done ? '' : ' UNFINISHED'}`, r.sec);
      add('cine', n.play, CINE[n.play]);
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
