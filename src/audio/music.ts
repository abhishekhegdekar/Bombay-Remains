/**
 * The music: recorded pieces, streamed, each melting into the next. The game says what is going on
 * (setMood, every frame) and tracks.ts says what suits it. A piece that was interrupted, by a fight or
 * a scene, carries on later from where it was. Audio errors never break the game.
 */
import { clipSource } from './clips';
import type { Sfx } from './sfx';
import { PLAYLISTS, PLAYLIST_LEVEL, fadeFor, inDanger, playlistFor, type Mood, type Playlist, type RunTheme } from './tracks';

export type { Mood, RunTheme } from './tracks';

interface Deck {
  el: HTMLAudioElement;
  gain: GainNode;
  track: string;
  /** When its fade out is over and it can stop (context seconds), or 0 while it plays. */
  stopAt: number;
  /** Started, and not refused by the browser. */
  going: boolean;
}

export class Music {
  private ctx: AudioContext | null = null;
  private muffle: BiquadFilterNode | null = null;
  /** Three, so a quick change of mind (calm, danger, calm) never cuts off a fade. */
  private decks: Deck[] = [];
  private now: Deck | null = null;
  private list: Playlist | null = null;
  private mood: Mood = 'off';
  private theme: RunTheme = 'mumbai';
  private danger = 0;
  private alarmed = false;
  private alarmedAt = 0;
  private muffled = false;
  private asleep = false;
  private retryAt = 0;
  /** Where each piece got to, and how far each list has played. */
  private readonly places = new Map<string, number>();
  private readonly turns = new Map<Playlist, number>();

