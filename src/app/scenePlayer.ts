import { type CampId, type CampaignNode, type DriveNode, type Line, type Scene, type SceneBg } from '../data/campaign';
import { SPEAKER_COLOUR, SPEAKER_NAMES, portrait } from '../ui/portraits';
import { paintColour } from '../data/upgrades';
import { StoryStage } from '../render3d/stage';
import { BEATS, type Beat as Blocking } from '../render3d/blocking';
import type { Region } from '../render3d/checkpoints';
import { beatsIn, flagsAllow, moodOf, pickShot, stageTime, typedChars, visibleLines, type Shot } from '../systems/staging';
import { el, save, sfx, store, type State } from './core';
import { Veil } from '../ui/veil';
import { Haptics } from '../core/haptics';

/** What this part needs of the game that is running. */
export interface Host {
  readonly app: HTMLElement;
  readonly cameOut: (list: CampaignNode[]) => boolean;
  readonly camp: () => CampId | null;
  readonly dip: () => void;
  readonly haptics: Haptics;
  readonly nodes: () => CampaignNode[];
  readonly replay: (node: HTMLElement, cls: string) => void;
  sceneBgNow: SceneBg | null;
  readonly show: (which: HTMLElement | null) => void;
  readonly softCut: (then: () => void) => void;
  readonly stage: StoryStage;
  state: State;
  readonly veil: Veil;
}

