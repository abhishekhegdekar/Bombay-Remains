import { CAMPS, CAMP_ORDER, chapterAt, kmDone, routeKm, type CampId, type CampaignNode, type DriveNode, type FootNode } from '../data/campaign';
import { routeMapSvg } from '../ui/routeMap';
import { type CineKind } from '../render3d/cinematic';
import { type PlaceId } from '../ui/placePlay';
import { moraleWord, PART_NAMES, type Part } from '../systems/roadTrip';
import { el, save, sfx, type State } from './core';
import { workshop } from './workshop';

/** What this part needs of the game that is running. */
export interface Host {
  readonly advance: () => void;
  readonly camp: () => CampId | null;
  readonly flash: (text: string, ms?: number) => void;
  readonly fmt: (n: number) => string;
  readonly hoursLeft: () => number;
  readonly hoursLeftAt: (index: number) => number;
  readonly kmLeft: () => number;
  lastRouteNode: number;
  readonly node: () => CampaignNode | undefined;
  readonly openWorkshop: ReturnType<typeof workshop>['openWorkshop'];
  readonly playCine: (kind: CineKind | 'dam' | 'wolf', done: () => void) => void;
  readonly runNode: () => void;
  readonly runSpot: (id: PlaceId, goal: string, label: string) => void;
  shopReturn: 'pick' | 'route' | 'advance';
  readonly show: (which: HTMLElement | null) => void;
  readonly startDrive: (picked: DriveNode) => void;
  readonly startFoot: (n: FootNode) => void;
  state: State;
  readonly tip: (id: string) => void;
  readonly toMenu: () => void;
}