  constructor(private readonly sfx: Sfx) {
    sfx.onReady(() => this.init());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.sleep();
    });
  }

  /** The piece playing now, for tests. */
  get playing(): string {
    return this.now?.track ?? '';
  }

  private init(): void {
    const c = this.sfx.context;
    const dest = this.sfx.musicOut;
    if (!c || !dest) return;
    try {
      this.muffle = c.createBiquadFilter();
      this.muffle.type = 'lowpass';
      this.muffle.frequency.value = 18000;
      this.muffle.connect(dest);
      for (let i = 0; i < 3; i++) {
        const el = new Audio();
        el.preload = 'auto';
        const gain = c.createGain();
        gain.gain.value = 0;
        c.createMediaElementSource(el).connect(gain).connect(this.muffle);
        const deck: Deck = { el, gain, track: '', stopAt: 0, going: false };
        // Phones only let an element play later on its own if a tap has started it once: this is the tap.
        el.src = silence();
        void el.play().catch(() => undefined);
        this.decks.push(deck);
      }
      this.ctx = c;
    } catch {
      this.ctx = null;
    }
  }

  /** Changes the music to fit the game: `danger` 0..1. Safe to call every frame. */
  setMood(mood: Mood, danger = 0, theme: RunTheme = this.theme): void {
    this.mood = mood;
    this.danger = Math.min(1, Math.max(0, danger));
    this.theme = theme;
  }

  /** Muffles and lowers the music, for pause screens. */
  setMuffled(on: boolean): void {
    if (on === this.muffled || !this.ctx || !this.muffle) return;
    this.muffled = on;
    this.muffle.frequency.setTargetAtTime(on ? 600 : 18000, this.ctx.currentTime, 0.25);
  }

  /** Call every frame. */
  update(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    const alarmed = this.mood === 'run' && inDanger(this.alarmed, this.danger, t - this.alarmedAt);
    if (alarmed !== this.alarmed) {
      this.alarmed = alarmed;
      this.alarmedAt = t;
    }
    if (this.asleep) {
      this.asleep = false;
      if (this.now) this.start(this.now);
    }
    for (const d of this.decks) if (d.stopAt && t >= d.stopAt) this.stop(d);

    const list = playlistFor(this.mood, this.theme, alarmed);
    if (list !== this.list) {
      const from = this.list;
      this.list = list;
      if (list) this.cue(list, fadeFor(from, list));
      else if (this.now) this.fadeOut(this.now, 1);
      return;
    }
    const d = this.now;
    if (!list || !d) return;
    // The browser said no (it wants a tap first): ask again now and then.
    if (!d.going && t >= this.retryAt) {
      this.retryAt = t + 2;
      this.start(d);
    }
    const left = d.el.duration - d.el.currentTime;
    const fade = fadeFor(list, list);
    if (d.el.ended || left < fade) {
      this.places.set(d.track, 0);
      this.turns.set(list, (this.turns.get(list) ?? 0) + 1);
      this.cue(list, Math.min(fade, Math.max(1, left || 1)));
    }
  }

  /** Brings in the next piece of a list, over `fade` seconds. */
  private cue(list: Playlist, fade: number): void {
    const c = this.ctx!;
    const pieces = PLAYLISTS[list];
    const track = pieces[(this.turns.get(list) ?? 0) % pieces.length]!;
    const old = this.now;
    // Coming back to a piece that has not finished fading: turn it up again where it is.
    let d = this.decks.find((x) => x.track === track && !x.el.ended && x !== old);
    if (old) this.fadeOut(old, fade);
    if (d) d.stopAt = 0;
    else {
      d = this.decks.find((x) => !x.track) ?? this.decks.filter((x) => x !== old).sort((a, b) => a.stopAt - b.stopAt)[0]!;
      this.stop(d);
      const src = clipSource(`music/${track}`);
      if (!src) {
        // Still on its way in the one-file download: ask again in the next frame.
        this.list = null;
        return;
      }
      d.track = track;
      d.el.src = src;
      d.el.currentTime = this.places.get(track) ?? 0;
      d.gain.gain.cancelScheduledValues(c.currentTime);
      d.gain.gain.setValueAtTime(0, c.currentTime);
      this.start(d);
    }
    this.ramp(d, PLAYLIST_LEVEL[list], fade);
    this.now = d;
  }

  private start(d: Deck): void {
    d.going = true;
    d.el.play().catch(() => (d.going = false));
  }

  private ramp(d: Deck, to: number, sec: number): void {
    // An exponential approach: it starts at once and lands softly, and can be turned round midway.
    d.gain.gain.cancelScheduledValues(this.ctx!.currentTime);
    d.gain.gain.setTargetAtTime(to, this.ctx!.currentTime, sec / 4);
  }

  private fadeOut(d: Deck, sec: number): void {
    this.ramp(d, 0, sec);
    d.stopAt = this.ctx!.currentTime + sec * 1.4;
    if (this.now === d) this.now = null;
  }

  private stop(d: Deck): void {
    if (d.track) {
      const { currentTime, duration } = d.el;
      this.places.set(d.track, d.el.ended || duration - currentTime < 12 ? 0 : currentTime);
    }
    d.el.pause();
    d.track = '';
    d.stopAt = 0;
    d.going = false;
  }

  /** The page is hidden: stop where we are, and carry on from there when it is back. */
  private sleep(): void {
    this.asleep = true;
    for (const d of this.decks) d.el.pause();
  }
}

/** A blink of silence as a WAV, to start an element with. */
function silence(): string {
  const n = 800;
  const b = new DataView(new ArrayBuffer(44 + n * 2));
  const word = (at: number, s: string): void => [...s].forEach((ch, i) => b.setUint8(at + i, ch.charCodeAt(0)));
  word(0, 'RIFF');
  b.setUint32(4, 36 + n * 2, true);
  word(8, 'WAVEfmt ');
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true);
  b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true);
  b.setUint32(28, 16000, true);
  b.setUint16(32, 2, true);
  b.setUint16(34, 16, true);
  word(36, 'data');
  b.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b.buffer as ArrayBuffer], { type: 'audio/wav' }));
}
