import { STORY_ROAD } from '../data/story';
import { AXE, MACHETE, PAINTS, UPGRADES, lvl, paintColour, storyRules, storyVehicle } from '../data/upgrades';
import { type MapDef } from '../data/maps';
import { Renderer3D } from '../render3d/renderer3d';
import { el, save, sfx, store, ui } from './core';
import { World } from '../systems/world';
import { mapPicker } from './mapPicker';

/** What this part needs of the game that is running. */
export interface Host {
  readonly advance: () => void;
  readonly buildDents: () => void;
  readonly castAhead: ReturnType<typeof mapPicker>['castAhead'];
  readonly fmt: (n: number) => string;
  garageOpen: boolean;
  inCampaign: boolean;
  readonly openRoute: () => void;
  readonly renderStoryPick: () => void;
  readonly renderer: Renderer3D;
  road: MapDef;
  readonly setMode: ReturnType<typeof mapPicker>['setMode'];
  shopReturn: 'pick' | 'route' | 'advance';
  readonly show: (which: HTMLElement | null) => void;
  readonly start: () => void;
  readonly tip: (id: string) => void;
  readonly world: World;
}

/** Tanvi’s workshop: the SUV’s upgrades, its paint and the machete. */
export function workshop(g: Host) {
  const { advance, castAhead, fmt, openRoute, renderStoryPick, setMode, show, start, tip, world } = g;
  // Tanvi's workshop: SUV upgrades, paint and the machete.
  const shop = el('workshop');
  const shopList = el('shopList');
  const renderWorkshop = (): void => {
    el('shopPoints').textContent = fmt(save.points);
    el('shopScrap').textContent = fmt(save.scrap);
    shopList.textContent = '';
    const row = (name: string, detail: string, pips: number | null, cost: { points: number; scrap: number } | null, owned: string, buy: () => void): void => {
      const r = document.createElement('div');
      r.className = 'shop-row';
      const can = cost !== null && save.points >= cost.points && save.scrap >= cost.scrap;
      r.innerHTML = `<div class="sr-text"><span class="sr-name"></span><span class="sr-detail"></span></div><span class="sr-pips"></span><button type="button" class="sr-buy"></button>`;
      r.querySelector('.sr-name')!.textContent = name;
      r.querySelector('.sr-detail')!.textContent = detail;
      const pipsEl = r.querySelector('.sr-pips')!;
      if (pips !== null) for (let i = 0; i < 3; i++) {
        const p = document.createElement('i');
        if (i < pips) p.className = 'on';
        pipsEl.appendChild(p);
      }
      const btn = r.querySelector('.sr-buy') as HTMLButtonElement;
      if (cost === null) {
        btn.textContent = owned;
        btn.disabled = true;
      } else {
        btn.innerHTML = `<span>${fmt(cost.points)} pts</span>${cost.scrap > 0 ? `<span>${fmt(cost.scrap)} scrap</span>` : ''}`;
        btn.classList.toggle('cant', !can);
        btn.addEventListener('click', () => {
          if (!can) {
            sfx.thud();
            return;
          }
          save.points -= cost.points;
          save.scrap -= cost.scrap;
          buy();
          store.save(save);
          sfx.ding(3);
          renderWorkshop();
        });
      }
      shopList.appendChild(r);
    };
    for (const u of UPGRADES) {
      const level = lvl(save.upgrades, u.id);
      const next = level < 3 ? { points: u.points[level]!, scrap: u.scrap[level]! } : null;
      row(u.name, level < 3 ? `Next: ${u.levels[level]}` : u.levels[2], level, next, 'Maxed', () => {
        save.upgrades[u.id] = level + 1;
      });
    }
    const hasMachete = save.weapons.includes('machete');
    row('Machete', 'On foot: hits twice as hard as the bat', null, hasMachete ? null : MACHETE, 'Owned', () => {
      save.weapons.push('machete');
    });
    const hasAxe = save.weapons.includes('axe');
    row('Fire axe', 'On foot: slow, but one blow drops a walker', null, hasAxe ? null : AXE, 'Owned', () => {
      save.weapons.push('axe');
    });
    // Paint swatches.
    const paints = el('shopPaints');
    paints.textContent = '';
    for (const p of PAINTS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.background = p.colour;
      b.title = p.price > 0 && !save.weapons.includes(`paint:${p.id}`) ? `${p.name} · ${fmt(p.price)} pts` : p.name;
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(save.paint === p.id));
      b.classList.toggle('locked', p.price > 0 && !save.weapons.includes(`paint:${p.id}`));
      b.addEventListener('click', () => {
        const owned = p.price === 0 || save.weapons.includes(`paint:${p.id}`);
        if (!owned) {
          if (save.points < p.price) {
            sfx.thud();
            return;
          }
          save.points -= p.price;
          save.weapons.push(`paint:${p.id}`);
          sfx.ding(2);
        }
        save.paint = p.id;
        store.save(save);
        g.renderer.setVehicle('rig', paintColour(save.paint));
    g.renderer.setPassengers(save.campaign.helpers);
        renderWorkshop();
      });
      paints.appendChild(b);
    }
    el('shopPaintName').textContent = `${PAINTS.find((p) => p.id === save.paint)?.name ?? ''} · dashed colours cost points`;
  };
  function openWorkshop(): void {
    sfx.unlock();
    setMode('story');
    g.renderer.setVehicle('rig', paintColour(save.paint));
    g.renderer.setPassengers(save.campaign.helpers);
    g.garageOpen = true;
    renderWorkshop();
    show(shop);
    tip('shop');
  }
  el('btnShopBack').addEventListener('click', () => {
    g.garageOpen = false;
    const back = g.shopReturn;
    g.shopReturn = 'pick';
    if (back === 'advance') advance();
    else if (back === 'route') openRoute();
    else show(ui.storyPick);
  });

  ui.btnStory.addEventListener('click', () => {
    sfx.unlock();
    renderStoryPick();
    show(ui.storyPick);
    castAhead(save.campaign.started ? 'story' : 'film');
  });
  el('btnStoryBack').addEventListener('click', () => show(ui.menu));
  el('btnStoryRoad').addEventListener('click', () => {
    g.inCampaign = false;
    setMode('story');
    if (g.road !== STORY_ROAD) {
      g.road = STORY_ROAD;
      g.renderer.setMap(g.road);
    }
    ui.hudLabel.textContent = 'Distance';
    world.configure(storyVehicle(save.upgrades), g.road.laneCount, g.road.mix, storyRules(save.upgrades));
    g.buildDents();
    start();
  });
  el('btnStoryShop').addEventListener('click', () => {
    g.shopReturn = 'pick';
    openWorkshop();
  });
  el('btnStoryShop').hidden = false;
  return { openWorkshop };
}
