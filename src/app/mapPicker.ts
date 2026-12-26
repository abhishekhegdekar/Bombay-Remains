import { STORY_ROAD } from '../data/story';
import { paintColour, storyRules, storyVehicle } from '../data/upgrades';
import { FootControls } from '../core/footControls';
import { MAP_ORDER, MAPS, type MapDef } from '../data/maps';
import { makeCast, makeDead } from '../render3d/props';
import { prologueAhead } from '../render3d/prologueCast';
import { Renderer3D } from '../render3d/renderer3d';
import { newSeed, save, sfx, store, ui, type State } from './core';
import { Veil } from '../ui/veil';
import { World } from '../systems/world';

/** What this part needs of the game that is running. */
export interface Host {
  readonly buildDents: () => void;
  readonly fmt: (n: number) => string;
  readonly footIn: FootControls;
  map: MapDef;
  mode: 'free' | 'story' | 'foot';
  readonly noiseEl: HTMLElement;
  readonly renderWallet: () => void;
  readonly renderer: Renderer3D;
  road: MapDef;
  readonly setFreeRoad: () => void;
  readonly show: (which: HTMLElement | null) => void;
  readonly showCityCard: (m: MapDef) => void;
  readonly showFreeRide: () => void;
  shownCoins: number;
  shownMeters: number;
  shownScore: number;
  sightsOf: string;
  readonly staBar: HTMLElement;
  readonly start: () => void;
  readonly state: State;
  readonly veil: Veil;
  readonly world: World;
}

/** The Free Run roads: look them over, buy one with coins, pick one to drive. */
export function mapPicker(g: Host) {
  const { fmt, footIn, noiseEl, renderWallet, setFreeRoad, show, showCityCard, showFreeRide, staBar, start, veil, world } = g;
  // Map select.
  const useMap = (next: MapDef): void => {
    if (next.id === g.map.id) return;
    g.map = next;
    save.selectedMap = g.map.id;
    store.save(save);
    g.road = g.map;
    setFreeRoad();
    world.reset(newSeed());
    showFreeRide();
    g.renderer.setMap(g.map);
    g.renderer.resetRun();
    g.buildDents();
    g.sightsOf = '';
  };
  /** Sets up the world, 3D view and HUD for Free Run or Story Mode. */
  const setMode = (next: 'free' | 'story' | 'foot'): void => {
    if (next === g.mode) return;
    const wasFree = g.mode === 'free';
    g.mode = next;
    const story = g.mode !== 'free';
    // The road behind the on-foot view stays the Story road, so the menu looks right after.
    if (wasFree !== !story) {
      g.road = story ? STORY_ROAD : g.map;
      if (story) world.configure(storyVehicle(save.upgrades), g.road.laneCount, g.road.mix, storyRules(save.upgrades));
      else setFreeRoad();
      world.reset(newSeed());
      if (story) g.renderer.setVehicle('rig', paintColour(save.paint));
      else showFreeRide();
      g.renderer.setMap(g.road);
      g.renderer.resetRun();
      g.buildDents();
    }
    g.sightsOf = '';
    ui.hudFuel.hidden = g.mode !== 'story';
    noiseEl.hidden = g.mode !== 'story';
    ui.hudHp.hidden = g.mode !== 'foot';
    staBar.hidden = g.mode !== 'foot';
    ui.dents.hidden = g.mode === 'foot';
    ui.hudLabel.textContent = g.mode === 'foot' ? 'Supplies' : 'Distance';
    ui.hudCoinDot.className = `chip-dot ${story ? 'chip-scrap' : 'chip-coin'}`;
    footIn.enabled = g.mode === 'foot';
    footIn.reset();
    g.shownMeters = g.shownScore = g.shownCoins = -1;
  };
  const renderMaps = (): void => {
    ui.mapList.textContent = '';
    for (const id of MAP_ORDER) {
      const m = MAPS[id];
      const owned = save.ownedMaps.includes(id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'map-card';
      card.setAttribute('role', 'listitem');
      card.style.background = `linear-gradient(135deg, ${m.card[0]}, ${m.card[1]})`;
      card.classList.toggle('is-selected', id === g.map.id);
      card.classList.toggle('is-locked', !owned);
      const afford = save.coins >= m.price;
      card.classList.toggle('cant-afford', !owned && !afford);
      const best = save.bestByMap[id] ?? 0;
      card.innerHTML = `
        <span class="mc-cond"></span><span class="mc-name"></span><span class="mc-tag"></span>
        <span class="mc-foot"><span class="mc-best"></span><span class="mc-go"></span></span>`;
      card.querySelector('.mc-cond')!.textContent = m.conditions;
      card.querySelector('.mc-name')!.textContent = m.name;
      card.querySelector('.mc-tag')!.textContent = m.tagline;
      card.querySelector('.mc-best')!.textContent = owned ? (best > 0 ? `Best ${fmt(best)}` : m.dead ? 'Raj’s SUV' : `${m.laneCount} lanes`) : `${m.laneCount} lanes`;
      card.querySelector('.mc-go')!.textContent = owned ? 'Drive' : m.price ? `Unlock · ${fmt(m.price)} coins` : 'Unlock · free';
      card.addEventListener('click', () => {
        if (!owned) {
          if (!afford) {
            sfx.thud();
            return;
          }
          save.coins -= m.price;
          save.ownedMaps.push(id);
          store.save(save);
          sfx.ding(3);
          renderWallet();
          renderMaps();
          return;
        }
        veil.cover(m.name, () => {
          setMode('free');
          useMap(m);
          start();
        }, () => showCityCard(m));
      });
      ui.mapList.appendChild(card);
    }
  };
  /**
   * People take the longest to make of all that a road or a film needs. They are made in the pauses of the
   * road list, the story page and, before a first game, every page of the menu, so that what comes opens sooner.
   */
  let cast: Generator<void> | null = null;
  let making = 0;
  let first = false;
  const makeOne = (): void => {
    const page = !ui.maps.hidden || !ui.storyPick.hidden;
    if (!cast || g.state !== 'menu' || (!page && !first) || cast.next().done) cast = null;
    // (A film plays behind the main menu: longer pauses there.)
    else making = window.setTimeout(makeOne, ui.menu.hidden ? 40 : 250);
  };
  const castAhead = (who: 'road' | 'story' | 'film'): void => {
    window.clearTimeout(making);
    first = who === 'film';
    making = window.setTimeout(makeOne, who === 'film' ? 1200 : 200);
    cast = who === 'film' ? prologueAhead() : who === 'story' ? makeDead() : streets();
  };
  function* streets(): Generator<void> {
    yield* makeCast();
    yield* makeDead();
  }
  const openMaps = (): void => {
    sfx.unlock();
    renderMaps();
    show(ui.maps);
    castAhead('road');
    (ui.mapList.querySelector('.is-selected') as HTMLElement | null)?.focus({ preventScroll: true });
  };
  ui.btnMapsBack.addEventListener('click', () => show(ui.menu));
  return { castAhead, openMaps, setMode };
}
