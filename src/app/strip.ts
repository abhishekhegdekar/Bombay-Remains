import { STORY_ROAD, legRoad } from '../data/story';
import { type Beat } from '../data/beats';
import { legMetres, type CampaignNode, type DriveNode } from '../data/campaign';
import { SPEAKER_NAMES, portrait } from '../ui/portraits';
import { type Quest } from '../data/quests';
import { paintColour, storyRules, storyVehicle } from '../data/upgrades';
import { FootWorld, type FootLevel } from '../systems/foot';
import { Foot3D } from '../render3d/foot3d';
import { type MapDef } from '../data/maps';
import { Renderer3D } from '../render3d/renderer3d';
import { whatToDo } from '../ui/goal';
import { signatureEvery, signatureOf } from '../audio/signature';
import { groanAt } from '../audio/mix';
import { forkMetres } from '../systems/staging';
import { t } from '../i18n';
import { el, newSeed, save, sfx, store, ui, type State } from './core';
import { TopLane } from '../ui/topLane';
import { Haptics } from '../core/haptics';
import { World } from '../systems/world';
import { mapPicker } from './mapPicker';

/** What this part needs of the game that is running. */
export interface Host {
  readonly app: HTMLElement;
  bannerTimer: number;
  readonly checkpoint: { at: number; fuel: number; passed: boolean } | null;
  readonly countOf: (n: number, what: string) => string;
  readonly driveOffset: number;
  readonly feelPiece: (kind: string) => void;
  readonly fmt: (n: number) => string;
  readonly foot: FootWorld;
  readonly foot3d: Foot3D;
  readonly footOut: (level: FootLevel) => string;
  readonly haptics: Haptics;
  readonly kmLeft: () => number;
  readonly mode: 'free' | 'story' | 'foot';
  readonly node: () => CampaignNode | undefined;
  readonly nodes: () => CampaignNode[];
  overAction: 'again' | 'continue' | 'restart' | 'checkpoint';
  readonly quest: Quest | null;
  readonly renderer: Renderer3D;
  readonly replay: (node: HTMLElement, cls: string) => void;
  road: MapDef;
  readonly setMode: ReturnType<typeof mapPicker>['setMode'];
  readonly setQuest: (text: string | null, done?: boolean) => void;
  readonly state: State;
  readonly tip: (id: string) => void;
  readonly tipEl: HTMLElement;
  readonly updateQuest: () => void;
  readonly world: World;
}

