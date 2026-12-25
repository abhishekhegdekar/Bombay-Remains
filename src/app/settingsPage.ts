import { inApp, native } from '../platform/nativeApp';
import { Input } from '../core/input';
import { Gamepad } from '../core/gamepad';
import { type ButtonSize, type GraphicsQuality, type ResSetting } from '../storage/save';
import { FootControls } from '../core/footControls';
import { Foot3D } from '../render3d/foot3d';
import { Renderer3D } from '../render3d/renderer3d';
import { el, save, sfx, store, ui } from './core';
import { Haptics, type Strength } from '../core/haptics';
import { DynamicResolution } from '../systems/frameRate';

/** What this part needs of the game that is running. */
export interface Host {
  readonly applyGlyphs: () => void;
  readonly applyHaptics: () => void;
  readonly applyUltra: () => void;
  readonly dynRes: DynamicResolution;
  readonly foot3d: Foot3D;
  readonly footIn: FootControls;
  readonly fpsEl: HTMLElement;
  readonly haptics: Haptics;
  readonly input: Input;
  readonly pad: Gamepad;
  readonly pickLevel: () => void;
  readonly renderSettings: () => void;
  readonly renderer: Renderer3D;
  readonly resize: () => void;
}

/** The settings that touch the picture, the sound, the screen buttons and the controller. */
export function settingsPage(g: Host) {
  const { applyHaptics, applyUltra, dynRes, foot3d, footIn, fpsEl, haptics, input, pad, pickLevel, renderSettings, resize } = g;
  // How strongly the phone buzzes and the controller rumbles; picking one gives a taste of it.
  const strengthRow = (id: string, set: (v: Strength) => void): void => {
    el(id).addEventListener('click', (e) => {
      const v = (e.target as HTMLElement).closest('button')?.dataset.v as Strength | undefined;
      if (!v) return;
      set(v);
      store.save(save);
      applyHaptics();
      renderSettings();
      haptics.play('hit');
    });
  };
  // The buttons on the screen: which way to steer, how big, and on which side.
  const applyTouch = (): void => {
    const st = save.settings;
    document.body.dataset.steer = st.steerWith;
    document.body.dataset.buttons = st.buttons;
    document.body.classList.toggle('lefty', st.lefty);
    footIn.lefty = st.lefty;
  };
  applyTouch();
  const touchRow = (id: string, set: (v: string) => void): void => {
    el(id).addEventListener('click', (e) => {
      const v = (e.target as HTMLElement).closest('button')?.dataset.v;
      if (!v) return;
      set(v);
      store.save(save);
      applyTouch();
      renderSettings();
    });
  };
  touchRow('segSteer', (v) => (save.settings.steerWith = v as 'swipe'));
  touchRow('segButtons', (v) => (save.settings.buttons = v as ButtonSize));
  el('btnLefty').addEventListener('click', () => {
    save.settings.lefty = !save.settings.lefty;
    store.save(save);
    applyTouch();
    renderSettings();
  });
  strengthRow('segVibe', (v) => (save.settings.vibration = v));
  strengthRow('segRumble', (v) => (save.settings.padRumble = v));
  const setGfx = (q: GraphicsQuality, ultra = false): void => {
    save.settings.graphics = q;
    save.settings.ultra = ultra && q === 'high';
    store.save(save);
    dynRes.reset();
    g.renderer.setRenderScale(1);
    // Before setQuality, which sizes the shadow map for Ultra or not.
    applyUltra();
    g.renderer.setQuality(q);
    foot3d.shaftsOn = q !== 'low';
    resize();
    renderSettings();
  };
  const onVol = (): void => {
    save.settings.musicVol = Number(ui.volMusic.value) / 100;
    save.settings.sfxVol = Number(ui.volSfx.value) / 100;
    save.settings.voiceVol = Number(ui.volVoice.value) / 100;
    save.settings.ambVol = Number(ui.volAmb.value) / 100;
    sfx.setVolumes(save.settings.musicVol, save.settings.sfxVol, save.settings.voiceVol, save.settings.ambVol);
    sfx.unlock();
    renderSettings();
  };
  for (const input of [ui.volMusic, ui.volSfx, ui.volVoice, ui.volAmb]) {
    input.addEventListener('input', onVol);
    input.addEventListener('change', () => store.save(save));
  }
  /** A level the player picks stays put; Auto measures the device again. */
  const chooseGfx = (q: GraphicsQuality, ultra = false): void => {
    save.settings.gfxAuto = false;
    setGfx(q, ultra);
  };
  el('btnGfxAuto').addEventListener('click', () => {
    save.settings.gfxAuto = true;
    pickLevel();
    setGfx(save.settings.graphics, save.settings.ultra);
  });
  ui.btnGfxUltra.addEventListener('click', () => chooseGfx('high', true));
  ui.btnGfxHigh.addEventListener('click', () => chooseGfx('high'));
  const setFps = (cap: 60 | 30): void => {
    save.settings.fps = cap;
    store.save(save);
    dynRes.reset();
    g.renderer.setRenderScale(1);
    renderSettings();
  };
  el('btnFps60').addEventListener('click', () => setFps(60));
  el('btnFps30').addEventListener('click', () => setFps(30));
  el('btnShowFps').addEventListener('click', () => {
    save.settings.showFps = !save.settings.showFps;
    store.save(save);
    fpsEl.hidden = !save.settings.showFps;
    renderSettings();
  });
  // Resolution: Auto lets the adaptive scaler work; a fixed value holds it there.
  const setRes = (r: ResSetting): void => {
    save.settings.res = r;
    store.save(save);
    dynRes.reset();
    g.renderer.setRenderScale(r === 'auto' ? 1 : r / 100);
    renderSettings();
  };
  for (const [id, v] of [['btnResAuto', 'auto'], ['btnRes100', 100], ['btnRes75', 75], ['btnRes50', 50]] as const) el(id).addEventListener('click', () => setRes(v));
  // Full screen, where the browser allows it (not on iPhone, where only installed apps fill the screen, nor in the apps for phones and tablets, which always do).
  const canFull = native?.full ? true : !inApp && !!document.documentElement.requestFullscreen && document.fullscreenEnabled !== false;
  el('rowFullscreen').hidden = !canFull;
  el('btnFullscreen').addEventListener('click', () => {
    if (native?.full) {
      native.full.set(!native.full.on());
      return;
    }
    const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    void p?.catch(() => undefined).finally(() => renderSettings());
  });
  document.addEventListener('fullscreenchange', () => {
    renderSettings();
    window.setTimeout(resize, 60);
  });
  const sensInput = el<HTMLInputElement>('volSens');
  sensInput.addEventListener('input', () => {
    save.settings.sens = Math.max(0.5, Math.min(1.5, Number(sensInput.value) / 100));
    input.sensitivity = footIn.sensitivity = save.settings.sens;
    sensInput.style.setProperty('--fill', `${Math.round((save.settings.sens - 0.5) * 100)}%`);
  });
  sensInput.addEventListener('change', () => store.save(save));
  // Controller settings.
  el('btnPadGlyphs').addEventListener('click', () => {
    const order = ['auto', 'xbox', 'playstation'] as const;
    save.settings.padGlyphs = order[(order.indexOf(save.settings.padGlyphs) + 1) % order.length]!;
    store.save(save);
    renderSettings();
    g.applyGlyphs();
  });
  const deadInput = el<HTMLInputElement>('volPadDead');
  deadInput.addEventListener('input', () => {
    save.settings.padDead = Math.max(0.1, Math.min(0.45, Number(deadInput.value) / 100));
    pad.dead = save.settings.padDead;
    deadInput.style.setProperty('--fill', `${Math.round(((save.settings.padDead - 0.1) / 0.35) * 100)}%`);
  });
  deadInput.addEventListener('change', () => store.save(save));
  // Settings tabs.
  const setTabs = Array.from(el('setTabs').querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const openTab = (name: string): void => {
    for (const b of setTabs) b.setAttribute('aria-selected', String(b.dataset.tab === name));
    for (const g of Array.from(ui.settings.querySelectorAll<HTMLElement>('.set-group'))) g.hidden = g.dataset.tab !== name;
  };
  for (const b of setTabs) b.addEventListener('click', () => openTab(b.dataset.tab!));
  return { chooseGfx, setGfx };
}
