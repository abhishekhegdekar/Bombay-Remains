import { CAMPS, type CampId, type Line } from '../data/campaign';
import { paintColour } from '../data/upgrades';
import { FootWorld } from '../systems/foot';
import { Foot3D } from '../render3d/foot3d';
import { Renderer3D } from '../render3d/renderer3d';
import { Cinematic, type CineKind } from '../render3d/cinematic';
import { DamFilm } from '../render3d/damFilm';
import { WolfFilm, wolfRoom, wolfSpot } from '../render3d/wolfFilm';
import { type Film } from '../render3d/wideScene';
import { el, save, sfx, ui, type State } from './core';
import { Veil } from '../ui/veil';
import { Haptics } from '../core/haptics';

/** What this part needs of the game that is running. */
export interface Host {
  readonly app: HTMLElement;
  readonly bannerTimer: number;
  readonly camp: () => CampId | null;
  readonly cine: Cinematic;
  readonly dip: () => void;
  film: Film | null;
  readonly foot: FootWorld;
  readonly foot3d: Foot3D;
  readonly haptics: Haptics;
  readonly hideTip: () => void;
  readonly renderer: Renderer3D;
  readonly show: (which: HTMLElement | null) => void;
  state: State;
  readonly veil: Veil;
  readonly wearNow: () => number;
}

/** The 3D cut scenes: their captions, their sounds, the phones in them, and Skip. */
export function cinePlayer(g: Host) {
  const { app, camp, cine, dip, foot, foot3d, haptics, hideTip, show, veil, wearNow } = g;
  // 3D cut scenes.
  let cineDone: (() => void) | null = null;
  let cineCap = -1;
  /** The scene time up to which cut-scene effects have been played. */
  let cineHeard = -1;
  /** Lines of the script the last cut scene has spoken to the end: the scene after it goes on from there. */
  let cineSaid: Line[] = [];
  const cineCaption = el('cineCaption');
  const playCine = (kind: CineKind | 'dam' | 'wolf', done: () => void): void => {
    cineSaid = [];
    veil.cover('', () => setCine(kind, done));
  };
  const setCine = (kind: CineKind | 'dam' | 'wolf', done: () => void): void => {
    if (kind === 'wolf') {
      const way = wolfRoom(foot, (x, y) => foot3d.camFree(x, y));
      if (way === null) {
        done();
        return;
      }
      dip();
      rollFilm(new WolfFilm(foot3d, foot, wolfSpot(foot, foot3d, way)), done);
      return;
    }
    if (kind === 'dam') {
      const dam = new DamFilm(g.renderer.webgl, { low: save.settings.graphics === 'low', wear: wearNow() });
      dam.resize(app.clientWidth, app.clientHeight);
      dip();
      rollFilm(dam, done);
      return;
    }
    const c = camp();
    cine.resize(app.clientWidth, app.clientHeight);
    dip();
    cine.start(kind, {
      paint: paintColour(save.paint),
      crew: save.campaign.helpers,
      campName: c ? CAMPS[c].name : '',
      everyone: save.campaign.helpers >= 2,
    });
    rollFilm(cine, done);
  };
  /** Plays a scene that has been set up: its captions, its sounds, and Skip. */
  const rollFilm = (f: Film, done: () => void): void => {
    // Nothing of the play is left over the film.
    window.clearTimeout(g.bannerTimer);
    ui.banner.hidden = true;
    hideTip();
    g.film = f;
    cineDone = done;
    cineCap = -1;
    cineCaption.textContent = '';
    cineCaption.classList.remove('is-on');
    g.state = 'menu';
    sfx.setEngine(false, 0);
    // Effects play on the scene's own clock (see cineScore.ts), from just before its start.
    cineHeard = -1;
    for (const c of f.captions) sfx.prepare(c.say);
    show(el('cine'));
  };
  /**
   * The order to leave the city, as Raj reads it on his phone in the courtyard scene. Written for this
   * story; the sender is a made-up state alert system, with no real emblem or agency name.
   */
  let phoneShown = 0;
  const phoneEl = el('cinePhone');
  const cinePhone = (n: number): void => {
    if (n === phoneShown) return;
    phoneShown = n;
    phoneEl.hidden = n === 0;
    el('cine').classList.toggle('has-phone', n > 0);
    if (!n) return;
    phoneEl.classList.remove('is-buzz');
    void phoneEl.offsetWidth;
    phoneEl.classList.add('is-buzz');
    sfx.alarm();
    haptics.play('phone');
  };
  const endCine = (): void => {
    cinePhone(0);
    if (!cineDone) return;
    sfx.hush();
    const done = cineDone;
    cineDone = null;
    sfx.setEngine(false, 0);
    // The credits and the last screen are read over the mountains the story ends on.
    if (g.film?.current === 'epilogue') {
      g.film.draw(0);
      document.documentElement.style.setProperty('--last-view', `url(${g.renderer.webgl.domElement.toDataURL('image/jpeg', 0.82)})`);
    }
    g.film?.dispose();
    g.film = null;
    sfx.setScore(1);
    el('cine').hidden = true;
    done();
  };
  el('btnCineSkip').addEventListener('click', (e) => {
    e.stopPropagation();
    sfx.swish();
    endCine();
  });
  /** Shows the caption for this moment of the cut scene, fading between them. */
  const cineCaptions = (): void => {
    if (!g.film) return;
    const t = g.film.time;
    const i = g.film.captions.findIndex((cp) => t >= cp.from && t < cp.to);
    if (i === cineCap) return;
    const told = g.film.captions[cineCap]?.say;
    if (told) cineSaid.push(told);
    cineCap = i;
    cineCaption.classList.remove('is-on');
    if (i >= 0) {
      const { text, say } = g.film.captions[i]!;
      if (say) sfx.say(say);
      // A caption starting with # is a title card: bigger, centred on the screen.
      cineCaption.classList.toggle('is-title', text.startsWith('#'));
      cineCaption.textContent = text.replace(/^#/, '');
      void cineCaption.offsetWidth;
      cineCaption.classList.add('is-on');
    }
  };
  return {
    cineCaptions,
    get cineDone() { return cineDone; },
    set cineDone(v) { cineDone = v; },
    get cineHeard() { return cineHeard; },
    set cineHeard(v) { cineHeard = v; },
    cinePhone,
    get cineSaid() { return cineSaid; },
    set cineSaid(v) { cineSaid = v; },
    endCine,
    playCine,
    rollFilm,
  };
}
