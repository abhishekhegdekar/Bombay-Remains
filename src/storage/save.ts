import { MISSION_KINDS, type Mission } from '../systems/missions';
import { FREE_MAPS, isMapId } from '../data/maps';
import { isCampId, migrateNode } from '../data/campaign';
import type { MidTask } from '../systems/footTasks';
import { STRENGTHS, type Strength } from '../core/haptics';

/** Versioned save data. Reads are validated; old versions are migrated, bad data is reset, never thrown. */
export const SAVE_VERSION = 10;
const KEY = 'bombay-remains.save';
/** What the game was called until v5.1. Saves from then are still found, and stay where they are for the older download. */
const OLD_NAME = 'pothole-dash';
/** Nodes v1.4 put into the Story prologue after the first scene (kept in step with PROLOGUE_INSERTED). */
export const PROLOGUE_SHIFT = 3;

/** High: shadows, antialiasing, full motes. Medium: textures, leaf glow, half the motes, no shadows. Low: flat and fast. */
export type GraphicsQuality = 'high' | 'medium' | 'low';

export interface Settings {
  /** How strongly the phone buzzes, and the controller rumbles (see core/haptics.ts). */
  vibration: Strength;
  graphics: GraphicsQuality;
  /** The game picks the graphics level itself (see systems/device.ts); choosing one by hand turns this off. */
  gfxAuto: boolean;
  /** The graphics chip that level was picked for, '' before the first check. */
  gfxFor: string;
  /** Ultra: High plus ambient occlusion, bloom, SMAA and 4096 shadows. Desktop only; needs High. */
  ultra: boolean;
  /** Volumes from 0 to 1. */
  musicVol: number;
  sfxVol: number;
  voiceVol: number;
  ambVol: number;
  /** Show blood when zombies are hit. Off by default: they fade to dust instead. */
  blood: boolean;
  /** Steer by tilting the phone. Off by default. */
  tilt: boolean;
  /** Touch controls: steer by swipes and taps, or with arrows on the screen; how big the buttons are; and which hand has them. */
  steerWith: 'swipe' | 'arrows';
  buttons: ButtonSize;
  lefty: boolean;
  /** Menu and HUD text size. */
  textSize: TextSize;
  /** Colours that read for red-green colour blindness. */
  colourBlind: boolean;
  /** Short captions for important sounds. */
  captions: boolean;
  /** Less camera shake. */
  reduceShake: boolean;
  lang: Lang;
  /** The game already dropped to Low graphics once because frames were slow. */
  autoLow: boolean;
  /** The How to play guide has been shown once. */
  guideSeen: boolean;
  /** Frame rate cap: 60 (smooth) or 30 (cooler phone, longer battery). */
  fps: 60 | 30;
  /** Show a small frames-per-second counter. */
  showFps: boolean;
  /** A rounder, wider-spaced font that is easier to read with dyslexia. */
  easyFont: boolean;
  /** Solid, high-contrast HUD panels. */
  contrast: boolean;
  /** Story assist: a drive or a stop on foot can't be lost, and zombies on foot are slower. */
  assist: boolean;
  /** On foot, Raj puts his weapon on his back when he has had no use for it for a while. */
  sling: boolean;
  /** The goal box and its mark on the compass show while playing (the quest book turns them off). */
  guide: boolean;
  /** Show a speedometer while driving. */
  speedo: boolean;
  /** Rendering resolution: 'auto' adapts to keep frames smooth, a number fixes it (percent). */
  res: ResSetting;
  /** Steering and stick sensitivity, 0.5 to 1.5. */
  sens: number;
  /** Controller: button prompt style, and the stick dead zone (0.1 to 0.45). */
  padGlyphs: 'auto' | 'xbox' | 'playstation';
  padRumble: Strength;
  padDead: number;
  /** Driving camera: the classic top view, a chase view behind the ride, or the driver's seat. */
  driveView: 'top' | 'chase' | 'cockpit';
  /** On-foot camera: the classic top view, or over Raj's shoulder. */
  footView: 'top' | 'third';
  /** On foot the mouse turns the camera and its buttons swing and fire. */
  mouseLook: boolean;
  /** How fast the mouse, the right stick and a drag turn the camera (0.4 to 2), and whether up is down. */
  camSpeed: number;
  camInvert: boolean;
  /** The controls are shown before Raj sets off on foot. */
  footGuide: boolean;
}

