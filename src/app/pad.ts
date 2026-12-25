import { Action, Input } from '../core/input';
import { GLYPHS, Gamepad, lookCurve, padThrottle, type PadButton, type PadFamily } from '../core/gamepad';
import { MouseLook } from '../core/mouseLook';
import { FootWorld } from '../systems/foot';
import { FootControls } from '../core/footControls';
import { Foot3D } from '../render3d/foot3d';
import { Renderer3D } from '../render3d/renderer3d';
import { type PlacePlay } from '../ui/placePlay';
import { el, save, ui, type State } from './core';
import { Haptics } from '../core/haptics';
import { questBook } from './questBook';
import { dogHelp } from './dogHelp';

/** What this part needs of the game that is running. */
export interface Host {
  readonly cycleView: () => void;
  readonly drawFootGuide: () => void;
  readonly flash: (text: string, ms?: number) => void;
  readonly foot: FootWorld;
  readonly foot3d: Foot3D;
  readonly footIn: FootControls;
  readonly haptics: Haptics;
  readonly input: Input;
  readonly mode: 'free' | 'story' | 'foot';
  readonly mouse: MouseLook;
  readonly navGo: (dx: number, dy: number) => boolean;
  readonly navMove: (dir: number) => void;
  readonly navRoot: () => HTMLElement | null;
  readonly pad: Gamepad;
  padFam: PadFamily;
  padLook: number;
  padOn: boolean;
  padRepeat: number;
  padSide: number;
  padStick: number;
  padTilt: number;
  padUsed: boolean;
  readonly pause: () => void;
  readonly renderSettings: () => void;
  readonly renderer: Renderer3D;
  readonly showTut: () => void;
  readonly spot: PlacePlay | null;
  readonly state: State;
  readonly toggleBook: ReturnType<typeof questBook>['toggleBook'];
  readonly tut: { step: number; t: number };
  readonly wolfHow: ReturnType<typeof dogHelp>['wolfHow'];
}