/** The strip of story lines over a drive or a walk, its goal and its counter. */
export function storyStrip(g: Host) {
  const { app, countOf, feelPiece, fmt, foot, foot3d, footOut, haptics, kmLeft, node, nodes, replay, setQuest, tip, tipEl, updateQuest, world } = g;
  // Lines and set pieces during a Story drive.
  let beats: Beat[] = [];
  /** Companion lines this drive (clingers, broken parts, noise), so they stay rare. */
  let roadBarks = 0;
  const noiseEl = el('hudNoise');
  const noiseFill = el('hudNoiseFill');
  let noiseWarned = false;
  /** A short line from the family over the drive, unless the radio or a beat is talking. */
  const bark = (who: 'tanvi' | 'lara' | 'raj', text: string): void => {
    if (roadBarks >= 6 || beatQueue.length > 1) return;
    roadBarks++;
    beatQueue.push({ line: { who, text }, at: 0 });
    if (commsEl.hidden) commsT = 0;
  };
  /** Every beat of the current drive, to replay them on a retry. */
  let allBeats: Beat[] = [];
  let beatQueue: Array<{ line: import('../data/campaign').Line; at: number }> = [];
  let commsT = 0;
  const commsEl = el('comms');
  const sayLine = (l: import('../data/campaign').Line): void => {
    commsEl.hidden = false;
    commsEl.classList.toggle('is-radio', l.who === 'kavita' || l.who === 'narrator');
    commsEl.classList.toggle('is-alert', l.who === 'alert');
    el('commsFace').innerHTML = l.who === 'narrator' || l.who === 'alert' ? '' : portrait(l.who, l.name ?? '');
    el('commsWho').textContent = l.who === 'survivor' ? l.name ?? '' : l.who === 'narrator' ? 'Radio' : SPEAKER_NAMES[l.who] || 'Radio';
    el('commsText').textContent = l.text;
    replay(commsEl, 'comms');
    if (l.who === 'kavita' || l.who === 'narrator' || l.who === 'alert') sfx.radio();
    commsT = 3.4 + l.text.length * 0.025;
    // The line stays up until it has been said.
    sfx.say(l, (sec) => (commsT = Math.max(commsT, sec + 0.5)));
    if (l.who === 'sheru') sfx.bark();
    sfx.prepare(beatQueue[0]?.line);
  };
  const hideComms = (): void => {
    if (!commsEl.hidden) sfx.hush();
    commsEl.hidden = true;
    beatQueue = [];
    beats = [];
  };
  /** Fires the beats the drive has reached, and steps through queued lines. */
  let windT = 0;
  /** Seconds left of a column of the dead going by, and to its next groan. */
  let columnT = 0;
  let columnGroan = 0;
  const updateBeats = (dt: number, goal: number): void => {
    const k = goal > 0 ? (world.dist + g.driveOffset) / goal : 0;
    // On the way out the siren is always there: faint at the camp's fence, over everything by the lorry.
    const at = node();
    if (at?.kind === 'drive' && at.alone === 'out' && (windT -= dt) <= 0) windT = sfx.lure('siren', 0.12 + 0.6 * k * k, Math.sin(k * 5) * 0.3);
    // They come up out of the dark about four seconds after the beat, and are on both sides at once.
    if (columnT > 0) {
      columnT -= dt;
      if ((columnGroan -= dt) <= 0) {
        const near = Math.sin(Math.PI * Math.min(1, Math.max(0, (10.5 - columnT) / 9.5)));
        sfx.groan((Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.6), 0.12 + near * 0.45);
        columnGroan = 0.55 - near * 0.3 + Math.random() * 0.2;
      }
    }
    while (beats.length && beats[0]!.at <= k) {
      const b = beats.shift()!;
      if (b.fx) {
        g.renderer.stage(b.fx);
        sfx.setPiece(b.fx);
        feelPiece(b.fx);
        if (b.fx.startsWith('march')) columnT = 11;
      }
      if (b.rush) {
        world.rush(6);
        sfx.ding(3);
      }
      const start = beatQueue.length ? beatQueue[beatQueue.length - 1]!.at + 0.1 : 0;
      b.lines.forEach((line, i) => beatQueue.push({ line, at: start + i * 0.0001 }));
    }
    runStrip(dt);
  };
  /** The city card: name, mood and a driving tip, over the first seconds of a Free Run. */
  let cityCardTimer = 0;
  const showCityCard = (m: MapDef): void => {
    const card = el('cityCard');
    card.querySelector('.cc-name')!.textContent = m.name;
    card.querySelector('.cc-cond')!.textContent = m.conditions;
    card.querySelector('.cc-line')!.textContent = m.intro.line;
    card.querySelector('.cc-tip')!.textContent = m.intro.tip;
    card.style.setProperty('--cc-a', m.card[0]);
    card.style.setProperty('--cc-b', m.card[1]);
    card.hidden = false;
    lane.now();
    replay(card, 'is-on');
    window.clearTimeout(cityCardTimer);
    cityCardTimer = window.setTimeout(() => (card.hidden = true), 3400);
  };
  // ---- Missions on foot (systems/footTasks.ts): what is said, shown, heard and felt at each step ----
  let shownCount = '';
  let darkWas = false;
  let tollT = 0;
  /** A first-time tip waiting for the strip and the goal to have their say. */
  let tipSoon: string | null = null;
  let tipIn = 0;
  /** What the step in hand opens with: its lines on the strip, its goal and its counter. */
  const sayStep = (): void => {
    const s = foot.tasks.step;
    if (!s) return;
    for (const line of s.say ?? []) beatQueue.push({ line, at: 0 });
    if (commsEl.hidden) commsT = 0.6;
    ui.hudLabel.textContent = t(s.label);
    const id = foot.zombies.some((z) => z.active && z.asleep) && !save.tips.includes('sleepers') ? 'sleepers' : s.kind === 'carry' || s.kind === 'escort' ? s.kind : null;
    tipSoon = id && !save.tips.includes(id) ? id : null;
    tipIn = 3;
  };
  /** Steps through the lines waiting for the strip. */
  const runStrip = (dt: number): void => {
    commsT -= dt;
    if (commsT > 0) return;
    const next = beatQueue.shift();
    if (next) sayLine(next.line);
    else commsEl.hidden = true;
  };
  /** Where a point in the level is heard: left or right as the camera sees it, and how near. */
  const heard = (x: number, y: number, range: number): ReturnType<typeof groanAt> => {
    const dx = x - foot.x;
    const dy = y - foot.y;
    const d = Math.hypot(dx, dy);
    const a = foot3d ? (foot3d.compassDeg(dx, dy) * Math.PI) / 180 : Math.atan2(dx, dy);
    return groanAt(Math.sin(a) * d, Math.cos(a) * d, range);
  };
  let namedT = 0;

  const updateTasks = (dt: number): void => {
    const q = foot.tasks;
    if (!q.on) return;
    const e = q.events;
    if (g.state === 'play') {
      runStrip(dt);
      if (tipSoon && (tipIn -= dt) <= 0 && tipEl.hidden) {
        tip(tipSoon);
        tipSoon = null;
      }
    }
    if (e.rings) {
      tipSoon = 'lure';
      tipIn = 1.5;
    }
    if (e.tick && q.step) {
      const kind = q.mending >= 0 ? 'board' : q.step.kind === 'work' ? q.step.prop : q.step.kind === 'hold' ? q.step.prop ?? '' : '';
      if (kind === 'bell' || kind === 'gong') sfx.lure(kind, 1);
      else if (kind) sfx.work(kind, q.mending >= 0 ? q.boards[q.mending]!.k : Math.max(...q.k));
      if (kind) haptics.play(kind === 'bell' ? 'bell' : 'work');
    }
    if (e.take || e.drop || e.put) {
      sfx.load(!e.take);
      haptics.play(e.take ? 'lift' : 'setDown');
    }
    if (e.part || e.put) sfx.ding(2);
    // Something said about the place or the load just done, ahead of what the next step opens with.
    if (e.line) {
      beatQueue.push({ line: e.line, at: 0 });
      if (commsEl.hidden) commsT = 0.35;
    }
    if (e.join || e.afraid) {
      const p = q.person;
      if (p) {
        foot3d.popText(e.afraid ? t('Raj! Behind you!') : t('I am coming with you'), p.brain.x, p.brain.y, e.afraid ? '#ffb0b0' : '#ffd27a');
      }
    }
    if (e.woke) {
      const g = heard(e.x, e.y, 14);
      if (g) sfx.zombie('groan', g.pan, g.near);
      foot3d.popText('!', e.x, e.y, '#ff5a3a');
      haptics.play('shriek');
    }
    // Fists on the boards, and the boards going.
    if (e.bang || e.broke) {
      const g = heard(e.x, e.y, 20);
      if (g) sfx.boards(e.broke, g.pan, g.near);
      if (e.broke) {
        foot3d.popText(t('They are through!'), e.x, e.y, '#ff8a6a');
        foot3d.addShake(9);
        haptics.play('thunder');
      }
    }
    if (e.unbar) sfx.boards(true, 0, 0.6);
    // The front door goes, bolt and all.
    if (e.burst) {
      sfx.boards(true, 0, 1);
      foot3d.addShake(12);
      haptics.play('thunder');
    }
    // One with a name: who it is, over its head, and what it is heard by from then on.
    if (e.named?.name) {
      const z = e.named;
      const g = heard(z.x, z.y, 40);
      sfx.named(signatureOf(z.name!), g?.pan ?? 0, g?.near ?? 0, true);
      foot3d.popText(z.name!, z.x, z.y, '#ff8a6a');
      haptics.play('thunder');
      namedT = 5;
    } else if (q.boss) {
      namedT -= dt;
      const z = q.boss;
      const g = namedT <= 0 ? heard(z.x, z.y, 24) : null;
      if (g) sfx.named(signatureOf(z.name!), g.pan, g.near);
      if (namedT <= 0) namedT = signatureEvery(g?.near ?? 0, z.hp / (z.hp0 ?? z.hp), Math.random());
    }
    if (e.shot) {
      sfx.farShot();
      foot3d.towerShot(e.x, e.y);
    }
    // What pulls them goes on sounding while it does: a bell, a gong, a record, a truck's horn.
    if (q.lure.t > 0) {
      tollT -= dt;
      if (tollT <= 0) {
        const near = Math.max(0.25, 1 - Math.hypot(q.lure.x - foot.x, q.lure.y - foot.y) / 30);
        // From its own side, but never in one ear alone.
        tollT = sfx.lure(q.lure.kind, near, (heard(q.lure.x, q.lure.y, Infinity)?.pan ?? 0) * 0.6);
      }
    } else tollT = 0;
    if (q.dark !== darkWas) {
      darkWas = q.dark;
      if (q.dark) sfx.lightsOut();
      else sfx.lightsOn();
      haptics.play(q.dark ? 'thunder' : 'ready');
    }
    if (!e.step) return;
    sfx.ding(3);
    haptics.play('prize');
    if (e.over) {
      updateQuest();
      flash(foot.level.out ?? 'Done. Get out of here!', 2200);
      return;
    }
    sayStep();
    setQuest(q.step!.goal);
    // The whole of it is on the goal card; the banner says only what to do.
    flash(whatToDo(q.step!.goal), 2600);
  };

  const lane = new TopLane(el, app);
  const flash = (text: string, ms = 2200): void => {
    ui.banner.textContent = text;
    // A sentence stays up long enough to be read.
    const long = text.length > 34;
    const up = long ? Math.min(5200, 900 + text.length * 42) : 1600;
    if (long) ms = Math.max(ms, up + 100);
    ui.banner.classList.toggle('is-long', long);
    ui.banner.style.setProperty('--up', `${up}ms`);
    ui.banner.hidden = false;
    lane.now();
    replay(ui.banner, 'is-on');
    window.clearTimeout(g.bannerTimer);
    g.bannerTimer = window.setTimeout(() => (ui.banner.hidden = true), ms);
  };

  /** Results of a campaign drive or stop, on the game-over card. */
  function campaignOver(): void {
    const n = node();
    const ok = g.mode === 'foot' ? foot.escaped : world.endReason === 'arrived';
    if (!n) return;
    if (ok) {
      if (g.quest) {
        ui.overTitle.textContent = g.quest.doneTitle;
      } else if (n.kind === 'drive') {
        save.campaign.fuel = world.fuel;
        save.campaign.parts = [...world.parts];
        save.scrap += 10;
        ui.overTitle.textContent = `Made it: ${n.place.split(' to ').pop()}`;
        ui.overEarned.textContent = `${countOf(world.kills, 'zombie')} knocked down · +${fmt(world.coinCount + 10)} scrap`;
        ui.overDist.textContent = `${n.alone === 'out' ? n.km : kmLeft()} km`;
        el('overFinalLabel').textContent = n.alone === 'out' ? 'Back to the camp' : 'Left to the camp';
      } else if (n.kind === 'foot') {
        if (n.level.layout === 'pump') save.campaign.fuel = 1;
        else if (n.level.layout === 'mall') save.campaign.fuel = Math.max(save.campaign.fuel, 0.75);
        // Tanvi patches what broke on the road while the stop is cleared.
        if (n.level.layout === 'pump' || n.level.layout === 'mall') save.campaign.parts = [];
        // A stop to explore: whoever was helped shares what they have.
        if (n.level.helps) {
          save.scrap += 15;
          ui.overEarned.textContent += ' · +15 more from the people you helped';
        }
        ui.overTitle.textContent = footOut(n.level);
      }
      g.overAction = 'continue';
      ui.btnAgain.textContent = 'Continue';
    } else {
      ui.btnAgain.textContent = 'Try again';
      if (g.mode !== 'foot' && g.checkpoint?.passed) {
        g.overAction = 'checkpoint';
        ui.btnAgain.textContent = 'Retry from checkpoint';
      }
      if (g.mode !== 'foot') ui.overEarned.textContent = `${countOf(world.kills, 'zombie')} knocked down · ${n.kind === 'drive' && n.alone ? n.km : kmLeft()} km still to go`;
    }
    ui.overBest.textContent = '';
    ui.overBadge.hidden = true;
    store.save(save);
  }

  /** Puts a campaign drive's road behind the menus, so the scene and the map sit on it. */
  /** Game metres for a drive, after the short-cut fork. */
  const driveMetres = (n: DriveNode): number => forkMetres(legMetres(n.km), save.campaign.road);
  const showRoad = (n: DriveNode | null): void => {
    const next = n ? legRoad(n.theme, n.time, n.danger, n.place) : STORY_ROAD;
    if (g.mode !== 'story') g.setMode('story');
    g.road = next;
    world.configure(storyVehicle(save.upgrades), g.road.laneCount, g.road.mix, storyRules(save.upgrades));
    world.reset(newSeed());
    g.renderer.setVehicle('rig', paintColour(save.paint));
    g.renderer.setPassengers(save.campaign.helpers, !!n?.alone);
    g.renderer.setMap(g.road);
    g.renderer.resetRun();
  };
  /** The next drive from here, for the background. */
  const nextDrive = (): DriveNode | null => {
    const list = nodes();
    for (let i = save.campaign.node; i < list.length; i++) if (list[i]!.kind === 'drive') return list[i] as DriveNode;
    return null;
  };
  return {
    get allBeats() { return allBeats; },
    set allBeats(v) { allBeats = v; },
    bark,
    get beatQueue() { return beatQueue; },
    set beatQueue(v) { beatQueue = v; },
    get beats() { return beats; },
    set beats(v) { beats = v; },
    campaignOver,
    commsEl,
    get commsT() { return commsT; },
    set commsT(v) { commsT = v; },
    get darkWas() { return darkWas; },
    set darkWas(v) { darkWas = v; },
    driveMetres,
    flash,
    heard,
    hideComms,
    lane,
    nextDrive,
    noiseEl,
    noiseFill,
    get noiseWarned() { return noiseWarned; },
    set noiseWarned(v) { noiseWarned = v; },
    get roadBarks() { return roadBarks; },
    set roadBarks(v) { roadBarks = v; },
    runStrip,
    sayStep,
    showCityCard,
    showRoad,
    get shownCount() { return shownCount; },
    set shownCount(v) { shownCount = v; },
    get tipSoon() { return tipSoon; },
    set tipSoon(v) { tipSoon = v; },
    updateBeats,
    updateTasks,
  };
}