export type ResSetting = 'auto' | 100 | 75 | 50;

export type TextSize = 'm' | 'l' | 'xl';
export type ButtonSize = 's' | 'm' | 'l';
/** The game is English only; the field stays so older saves still load. */
export type Lang = 'en';

export interface SaveData {
  v: typeof SAVE_VERSION;
  bestDistance: number;
  bestScore: number;
  runs: number;
  muted: boolean;
  /** Wallet. Coins buy Free Run vehicles and maps; points buy Story upgrades; scrap is found in Story. */
  coins: number;
  points: number;
  scrap: number;
  settings: Settings;
  /** Free Run maps and vehicles the player owns, and the current picks. */
  ownedMaps: string[];
  selectedMap: string;
  ownedVehicles: string[];
  selectedVehicle: string;
  /** Best score on each map. */
  bestByMap: Record<string, number>;
  /** Free Run paint: the colour picked for each ride (by vehicle id), and the colours bought. */
  ridePaint: Record<string, string>;
  ridePaints: string[];
  /** Free Run: the longest run on each road (`l` held its recorded lanes; older saves still carry them). */
  ghosts: Record<string, { d: number; l: string }>;
  /** Lifetime Free Run metres (for the player level) and the level already rewarded. */
  freeDist: number;
  level: number;
  /** Today's word hunt: the day and how many letters of its word are found. */
  hunt: { day: string; found: number };
  /** Secret goals found (ids from SECRETS). */
  secrets: string[];
  /** Story Mode: SUV upgrade levels (0..3) by upgrade id, the paint in use, and items owned (weapons, and paints as `paint:<id>`). */
  upgrades: Record<string, number>;
  paint: string;
  weapons: string[];
  campaign: CampaignSave;
  /** First-time tips already shown. */
  tips: string[];
  /** Furthest chapter reached on each camp's route ('' is the prologue), for chapter select. */
  chapters: Record<string, number>;
  /** Three story save slots. The live game is `campaign` (auto-saved at every stop); a slot is a copy of it. */
  slots: Array<StorySlot | null>;
  /** What the player last played, for the menu's Continue button. */
  last: 'free' | 'story' | null;
  /** Lifetime totals for the Stats screen. */
  totals: Totals;
  /** Free Run goals: three missions, how many have been finished (sets the next ones' level), today's challenge, the login streak. */
  missions: Mission[];
  missionLevel: number;
  daily: { day: string; mission: Mission | null; done: boolean };
  streak: { last: string; day: number };
  /** Achievements unlocked (ids from ACHIEVEMENTS). */
  achievements: string[];
}

export interface StorySlot {
  /** When it was saved (ms since 1970). */
  at: number;
  campaign: CampaignSave;
}

export interface Totals {
  /** Metres driven, all modes. */
  dist: number;
  coins: number;
  kills: number;
  nearMisses: number;
  /** Seconds played. */
  time: number;
}

export const SLOT_COUNT = 3;

/** Story campaign progress. `camp` is null until the camp is chosen; `node` indexes the play order. */
/** Part of the way through a stop (`task`), a camp job on foot (`quest` too), a drive (`metres`), or a scene whose film has been seen. */
export interface MidPlace {
  node: number;
  quest?: string;
  task?: MidTask;
  hp?: number;
  scrap?: number;
  /** The dice the floor was laid out with, so that it is the same floor. */
  seed?: number;
  metres?: number;
  fuel?: number;
  seen?: boolean;
}

export interface CampaignSave {
  started: boolean;
  camp: string | null;
  node: number;
  /** Tank level carried between drives. */
  fuel: number;
  /** Survivors riding along, and kind acts, for the gates and the ending. */
  helpers: number;
  kindness: number;
  /** Names of the survivors riding along, in the order they joined. */
  crew: string[];
  /** Zombies put down on foot this playthrough, for the stats card at the end. */
  kills: number;
  /** Endings seen, across playthroughs. */
  endings: string[];
  /** Choices remembered for later scenes and the ending, such as 'note' or 'shortcut'. */
  flags: string[];
  /** The road picked at the short-cut fork, for the next drive. */
  road: 'short' | 'safe' | null;
  /** Family morale 0..100, moved by road events. */
  morale: number;
  /** SUV parts broken on the road, until Tanvi patches them. */
  parts: Array<'tyre' | 'lights' | 'radiator'>;
  /** The last stop was loud: the next drive starts with noise. */
  noisy: boolean;
  /** Where they are inside the stop, scene or drive `node`: the phone may close the game while it is paused. */
  mid?: MidPlace;
  /** Camp side quests done, by id. */
  quests: string[];
  /** The camp job followed in the quest book, by id. */
  track?: string;
  /** Pistol rounds: in the gun, and spare (only once Raj has found it, flag 'pistol'). */
  mag?: number;
  ammo?: number;
}