/** The controller: its buttons and sticks in play and in the menus, and which prompts are on screen. */
export function padInput(g: Host) {
  const { cycleView, drawFootGuide, flash, foot, foot3d, footIn, haptics, input, mouse, navGo, navMove, navRoot, pad, pause, renderSettings, showTut, toggleBook, tut, wolfHow } = g;
  /** The prompt family on screen: the Settings choice, or the controller's own. */
  const glyphFamily = (): PadFamily => (save.settings.padGlyphs === 'auto' ? g.padFam : save.settings.padGlyphs);
  const applyGlyphs = (): void => {
    const fam = glyphFamily();
    const names = GLYPHS[fam];
    document.body.classList.toggle('pad-ps', fam === 'playstation');
    for (const n of Array.from(document.querySelectorAll<HTMLElement>('[data-pad]'))) n.textContent = names[n.dataset.pad as PadButton] ?? n.textContent;
    el('btnAbility').querySelector('.ab-key')!.textContent = g.padUsed ? names.x : 'Space';
    el('padStatus').textContent = g.padOn
      ? `${fam === 'playstation' ? 'PlayStation' : 'Xbox-style'} controller connected.`
      : 'No controller connected. Plug one in or pair it, then press any button.';
  };
  /** Scrolls the open screen, or the part of it that scrolls. */
  const scrollScreen = (by: number): void => {
    const root = navRoot() ?? (el('credits').hidden ? null : el('credits'));
    if (!root) return;
    for (const n of [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))]) {
      if (n.scrollHeight <= n.clientHeight + 4 || !/auto|scroll/.test(getComputedStyle(n).overflowY)) continue;
      n.scrollTop += by;
      return;
    }
  };
  /** Left and right on a focused slider move it a step, as the arrow keys do. */
  const nudgeSlider = (dir: number): boolean => {
    const a = document.activeElement as HTMLInputElement | null;
    if (!a || a.tagName !== 'INPUT' || a.type !== 'range') return false;
    if (dir > 0) a.stepUp();
    else a.stepDown();
    a.dispatchEvent(new Event('input', { bubbles: true }));
    a.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  };
  /** Whether the prompts on screen are the controller's: it was the last thing touched. */
  const usePad = (on: boolean): void => {
    if (g.padUsed === on) return;
    g.padUsed = on;
    document.body.classList.toggle('pad', on);
    applyGlyphs();
    if (on) mouse.give();
    if (!el('footGuide').hidden) drawFootGuide();
    wolfHow();
    if (tut.step > 0) showTut();
  };
  // The screen, the mouse or a key takes over from the controller, and any button gives it back.
  window.addEventListener('pointerdown', (e) => {
    if (e.isTrusted) usePad(false);
  }, true);
  window.addEventListener('keydown', (e) => {
    if (e.isTrusted) usePad(false);
  }, true);
  const readPad = (): void => {
    const p = pad.poll();
    if (p.connected !== g.padOn || (p.connected && p.family !== g.padFam)) {
      const was = g.padOn;
      g.padOn = p.connected;
      g.padFam = p.family;
      usePad(g.padOn);
      applyGlyphs();
      renderSettings();
      if (g.padOn && !was) {
        flash(`${g.padFam === 'playstation' ? 'PlayStation' : 'Xbox'} controller connected`, 1600);
        haptics.play('go');
      } else if (!g.padOn && was && (g.state === 'play' || g.state === 'countdown')) {
        // Never leave the player driving blind: a lost controller pauses the game.
        pause();
        flash('Controller disconnected', 2000);
      }
    }
    if (!g.padOn) {
      input.padThrottle = 0;
      g.padLook = g.padTilt = 0;
      return;
    }
    if (p.pressed.size || pad.flick || Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.rx), Math.abs(p.ry), p.lt, p.rt) > 0.3) usePad(true);
    const has = (b: PadButton): boolean => p.pressed.has(b);
    if (has('start')) input.feed(Action.Pause);
    if (has('select') && (g.state === 'play' || g.state === 'countdown')) cycleView();
    const walking = g.mode === 'foot' && g.state === 'play';
    if (has(walking ? 'down' : 'ls')) toggleBook();
    g.padLook = walking ? lookCurve(p.rx) : 0;
    g.padTilt = walking ? lookCurve(p.ry) : 0;
    const drive = g.state === 'play' && !walking;
    g.renderer.lookX = drive ? p.rx : 0;
    g.renderer.lookY = drive ? p.ry : 0;
    if (walking) {
      if (has('rs') && !p.held.has('ls')) foot3d.centreCamera();
      footIn.padStep(p, foot.hasPistol && !g.spot);
      return;
    }
    footIn.padRest();
    if (g.state === 'play') {
      if (pad.flick < 0 || has('left')) input.feed(Action.Left);
      if (pad.flick > 0 || has('right')) input.feed(Action.Right);
      if (has('x') || has('y') || has('rb')) input.feed(Action.Ability);
      input.padThrottle = padThrottle(p);
    } else {
      input.padThrottle = 0;
      if (has('a')) input.feed(Action.Confirm);
      if (has('b')) input.feed(Action.Pause);
      // Y skips a story scene or a cinematic.
      if (has('y')) {
        if (!el('scene').hidden) el('btnSceneSkip').click();
        else if (!el('cine').hidden) input.feed(Action.Confirm);
      }
      // Menus: d-pad or stick up and down move the focus, repeating while held.
      const dir = has('up') ? -1 : has('down') ? 1 : 0;
      const stick = p.y > 0.6 ? -1 : p.y < -0.6 ? 1 : 0;
      const now = performance.now();
      if (dir) navMove(dir);
      else if (stick && (stick !== g.padStick || now > g.padRepeat)) {
        navMove(stick);
        g.padRepeat = now + (stick !== g.padStick ? 380 : 160);
      }
      g.padStick = stick;
      // Left and right: sliders step, and screens that page sideways (garage, guide) turn.
      const side = has('left') ? -1 : has('right') ? 1 : 0;
      const sideStick = p.x < -0.6 ? -1 : p.x > 0.6 ? 1 : 0;
      const sd = side || (sideStick !== g.padSide ? sideStick : 0);
      g.padSide = sideStick;
      if (sd && !nudgeSlider(sd)) {
        // Screens that turn sideways (garage, guide, a story scene) take it; on the rest it moves the focus.
        const root = navRoot();
        if (root && root !== ui.garage && root !== el('guide')) navGo(sd, 0);
        else input.feed(sd < 0 ? Action.Left : Action.Right);
      }
      // The right stick scrolls whatever is longer than the screen.
      if (Math.abs(p.ry) > 0.2) scrollScreen(-p.ry * 14);
      // Bumpers switch the Settings tabs.
      if ((!ui.settings.hidden || !el('controls').hidden) && (has('lb') || has('rb'))) {
        const tabs = Array.from(el(ui.settings.hidden ? 'ctlTabs' : 'setTabs').querySelectorAll<HTMLButtonElement>('[role="tab"]'));
        const cur = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
        const next = tabs[(cur + (has('rb') ? 1 : -1) + tabs.length) % tabs.length];
        next?.click();
        next?.focus();
      }
    }
  };
  let dashIn = 0;
  return {
    applyGlyphs,
    get dashIn() { return dashIn; },
    set dashIn(v) { dashIn = v; },
    glyphFamily,
    readPad,
  };
}