/** The route map: pick a camp, or see the road so far and the next stop. */
export function routeMap(g: Host) {
  const { camp, flash, fmt, hoursLeft, hoursLeftAt, kmLeft, node, show, tip } = g;
  // Route map: pick a camp, or see the road so far and the next stop.
  let pickCamp: CampId | null = null;
  const renderRoute = (): void => {
    const c = camp();
    const n = node();
    el('routeScrap').textContent = fmt(save.scrap);
    const camps = el('routeCamps');
    const next = el('routeNext');
    camps.textContent = '';
    const go = el<HTMLButtonElement>('btnRouteGo');
    el('btnRouteShop').hidden = !c;
    if (n?.kind === 'choose' || (!c && !n)) {
      el('routeTitle').textContent = 'Choose a camp';
      el('routeMap').innerHTML = routeMapSvg(null, 0, pickCamp);
      for (const id of CAMP_ORDER) {
        const cp = CAMPS[id];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `camp-card camp-${id}`;
        b.setAttribute('aria-pressed', String(pickCamp === id));
        b.innerHTML = '<span class="cc-name"></span><span class="cc-near"></span><span class="cc-blurb"></span><span class="cc-traits"></span>';
        b.querySelector('.cc-name')!.textContent = cp.name;
        b.querySelector('.cc-near')!.textContent = `${cp.near} · ${routeKm(id)} km`;
        b.querySelector('.cc-blurb')!.textContent = cp.blurb;
        b.querySelector('.cc-traits')!.textContent = cp.traits;
        b.addEventListener('click', () => {
          pickCamp = id;
          sfx.swish();
          renderRoute();
          go.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
        camps.appendChild(b);
      }
      camps.hidden = false;
      next.classList.add('is-pick');
      el('routeChapter').textContent = 'Chapter 1 · Siren Night';
      el('routeKm').textContent = pickCamp ? `${routeKm(pickCamp)} km` : '72 hours';
      el('routeNextName').textContent = pickCamp ? `${CAMPS[pickCamp].name}, ${CAMPS[pickCamp].near}` : 'Pick a camp on the map';
      el('routeNextGoal').textContent = pickCamp ? CAMPS[pickCamp].traits : 'Each camp is a different road out of Mumbai.';
      go.textContent = pickCamp ? 'Head there' : 'Choose a camp';
      go.disabled = !pickCamp;
      return;
    }
    camps.hidden = true;
    next.classList.remove('is-pick');
    go.disabled = false;
    el('routeTitle').textContent = c ? CAMPS[c].name : 'Get out of Mumbai';
    const from = g.lastRouteNode >= 0 && g.lastRouteNode < save.campaign.node ? g.lastRouteNode : undefined;
    el('routeMap').innerHTML = routeMapSvg(c, save.campaign.node, null, from);
    g.lastRouteNode = save.campaign.node;
    const [num, title] = chapterAt(c, save.campaign.node);
    el('routeChapter').textContent = `Chapter ${num} · ${title}`;
    const toGo = (km: number, h: number): string => (km > 0 ? `${km} km to go · ${h} h left` : `At the camp · ${h} h left`);
    el('routeKm').textContent = c ? toGo(kmLeft(), hoursLeft()) : '72 hours';
    if (c && from !== undefined) {
      // Map interlude: while the SUV slides along the road, the clock and the distance count down.
      const h0 = hoursLeftAt(from);
      const h1 = hoursLeft();
      const k0 = routeKm(c) - kmDone(c, from);
      const k1 = kmLeft();
      const t0 = performance.now();
      const kmEl = el('routeKm');
      kmEl.classList.add('is-ticking');
      const tick = (): void => {
        const q = Math.min(1, (performance.now() - t0) / 1800);
        const e = q * q * (3 - 2 * q);
        kmEl.textContent = toGo(Math.round(k0 + (k1 - k0) * e), Math.round(h0 + (h1 - h0) * e));
        if (q < 1) requestAnimationFrame(tick);
        else kmEl.classList.remove('is-ticking');
      };
      requestAnimationFrame(tick);
    }
    if (!n) return;
    el('routeNextName').textContent = n.place;
    if (n.kind === 'drive') {
      const tod = { night: 'Night', dawn: 'Dawn', day: 'Day', dusk: 'Dusk' }[n.time];
      const terr = { city: 'City streets', highway: 'Highway', ghat: 'Ghat road, fog', coast: 'Coast road' }[n.theme];
      const cp = save.campaign;
      const broke = cp.parts.length ? ` · Broken: ${cp.parts.map((p: Part) => PART_NAMES[p]).join(', ')}` : '';
      el('routeNextGoal').textContent = `${n.km} km · ${terr} · ${tod} · Tank ${Math.round(Math.max(cp.fuel, 0.6) * 100)}% · Family: ${moraleWord(cp.morale)}${broke}`;
      go.textContent = 'Drive';
    } else if (n.kind === 'foot' || n.kind === 'place') {
      el('routeNextGoal').textContent = n.goal;
      go.textContent = 'Go in';
    } else if (n.kind === 'garage') {
      el('routeNextGoal').textContent = 'Spend scrap and points on the SUV before the next road.';
      go.textContent = 'Open the workshop';
    } else {
      el('routeNextGoal').textContent = '';
      go.textContent = 'Continue';
    }
  };
  const openRoute = (): void => {
    g.state = 'menu';
    renderRoute();
    show(el('route'));
    if (camp()) tip('route');
  };
  el('btnRouteGo').addEventListener('click', () => {
    sfx.unlock();
    const n = node();
    if (n?.kind === 'choose') {
      if (!pickCamp) return;
      save.campaign.camp = pickCamp;
      sfx.ding(3);
      if (n.cine) g.playCine(n.cine, g.advance);
      else g.advance();
      return;
    }
    if (!n) return;
    if (n.kind === 'drive') g.startDrive(n);
    else if (n.kind === 'foot') g.startFoot(n);
    else if (n.kind === 'place') {
      g.runSpot(n.play, n.goal, n.label);
    }
    else if (n.kind === 'garage') {
      if (save.campaign.parts.length) flash('Tanvi patches everything that broke on the road', 2400);
      save.campaign.parts = [];
      g.shopReturn = 'advance';
      g.openWorkshop();
    } else g.runNode();
  });
  el('btnRouteShop').addEventListener('click', () => {
    g.shopReturn = 'route';
    g.openWorkshop();
  });
  el('btnRouteBack').addEventListener('click', () => g.toMenu());
  return {
    openRoute,
    get pickCamp() { return pickCamp; },
    set pickCamp(v) { pickCamp = v; },
  };
}