export function newCampaign(endings: string[] = []): CampaignSave {
  return { started: false, camp: null, node: 0, fuel: 1, helpers: 0, kindness: 0, crew: [], kills: 0, endings, flags: [], road: null, morale: 60, parts: [], noisy: false, quests: [] };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export function defaultSave(): SaveData {
  return {
    v: SAVE_VERSION,
    bestDistance: 0,
    bestScore: 0,
    runs: 0,
    muted: false,
    coins: 0,
    points: 0,
    scrap: 0,
    settings: {
      vibration: 'strong', graphics: 'high', gfxAuto: true, gfxFor: '', ultra: false, musicVol: 0.7, sfxVol: 0.9, voiceVol: 0.8, ambVol: 0.8, blood: false, tilt: false, steerWith: 'swipe', buttons: 'm', lefty: false,
      textSize: 'm', colourBlind: false, captions: false, reduceShake: false, lang: 'en', autoLow: false, guideSeen: false, fps: 60, showFps: false,
      easyFont: false, contrast: false, assist: false, sling: true, guide: true, speedo: false, res: 'auto', sens: 1,
      padGlyphs: 'auto', padRumble: 'strong', padDead: 0.25, driveView: 'top', footView: 'top',
      mouseLook: true, camSpeed: 1, camInvert: false, footGuide: true,
    },
    ownedMaps: [...FREE_MAPS],
    selectedMap: 'mumbai',
    ownedVehicles: ['auto'],
    ridePaint: {},
    ridePaints: ['stock'],
    ghosts: {},
    freeDist: 0,
    level: 1,
    hunt: { day: '', found: 0 },
    secrets: [],
    selectedVehicle: 'auto',
    bestByMap: {},
    upgrades: {},
    paint: 'olive',
    weapons: ['bat'],
    campaign: newCampaign(),
    tips: [],
    chapters: {},
    slots: [null, null, null],
    last: null,
    totals: { dist: 0, coins: 0, kills: 0, nearMisses: 0, time: 0 },
    missions: [],
    missionLevel: 0,
    daily: { day: '', mission: null, done: false },
    streak: { last: '', day: 0 },
    achievements: [],
  };
}

const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
/** Vibration was once just on or off. */
const strength = (x: unknown): Strength => (STRENGTHS.includes(x as Strength) ? (x as Strength) : x === false ? 'off' : 'strong');
const vol = (x: unknown, fallback: number): number =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : fallback;
const int = (x: unknown): number => Math.floor(num(x));

/** Key of the backup copy: the last save that was at least a minute older than the current one. */
const BACKUP_KEY = `${KEY}.backup`;

/** Where a save made by a newer version of the game is kept, untouched, when an older one is opened. */
const NEWER_KEY = `${KEY}.newer`;

/** The version number written in a save, or 0. */
const versionOf = (raw: string | null): number => {
  try {
    const d = JSON.parse(raw ?? '0') as { v?: unknown } | null;
    return typeof d?.v === 'number' ? d.v : 0;
  } catch {
    return 0;
  }
};

/** True when `raw` is a save this version can read (current or migratable), not junk. */
export function isSave(raw: string | null): boolean {
  if (!raw) return false;
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    return typeof d === 'object' && d !== null && typeof d.v === 'number' && d.v >= 1 && d.v <= SAVE_VERSION;
  } catch {
    return false;
  }
}

/** The save as a file's text, with a header line so people can tell what it is. */
export function exportSave(data: SaveData): string {
  return JSON.stringify({ game: 'bombay-remains', exported: new Date().toISOString(), save: data });
}

/** Reads an exported save (or a bare save). Returns null if it is not one. */
export function importSave(text: string): SaveData | null {
  try {
    const o = JSON.parse(text) as Record<string, unknown>;
    const inner = o && typeof o === 'object' && (o.game === 'bombay-remains' || o.game === OLD_NAME) ? o.save : o;
    const raw = JSON.stringify(inner);
    return isSave(raw) ? parseSave(raw) : null;
  } catch {
    return null;
  }
}