/** The talks at a stop: who speaks, the picture behind them, and the log. */
export function scenePlayer(g: Host) {
  const { app, camp, dip, haptics, nodes, replay, show, softCut, stage, veil } = g;
  // Scene player: one line at a time, typed out; a tap finishes the line, the next tap goes on.
  // The scene is staged in 3D behind the dialogue.
  const sc = {
    root: el('scene'), chapter: el('sceneChapter'), chNum: el('sceneChNum'), chTitle: el('sceneChTitle'), place: el('scenePlace'),
    panel: el('scenePanel'), portrait: el('scenePortrait'), who: el('sceneWho'), line: el('sceneLine'), choices: el('sceneChoices'), tap: el('sceneTap'),
    log: el('sceneLog'), logList: el('sceneLogList'),
  };
  let sceneLines: Line[] = [];
  let sceneI = 0;
  let sceneChoice: Scene['choice'] | undefined;
  let sceneDone: (() => void) | null = null;
  let sceneLock = 0;
  let staged = false;
  /** The camp set is drawn behind the notice board. */
  let boardStaged = false;
  let lastShot: Shot | null = null;
  /** The line being typed: its text and when typing started. */
  let typing: { text: string; at: number } | null = null;
  /** Lines already shown, for the log. */
  const sceneLog: Array<{ who: string; text: string }> = [];
  let typedN = -1;
  const typeTick = (): void => {
    if (!typing) return;
    const n = typedChars(typing.text, (performance.now() - typing.at) / 1000);
    // Only touch the DOM when another letter shows: each write restyles and relays the box.
    if (n !== typedN) {
      typedN = n;
      sc.line.textContent = typing.text.slice(0, n);
    }
    if (n >= typing.text.length) {
      typing = null;
      return;
    }
    requestAnimationFrame(typeTick);
  };
  let shownFace = '';
  const finishTyping = (): void => {
    if (!typing) return;
    sc.line.textContent = typing.text;
    typing = null;
  };
  const showLine = (l: Line): void => {
    const narr = l.who === 'narrator';
    const mood = moodOf(l);
    sc.panel.classList.toggle('is-narrator', narr);
    sc.panel.classList.toggle('is-radio', l.who === 'kavita' || l.who === 'alert');
    sc.panel.dataset.mood = mood;
    sc.panel.style.setProperty('--who', SPEAKER_COLOUR[l.who]);
    // The same speaker twice running keeps the portrait already drawn.
    const face = narr ? '' : `${l.who}|${l.name ?? ''}`;
    if (face !== shownFace) {
      shownFace = face;
      sc.portrait.innerHTML = narr ? '' : portrait(l.who, l.name);
    }
    sc.portrait.hidden = narr;
    const name = l.who === 'survivor' ? l.name ?? '' : SPEAKER_NAMES[l.who];
    sc.who.textContent = name;
    sceneLog.push({ who: name, text: l.text });
    if (l.beat && (BEATS[l.beat] as Blocking).phone === 'rings') {
      sfx.alarm();
      haptics.play('phone');
    }
    if (!sfx.say(l) && l.who === 'sheru') sfx.bark();
    sfx.prepare(sceneLines[sceneI + 1]);
    if (sceneLog.length > 60) sceneLog.shift();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // How far down the picture is free, with all of the line in the box: the shot is framed in that.
    sc.line.textContent = l.text;
    const freeTo = sc.panel.offsetTop > 0 || sc.panel.offsetHeight > 0 ? sc.panel.getBoundingClientRect().top / Math.max(1, app.clientHeight) : 1;
    if (reduce) {
      typing = null;
    } else {
      sc.line.textContent = '';
      typedN = 0;
      typing = { text: l.text, at: performance.now() };
      requestAnimationFrame(typeTick);
    }
    replay(sc.panel, 'is-in');
    sceneLock = performance.now() + 180;
    if (staged) {
      // An arrival or an action reads only with the body in frame, so those lines never get a close-up.
      let shot = pickShot(sceneI, l.who, mood, lastShot);
      if (l.enter) shot = 'wide';
      else if (l.act && (shot === 'close' || shot === 'ots')) shot = 'two';
      lastShot = shot;
      stage.framed(freeTo);
      stage.speak(l.who, mood, shot, l.act, l.text, l.beat, l.name);
    }
  };
  /** The last drive before this stop, for the light of a staged scene. */
  const lastDriveTime = (): DriveNode['time'] | null => {
    const list = nodes();
    for (let i = Math.min(save.campaign.node, list.length) - 1; i >= 0; i--) if (list[i]!.kind === 'drive') return (list[i] as DriveNode).time;
    return null;
  };
  /** The country the family is driving through now: the last drive's theme, as a region. */
  const lastRegion = (): Region | undefined => {
    const list = nodes();
    for (let i = Math.min(save.campaign.node, list.length) - 1; i >= 0; i--) {
      const n = list[i]!;
      if (n.kind === 'drive') return n.theme === 'highway' ? 'deccan' : n.theme;
    }
    return undefined;
  };
  const playScene = (scene: Scene, chapter: [number, string] | undefined, place: string, done: () => void): void => {
    veil.cover(place, () => setScene(scene, chapter, place, done), () => {
      if (sceneDone === done && sceneLines.length) showLine(sceneLines[0]!);
    });
  };
  const setScene = (scene: Scene, chapter: [number, string] | undefined, place: string, done: () => void): void => {
    const flags = save.campaign.flags;
    const c = camp();
    staged = true;
    // The story's first scenes are indoors, in Raj's own building; later a garage is a workshop.
    const indoor = scene.bg === 'building' ? 'landing' : scene.bg === 'garage' ? (c ? 'workshop' : 'basement') : scene.bg === 'night' && !c ? 'home' : undefined;
    g.sceneBgNow = scene.bg;
    const list = nodes();
    const before = list.slice(0, save.campaign.node + 1);
    const dog = before.some((n) => n.kind === 'scene' && n.scene.lines.some((l) => l.who === 'sheru'));
    const surv = scene.lines.find((l) => l.who === 'survivor')?.name ?? null;
    stage.resize(app.clientWidth, app.clientHeight);
    dip();
    stage.build(scene.bg, scene.time ?? stageTime(scene.bg, lastDriveTime()), { dog, survivor: surv, crew: save.campaign.helpers, crewNames: save.campaign.crew, paint: paintColour(save.paint), place, region: lastRegion(), indoor, enters: scene.lines.some((l) => l.enter && l.who === 'survivor'), outside: chapter?.[0] === 6, after: g.cameOut(list), company: scene.company, beats: beatsIn(scene, save.campaign.flags) });
    lastShot = null;
    sc.chapter.hidden = !chapter;
    if (chapter) {
      sc.chNum.textContent = `Chapter ${chapter[0]}`;
      sc.chTitle.textContent = chapter[1];
      replay(sc.chapter, 'is-in');
    }
    sc.place.textContent = place;
    sc.choices.hidden = true;
    sc.tap.hidden = false;
    sc.log.hidden = true;
    sceneLines = visibleLines(scene.lines, flags);
    sceneChoice = scene.choice;
    sceneI = 0;
    sceneDone = done;
    g.state = 'menu';
    // The first line is said once the place is on screen (see playScene).
    sc.line.textContent = '';
    typing = null;
    sceneLock = Infinity;
    show(sc.root);
  };
  const endScene = (): void => {
    if (!sceneDone) return;
    const done = sceneDone;
    sceneDone = null;
    softCut(() => closeScene(done));
  };
  const closeScene = (done: () => void): void => {
    typing = null;
    sfx.hush();
    if (staged) {
      stage.dispose();
      staged = false;
    }
    done();
  };
  const showChoices = (): void => {
    const ch = sceneChoice!;
    sceneChoice = undefined;
    sc.choices.textContent = '';
    sc.tap.hidden = true;
    const prompt = document.createElement('p');
    prompt.className = 'sc-prompt';
    prompt.textContent = ch.prompt;
    sc.choices.appendChild(prompt);
    for (const o of ch.options.filter((op) => flagsAllow(op, save.campaign.flags))) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sc-choice';
      const cant = (o.scrap ?? 0) < 0 && save.scrap < -(o.scrap ?? 0);
      b.disabled = cant;
      b.textContent = cant ? `${o.label} (not enough scrap)` : o.label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const cpg = save.campaign;
        if (o.helper) cpg.helpers++;
        if (o.crew && !cpg.crew.includes(o.crew)) cpg.crew.push(o.crew);
        if (o.kind) cpg.kindness++;
        if (o.fuel) cpg.fuel = Math.max(0.2, Math.min(1, cpg.fuel + o.fuel));
        if (o.scrap) save.scrap = Math.max(0, save.scrap + o.scrap);
        for (const f of [...(o.flag ? [o.flag] : []), ...(o.flags ?? [])]) if (!cpg.flags.includes(f)) cpg.flags.push(f);
        if (o.road) cpg.road = o.road;
        if (o.morale) cpg.morale = Math.max(0, Math.min(100, cpg.morale + o.morale));
        if (o.fix) cpg.parts = [];
        if (o.noise) cpg.noisy = true;
        store.save(save);
        sfx.ding(2);
        sc.choices.hidden = true;
        sc.tap.hidden = false;
        sceneLines = visibleLines(o.reply, cpg.flags);
        sceneI = 0;
        showLine(sceneLines[0]!);
      });
      sc.choices.appendChild(b);
    }
    sc.choices.hidden = false;
  };
  const nextLine = (): void => {
    if (!sc.choices.hidden || !sc.log.hidden || performance.now() < sceneLock) return;
    if (typing) {
      finishTyping();
      return;
    }
    sfx.swish();
    sceneI++;
    if (sceneI < sceneLines.length) showLine(sceneLines[sceneI]!);
    else if (sceneChoice) showChoices();
    else endScene();
  };
  sc.root.addEventListener('click', nextLine);
  el('btnSceneSkip').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!sc.choices.hidden) return;
    sc.log.hidden = true;
    if (sceneChoice) {
      sceneI = sceneLines.length - 1;
      showLine(sceneLines[sceneI]!);
      sfx.hush();
      finishTyping();
      showChoices();
    } else endScene();
  });
  // The log: every line said so far, newest at the bottom.
  el('btnSceneLog').addEventListener('click', (e) => {
    e.stopPropagation();
    finishTyping();
    sc.logList.textContent = '';
    for (const r of sceneLog) {
      const li = document.createElement('li');
      if (r.who) {
        const b = document.createElement('b');
        b.textContent = `${r.who}: `;
        li.appendChild(b);
      }
      li.appendChild(document.createTextNode(r.text));
      sc.logList.appendChild(li);
    }
    sc.log.hidden = false;
    sc.logList.scrollTop = sc.logList.scrollHeight;
  });
  sc.log.addEventListener('click', (e) => {
    e.stopPropagation();
    sc.log.hidden = true;
  });
  return {
    get boardStaged() { return boardStaged; },
    set boardStaged(v) { boardStaged = v; },
    nextLine,
    playScene,
    sc,
    get staged() { return staged; },
    set staged(v) { staged = v; },
  };
}
