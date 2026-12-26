/**
 * The apps' side of the game. In the Android app (android/ in the repository) and the one for Mac, iPhone and
 * iPad (apple/) the page finds an object called BombayApp, made in GameBridge.java and bridge.js; in a browser
 * there is none and `native` is null. The app calls back through window.bombayApp (see `listen`).
 */
import type { StorageLike } from '../storage/save';

interface Bridge {
  facts(): string;
  getSave(key: string): string | null;
  putSave(key: string, value: string): void;
  removeSave(key: string): void;
  keepScreenOn(on: boolean): void;
  open(url: string): boolean;
  saveFile(name: string, type: string, base64: string): void;
  rumble(ms: number, strong: number, weak: number): boolean;
  canRumble(): boolean;
  exit(): void;
  /** Holds the screen on its side, or lets it go. False when the app has no say over it (split screen, a Mac). */
  turn?(sideways: boolean): boolean;
  /** Mac only. */
  isFullScreen?(): boolean;
  fullScreen?(on: boolean): void;
}

export type AppOS = 'android' | 'ios' | 'mac';

/** What changes on the phone while the game is open. */
export interface PhoneState {
  /** Battery Saver is on. */
  saver: boolean;
  /** Android's thermal status: 0 cool, 1 light, 2 moderate, 3 severe, 4 critical and up. (Apple's four levels are 0, 1, 3 and 4.) */
  heat: number;
  /** The game mode picked in the phone's own game settings. */
  mode: 'standard' | 'battery' | 'performance';
}

export interface PhoneFacts extends PhoneState {
  os: AppOS;
  version: string;
  api: number;
  ramMb: number;
  /** One of the small phones Android itself treats with care. */
  lowRam: boolean;
  /** Google's class for the device (31 and up are the better ones), or 0 where the maker gives none. */
  mediaClass: number;
  /** Apple only: the graphics chip as Metal calls it ("Apple M3"), its number of cores (0 when the system keeps it to itself) and Apple's number for its generation (7 is the M1's, 8 the M2's, 9 the M3's). */
  chip: string;
  gpuCores: number;
  gpuFamily: number;
  /** The system closed the page a moment ago, for want of memory or after a crash, and this is a new start. */
  crashed: boolean;
}

export interface SafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const bridge: Bridge | null = (globalThis as { BombayApp?: Bridge }).BombayApp ?? null;

/** True in an app of ours, on any system. */
export const inApp = bridge !== null;

const COOL: PhoneState = { saver: false, heat: 0, mode: 'standard' };

export function phoneFacts(): PhoneFacts | null {
  if (!bridge) return null;
  try {
    const f = JSON.parse(bridge.facts()) as Partial<PhoneFacts>;
    return { ...COOL, os: 'android', chip: '', gpuCores: 0, gpuFamily: 0, version: '', api: 0, ramMb: 0, lowRam: false, mediaClass: 0, crashed: false, ...f };
  } catch {
    return null;
  }
}

/** Which system the app runs on; null in a browser. */
export const appOS: AppOS | null = phoneFacts()?.os ?? null;

/** The app keeps the saves itself; undefined in a browser, which leaves the choice to SaveStore. */
export const appStorage: StorageLike | undefined = bridge
  ? {
      getItem: (key) => bridge.getSave(key),
      setItem: (key, value) => bridge.putSave(key, value),
      removeItem: (key) => bridge.removeSave(key),
    }
  : undefined;

export interface Limits {
  /** The most pictures a second worth drawing now. */
  fps: 60 | 30;
  /** The sharpest the picture may be, as a part of full. */
  scale: number;
  /** Why, in words for the player; empty when nothing is held back. */
  why: string;
}

/**
 * How far to hold back for the phone's sake. A warm phone first draws a little less sharply, which nobody
 * sees and which saves the most; only when Android calls the heat severe, or the player asked the phone
 * to spare its battery, does the game go to 30 pictures a second. Waiting for Android to slow the chip
 * down by itself would mean stutter instead.
 */