export function parseSave(raw: string | null): SaveData {
  if (!raw) return defaultSave();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return defaultSave();
  }
  if (typeof data !== 'object' || data === null) return defaultSave();
  const d = data as Record<string, unknown>;
  // Migrations, oldest first. v1 had no score; v2 had no wallet or settings.
  if (d.v === 1) {
    d.bestScore = d.bestDistance;
    d.v = 2;
  }
  if (d.v === 2) d.v = 3;
  // v3 had no maps or vehicles: old best score counts for Mumbai, the original street.
  if (d.v === 3) {
    d.bestByMap = { mumbai: d.bestScore };
    d.v = 4;
  }
  // v4 had no Story workshop.
  if (d.v === 4) d.v = 5;
  // v5 had no campaign progress.
  if (d.v === 5) d.v = 6;
  // v6 had a shorter prologue: three nodes (the flat, the announcement, the stairwell) were put in after node 0.
  if (d.v === 6) {
    const shift = (c: unknown): void => {
      if (typeof c !== 'object' || c === null) return;
      const cc = c as Record<string, unknown>;
      if (typeof cc.node === 'number' && cc.node >= 1) cc.node += PROLOGUE_SHIFT;
    };
    shift(d.campaign);
    if (Array.isArray(d.slots)) for (const sl of d.slots) if (typeof sl === 'object' && sl !== null) shift((sl as Record<string, unknown>).campaign);
    d.v = 7;
  }
  // v7 to v9 had shorter roads: the gang, the ship clues and the stops to explore were put in along
  // them first (v8), then the hospital, the tunnels, the house by night and the last night (v9), then
  // the high places: the dam, the ropeway and the old lamp (v10).
  if (d.v === 7 || d.v === 8 || d.v === 9) {
    const from = d.v;
    const move = (c: unknown): void => {
      if (typeof c !== 'object' || c === null) return;
      const cc = c as Record<string, unknown>;
      if (typeof cc.node === 'number' && Number.isFinite(cc.node) && isCampId(cc.camp)) cc.node = migrateNode(cc.camp, cc.node, from);
    };
    move(d.campaign);
    if (Array.isArray(d.slots)) for (const sl of d.slots) if (typeof sl === 'object' && sl !== null) move((sl as Record<string, unknown>).campaign);
    d.v = 10;
  }
  if (d.v !== SAVE_VERSION) return defaultSave();

  const def = defaultSave();
  const ids = (x: unknown, base: string[]): string[] => {
    const list = Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string' && v.length < 40) : [];
    return [...new Set([...base, ...list])];
  };
  // Thane left Free Run in v1.4: drop it from what is owned, so a save that picked it starts in Mumbai.
  // Roads that cost nothing are everyone's, in older saves too.
  const ownedMaps: string[] = [...new Set([...FREE_MAPS, ...ids(d.ownedMaps, def.ownedMaps).filter((m) => isMapId(m))])];
  const ownedVehicles = ids(d.ownedVehicles, def.ownedVehicles);
  const best: Record<string, number> = {};
  if (typeof d.bestByMap === 'object' && d.bestByMap !== null) {
    for (const [k, v] of Object.entries(d.bestByMap as Record<string, unknown>)) if (k.length < 40) best[k] = int(v);
  }
  const upgrades: Record<string, number> = {};
  if (typeof d.upgrades === 'object' && d.upgrades !== null) {
    for (const [k, v] of Object.entries(d.upgrades as Record<string, unknown>)) if (k.length < 20) upgrades[k] = Math.min(3, int(v));
  }
  const s = (typeof d.settings === 'object' && d.settings !== null ? d.settings : {}) as Record<string, unknown>;
  return {
    v: SAVE_VERSION,
    bestDistance: num(d.bestDistance),
    bestScore: int(d.bestScore),
    runs: int(d.runs),
    muted: d.muted === true,
    coins: int(d.coins),
    points: int(d.points),
    scrap: int(d.scrap),
    settings: {
      vibration: strength(s.vibration),
      graphics: s.graphics === 'low' || s.graphics === 'medium' ? s.graphics : 'high',
      // A save from before Auto keeps the level it was played on.
      gfxAuto: s.gfxAuto === true || (s.gfxAuto === undefined && s.graphics === undefined),
      gfxFor: typeof s.gfxFor === 'string' ? s.gfxFor.slice(0, 160) : '',
      ultra: s.ultra === true,
      musicVol: vol(s.musicVol, 0.7),
      sfxVol: vol(s.sfxVol, 0.9),
      voiceVol: vol(s.voiceVol, 0.8),
      ambVol: vol(s.ambVol, 0.8),
      blood: s.blood === true,
      tilt: s.tilt === true,
      steerWith: s.steerWith === 'arrows' ? 'arrows' : 'swipe',
      buttons: s.buttons === 's' || s.buttons === 'l' ? s.buttons : 'm',
      lefty: s.lefty === true,
      textSize: s.textSize === 'l' || s.textSize === 'xl' ? s.textSize : 'm',
      colourBlind: s.colourBlind === true,
      captions: s.captions === true,
      reduceShake: s.reduceShake === true,
      lang: 'en',
      autoLow: s.autoLow === true,
      guideSeen: s.guideSeen === true,
      fps: s.fps === 30 ? 30 : 60,
      showFps: s.showFps === true,
      easyFont: s.easyFont === true,
      contrast: s.contrast === true,
      assist: s.assist === true,
      sling: s.sling !== false,
      guide: s.guide !== false,
      speedo: s.speedo === true,
      res: s.res === 100 || s.res === 75 || s.res === 50 ? s.res : 'auto',
      sens: typeof s.sens === 'number' && Number.isFinite(s.sens) ? Math.max(0.5, Math.min(1.5, s.sens)) : 1,
      padGlyphs: s.padGlyphs === 'xbox' || s.padGlyphs === 'playstation' ? s.padGlyphs : 'auto',
      padRumble: strength(s.padRumble),
      padDead: typeof s.padDead === 'number' && Number.isFinite(s.padDead) ? Math.max(0.1, Math.min(0.45, s.padDead)) : 0.25,
      driveView: s.driveView === 'chase' || s.driveView === 'cockpit' ? s.driveView : 'top',
      footView: s.footView === 'third' ? 'third' : 'top',
      mouseLook: s.mouseLook !== false,
      camSpeed: typeof s.camSpeed === 'number' && Number.isFinite(s.camSpeed) ? Math.max(0.4, Math.min(2, s.camSpeed)) : 1,
      camInvert: s.camInvert === true,
      footGuide: s.footGuide !== false,
    },
    ownedMaps,
    selectedMap: typeof d.selectedMap === 'string' && ownedMaps.includes(d.selectedMap) ? d.selectedMap : def.selectedMap,
    ownedVehicles,
    selectedVehicle:
      typeof d.selectedVehicle === 'string' && ownedVehicles.includes(d.selectedVehicle) ? d.selectedVehicle : def.selectedVehicle,
    bestByMap: best,
    ridePaint: parseRidePaint(d.ridePaint),
    ridePaints: ids(d.ridePaints, def.ridePaints).slice(0, 20),
    ghosts: parseGhosts(d.ghosts),
    freeDist: numOr(d.freeDist, 0),
    level: Math.max(1, Math.min(99, Math.floor(numOr(d.level, 1)))),
    hunt: parseHunt(d.hunt),
    secrets: ids(d.secrets, []).slice(0, 20),
    upgrades,
    paint: typeof d.paint === 'string' && d.paint.length < 20 ? d.paint : def.paint,
    weapons: ids(d.weapons, def.weapons),
    campaign: parseCampaign(d.campaign),
    tips: ids(d.tips, []).slice(0, 20),
    chapters: parseChapters(d.chapters),
    slots: Array.from({ length: SLOT_COUNT }, (_, i) => parseSlot(Array.isArray(d.slots) ? d.slots[i] : null)),
    last: d.last === 'free' || d.last === 'story' ? d.last : null,
    totals: parseTotals(d.totals),
    missions: (Array.isArray(d.missions) ? d.missions : []).map(parseMission).filter((m): m is Mission => m !== null).slice(0, 3),
    missionLevel: Math.min(999, int(d.missionLevel)),
    daily: parseDaily(d.daily),
    streak: parseStreak(d.streak),
    achievements: ids(d.achievements, []).slice(0, 60),
  };
}

