/**
 * What every part of the game's front reaches for: the page's elements, the save and the sound. The
 * running of the game itself is in main.ts, and each screen has a file of its own beside this one.
 */
import { Sfx } from '../audio/sfx';
import { LINKS } from '../config';
import { appStorage } from '../platform/androidApp';
import { SaveStore } from '../storage/save';

export type State = 'menu' | 'countdown' | 'play' | 'paused' | 'over';

export function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing #${id}`);
  return e as T;
}

export const ui = {
  menu: el('menu'),
  paused: el('paused'),
  over: el('over'),
  hud: el('hud'),
  dist: el('hudDist'),
  score: el('hudScore'),
  combo: el('hudCombo'),
  count: el('count'),
  banner: el('banner'),
  flash: el('flash'),
  overScore: el('overScore'),
  overNear: el('overNear'),
  overCombo: el('overCombo'),
  dents: el('hudDents'),
  best: el('menuBest'),
  overDist: el('overDist'),
  overBest: el('overBest'),
  overBadge: el('overBadge'),
  overTitle: el('overTitle'),
  btnStart: el('btnStart'),
  btnAgain: el<HTMLButtonElement>('btnAgain'),
  btnResume: el('btnResume'),
  btnPause: el('btnPause'),
  btnMute: el('btnMute'),
  settings: el('settings'),
  btnStory: el('btnStory'),
  btnGarage: el('btnGarage'),
  btnSettings: el('btnSettings'),
  btnSettingsDone: el('btnSettingsDone'),
  btnSettingsBack: el('btnSettingsBack'),
  btnBlood: el('btnBlood'),
  btnTilt: el('btnTilt'),
  tiltNote: el('tiltNote'),
  btnGfxUltra: el('btnGfxUltra'),
  btnGfxHigh: el('btnGfxHigh'),
  btnGfxMed: el('btnGfxMed'),
  btnGfxLow: el('btnGfxLow'),
  btnQuit: el('btnQuit'),
  btnMenu: el('btnMenu'),
  menuNote: el('menuNote'),
  walletCoins: el('walletCoins'),
  walletPoints: el('walletPoints'),
  overEarned: el('overEarned'),
  speedfx: el('speedfx'),
  volMusic: el<HTMLInputElement>('volMusic'),
  volSfx: el<HTMLInputElement>('volSfx'),
  volVoice: el<HTMLInputElement>('volVoice'),
  volAmb: el<HTMLInputElement>('volAmb'),
  maps: el('maps'),
  mapList: el('mapList'),
  mapsCoins: el('mapsCoins'),
  btnMapsBack: el('btnMapsBack'),
  hudCoins: el('hudCoins'),
  pedals: el('pedals'),
  garage: el('garage'),
  garageCoins: el('garageCoins'),
  gcCount: el('gcCount'),
  gcName: el('gcName'),
  gcPerk: el('gcPerk'),
  gcSpeed: el('gcSpeed'),
  gcHandling: el('gcHandling'),
  gcDents: el('gcDents'),
  gcDots: el('gcDots'),
  btnVehAction: el<HTMLButtonElement>('btnVehAction'),
  hudFuel: el('hudFuel'),
  hudFuelFill: el('hudFuelFill'),
  hudCoinDot: el('hudCoinDot'),
  hudHp: el('hudHp'),
  hudHpFill: el('hudHpFill'),
  hudLabel: el('hudLabel'),
  footPad: el('footPad'),
  storyPick: el('storyPick'),
};

export const store = new SaveStore(appStorage);
export const save = store.load();
export const sfx = new Sfx();
sfx.muted = save.muted;
sfx.setVolumes(save.settings.musicVol, save.settings.sfxVol, save.settings.voiceVol, save.settings.ambVol);

export const newSeed = (): number => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;

export const DONATE_URL: string = LINKS.donate;