export function limitsFor(s: PhoneState, os: AppOS | null = appOS): Limits {
  if (os === 'mac' || os === 'ios') return appleLimits(s, os);
  if (s.heat >= 4) return { fps: 30, scale: 0.6, why: 'Your phone is hot: 30 fps until it cools down' };
  if (s.heat === 3) return { fps: 30, scale: 0.75, why: 'Your phone is hot: 30 fps until it cools down' };
  const scale = s.heat === 2 ? 0.8 : 1;
  if (s.mode === 'performance') return { fps: 60, scale, why: '' };
  if (s.mode === 'battery') return { fps: 30, scale, why: 'Your phone’s battery game mode is on: 30 fps' };
  if (s.saver) return { fps: 30, scale, why: 'Battery Saver is on: 30 fps' };
  return { fps: 60, scale, why: '' };
}

/**
 * The same for Apple's devices. A Mac without a fan gets warm in any long game, and drawing fewer dots keeps
 * it at 60 where fewer pictures would be seen at once. In Low Power Mode the system itself gives a page 30.
 */
function appleLimits(s: PhoneState, os: 'ios' | 'mac'): Limits {
  const thing = os === 'mac' ? 'Mac' : 'device';
  if (s.heat >= 4) return { fps: 30, scale: 0.6, why: `Your ${thing} is hot: 30 fps until it cools down` };
  if (s.saver) return { fps: 30, scale: s.heat === 3 ? 0.75 : 1, why: 'Low Power Mode is on: 30 fps' };
  if (s.heat === 3) return { fps: 60, scale: 0.7, why: '' };
  return { fps: 60, scale: 1, why: '' };
}

/** What the game does when the system says something. */
export interface Ears {
  /** Back was pressed. True when the game did something with it; false closes the app. */
  back(): boolean;
  /** The app went to the background, or came back. */
  asleep(): void;
  awake(): void;
  state(s: PhoneState): void;
  shortOfMemory(): void;
}

/** Room to leave at the edges, for the camera hole and the notch: the styles read it (vite.config.ts puts it in). */
function safeArea(a: SafeArea): void {
  const at = document.documentElement.style;
  for (const side of ['top', 'right', 'bottom', 'left'] as const) at.setProperty(`--safe-${side}`, `${a[side]}px`);
  window.dispatchEvent(new Event('resize'));
}

export function listen(ears: Ears): void {
  if (bridge) (window as unknown as { bombayApp: Ears & { safeArea(a: SafeArea): void } }).bombayApp = { ...ears, safeArea };
}

/** What the app can do for the game, or null in a browser. */
export const native = bridge && {
  exit: (): void => bridge.exit(),
  open: (url: string): boolean => bridge.open(url),
  /** A Mac's own full screen; null where the app always fills the screen. */
  full: bridge.fullScreen ? { on: (): boolean => bridge.isFullScreen?.() ?? false, set: (on: boolean): void => bridge.fullScreen?.(on) } : null,
  turn: (sideways: boolean): boolean => bridge.turn?.(sideways) ?? false,
  canRumble: (): boolean => bridge.canRumble(),
  rumble: (ms: number, strong: number, weak: number): boolean => bridge.rumble(Math.round(ms), strong, weak),
  /** Shaped like the browser's Screen Wake Lock, which web views lack. */
  wakeLock: {
    async request(): Promise<{ released: boolean; release(): Promise<void> }> {
      bridge.keepScreenOn(true);
      const hold = {
        released: false,
        release: async (): Promise<void> => {
          hold.released = true;
          bridge.keepScreenOn(false);
        },
      };
      return hold;
    },
  },
};

/** Gives the player a file: a download in a browser, the system's own "save as" in an app. */
export async function giveFile(name: string, blob: Blob): Promise<void> {
  if (bridge) {
    const url = await new Promise<string>((done, fail) => {
      const r = new FileReader();
      r.onload = () => done(String(r.result));
      r.onerror = () => fail(r.error ?? new Error('unreadable'));
      r.readAsDataURL(blob);
    });
    bridge.saveFile(name, blob.type || 'application/octet-stream', url.slice(url.indexOf(',') + 1));
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
