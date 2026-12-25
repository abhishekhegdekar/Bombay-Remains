import { RIDE_PAINTS, VEHICLES, VEHICLE_ORDER, type VehicleDef } from '../data/vehicles';
import { Renderer3D } from '../render3d/renderer3d';
import { t } from '../i18n';
import { el, newSeed, save, sfx, store, ui } from './core';
import { Veil } from '../ui/veil';
import { World } from '../systems/world';
import { SECRETS } from '../systems/freeRun';
import { mapPicker } from './mapPicker';

/** What this part needs of the game that is running. */
export interface Host {
  readonly buildDents: () => void;
  readonly closeSettings: () => void;
  readonly flash: (text: string, ms?: number) => void;
  readonly fmt: (n: number) => string;
  readonly freePaint: (v: VehicleDef) => string | undefined;
  garageOpen: boolean;
  readonly openSettings: () => void;
  readonly renderWallet: () => void;
  readonly renderer: Renderer3D;
  readonly setFreeRoad: () => void;
  readonly setMode: ReturnType<typeof mapPicker>['setMode'];
  readonly show: (which: HTMLElement | null) => void;
  readonly showFreeRide: () => void;
  vehicle: VehicleDef;
  readonly veil: Veil;
  readonly world: World;
}

/** The garage: look the vehicles over, buy one with coins, pick one to drive. */
export function garagePage(g: Host) {
  const { closeSettings, flash, fmt, freePaint, openSettings, renderWallet, setFreeRoad, setMode, show, showFreeRide, veil, world } = g;
  // Garage: browse the vehicles, buy with coins, pick one to drive.
  let browse = VEHICLE_ORDER.indexOf(g.vehicle.id);
  const bar = (host: HTMLElement, n: number, of: number): void => {
    host.textContent = '';
    for (let i = 0; i < of; i++) {
      const b = document.createElement('i');
      if (i < n) b.className = 'on';
      host.appendChild(b);
    }
  };
  const renderGarage = (): void => {
    const v = VEHICLES[VEHICLE_ORDER[browse]!];
    const owned = save.ownedVehicles.includes(v.id);
    ui.garageCoins.textContent = fmt(save.coins);
    ui.gcCount.textContent = `${browse + 1} / ${VEHICLE_ORDER.length}`;
    ui.gcName.textContent = v.name;
    ui.gcPerk.textContent = v.perk;
    bar(ui.gcSpeed, v.speedRating, 5);
    bar(ui.gcHandling, v.handlingRating, 5);
    bar(ui.gcDents, v.dents, 6);
    renderPaints(v, owned);
    const btn = ui.btnVehAction;
    const selected = v.id === g.vehicle.id;
    btn.textContent = selected ? 'Driving this' : owned ? 'Drive this' : `Buy · ${fmt(v.price)} coins`;
    btn.setAttribute('aria-disabled', String(selected || (!owned && save.coins < v.price)));
    ui.gcDots.textContent = '';
    VEHICLE_ORDER.forEach((id, i) => {
      const d = document.createElement('i');
      if (i === browse) d.classList.add('on');
      if (save.ownedVehicles.includes(id)) d.classList.add('owned');
      ui.gcDots.appendChild(d);
    });
    g.renderer.setVehicle(v.id, freePaint(v));
  };
  /** Paint swatches for the ride on show. Colours are bought once and work on every ride. */
  const gcPaints = el('gcPaints');
  const renderPaints = (v: VehicleDef, owned: boolean): void => {
    gcPaints.textContent = '';
    gcPaints.hidden = !owned || v.paint === null;
    if (gcPaints.hidden) return;
    const cur = save.ridePaint[v.id] ?? 'stock';
    for (const p of RIDE_PAINTS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.background = p.colour ?? v.paint!;
      const have = save.ridePaints.includes(p.id);
      const secret = p.price < 0;
      if (secret && !have) {
        // A secret paint: a mystery swatch with a hint, until it is earned.
        b.classList.add('locked', 'secret');
        b.style.background = '';
        b.textContent = '?';
        const sec = SECRETS.find((x) => x.paint === p.id);
        b.title = `${t('Secret')}: ${sec ? t(sec.hint) : ''}`;
        b.setAttribute('aria-label', b.title);
        b.addEventListener('click', () => {
          sfx.thud();
          flash(b.title, 1800);
        });
        gcPaints.appendChild(b);
        continue;
      }
      b.classList.toggle('locked', !have);
      b.setAttribute('aria-pressed', String(cur === p.id));
      b.title = have ? t(p.name) : `${t(p.name)} · ${fmt(p.price)} coins`;
      b.setAttribute('aria-label', b.title);
      b.addEventListener('click', () => {
        if (!save.ridePaints.includes(p.id)) {
          if (save.coins < p.price) {
            sfx.thud();
            return;
          }
          save.coins -= p.price;
          save.ridePaints.push(p.id);
          sfx.ding(3);
        }
        save.ridePaint[v.id] = p.id;
        store.save(save);
        renderGarage();
      });
      gcPaints.appendChild(b);
    }
  };
  const useVehicle = (v: VehicleDef): void => {
    g.vehicle = v;
    save.selectedVehicle = v.id;
    store.save(save);
    setFreeRoad();
    world.reset(newSeed());
    g.renderer.resetRun();
    g.buildDents();
  };
  const step = (d: number): void => {
    browse = (browse + d + VEHICLE_ORDER.length) % VEHICLE_ORDER.length;
    sfx.unlock();
    renderGarage();
  };
  const openGarage = (): void => {
    sfx.unlock();
    veil.cover('', setGarage);
  };
  const setGarage = (): void => {
    setMode('free');
    browse = VEHICLE_ORDER.indexOf(g.vehicle.id);
    g.garageOpen = true;
    renderGarage();
    show(ui.garage);
  };
  const closeGarage = (): void => {
    g.garageOpen = false;
    showFreeRide();
    renderWallet();
    show(ui.menu);
  };
  ui.btnGarage.addEventListener('click', openGarage);
  // Drag anywhere outside the card to turn the ride on its platform.
  let turnX: number | null = null;
  const endTurn = (): void => {
    turnX = null;
  };
  ui.garage.addEventListener('pointerdown', (e) => {
    if (e.target !== ui.garage) return;
    turnX = e.clientX;
    ui.garage.setPointerCapture(e.pointerId);
  });
  ui.garage.addEventListener('pointermove', (e) => {
    if (turnX === null) return;
    g.renderer.turnRide((e.clientX - turnX) * 0.009);
    turnX = e.clientX;
  });
  ui.garage.addEventListener('pointerup', endTurn);
  ui.garage.addEventListener('pointercancel', endTurn);
  el('btnGarageBack').addEventListener('click', closeGarage);
  el('btnVehPrev').addEventListener('click', () => step(-1));
  el('btnVehNext').addEventListener('click', () => step(1));
  ui.btnVehAction.addEventListener('click', () => {
    const v = VEHICLES[VEHICLE_ORDER[browse]!];
    if (v.id === g.vehicle.id) return;
    if (!save.ownedVehicles.includes(v.id)) {
      if (save.coins < v.price) {
        sfx.thud();
        return;
      }
      save.coins -= v.price;
      save.ownedVehicles.push(v.id);
      sfx.ding(3);
    }
    useVehicle(v);
    renderGarage();
  });
  ui.btnSettings.addEventListener('click', openSettings);
  el('btnPauseSettings').addEventListener('click', openSettings);
  ui.btnSettingsDone.addEventListener('click', closeSettings);
  ui.btnSettingsBack.addEventListener('click', closeSettings);
  return { bar, closeGarage, step };
}