function parseChapters(x: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (typeof x !== 'object' || x === null) return out;
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) if (k.length < 20) out[k] = Math.min(8, int(v));
  return out;
}

function parseSlot(x: unknown): StorySlot | null {
  if (typeof x !== 'object' || x === null) return null;
  const o = x as Record<string, unknown>;
  const campaign = parseCampaign(o.campaign);
  return campaign.started ? { at: num(o.at), campaign } : null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function parseMission(x: unknown): Mission | null {
  if (typeof x !== 'object' || x === null) return null;
  const o = x as Record<string, unknown>;
  if (!MISSION_KINDS.includes(o.kind as Mission['kind'])) return null;
  const target = int(o.target);
  if (target <= 0) return null;
  const m: Mission = { kind: o.kind as Mission['kind'], target, reward: Math.min(5000, int(o.reward)), progress: Math.min(target, int(o.progress)) };
  if (m.kind === 'city') {
    // A city mission for a city that has gone (Thane) is dropped and replaced.
    if (typeof o.map !== 'string' || !isMapId(o.map)) return null;
    m.map = o.map;
  }
  return m;
}

function parseDaily(x: unknown): SaveData['daily'] {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>;
  return { day: typeof o.day === 'string' && DAY.test(o.day) ? o.day : '', mission: parseMission(o.mission), done: o.done === true };
}

function parseStreak(x: unknown): SaveData['streak'] {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>;
  return { last: typeof o.last === 'string' && DAY.test(o.last) ? o.last : '', day: Math.min(7, int(o.day)) };
}

function parseTotals(x: unknown): Totals {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>;
  return { dist: num(o.dist), coins: int(o.coins), kills: int(o.kills), nearMisses: int(o.nearMisses), time: num(o.time) };
}

function parseMid(x: unknown): { mid?: MidPlace } {
  if (typeof x !== 'object' || x === null) return {};
  const m = x as Record<string, unknown>;
  const t = (typeof m.task === 'object' && m.task !== null ? m.task : null) as Record<string, unknown> | null;
  const task = t && { i: Math.min(60, int(t.i)), k: Array.isArray(t.k) ? t.k.slice(0, 12).map((k) => Math.min(1, num(k))) : [], x: num(t.x), y: num(t.y), found: Math.min(40, int(t.found)) };
  return {
    mid: {
      node: Math.min(200, int(m.node)),
      ...(typeof m.quest === 'string' && m.quest.length < 16 ? { quest: m.quest } : {}),
      ...(task ? { task, hp: num(m.hp), scrap: Math.min(999, int(m.scrap)), seed: int(m.seed) } : {}),
      ...(m.metres !== undefined ? { metres: num(m.metres), fuel: Math.min(1, num(m.fuel)) } : {}),
      ...(m.seen === true ? { seen: true } : {}),
    },
  };
}

function parseCampaign(x: unknown): CampaignSave {
  if (typeof x !== 'object' || x === null) return newCampaign();
  const c = x as Record<string, unknown>;
  const endings = Array.isArray(c.endings) ? c.endings.filter((e): e is string => typeof e === 'string' && e.length < 40).slice(0, 10) : [];
  return {
    started: c.started === true,
    camp: c.camp === 'north' || c.camp === 'south' || c.camp === 'coast' ? c.camp : null,
    node: Math.min(200, int(c.node)),
    fuel: typeof c.fuel === 'number' && Number.isFinite(c.fuel) ? Math.min(1, Math.max(0, c.fuel)) : 1,
    helpers: Math.min(5, int(c.helpers)),
    kindness: Math.min(10, int(c.kindness)),
    crew: Array.isArray(c.crew) ? c.crew.filter((e): e is string => typeof e === 'string' && e.length < 40).slice(0, 5) : [],
    kills: Math.min(99999, int(c.kills)),
    endings: [...new Set(endings)],
    flags: Array.isArray(c.flags) ? [...new Set(c.flags.filter((e): e is string => typeof e === 'string' && e.length < 24))].slice(0, 64) : [],
    road: c.road === 'short' || c.road === 'safe' ? c.road : null,
    morale: typeof c.morale === 'number' && Number.isFinite(c.morale) ? Math.max(0, Math.min(100, Math.round(c.morale))) : 60,
    parts: Array.isArray(c.parts) ? [...new Set(c.parts.filter((p): p is 'tyre' | 'lights' | 'radiator' => p === 'tyre' || p === 'lights' || p === 'radiator'))] : [],
    noisy: c.noisy === true,
    ...parseMid(c.mid),
    quests: Array.isArray(c.quests) ? [...new Set(c.quests.filter((e): e is string => typeof e === 'string' && e.length < 16))].slice(0, 12) : [],
    ...(typeof c.track === 'string' && c.track.length < 16 ? { track: c.track } : {}),
    ...(c.mag !== undefined || c.ammo !== undefined ? { mag: Math.min(8, int(c.mag)), ammo: Math.min(99, int(c.ammo)) } : {}),
  };
}

/** Wraps localStorage. Falls back to memory when storage is blocked (private mode, sandboxed frames). */
export class SaveStore {
  private memory: string | null = null;
  private readonly storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    if (storage !== undefined) {
      this.storage = storage;
    } else {
      let s: StorageLike | null = null;
      try {
        s = window.localStorage;
      } catch {
        s = null;
      }
      this.storage = s;
    }
  }

  /** True when the last load had to fall back to the backup copy. */
  restored = false;
  /** True when the save found was made by a newer version: it is put aside, and this one starts its own. */
  newer = false;
  /** True while saves do not reach the disk: storage is full, or the browser blocks it. */
  failing = false;
  private hold = false;
  private backupAt = 0;

  load(): SaveData {
    let raw: string | null = this.memory;
    let backup: string | null = null;
    try {
      if (this.storage) {
        const old = `${OLD_NAME}.save`;
        const moved = this.storage.getItem(KEY) !== null;
        raw = this.storage.getItem(KEY) ?? this.storage.getItem(old) ?? this.memory;
        backup = this.storage.getItem(BACKUP_KEY) ?? (moved ? null : this.storage.getItem(`${old}.backup`));
      }
    } catch {
      /* use memory */
    }
    if (versionOf(raw) > SAVE_VERSION) {
      this.newer = true;
      try {
        this.storage?.setItem(NEWER_KEY, raw!);
      } catch {
        // No room for a second copy: leave it where it is, and write nothing over it.
        this.hold = true;
      }
      raw = null;
    } else {
      // Back on the version that made it: the save that was put aside goes on.
      try {
        const kept = this.storage?.getItem(NEWER_KEY) ?? null;
        if (isSave(kept) && versionOf(kept) > versionOf(raw)) {
          raw = kept;
          this.storage?.removeItem?.(NEWER_KEY);
        }
      } catch {
        /* nothing kept */
      }
    }
    // A damaged save (cut off mid-write, edited by hand) falls back to the backup.
    this.restored = !!raw && !isSave(raw) && isSave(backup);
    return parseSave(this.restored ? backup : raw);
  }

  save(data: SaveData, now = Date.now()): void {
    const raw = JSON.stringify(data);
    try {
      // Keep the previous good save as a backup, refreshed at most once a minute.
      if (this.storage && now - this.backupAt > 60_000) {
        const prev = this.storage.getItem(KEY);
        if (isSave(prev)) this.storage.setItem(BACKUP_KEY, prev!);
        this.backupAt = now;
      }
    } catch {
      /* no backup this time */
    }
    this.memory = raw;
    try {
      if (!this.storage || this.hold) throw new Error('nowhere to save');
      this.storage.setItem(KEY, raw);
      this.failing = false;
    } catch {
      // (The copy in memory is kept, and the player is told: see main.ts.)
      this.failing = true;
    }
  }
}

function parseRidePaint(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, p] of Object.entries(v as Record<string, unknown>)) {
    if (k.length < 20 && typeof p === 'string' && p.length < 20) out[k] = p;
  }
  return out;
}

const numOr = (v: unknown, def: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : def);

function parseGhosts(v: unknown): Record<string, { d: number; l: string }> {
  const out: Record<string, { d: number; l: string }> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, g] of Object.entries(v as Record<string, unknown>)) {
    const o = g as { d?: unknown; l?: unknown } | null;
    if (k.length < 20 && o && typeof o.l === 'string' && o.l.length <= 3000 && /^[0-O]*$/.test(o.l)) out[k] = { d: numOr(o.d, 0), l: o.l };
  }
  return out;
}

function parseHunt(v: unknown): { day: string; found: number } {
  const o = (v ?? {}) as { day?: unknown; found?: unknown };
  return { day: typeof o.day === 'string' && o.day.length <= 10 ? o.day : '', found: Math.min(10, Math.floor(numOr(o.found, 0))) };
}
