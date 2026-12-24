/** Sound effects: recordings (takes.ts), with a version made in code behind each one. Audio errors never break the game. */
import type { Far } from './places';
import type { Signature } from './signature';
import type { Line } from '../data/campaign';
import { clipId } from './clipId';
import { Clips, clipNames, hasClip } from './clips';
import { EngineSound } from './engine';
import { LEVEL, RECORDED } from './takes';

/** Takes of one recorded sound, by name: `zombie-groan` has several, so it never repeats exactly. */
const TAKES = new Map<string, string[]>();
for (const n of clipNames()) if (n.startsWith('sfx/')) {
  const key = n.slice(4).replace(/-\d+$/, '');
  TAKES.set(key, [...(TAKES.get(key) ?? []), n]);
}
/** Recorded creatures heard at once; past this the farthest breaths and groans are left out. */
const MAX_CREATURES = 6;

type Ctx = AudioContext;

export class Sfx {
  private _muted = false;
  private ctx: Ctx | null = null;
  private noise: AudioBuffer | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  /** Character voices, and the background (engine, groans) on their own sliders. */
  private voiceBus: GainNode | null = null;
  private ambBus: GainNode | null = null;
  /** Everything passes through this low-pass: it closes in when Raj is badly hurt. */
  private hurtFilter: BiquadFilterNode | null = null;
  /** Room echo for indoor stops, fed from effects and voices. */
  private roomSend: GainNode | null = null;
  private roomVerb: ConvolverNode | null = null;
  /** Whether the echo is wired in; outdoors it is cut off, so the convolver costs nothing. */
  private roomLive = false;
  private roomOff = 0;
  /** Start times of recent crowd sounds (zombies, steps, hits), to keep a horde from piling up. */
  private readonly burst: number[] = [];
  private vols = { music: 0.7, sfx: 0.9, voice: 0.9, amb: 0.8 };
  /** Music drops under dialogue and the radio. */
  private ducked = false;
  /** The cut scene's music level, 0..1 (1 outside cut scenes). */
  private score = 1;
  /** When each throttled effect last started (context seconds). */
  private readonly lastAt = new Map<string, number>();
  private engine: EngineSound | null = null;
  private readonly listeners: Array<() => void> = [];
  readonly clips = new Clips();
  /** The line being spoken, and a count that goes stale when another line starts. */
  private speech: { src: AudioBufferSourceNode; g: GainNode } | null = null;
  private speechTurn = 0;
  private creatures = 0;

  get muted(): boolean {
    return this._muted;
  }

  set muted(m: boolean) {
    this._muted = m;
    this.applyVolumes();
  }

  /** The shared audio context, once unlocked. */
  get context(): Ctx | null {
    return this.ctx;
  }

  /** Where music should connect. */
  get musicOut(): AudioNode | null {
    return this.musicBus;
  }

  /** Where background beds (rain, wind, surf, the camp) connect: the Background slider. */
  get ambOut(): AudioNode | null {
    return this.ambBus;
  }

  /** Shared white noise, 0.6 s long. */
  get noiseBuffer(): AudioBuffer | null {
    return this.noise;
  }

  /** Called once, right after the context is first created. */
  onReady(fn: () => void): void {
    if (this.ctx) fn();
    else this.listeners.push(fn);
  }

  setVolumes(music: number, sfx: number, voice = this.vols.voice, amb = this.vols.amb): void {
    this.vols = { music, sfx, voice, amb };
    this.applyVolumes();
  }

  /** Lowers the music while someone is talking. */
  duck(on: boolean): void {
    if (on === this.ducked) return;
    this.ducked = on;
    this.applyVolumes();
  }

  /** How loud the music sits under a cut scene, 0..1 of its normal level (1 to restore). */
  setScore(k: number): void {
    const v = Math.max(0, Math.min(1, k));
    if (Math.abs(v - this.score) < 0.01) return;
    this.score = v;
    this.applyVolumes();
  }

  /** 0 healthy .. 1 nearly down: the whole mix goes muffled. */
  setHurt(k: number): void {
    if (!this.ctx || !this.hurtFilter) return;
    const f = k <= 0.01 ? 20000 : 20000 * Math.pow(900 / 20000, Math.min(1, k));
    this.hurtFilter.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.25);
  }

  /** Echo for the space Raj is in: none outdoors, a small room, a stairwell, a big hall. */
  setRoom(room: 'none' | 'room' | 'stair' | 'hall'): void {
    if (!this.ctx || !this.roomSend) return;
    const wet = { none: 0, room: 0.18, stair: 0.42, hall: 0.3 }[room];
    this.roomSend.gain.setTargetAtTime(wet, this.ctx.currentTime, 0.2);
    // A 1.4 s stereo convolution runs every audio block while it is connected, even fed silence:
    // the heaviest node in the mix. Wire it in for rooms, and cut it out once the tail has died.
    // (Called every frame: a pending cut-off is left to run, not restarted.)
    try {
      if (wet > 0) {
        window.clearTimeout(this.roomOff);
        this.roomOff = 0;
        if (!this.roomLive && this.roomVerb) {
          this.roomSend.connect(this.roomVerb);
          this.roomLive = true;
        }
      } else if (this.roomLive && !this.roomOff) {
        this.roomOff = window.setTimeout(() => {
          this.roomOff = 0;
          try {
            this.roomSend?.disconnect();
          } catch {
            /* already off */
          }
          this.roomLive = false;
        }, 2600);
      }
    } catch {
      /* audio never breaks the game */
    }
  }

  /**
   * True when the crowd has made enough noise for now. A horde can start a dozen groans, steps
   * and hits in the same instant; past this many in a quarter second the extras add only mud
   * (and dozens of nodes each), so they are dropped. Player sounds and the UI never are.
   */
  private crowded(): boolean {
    const now = this.ctx?.currentTime ?? 0;
    while (this.burst.length && now - this.burst[0]! > 0.25) this.burst.shift();
    if (this.burst.length >= 8) return true;
    this.burst.push(now);
    return false;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.master || !this.sfxBus || !this.musicBus) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this._muted ? 0 : 1, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vols.sfx, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vols.music * 0.8 * (this.ducked ? 0.42 : 1) * this.score, t, this.ducked ? 0.08 : 0.4);
    this.voiceBus?.gain.setTargetAtTime(this.vols.voice, t, 0.05);
    this.ambBus?.gain.setTargetAtTime(this.vols.amb, t, 0.05);
  }

  /** Call from a user gesture (tap/click/key). Browsers only allow sound after one. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        const len = Math.floor(this.ctx.sampleRate * 0.6);
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        comp.attack.value = 0.004;
        comp.release.value = 0.2;
        // Last in line, a soft ceiling. The compressor needs a few thousandths of a second to catch a
        // pistol shot or a crash, and whatever got past it over full scale was cut flat: a harsh tick.
        const ceiling = this.ctx.createWaveShaper();
        ceiling.curve = softCeiling();
        const into = this.ctx.createGain();
        into.gain.value = 1 / CEILING_IN;
        comp.connect(into).connect(ceiling).connect(this.ctx.destination);
        this.hurtFilter = this.ctx.createBiquadFilter();
        this.hurtFilter.type = 'lowpass';
        this.hurtFilter.frequency.value = 20000;
        this.hurtFilter.connect(comp);
        this.master = this.ctx.createGain();
        this.master.connect(this.hurtFilter);
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.connect(this.master);
        this.musicBus = this.ctx.createGain();
        this.musicBus.connect(this.master);
        this.voiceBus = this.ctx.createGain();
        this.voiceBus.connect(this.master);
        this.ambBus = this.ctx.createGain();
        this.ambBus.connect(this.master);
        // A shared room echo: short decaying noise, fed by effects and voices.
        const room = this.ctx.createConvolver();
        const rl = Math.floor(this.ctx.sampleRate * 1.4);
        const ir = this.ctx.createBuffer(2, rl, this.ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const d2 = ir.getChannelData(ch);
          for (let i = 0; i < rl; i++) d2[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 4);
        }
        room.buffer = ir;
        this.roomSend = this.ctx.createGain();
        this.roomSend.gain.value = 0;
        this.sfxBus.connect(this.roomSend);
        this.voiceBus.connect(this.roomSend);
        // The echo joins the mix only indoors (see setRoom).
        room.connect(this.master);
        this.roomVerb = room;
        this.applyVolumes();
        for (const fn of this.listeners.splice(0)) fn();
        // The short sounds are wanted without warning, so they are read in now.
        for (const names of TAKES.values()) for (const n of names) void this.clips.load(this.ctx, n);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
  }

  suspend(): void {
    try {
      if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
    } catch {
      /* ignore */
    }
  }

  /** Pothole thud: low noise burst plus a falling tone. */
  thud(): void {
    if (!this.gate('thud', 0.06)) return;
    if (this.real('thud')) return;
    this.play((c, t, out) => {
      const v = 0.9 + Math.random() * 0.2;
      this.noiseBurst(c, t, out, 0.25, 420 * v, 0.9);
      this.tone(c, t, out, 'sine', 140 * v, 50, 0.22, 0.8);
      // The suspension bottoming out, and the body rattling on it a beat later.
      this.ring(c, t + 0.07, out, [212 * v, 517 * v], 0.12, 0.05);
      this.noiseBurst(c, t + 0.09, out, 0.08, 1800, 0.12);
    });
  }

  crash(): void {
    if (!this.gate('crash', 0.12)) return;
    if (this.real('crash')) return;
    this.play((c, t, out) => {
      const v = 0.9 + Math.random() * 0.2;
      // The body: a deep thump as the mass stops.
      this.tone(c, t, out, 'sine', 90 * v, 34, 0.45, 0.9);
      this.noiseBurst(c, t, out, 0.4, 700, 0.75);
      // Sheet metal folding: a few clangs that don't sit in any key, dying fast.
      this.ring(c, t + 0.01, out, [310 * v, 687 * v, 1143 * v, 1729 * v], 0.5, 0.07);
      this.noiseBurst(c, t + 0.03, out, 0.28, 3200, 0.22);
      // Glass and loose bits: small high pings scattered over the next half second.
      this.shards(c, t + 0.06, out, 9, 0.5, 0.05);
    });
  }

  /** A set piece's sound: rotor thumps, a rumble, thunder, temple bells, a ship's horn. */
  setPiece(kind: string): void {
    // Sounds the game already has, called by name from a cut scene's score.
    if (kind === 'crash') return this.crash();
    if (kind === 'squeal') return this.squeal();
    if (kind === 'shot') return this.shot();
    if (kind === 'shriek') return this.shriek(0.2);
    if (kind.startsWith('zombie-')) return this.zombie(kind.slice(7) as 'idle', (Math.random() - 0.5) * 0.5, 0.9);
    if (kind === 'dog-growl') return this.growl();
    if (kind === 'dog-bark') return this.bark();
    if (this.real(`piece:${kind}`)) return;
    this.play((c, t, out) => {
      switch (kind) {
        case 'starter':
          // A starter motor turning a cold engine: six slowing chugs that come to nothing.
          for (let i = 0; i < 6; i++) this.chug(c, t + i * 0.15 + i * i * 0.006, out, 1 - i * 0.09);
          break;
        case 'ignite':
          // The same again, faster, and this time it catches.
          for (let i = 0; i < 5; i++) this.chug(c, t + i * 0.13, out, 0.95 + i * 0.04);
          this.noiseBurst(c, t + 0.72, out, 0.5, 260, 0.8);
          this.tone(c, t + 0.72, out, 'sawtooth', 48, 92, 0.45, 0.22);
          break;
        case 'slam':
          // Two palms and a forehead on a car window.
          this.tone(c, t, out, 'sine', 150, 52, 0.2, 0.9);
          this.noiseBurst(c, t, out, 0.12, 900, 0.7);
          this.ring(c, t + 0.005, out, [1870, 2630, 3410], 0.22, 0.05);
          this.noiseBurst(c, t + 0.09, out, 0.08, 700, 0.4);
          break;
        case 'helicopter':
          for (let i = 0; i < 40; i++) this.noiseBurst(c, t + i * 0.11, out, 0.06, 260, 0.35 * Math.sin((i / 40) * Math.PI));
          break;
        case 'quake':
        case 'blaze':
          this.noiseBurst(c, t, out, 2.2, 160, 0.9);
          this.tone(c, t, out, 'sine', 55, 32, 2.0, 0.6);
          break;
        case 'storm':
          for (const at of [0.6, 4.5, 9.2]) {
            this.noiseBurst(c, t + at + 0.3, out, 1.6, 300, 0.8);
            this.tone(c, t + at + 0.3, out, 'sine', 70, 40, 1.4, 0.4);
          }
          break;
        case 'temple':
          for (const at of [0, 0.9, 1.8]) {
            this.tone(c, t + at, out, 'sine', 880, 880, 1.6, 0.12);
            this.tone(c, t + at, out, 'sine', 1320, 1318, 1.2, 0.06);
          }
          break;
        case 'horn':
          // A ship's horn out across the water: two low notes that swell in and fade, muffled by distance.
          this.swell(c, t, out, 'sawtooth', 98, 96, 3, 0.09, 520, 0.4);
          this.swell(c, t, out, 'sawtooth', 147, 145, 3, 0.06, 520, 0.4);
          break;
        case 'convoy':
          this.swell(c, t, out, 'sawtooth', 150, 148, 0.6, 0.1, 900, 0.05);
          this.swell(c, t, out, 'sawtooth', 190, 188, 0.6, 0.07, 900, 0.05);
          break;
        case 'siren':
          // A police car going past a few streets away: its wail comes up, passes and fades.
          this.wail(c, t, out, 4.8, 620, 980, 1.6, 0.04);
          break;
        case 'phones':
          // Every phone in the building at once: the same alarm from many rooms, near and far, none in step.
          for (let i = 0; i < 9; i++) {
            const [at, vol, up] = [t + i * 0.17 + (i % 3) * 0.05, 0.03 / (1 + i * 0.35), 1 + ((i * 7) % 5) * 0.012];
            for (let j = 0; j < 2; j++) {
              this.tone(c, at + j * 0.6, out, 'triangle', 1020 * up, 1020 * up, 0.26, vol);
              this.tone(c, at + j * 0.6 + 0.28, out, 'triangle', 860 * up, 860 * up, 0.24, vol);
            }
          }
          break;
        case 'ambulance':
          // One ambulance pulling in, its two-tone faster and further off.
          this.wail(c, t, out, 3.6, 700, 900, 0.9, 0.028);
          break;
        case 'train':
          // A local train pulling in: a two-note horn and the rumble of the rake.
          this.swell(c, t, out, 'sawtooth', 311, 309, 1.4, 0.035, 1300, 0.12);
          this.swell(c, t, out, 'sawtooth', 370, 368, 1.4, 0.028, 1300, 0.12);
          this.noiseBurst(c, t + 0.2, out, 2.8, 220, 0.35);
          break;
        case 'powerdown':
          // The city's hum dying as the grid goes: a falling drone and a dull thud.
          this.noiseBurst(c, t, out, 0.5, 140, 0.55);
          this.swell(c, t, out, 'sine', 110, 38, 2.2, 0.1, 400, 0.02);
          break;
        case 'generator':
          // A cold diesel generator: two coughs, then it catches and settles into its drone.
          for (const at of [0, 0.42]) {
            this.noiseBurst(c, t + at, out, 0.16, 300, 0.6);
            this.tone(c, t + at, out, 'sawtooth', 46, 34, 0.2, 0.14);
          }
          this.noiseBurst(c, t + 0.85, out, 0.4, 340, 0.7);
          this.swell(c, t + 0.85, out, 'sawtooth', 44, 58, 2.6, 0.12, 420, 0.25);
          break;
        case 'floods':
          // Two banks of floodlights: the clunk of each relay and the buzz of the lamps striking.
          for (const at of [0, 0.2, 0.24, 0.44]) this.noiseBurst(c, t + at, out, 0.1, 900, 0.5);
          this.swell(c, t + 0.05, out, 'sawtooth', 100, 100, 1.3, 0.035, 1600, 0.05);
          break;
        case 'floodgate':
          // Old iron that has not moved for years: it groans, sticks, and lets go.
          this.tone(c, t, out, 'sawtooth', 58, 82, 1.1, 0.16);
          this.ring(c, t + 0.15, out, [174, 263, 411], 1.4, 0.07);
          for (let i = 0; i < 5; i++) this.ring(c, t + 0.2 + i * 0.22, out, [820 + i * 40, 1370], 0.12, 0.05);
          this.noiseBurst(c, t + 1.25, out, 0.4, 360, 0.7);
          this.tone(c, t + 1.25, out, 'sine', 84, 34, 0.7, 0.8);
          break;
        case 'flood':
          // A lake coming: a roar that opens out from under everything, with stones in it.
          for (const [at, len, f, g] of [[0, 1.5, 130, 0.35], [0.6, 1.6, 220, 0.55], [1.3, 1.6, 380, 0.75], [2.1, 0.9, 260, 0.45]] as const) this.noiseBurst(c, t + at, out, len, f, g);
          this.swell(c, t, out, 'sine', 42, 58, 3, 0.3, 200, 1.1);
          for (let i = 0; i < 6; i++) this.tone(c, t + 1 + i * 0.29, out, 'sine', 92 - i * 3, 46, 0.14, 0.12);
          break;
        case 'gate-roll':
          // A steel gate dragged along its rail.
          this.tone(c, t, out, 'sawtooth', 70, 54, 1.9, 0.12);
          this.noiseBurst(c, t, out, 2.0, 420, 0.28);
          for (let i = 0; i < 7; i++) this.noiseBurst(c, t + 0.1 + i * 0.27, out, 0.05, 1500, 0.12);
          break;
        case 'gate-slam':
        case 'steelfall':
          this.tone(c, t, out, 'sine', 96, 36, 0.5, 0.9);
          this.noiseBurst(c, t, out, 0.3, 500, 0.8);
          this.ring(c, t + 0.005, out, [233, 391, 672, 1120], 0.9, 0.08);
          break;
        case 'radio-in':
          // A voice coming through on a set that has been quiet for months: static, the squelch, and speech too thin to follow.
          this.noiseBurst(c, t, out, 0.34, 2400, 0.2);
          this.tone(c, t + 0.3, out, 'square', 1180, 1180, 0.05, 0.03);
          for (let i = 0; i < 5; i++) this.swell(c, t + 0.4 + i * 0.13, out, 'sawtooth', 190 + ((i * 53) % 90), 170 + ((i * 37) % 80), 0.11, 0.035, 1500, 0.02);
          this.noiseBurst(c, t + 1.05, out, 0.09, 3000, 0.14);
          break;
        case 'gust':
          // Wind getting up in the steel: a roar with a whistle in it.
          this.noiseBurst(c, t, out, 1.9, 420, 0.75);
          this.swell(c, t + 0.1, out, 'sine', 520, 700, 1.5, 0.03, 1400, 0.5);
          break;
        case 'gust-near':
          // The same, still coming: the cables hum first.
          this.swell(c, t, out, 'sine', 210, 330, 1.35, 0.05, 900, 0.7);
          this.noiseBurst(c, t + 0.4, out, 1, 300, 0.3);
          break;
        case 'zip':
          // The trolley running out along the wire.
          this.ring(c, t, out, [1240, 1980], 0.2, 0.06);
          this.swell(c, t + 0.05, out, 'sawtooth', 240, 620, 2.6, 0.045, 2200, 0.8);
          this.noiseBurst(c, t + 0.1, out, 2.6, 900, 0.3);
          break;
        case 'winch':
          // The winch taking up the load: the motor comes in under it, and the drum goes round tooth by tooth.
          this.tone(c, t, out, 'sine', 90, 44, 0.3, 0.5);
          this.noiseBurst(c, t, out, 0.14, 700, 0.4);
          this.swell(c, t + 0.1, out, 'sawtooth', 52, 74, 2.8, 0.1, 480, 0.35);
          this.swell(c, t + 0.2, out, 'triangle', 208, 296, 2.6, 0.03, 1200, 0.5);
          for (let i = 0; i < 13; i++) this.ring(c, t + 0.3 + i * (0.22 - i * 0.0035), out, [620 + (i % 3) * 30, 1410], 0.05, 0.035);
          break;
        case 'cabinbump':
          // Tin and glass coming up against something: the knock, and every window in its rubber.
          this.tone(c, t, out, 'sine', 132, 58, 0.26, 0.7);
          this.noiseBurst(c, t, out, 0.1, 900, 0.5);
          this.ring(c, t + 0.01, out, [287, 451, 733], 0.4, 0.07);
          for (const at of [0.07, 0.13, 0.21, 0.31]) this.noiseBurst(c, t + at, out, 0.03, 3600, 0.11);
          break;
        case 'strand':
          // One strand of a wire rope giving up: a crack, and the note of it running away down the wire.
          this.noiseBurst(c, t, out, 0.05, 4600, 0.7);
          this.tone(c, t, out, 'square', 1900, 420, 0.09, 0.12);
          this.ring(c, t + 0.02, out, [1870, 2790, 4210], 0.7, 0.07);
          this.swell(c, t + 0.03, out, 'sine', 940, 310, 0.7, 0.07, 2400, 0.02);
          break;
        case 'wirepart':
          // The whole wire: the crack goes across the valley and comes back, and then its two ends whip through the air.
          this.noiseBurst(c, t, out, 0.09, 3800, 0.95);
          this.tone(c, t, out, 'sine', 150, 34, 0.6, 0.9);
          this.ring(c, t + 0.01, out, [980, 1470, 2330], 1.5, 0.08);
          for (const [at, v] of [[0.42, 0.3], [0.78, 0.17], [1.2, 0.09]] as const) this.noiseBurst(c, t + at, out, 0.12, 1700, v);
          for (const [at, f] of [[0.2, 900], [0.62, 1300], [1.0, 760]] as const) {
            this.noiseBurst(c, t + at, out, 0.3, f, 0.3);
            this.swell(c, t + at, out, 'sine', f, f * 0.42, 0.32, 0.035, 2600, 0.08);
          }
          this.noiseBurst(c, t + 1.5, out, 0.85, 480, 0.25);
          break;
        case 'intocloud':
          // Something big going into something soft: there is no blow to hear, only the air moving over.
          this.noiseBurst(c, t, out, 1.5, 240, 0.6);
          this.noiseBurst(c, t + 0.15, out, 1.3, 760, 0.16);
          this.swell(c, t, out, 'sine', 66, 40, 1.5, 0.22, 200, 0.35);
          break;
        case 'conch':
          // A conch blown from a boat, as they do when they come in: it finds its note, and holds it.
          this.swell(c, t, out, 'triangle', 196, 247, 0.5, 0.12, 900, 0.18);
          this.swell(c, t + 0.4, out, 'triangle', 247, 244, 1.5, 0.2, 1100, 0.25);
          this.swell(c, t + 0.42, out, 'sawtooth', 494, 488, 1.4, 0.025, 1500, 0.3);
          break;
        case 'bump':
          // A wooden hull on stone: the knock, the scrape along it, and everything loose in her.
          this.tone(c, t, out, 'sine', 118, 46, 0.32, 0.8);
          this.noiseBurst(c, t, out, 0.16, 620, 0.7);
          this.noiseBurst(c, t + 0.14, out, 0.5, 1100, 0.2);
          this.tone(c, t + 0.2, out, 'sawtooth', 150, 96, 0.4, 0.05);
          break;
        case 'shipgroan':
          // Ten thousand tonnes of steel with nobody looking after it, working in the swell.
          this.swell(c, t, out, 'sawtooth', 62, 48, 3.2, 0.13, 260, 1.1);
          this.swell(c, t + 0.5, out, 'triangle', 176, 131, 2.4, 0.06, 700, 0.9);
          this.ring(c, t + 1.7, out, [208, 311, 497], 1.6, 0.05);
          this.tone(c, t + 1.7, out, 'sine', 70, 38, 0.9, 0.35);
          break;
        case 'splash':
          this.noiseBurst(c, t, out, 0.1, 500, 0.6);
          this.noiseBurst(c, t + 0.07, out, 0.6, 1700, 0.35);
          this.tone(c, t, out, 'sine', 130, 48, 0.2, 0.35);
          break;
        case 'swash':
          // One wave at the foot of the rock, and the water running back off it.
          this.swell(c, t, out, 'sine', 54, 44, 0.9, 0.12, 200, 0.3);
          this.noiseBurst(c, t + 0.1, out, 1.3, 760, 0.16);
          this.noiseBurst(c, t + 0.9, out, 1.4, 1900, 0.05);
          break;
        case 'shutter':
          // An iron cover dropped over a lamp.
          this.ring(c, t, out, [312, 517, 860], 0.5, 0.09);
          this.noiseBurst(c, t, out, 0.12, 800, 0.5);
          break;
        case 'howl':
          this.swell(c, t, out, 'triangle', 340, 590, 0.7, 0.16, 1300, 0.35);
          this.swell(c, t + 0.6, out, 'triangle', 585, 390, 1.9, 0.16, 1200, 0.1);
          break;
        case 'wolfwake':
          // A deep breath of warm air, and brass bowls struck all at once.
          this.swell(c, t, out, 'sine', 58, 116, 1.2, 0.4, 260, 0.25);
          this.ring(c, t + 0.02, out, [392, 588, 784, 1176], 1.7, 0.07);
          this.noiseBurst(c, t, out, 0.9, 900, 0.3);
          break;
        case 'wolfready':
          this.ring(c, t, out, [588, 784, 1176], 0.9, 0.05);
          break;
        case 'lamplit':
          // A mantle catching: the match, the soft thump of it, and the hiss once it burns.
          this.noiseBurst(c, t, out, 0.22, 4200, 0.14);
          this.tone(c, t + 0.28, out, 'sine', 96, 62, 0.35, 0.4);
          this.noiseBurst(c, t + 0.3, out, 1.2, 5200, 0.06);
          break;
        case 'brake':
          // Tyres and old brakes on grit, drawing up slowly.
          this.noiseBurst(c, t, out, 0.7, 1500, 0.14);
          this.tone(c, t + 0.1, out, 'triangle', 1180, 940, 0.55, 0.03);
          break;
        case 'flare':
          this.noiseBurst(c, t, out, 0.5, 3000, 0.3);
          this.tone(c, t, out, 'triangle', 600, 1400, 1.2, 0.08);
          break;
        default:
          break;
      }
    });
  }

  /** One turn of a starter motor: a whirr that sags under the load of each cylinder. */
  private chug(c: Ctx, t: number, out: AudioNode, k: number): void {
    this.tone(c, t, out, 'sawtooth', 122 * k, 84 * k, 0.12, 0.1);
    this.noiseBurst(c, t, out, 0.1, 620 * k, 0.28);
  }

  /** Radio click before a line from Major Kavita. */
  radio(): void {
    if (this.real('radio')) return;
    this.play((c, t, out) => {
      this.noiseBurst(c, t, out, 0.12, 2600, 0.12);
      this.tone(c, t, out, 'square', 1200, 1200, 0.04, 0.04);
    });
  }

  /** Sheru: two short woofs that drop in pitch. */
  bark(): void {
    if (this.creature('dog-bark', this.sfxBus, 0.5, Math.random())) return;
    this.play((c, t, out) => {
      for (const at of [0, 0.17]) {
        this.tone(c, t + at, out, 'sawtooth', 520, 240, 0.09, 0.16);
        this.noiseBurst(c, t + at, out, 0.06, 900, 0.1);
      }
    });
  }

  /** Sheru, low in the throat: something is out there. */
  growl(): void {
    if (this.creature('dog-growl', this.sfxBus, 0.5, Math.random())) return;
    this.play((c, t, out) => {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(74, t);
      o.frequency.linearRampToValueAtTime(92, t + 0.5);
      o.frequency.linearRampToValueAtTime(68, t + 1.1);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.13, t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      // The rattle in it.
      const trem = c.createOscillator();
      trem.type = 'square';
      trem.frequency.value = 27;
      const depth = c.createGain();
      depth.gain.value = 0.045;
      trem.connect(depth).connect(g.gain);
      o.connect(lp).connect(g).connect(out);
      o.start(t);
      trem.start(t);
      o.stop(t + 1.2);
      trem.stop(t + 1.2);
    });
  }

  /** A long, low moo with a wobble. */
  moo(): void {
    this.play((c, t, out) => {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(150, t);
      o.frequency.linearRampToValueAtTime(175, t + 0.25);
      o.frequency.linearRampToValueAtTime(118, t + 1.0);
      const wob = c.createOscillator();
      wob.frequency.value = 6;
      const wobGain = c.createGain();
      wobGain.gain.value = 4;
      wob.connect(wobGain).connect(o.frequency);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(500, t);
      lp.frequency.linearRampToValueAtTime(900, t + 0.3);
      lp.frequency.linearRampToValueAtTime(400, t + 1.0);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.12);
      g.gain.setValueAtTime(0.22, t + 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      o.connect(lp).connect(g).connect(out);
      o.start(t);
      wob.start(t);
      o.stop(t + 1.15);
      wob.stop(t + 1.15);
    });
  }

  /** A phone's emergency alert: three harsh, pulsing two-tone blasts. */
  alarm(): void {
    this.play((c, t, out) => {
      // Harsh on purpose, but not a square wave's full buzz: one square under softer tones.
      for (let i = 0; i < 3; i++) {
        const at = t + i * 0.62;
        this.tone(c, at, out, 'square', 1020, 1020, 0.26, 0.04);
        this.tone(c, at, out, 'sine', 1520, 1520, 0.26, 0.08);
        this.tone(c, at + 0.28, out, 'triangle', 880, 880, 0.24, 0.07);
      }
    });
  }

  /** Menu focus moving: a soft, dull tick, like a switch on a dead radio. */
  uiMove(): void {
    this.play((c, t, out) => {
      this.tone(c, t, out, 'triangle', 620, 560, 0.05, 0.05);
      this.noiseBurst(c, t, out, 0.03, 3200, 0.03);
    });
  }

  /** Menu choice: a low thump and a rising metallic ping. */
  uiSelect(): void {
    this.play((c, t, out) => {
      this.tone(c, t, out, 'sine', 180, 90, 0.12, 0.18);
      this.tone(c, t + 0.02, out, 'triangle', 740, 980, 0.14, 0.06);
    });
  }

  /** Menu back: the same ping, falling. */
  uiBack(): void {
    this.play((c, t, out) => this.tone(c, t, out, 'triangle', 820, 520, 0.12, 0.05));
  }

  swish(): void {
    if (this.real('swish')) return;
    this.play((c, t, out) => this.noiseBurst(c, t, out, 0.09, 2400, 0.12));
  }

  /** Two quick auto-rickshaw horn beeps. */
  horn(): void {
    if (this.real('horn')) return;
    this.play((c, t, out) => {
      for (const at of [0, 0.16]) {
        this.swell(c, t + at, out, 'sawtooth', 460, 455, 0.11, 0.12, 2000, 0.01);
        this.swell(c, t + at, out, 'sawtooth', 580, 575, 0.11, 0.08, 2000, 0.01);
      }
    });
  }

  /** A ride's horn blast to clear the road: long and loud; the double-decker's is deep. */
  hornBlast(deep: boolean): void {
    if (this.real(deep ? 'hornDeep' : 'hornBlast')) return;
    const f = deep ? 240 : 420;
    this.play((c, t, out) => {
      // A real horn's two reeds, through a low-pass: loud but not a square wave's raw buzz.
      this.swell(c, t, out, 'sawtooth', f, f * 0.98, 0.55, 0.13, 1800, 0.02);
      this.swell(c, t, out, 'sawtooth', f * 1.26, f * 1.24, 0.55, 0.09, 1800, 0.02);
      this.swell(c, t + 0.62, out, 'sawtooth', f, f * 0.98, 0.2, 0.11, 1800, 0.02);
    });
  }

  /** Metal on metal: a squeezed-through scrape. */
  scrape(): void {
    if (!this.gate('scrape', 0.15)) return;
    if (this.real('scrape')) return;
    this.play((c, t, out) => {
      this.noiseBurst(c, t, out, 0.32, 3800, 0.35);
      this.tone(c, t, out, 'sawtooth', 900, 620, 0.26, 0.06);
    });
  }

  /** The ability bar is full: a soft rising two-note chime. */
  ready(): void {
    this.play((c, t, out) => {
      this.tone(c, t, out, 'sine', 880, 880, 0.1, 0.1);
      this.tone(c, t + 0.09, out, 'sine', 1320, 1320, 0.16, 0.1);
    });
  }

  /** Coin pickup: a bright two-note ping that climbs with a quick streak. */
  coin(streak: number): void {
    if (!this.gate('coin', 0.05)) return;
    if (this.real('coin', 1, Math.pow(1.05, Math.min(streak, 8)))) return;
    const f = 1320 * Math.pow(1.06, Math.min(streak, 8));
    this.play((c, t, out) => {
      this.tone(c, t, out, 'triangle', f, f, 0.07, 0.12);
      this.tone(c, t + 0.06, out, 'triangle', f * 1.5, f * 1.5, 0.14, 0.12);
    });
  }

  /** Roof gun: a sharp crack with a low thump. */
  shot(): void {
    if (!this.gate('shot', 0.05)) return;
    if (this.real('shot')) return;
    this.play((c, t, out) => {
      this.noiseBurst(c, t, out, 0.12, 2600, 0.55);
      this.tone(c, t, out, 'square', 180, 60, 0.08, 0.3);
    });
  }

  /** Zombie hits the ram bar: a dull whack. */
  whack(): void {
    if (!this.gate('whack', 0.06)) return;
    if (this.real('whack')) return;
    this.play((c, t, out) => {
      this.noiseBurst(c, t, out, 0.14, 600, 0.6);
      this.tone(c, t, out, 'sine', 120, 70, 0.12, 0.5);
    });
  }

  /** Fuel can: a slosh and a rising chime. */
  fuel(): void {
    if (this.real('fuel')) return;
    this.play((c, t, out) => {
      this.noiseBurst(c, t, out, 0.25, 900, 0.25);
      this.tone(c, t + 0.05, out, 'triangle', 660, 990, 0.25, 0.16);
    });
  }

  /** Speed breaker: a dull double knock. */
  bump(): void {
    if (!this.gate('bump', 0.2)) return;
    if (this.real('bump')) return;
    this.play((c, t, out) => {
      this.tone(c, t, out, 'sine', 110, 60, 0.12, 0.6);
      this.tone(c, t + 0.12, out, 'sine', 95, 55, 0.12, 0.45);
      this.noiseBurst(c, t, out, 0.1, 300, 0.4);
    });
  }

  /** Countdown beep; `go` is the higher final beep. */
  beep(go: boolean): void {
    this.play((c, t, out) => this.tone(c, t, out, 'triangle', go ? 880 : 520, go ? 880 : 520, go ? 0.3 : 0.12, 0.16));
  }

  /** Near-miss ding, pitched up with the combo. */
  ding(combo: number): void {
    if (!this.gate('ding', 0.08)) return;
    const f = 700 * Math.pow(1.12, Math.min(combo - 1, 10));
    this.play((c, t, out) => {
      this.noiseBurst(c, t, out, 0.12, 3000, 0.15);
      this.tone(c, t, out, 'triangle', f, f * 1.5, 0.18, 0.22);
    });
  }

  /**
   * The ride's engine and tyre roar. `k` is revs (0 idle to 1), `id` picks the ride's voice,
   * `speedK` is the share of top speed, `wet` puts a hiss on the tyres, `health` 1 to 0 makes a
   * wrecked engine misfire. Call every frame; it is cheap when nothing changes.
   */
  setEngine(on: boolean, k: number, id = 'auto', speedK = 0, wet = false, health = 1): void {
    const c = this.ctx;
    if (!c || !this.sfxBus) return;
    if (!on && !this.engine) return;
    try {
      this.engine ??= new EngineSound(c, this.ambBus ?? this.sfxBus, this.noise);
      this.engine.update(on, id, k, speedK, wet, health);
    } catch {
      /* ignore */
    }
  }

  /**
   * Speaks a line of dialogue in its recorded voice, cutting off whoever was talking. Returns false
   * when nobody has recorded it: the words are then only read. `onStart` gets its length in seconds.
   */
  say(l: Line, onStart?: (seconds: number) => void): boolean {
    this.hush();
    const name = `voice/${clipId(l)}`;
    const c = this.ctx;
    if (!c || !hasClip(name)) return false;
    const turn = this.speechTurn;
    const asked = performance.now();
    void this.clips.load(c, name).then((buf) => {
      // Too late, or the scene has moved on: better silent than out of step with the words.
      if (!buf || turn !== this.speechTurn || performance.now() - asked > 2500) return;
      this.playOn(this.voiceBus, (ctx, t, out) => {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        let tail: AudioNode = src;
        if (l.who === 'kavita' || l.who === 'alert') {
          // Over the radio or a phone speaker: the band is narrow, so it needs a little more level.
          for (const [type, f] of [['highpass', 420], ['lowpass', 3200]] as const) {
            const n = ctx.createBiquadFilter();
            n.type = type;
            n.frequency.value = f;
            tail = tail.connect(n);
          }
          g.gain.value = 1.35;
        }
        tail.connect(g).connect(out);
        src.onended = () => {
          if (this.speech?.src === src) this.speech = null;
          g.disconnect();
        };
        src.start(t);
        this.speech = { src, g };
        onStart?.(buf.duration);
      });
    });
    return true;
  }

  /** Reads in a line that is about to be said. */
  prepare(l: Line | undefined): void {
    if (l && this.ctx) void this.clips.load(this.ctx, `voice/${clipId(l)}`);
  }

  /** Stops whoever is talking, without a click. */
  hush(): void {
    this.speechTurn++;
    const s = this.speech;
    this.speech = null;
    if (!s || !this.ctx) return;
    try {
      s.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      s.src.stop(this.ctx.currentTime + 0.12);
    } catch {
      /* already over */
    }
  }

  /**
   * Plays a take of a recorded creature sound. `seed` 0..1 picks the take and shifts its pitch, so
   * each zombie keeps a voice of its own. `place` puts it in the world: distance lowers it and takes
   * the top off. False when there is no recording ready.
   */
  private creature(key: string, bus: GainNode | null, vol: number, seed: number, place?: { pan: number; near: number }, must = true): boolean {
    const takes = TAKES.get(key)?.filter((n) => this.clips.ready(n)) ?? [];
    if (!takes.length) return false;
    if (!must && this.creatures >= MAX_CREATURES) return true;
    const u = Math.abs(seed * 7.31) % 1;
    this.playOn(bus, (c, t, out) => {
      const src = c.createBufferSource();
      src.buffer = this.clips.ready(takes[Math.floor(u * takes.length)]!);
      src.playbackRate.value = 0.88 + ((u * 13.7) % 1) * 0.24;
      const g = c.createGain();
      g.gain.value = vol * (place ? 0.12 + 0.88 * place.near : 1);
      let end: AudioNode = g;
      if (place) {
        const air = c.createBiquadFilter();
        air.type = 'lowpass';
        air.frequency.value = 1100 + place.near * place.near * 12000;
        const pan = c.createStereoPanner();
        pan.pan.value = Math.max(-1, Math.min(1, place.pan));
        end = g.connect(air).connect(pan);
      }
      src.connect(g);
      end.connect(out);
      this.creatures++;
      src.onended = () => {
        this.creatures--;
        end.disconnect();
      };
      src.start(t);
    });
    return true;
  }

  /**
   * Plays a sound from its recordings: every layer of it, each with a take picked at random and a
   * pitch of its own. False when they are not all ready, and then the sound made in code plays.
   */
  private layers(event: string, c: Ctx, t: number, out: AudioNode, k = 1, rate = 1): boolean {
    const parts = RECORDED[event];
    if (!parts) return false;
    const picked: AudioBuffer[] = [];
    for (const p of parts) {
      const takes = TAKES.get(p.key) ?? [];
      const name = takes[Math.floor(Math.random() * takes.length)];
      const buf = name ? this.clips.ready(name) : null;
      if (!buf) {
        for (const n of takes) void this.clips.load(c, n);
        return false;
      }
      picked.push(buf);
    }
    const level = k * (LEVEL[event] ?? 1);
    parts.forEach((p, i) => {
      const src = c.createBufferSource();
      src.buffer = picked[i]!;
      src.playbackRate.value = (p.rate ?? 1) * rate * (0.95 + Math.random() * 0.1);
      const g = c.createGain();
      g.gain.value = p.vol * level;
      src.connect(g).connect(out);
      src.onended = () => g.disconnect();
      src.start(t + (p.at ?? 0));
    });
    return true;
  }

  /** The recorded version of an effect, if it can play now. */
  private real(event: string, k = 1, rate = 1): boolean {
    let done = false;
    this.play((c, t, out) => (done = this.layers(event, c, t, out, k, rate)));
    return done;
  }

  /**
   * A zombie groan placed in the world: `pan` from -1 (left) to 1 (right), `near` from 0 (far)
   * to 1 (close), which sets the level and how bright it sounds.
   */
  /** A runner spotting Raj: a rising, rasping shriek, panned to where it stands. */
  shriek(pan: number): void {
    if (this.creature('zombie-shriek', this.ambBus, 0.6, Math.random(), { pan, near: 0.8 })) return;
    this.playOn(this.ambBus, (c, t, out) => {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(out);
      const dur = 0.55;
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(380, t);
      o.frequency.exponentialRampToValueAtTime(1150, t + 0.18);
      o.frequency.exponentialRampToValueAtTime(700, t + dur);
      const wob = c.createOscillator();
      wob.frequency.value = 23;
      const wg = c.createGain();
      wg.gain.value = 60;
      wob.connect(wg).connect(o.frequency);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 1.4;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(bp).connect(g).connect(p);
      o.start(t);
      wob.start(t);
      o.stop(t + dur + 0.05);
      wob.stop(t + dur + 0.05);
    });
  }

  groan(pan: number, near: number, seed = Math.random()): void {
    if (this.crowded()) return;
    if (this.creature('zombie-groan', this.ambBus, 0.6, seed, { pan, near }, false)) return;
    this.playOn(this.ambBus, (c, t, out) => {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(out);
      const dur = 0.7 + Math.random() * 0.5;
      const f0 = 70 + Math.random() * 40;
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.linearRampToValueAtTime(f0 * 0.75, t + dur);
      const wob = c.createOscillator();
      wob.frequency.value = 7 + Math.random() * 4;
      const wg = c.createGain();
      wg.gain.value = f0 * 0.08;
      wob.connect(wg).connect(o.frequency);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 400 + near * 500;
      bp.Q.value = 2.5;
      const g = c.createGain();
      const lvl = 0.05 + near * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(lvl, t + 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(bp).connect(g).connect(p);
      o.start(t);
      wob.start(t);
      o.stop(t + dur + 0.05);
      wob.stop(t + dur + 0.05);
    });
  }

  /**
   * One zombie's voice, placed where it stands: `pan` -1 left to 1 right, `near` 0 far to 1 close.
   * Distance lowers the level and takes the top off the sound (air dulls it), and `seed` gives each
   * zombie its own pitch and roughness, so a crowd doesn't sound like one voice repeated.
   * idle: a wet, rasping breath. groan: the long moan of one that has seen Raj. attack: a snarl as
   * it lunges. hit: a grunt when a blow lands. death: a falling moan and the body hitting the floor.
   */
  zombie(kind: 'idle' | 'groan' | 'attack' | 'hit' | 'death', pan: number, near: number, seed = Math.random()): void {
    // Far idle breaths and groans give way first when the crowd is loud; attacks and deaths always play.
    if (kind === 'idle' && this.crowded()) return;
    if (kind === 'groan') {
      this.groan(pan, near, seed);
      return;
    }
    if (this.creature(`zombie-${kind}`, this.ambBus, kind === 'idle' ? 0.35 : 0.7, seed, { pan, near }, kind !== 'idle')) return;
    this.playOn(this.ambBus, (c, t, out) => {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      const air = c.createBiquadFilter();
      air.type = 'lowpass';
      air.frequency.value = 900 + near * near * 5000;
      air.connect(p).connect(out);
      const r = (k: number): number => 0.5 + 0.5 * Math.sin(seed * 91.7 + k * 37.3);
      const level = 0.25 + near * 0.75;
      // A voiced sound: a buzzing source through a throat-like band, with a wobble.
      const voice = (f0: number, f1: number, dur: number, vol: number, band: number, wobHz: number, at = t): void => {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f0, at);
        o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
        const wob = c.createOscillator();
        wob.frequency.value = wobHz;
        const wg = c.createGain();
        wg.gain.value = f0 * 0.1;
        wob.connect(wg).connect(o.frequency);
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = band;
        bp.Q.value = 2.2;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(vol * level, at + Math.min(0.06, dur * 0.2));
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(bp).connect(g).connect(air);
        o.start(at);
        wob.start(at);
        o.stop(at + dur + 0.05);
        wob.stop(at + dur + 0.05);
      };
      if (kind === 'idle') {
        // In and out through a ruined throat: two breaths of filtered noise.
        this.noiseBurst(c, t, air, 0.45 + r(1) * 0.2, 700 + r(2) * 500, 0.05 * level);
        this.noiseBurst(c, t + 0.55 + r(3) * 0.2, air, 0.35, 500 + r(4) * 300, 0.04 * level);
        voice(60 + r(5) * 25, 50, 0.5, 0.025, 300, 5);
      } else if (kind === 'attack') {
        voice(150 + r(1) * 60, 260 + r(2) * 80, 0.38, 0.16, 900 + r(3) * 400, 26 + r(4) * 10);
        this.noiseBurst(c, t, air, 0.3, 2600, 0.08 * level);
      } else if (kind === 'hit') {
        voice(110 + r(1) * 40, 70, 0.16, 0.14, 500 + r(2) * 200, 14);
        this.noiseBurst(c, t, air, 0.08, 900, 0.06 * level);
      } else {
        voice(120 + r(1) * 40, 45, 0.95 + r(2) * 0.3, 0.13, 450 + r(3) * 150, 6 + r(4) * 3);
        // The body lands half a second later.
        this.noiseBurst(c, t + 0.45, air, 0.2, 380, 0.3 * level);
        const o = c.createOscillator();
        o.frequency.setValueAtTime(90, t + 0.45);
        o.frequency.exponentialRampToValueAtTime(40, t + 0.65);
        const g = c.createGain();
        g.gain.setValueAtTime(0.25 * level, t + 0.45);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        o.connect(g).connect(air);
        o.start(t + 0.45);
        o.stop(t + 0.75);
      }
    });
  }

  /** The pistol: a hard crack, a low punch and the room ringing after it. */
  pistol(): void {
    if (this.real('pistol')) return;
    this.play((c, t, out) => {
      if (!this.noise) return;
      const s = c.createBufferSource();
      s.buffer = this.noise;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 700;
      const g = c.createGain();
      g.gain.setValueAtTime(1.1, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      s.connect(hp).connect(g).connect(out);
      s.start(t);
      s.stop(t + 0.35);
      this.tone(c, t, out, 'sine', 150, 42, 0.16, 0.9);
      this.tone(c, t, out, 'square', 900, 300, 0.03, 0.12);
      // A brass case tinkling on the floor.
      this.tone(c, t + 0.32, out, 'triangle', 5200, 5000, 0.04, 0.03);
      this.tone(c, t + 0.41, out, 'triangle', 4800, 4700, 0.03, 0.02);
    });
  }

  /** Reloading: the empty magazine out, a full one in, the slide racked. */
  reload(): void {
    if (this.real('reload')) return;
    this.play((c, t, out) => {
      const click = (at: number, cut: number, vol: number, f: number): void => {
        this.noiseBurst(c, at, out, 0.035, cut, vol);
        this.tone(c, at, out, 'triangle', f, f * 0.8, 0.03, vol * 0.4);
      };
      click(t + 0.05, 3000, 0.22, 1400);
      click(t + 0.75, 2400, 0.3, 1100);
      click(t + 0.8, 4000, 0.15, 1800);
      click(t + 1.2, 3600, 0.25, 1500);
      click(t + 1.32, 4200, 0.28, 1900);
    });
  }

  /** The trigger on an empty gun. */
  dryFire(): void {
    if (this.real('dryFire')) return;
    this.play((c, t, out) => {
      this.noiseBurst(c, t, out, 0.03, 3600, 0.18);
      this.tone(c, t, out, 'triangle', 2100, 1900, 0.025, 0.05);
    });
  }

  /**
   * Work with the hands, one beat of it (see footTasks.ts: a beat every 0.8 s): a switch thrown, a
   * wheel that squeals round, a crank, a ratchet, a radio searching, cloth, digging.
   */
  work(kind: string, k: number): void {
    if (this.real(`work:${kind}`)) return;
    this.play((c, t, out) => {
      const v = 0.92 + Math.random() * 0.16;
      switch (kind) {
        case 'fuse': case 'panel':
          this.noiseBurst(c, t, out, 0.03, 3800 * v, 0.2);
          this.tone(c, t, out, 'triangle', 1500 * v, 1200, 0.03, 0.08);
          this.tone(c, t + 0.05, out, 'sine', 100, 100, 0.3, 0.05 + k * 0.08);
          if (Math.random() < 0.4) this.noiseBurst(c, t + 0.22, out, 0.05, 6500, 0.16);
          break;
        case 'valve': case 'winch':
          this.tone(c, t, out, 'sawtooth', 620 * v, 880 * v, 0.34, 0.025);
          this.tone(c, t + 0.02, out, 'sine', 1240 * v, 1700 * v, 0.3, 0.02);
          this.ring(c, t + 0.36, out, [410 * v, 1130 * v], 0.12, 0.05);
          break;
        case 'crank': case 'engine': case 'bike':
          for (const at of [0, 0.2, 0.4]) {
            this.noiseBurst(c, t + at, out, 0.09, 520 * v, 0.28);
            this.tone(c, t + at, out, 'triangle', 120 * v + k * 60, 70, 0.12, 0.26);
          }
          break;
        case 'pump':
          this.tone(c, t, out, 'sawtooth', 380 * v, 520 * v, 0.16, 0.03);
          this.noiseBurst(c, t + 0.2, out, 0.3, 900 + k * 700, 0.1 + k * 0.12);
          break;
        case 'radio':
          this.noiseBurst(c, t, out, 0.5, 2400 * v, 0.07);
          this.tone(c, t + 0.1, out, 'sine', 900 + Math.random() * 900, 500 + Math.random() * 900, 0.4, 0.025);
          break;
        case 'board':
          // Two taps to set the nail, then the blow that drives it.
          for (const [at, vol] of [[0, 0.22], [0.16, 0.26], [0.36, 0.5]] as const) {
            this.noiseBurst(c, t + at, out, 0.045, 2300 * v, vol);
            this.tone(c, t + at, out, 'triangle', (210 + k * 60) * v, 120, 0.07, vol * 0.7);
            this.ring(c, t + at, out, [2350 * v, 3600 * v], 0.05, vol * 0.07);
          }
          break;
        case 'brake':
          this.ring(c, t, out, [280 * v, 760 * v], 0.2, 0.06);
          this.noiseBurst(c, t + 0.12, out, 0.55, 4200, 0.12 + k * 0.1);
          break;
        case 'phone':
          this.tone(c, t, out, 'square', 440, 440, 0.18, 0.03);
          this.tone(c, t + 0.26, out, 'square', 480, 480, 0.18, 0.03);
          this.noiseBurst(c, t, out, 0.4, 2800, 0.04);
          break;
        case 'lamp':
          // A match struck on its box, and the hiss as it takes.
          this.noiseBurst(c, t, out, 0.07, 3400 * v, 0.2);
          this.noiseBurst(c, t + 0.07, out, 0.3, 6200 * v, 0.08);
          break;
        case 'rope': case 'bed': case 'stove': case 'grave':
          this.noiseBurst(c, t, out, 0.16, 1100 * v, 0.16);
          this.noiseBurst(c, t + 0.3, out, 0.12, 1700 * v, 0.1);
          break;
        case 'wire':
          this.ring(c, t, out, [1750 * v, 2900 * v], 0.09, 0.07);
          this.noiseBurst(c, t, out, 0.03, 5200, 0.18);
          break;
        default:
          this.ring(c, t, out, [330 * v, 760 * v, 1480 * v], 0.16, 0.06);
          this.noiseBurst(c, t, out, 0.05, 1900 * v, 0.2);
      }
    });
  }

  /** A temple bell struck, or a hand bell: a bright strike and a long hum. `near` 0..1. */
  bell(near = 1): void {
    if (this.real('bell', near)) return;
    this.play((c, t, out) => {
      this.ring(c, t, out, [312, 624, 937, 1402, 1890], 2.6, 0.075 * near);
      this.ring(c, t, out, [1250, 2510, 3340], 0.7, 0.04 * near);
      this.noiseBurst(c, t, out, 0.02, 4200, 0.16 * near);
    });
  }

  /**
   * One round of whatever is pulling the dead to it: a bell, a gong, a lorry's horn stuck on, a
   * gramophone, a wedding band from a loudspeaker. Gives the seconds until the next round.
   */
  lure(kind: string, near = 1, pan = 0): number {
    this.side = pan;
    const next = this.lureRound(kind, near);
    this.side = 0;
    return next;
  }

  private lureRound(kind: string, near: number): number {
    if (kind === 'gong') {
      this.play((c, t, out) => {
        this.ring(c, t, out, [98, 147, 233, 311, 467, 702], 3.4, 0.1 * near);
        this.ring(c, t + 0.03, out, [880, 1240, 1710], 1.1, 0.025 * near);
        this.noiseBurst(c, t, out, 0.05, 900, 0.3 * near);
      });
      return 2.4;
    }
    if (kind === 'panel') {
      this.play((c, t, out) => {
        for (const f of [311, 392, 466]) this.tone(c, t, out, 'sawtooth', f, f * 0.995, 1.25, 0.05 * near);
      });
      return 1.2;
    }
    if (kind === 'siren') {
      // An air-raid siren, winding up and down, with the rasp of the horn it comes out of.
      this.play((c, t, out) => {
        const o = c.createOscillator();
        const h = c.createOscillator();
        const g = c.createGain();
        const f = c.createBiquadFilter();
        o.type = 'sawtooth';
        h.type = 'square';
        for (const [q, k] of [[o, 1], [h, 0.5]] as const) {
          q.frequency.setValueAtTime(290 * k, t);
          q.frequency.linearRampToValueAtTime(640 * k, t + 1.9);
          q.frequency.linearRampToValueAtTime(290 * k, t + 3.9);
          q.connect(f);
          q.start(t);
          q.stop(t + 4);
        }
        f.type = 'bandpass';
        f.Q.value = 0.8;
        // Far away only the middle of it is left.
        f.frequency.value = 520 + 700 * near;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.13 * near, t + 0.12);
        g.gain.setValueAtTime(0.13 * near, t + 3.8);
        g.gain.linearRampToValueAtTime(0.0001, t + 3.98);
        f.connect(g).connect(out);
      });
      return 3.86;
    }
    if (kind === 'gramophone' || kind === 'speaker') {
      // A few bars of a slow waltz through a horn, or of a band's march; round and round.
      const waltz = kind === 'gramophone';
      const beat = waltz ? 0.42 : 0.24;
      const tune = waltz ? [0, 4, 7, 12, 11, 7, 9, 5, 9, 7, 4, 2] : [0, 0, 4, 7, 7, 4, 9, 7, 5, 4, 2, 4, 0, 7, 12, 12];
      const root = waltz ? 392 : 466;
      this.play((c, t, out) => {
        tune.forEach((n, i) => {
          const f = root * 2 ** (n / 12);
          const at = t + i * beat;
          this.tone(c, at, out, waltz ? 'triangle' : 'sawtooth', f, f * 0.998, beat * 0.95, (waltz ? 0.09 : 0.045) * near);
          if (!waltz) this.tone(c, at, out, 'square', f / 2, f / 2, beat * 0.8, 0.02 * near);
          if (i % (waltz ? 3 : 2) === 0) this.tone(c, at, out, 'triangle', root / 4, root / 4.1, beat * 0.9, 0.12 * near);
          else if (!waltz) this.noiseBurst(c, at, out, 0.06, 2600, 0.12 * near);
        });
        // The needle on the shellac.
        if (waltz) for (let i = 0; i < 14; i++) this.noiseBurst(c, t + Math.random() * tune.length * beat, out, 0.012, 5200, 0.07 * near);
      });
      return tune.length * beat;
    }
    this.bell(near);
    return 1.7;
  }

  /**
   * One of the dead with a name, heard by what it still carries. `first`: as it comes in, with a low
   * blow under it that is felt more than heard.
   */
  named(kind: Signature, pan: number, near: number, first = false): void {
    this.side = first ? pan * 0.6 : pan;
    this.play((c, t, out) => {
      const v = first ? 0.95 : 0.2 + near * 0.55;
      const at = t + (first ? 0.35 : 0);
      const air = c.createBiquadFilter();
      air.type = 'lowpass';
      air.frequency.value = first ? 5600 : 900 + near * near * 6200;
      // Small bright things are as easy to hear as heavy ones.
      const even = c.createGain();
      even.gain.value = { cornet: 1.5, bugle: 1.5, iron: 2.6, stone: 0.5, wood: 0.85, keys: 7, cycle: 5, whistle: 2.6, coins: 5, mask: 4.5, none: 1 }[kind];
      air.connect(even).connect(out);
      if (first) {
        this.tone(c, t, out, 'sine', 62, 26, 1.7, 0.38);
        this.tone(c, t, out, 'triangle', 93, 41, 1.1, 0.16);
        this.noiseBurst(c, t, out, 0.5, 260, 0.35);
        this.swell(c, t + 0.05, out, 'sawtooth', 73.4, 69.3, 2.2, 0.05, 420, 0.7);
        this.swell(c, t + 0.05, out, 'sawtooth', 77.8, 73.4, 2.2, 0.05, 420, 0.7);
      }
      // A wheeze of air through whatever it was, going flat as the breath gives out.
      const brass = (notes: ReadonlyArray<readonly [number, number, number]>, f: number, cut: number): void => {
        let b = at;
        for (const [n, sec, sag] of notes) {
          const f0 = f * 2 ** (n / 12);
          this.swell(c, b, air, 'sawtooth', f0, f0 * 2 ** (-sag / 12), sec, 0.085 * v, cut, 0.06);
          this.swell(c, b, air, 'square', f0 * 1.004, f0 * 2 ** (-(sag + 0.15) / 12), sec, 0.03 * v, cut * 0.8, 0.09);
          this.noiseBurst(c, b, air, sec * 0.5, 1700, 0.025 * v);
          b += sec * 0.92;
        }
      };
      if (kind === 'cornet') brass([[0, 0.3, 0], [4, 0.3, 0.2], [7, 0.34, 0.4], [4, 1.1, 2.6]], 349, 1500);
      else if (kind === 'bugle') brass([[0, 0.55, 0], [7, 0.9, 0.4], [7, 1.3, 3.4]], 233, 1200);
      else if (kind === 'iron') {
        // A tyre lever trailed over tarmac, catching.
        for (let i = 0; i < 9; i++) this.noiseBurst(c, at + i * 0.085 + Math.random() * 0.03, air, 0.07, 3200, 0.11 * v);
        for (const q of [0.02, 0.4, 0.74]) this.ring(c, at + q, air, [1180, 2630, 3910], 0.28, 0.022 * v);
      } else if (kind === 'stone') {
        // Two hundred pounds of silver dragged along a floor, then set down.
        for (let i = 0; i < 12; i++) this.noiseBurst(c, at + i * 0.08, air, 0.1, 520 + Math.random() * 300, 0.17 * v);
        this.tone(c, at + 1.04, air, 'sine', 96, 38, 0.3, 0.42 * v);
        this.ring(c, at + 1.04, air, [410, 873, 1390], 0.5, 0.04 * v);
      } else if (kind === 'wood') {
        for (const [q, k] of [[0, 1], [0.62, 0.8], [1.3, 1]] as const) {
          this.tone(c, at + q, air, 'triangle', 310, 150, 0.07, 0.24 * v * k);
          this.noiseBurst(c, at + q, air, 0.04, 1500, 0.2 * v * k);
        }
      } else if (kind === 'keys') {
        for (let i = 0; i < 8; i++) this.ring(c, at + i * 0.07 + Math.random() * 0.05, air, [2900 + Math.random() * 1500, 5200 + Math.random() * 1800], 0.12, 0.018 * v);
      } else if (kind === 'cycle') {
        // A bicycle's bell, thumbed twice.
        for (const q of [0, 0.42]) for (let i = 0; i < 5; i++) this.ring(c, at + q + i * 0.055, air, [2093, 4210, 5540], 0.35, 0.02 * v);
      } else if (kind === 'whistle') {
        // A pea whistle with no breath behind it.
        for (let i = 0; i < 11; i++) this.tone(c, at + i * 0.06, air, 'sine', 2250 - i * 45, 2120 - i * 48, 0.05, 0.05 * v * (1 - i / 14));
        this.noiseBurst(c, at, air, 0.75, 3600, 0.035 * v);
      } else if (kind === 'coins') {
        for (let i = 0; i < 6; i++) this.ring(c, at + i * i * 0.028, air, [3300 + (i % 3) * 420, 6100 + (i % 2) * 700], 0.16, 0.022 * v);
        this.noiseBurst(c, at + 0.9, air, 0.12, 700, 0.16 * v);
      } else if (kind === 'mask') {
        // Breath through a filter: in, held, out.
        for (const [q, sec, cut] of [[0, 0.75, 1500], [1.15, 1.05, 850]] as const) {
          for (let i = 0; i < 6; i++) this.noiseBurst(c, at + q + (i / 6) * sec, air, sec * 0.42, cut + i * 40, 0.075 * v * Math.sin(((i + 0.7) / 6.4) * Math.PI));
        }
        this.tone(c, at + 1.1, air, 'square', 210, 190, 0.03, 0.03 * v);
      }
    });
    this.side = 0;
  }

  /**
   * The hunt on foot (systems/hunt.ts): a stone let go and coming down, a blow nobody heard and one
   * that slid off, one of them calling the rest, a rush drawn up and run into a wall, a cry, a blow
   * struck at a sound, and petrol catching and going up.
   */
  hunt(kind: 'throw' | 'stone' | 'silent' | 'glance' | 'rally' | 'wind' | 'crash' | 'cry' | 'listen' | 'flail' | 'caught' | 'burst', pan = 0, near = 1): void {
    this.side = pan;
    this.play((c, t, out) => {
      const k = 0.25 + near * 0.75;
      if (this.layers(`hunt:${kind}`, c, t, out, k)) return;
      const v = 0.92 + Math.random() * 0.16;
      switch (kind) {
        case 'throw':
          this.noiseBurst(c, t, out, 0.13, 1900, 0.09);
          break;
        case 'stone':
          // It hits, skips twice and rolls.
          for (const [at, vol] of [[0, 1], [0.13, 0.55], [0.22, 0.3], [0.28, 0.18]] as const) {
            this.tone(c, t + at, out, 'triangle', 1650 * v - at * 900, 620, 0.045, 0.34 * vol * k);
            this.noiseBurst(c, t + at, out, 0.035, 5200, 0.3 * vol * k);
          }
          this.noiseBurst(c, t + 0.3, out, 0.28, 1500, 0.05 * k);
          break;
        case 'silent':
          this.tone(c, t, out, 'sine', 150 * v, 58, 0.12, 0.42);
          this.noiseBurst(c, t, out, 0.07, 620, 0.26);
          this.noiseBurst(c, t + 0.24, out, 0.2, 380, 0.16);
          break;
        case 'glance':
          this.ring(c, t, out, [1240 * v, 2310 * v, 3680 * v], 0.24, 0.1 * k);
          this.noiseBurst(c, t, out, 0.05, 4200, 0.24 * k);
          this.tone(c, t, out, 'triangle', 240, 120, 0.08, 0.2 * k);
          break;
        case 'rally':
          // Two throats, a little apart, rising.
          for (const [at, f] of [[0, 118], [0.09, 139]] as const) this.swell(c, t + at, out, 'sawtooth', f * v, f * 1.7 * v, 0.6, 0.12 * k, 900, 0.14);
          this.noiseBurst(c, t + 0.05, out, 0.5, 1100, 0.06 * k);
          break;
        case 'wind':
          // A foot raking the ground, and a breath drawn in through the teeth.
          for (let i = 0; i < 3; i++) this.noiseBurst(c, t + i * 0.24, out, 0.16, 760, 0.24 * k);
          this.swell(c, t, out, 'sawtooth', 52, 96, 0.8, 0.2 * k, 340, 0.45);
          break;
        case 'crash':
          this.tone(c, t, out, 'sine', 92, 30, 0.4, 0.75 * k);
          this.noiseBurst(c, t, out, 0.22, 1500, 0.6 * k);
          this.ring(c, t + 0.02, out, [310, 690, 1130], 0.5, 0.09 * k);
          this.shards(c, t + 0.05, out, 5, 0.4, 0.04 * k);
          break;
        case 'cry':
          for (const [f, d] of [[300, 0], [303.5, 0.02], [452, 0.05]] as const) this.swell(c, t + d, out, 'sawtooth', f * v, f * 1.32 * v, 1.15, 0.085 * k, 2100, 0.1);
          this.noiseBurst(c, t, out, 0.9, 2300, 0.07 * k);
          break;
        case 'listen':
          // Air through the nose, twice.
          for (const at of [0, 0.3]) this.noiseBurst(c, t + at, out, 0.14, 2600, 0.1 * k);
          break;
        case 'flail':
          for (const at of [0, 0.2, 0.42, 0.62]) this.noiseBurst(c, t + at, out, 0.13, 1300 + at * 500, 0.16 * k);
          break;
        case 'caught':
          this.noiseBurst(c, t, out, 0.5, 2400, 0.22 * k);
          for (let i = 0; i < 6; i++) this.noiseBurst(c, t + 0.2 + i * 0.2 + Math.random() * 0.06, out, 0.05, 3800, 0.09 * k);
          break;
        case 'burst':
          this.tone(c, t, out, 'sine', 74, 21, 1.3, 0.95 * k);
          this.tone(c, t, out, 'triangle', 128, 34, 0.5, 0.4 * k);
          this.noiseBurst(c, t, out, 0.14, 7000, 0.75 * k);
          this.noiseBurst(c, t + 0.02, out, 0.9, 900, 0.7 * k);
          this.noiseBurst(c, t + 0.25, out, 1.9, 340, 0.4 * k);
          this.shards(c, t + 0.25, out, 9, 1.1, 0.05 * k);
          for (const at of [0.5, 0.72, 0.9]) this.ring(c, t + at, out, [420 * v, 980, 1510], 0.22, 0.05 * k);
      }
    });
    this.side = 0;
  }

  /** Something a room or a field away. Nobody made it that he can see, and nothing comes of it. */
  far(kind: Far, pan: number): void {
    this.playOn(this.ambBus, (c, t, bus) => {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      p.connect(bus);
      const out = c.createBiquadFilter();
      out.type = 'lowpass';
      out.frequency.value = 1900;
      out.connect(p);
      // Off the walls, or back off the hill.
      const late = c.createDelay(0.5);
      late.delayTime.value = 0.21;
      const back = c.createGain();
      back.gain.value = 0.34;
      out.connect(late).connect(back).connect(late);
      back.connect(p);
      const r = Math.random();
      if (this.layers(`far:${kind}`, c, t, out)) { /* recorded */ }
      else if (kind === 'drip') for (let i = 0; i < 3; i++) this.tone(c, t + i * (0.5 + r * 0.3), out, 'sine', 1500 + r * 500, 900, 0.06, 0.12);
      else if (kind === 'metal') {
        this.ring(c, t, out, [187 + r * 60, 431 + r * 90, 902, 1377], 1.6, 0.05);
        this.noiseBurst(c, t, out, 0.05, 900, 0.16);
        if (r > 0.5) this.ring(c, t + 0.34, out, [205, 466, 955], 0.9, 0.03);
      } else if (kind === 'rail') {
        // Steel taking the weight of something, a long way down the line.
        this.swell(c, t, out, 'sawtooth', 74, 58, 2.6, 0.06, 420, 0.9);
        this.swell(c, t + 0.3, out, 'sawtooth', 312 + r * 40, 268, 1.7, 0.02, 1200, 0.5);
        this.ring(c, t + 2.2, out, [241, 622, 1190], 1.2, 0.035);
      } else if (kind === 'trolley') {
        // One wheel that needs oil. It rolls a little way, and stops.
        for (let i = 0; i < 5; i++) this.swell(c, t + i * 0.42, out, 'triangle', 1240 + (i % 2) * 90, 1420 + r * 120, 0.26, 0.035 * (1 - i * 0.13), 1900, 0.08);
        this.noiseBurst(c, t, out, 2.1, 420, 0.07);
      } else if (kind === 'door') {
        this.swell(c, t, out, 'sawtooth', 118, 176 + r * 40, 1.3, 0.045, 900, 0.25);
        this.swell(c, t + 0.1, out, 'square', 361, 498, 1.1, 0.012, 1500, 0.3);
        this.tone(c, t + 1.5, out, 'sine', 92, 44, 0.24, 0.24);
        this.noiseBurst(c, t + 1.5, out, 0.09, 520, 0.24);
      } else if (kind === 'monitor') {
        // Somebody's heart, still being counted. Then it is not.
        for (let i = 0; i < 4; i++) this.tone(c, t + i * 0.86, out, 'sine', 988, 984, 0.13, 0.05);
        this.swell(c, t + 3.44, out, 'sine', 988, 984, 2.4, 0.03, 1800, 0.05);
      } else if (kind === 'howl') {
        this.swell(c, t, out, 'triangle', 330 + r * 60, 560 + r * 50, 0.7, 0.045, 1300, 0.35);
        this.swell(c, t + 0.6, out, 'triangle', 552 + r * 50, 380, 1.9, 0.045, 1200, 0.1);
        if (r > 0.45) this.swell(c, t + 2.7, out, 'triangle', 410, 610, 1.4, 0.022, 1000, 0.4);
      } else if (kind === 'owl') {
        for (const [at, sec] of [[0, 0.24], [0.42, 0.18], [0.66, 0.6]] as const) this.swell(c, t + at, out, 'sine', 392 + r * 30, 372, sec, 0.07, 900, 0.06);
      } else if (kind === 'shutter') {
        for (const [at, k] of [[0, 1], [0.24, 0.6], [1.3 + r * 0.5, 0.9]] as const) {
          this.noiseBurst(c, t + at, out, 0.08, 1300, 0.22 * k);
          this.tone(c, t + at, out, 'triangle', 210, 120, 0.1, 0.13 * k);
        }
      } else if (kind === 'branch') {
        this.noiseBurst(c, t, out, 0.035, 1900, 0.35);
        this.noiseBurst(c, t + 0.06, out, 0.4, 900, 0.07);
        if (r > 0.4) this.noiseBurst(c, t + 0.8, out, 0.25, 700, 0.06);
      } else if (kind === 'bottle') {
        for (let i = 0; i < 9; i++) this.ring(c, t + i * 0.13 + i * i * 0.006, out, [1130 + (i % 3) * 60, 1710], 0.1, 0.028 * (1 - i / 11));
      } else if (kind === 'knock') {
        for (const at of [0, 0.42, 0.84]) {
          this.tone(c, t + at, out, 'sine', 168, 82, 0.1, 0.2);
          this.noiseBurst(c, t + at, out, 0.04, 800, 0.16);
        }
      } else if (kind === 'chime') {
        for (let i = 0; i < 4; i++) this.ring(c, t + i * 0.3 + Math.random() * 0.2, out, [1175 * [1, 1.125, 1.335, 1.5][Math.floor(Math.random() * 4)]!, 3110], 1.5, 0.018);
      } else if (kind === 'koel') {
        // The same two notes, each time a little higher and a little louder, and then nothing.
        const calls = 4 + Math.floor(r * 3);
        for (let i = 0; i < calls; i++) {
          const f = 760 * 1.06 ** i;
          this.swell(c, t + i * 0.78, out, 'sine', f, f * 1.12, 0.16, 0.03 + i * 0.006, 1800, 0.05);
          this.swell(c, t + i * 0.78 + 0.17, out, 'sine', f * 1.42, f * 1.6, 0.34, 0.034 + i * 0.007, 1800, 0.06);
        }
      } else if (kind === 'crow') {
        for (let i = 0; i < 3 + Math.floor(r * 2); i++) {
          const at = t + i * (0.42 + r * 0.12) + (i > 1 ? 0.35 : 0);
          this.swell(c, at, out, 'sawtooth', 610 + r * 70, 500, 0.24, 0.042, 1500, 0.04);
          this.noiseBurst(c, at, out, 0.2, 1300, 0.03);
        }
      } else {
        // A boat pulling at its rope.
        this.swell(c, t, out, 'sawtooth', 92, 136, 0.9, 0.05, 700, 0.3);
        this.swell(c, t + 1.1, out, 'sawtooth', 131, 88, 1.1, 0.04, 640, 0.35);
      }
      // The echo is let go once it has died away.
      window.setTimeout(() => p.disconnect(), 9000);
    });
  }

  /** Fists and shoulders on nailed planks, or the planks giving way. */
  boards(broke: boolean, pan: number, near: number): void {
    this.play((c, t, out) => {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(out);
      const v = 0.85 + Math.random() * 0.3;
      const vol = 0.25 + near * 0.55;
      if (this.layers(broke ? 'boards:break' : 'boards:hold', c, t, p, vol)) return;
      const thump = (at: number, k: number): void => {
        this.tone(c, t + at, p, 'sine', 128 * v, 52, 0.16, vol * k);
        this.noiseBurst(c, t + at, p, 0.08, 700 * v, vol * k * 0.8);
      };
      thump(0, 1);
      if (!broke) {
        if (Math.random() < 0.6) thump(0.17 + Math.random() * 0.12, 0.7);
        // A nail shifting in the wood.
        if (Math.random() < 0.4) this.tone(c, t + 0.1, p, 'sawtooth', 900 * v, 620 * v, 0.12, 0.02 * vol);
        return;
      }
      for (const at of [0.02, 0.09, 0.15, 0.27]) {
        this.noiseBurst(c, t + at, p, 0.09, 2600 * v, vol * 0.8);
        this.tone(c, t + at, p, 'triangle', 520 * v, 190, 0.07, vol * 0.35);
      }
      thump(0.3, 0.9);
      for (const at of [0.42, 0.55, 0.61]) this.ring(c, t + at, p, [420 * v, 990 * v], 0.12, 0.05 * vol);
    });
  }

  /** A rifle from the tower: the crack, and it rolling back off the hills. */
  farShot(): void {
    if (this.real('farShot')) return;
    this.play((c, t, out) => {
      this.noiseBurst(c, t, out, 0.05, 3400, 0.4);
      this.tone(c, t, out, 'triangle', 190, 60, 0.12, 0.25);
      for (const [at, vol] of [[0.12, 0.16], [0.34, 0.09], [0.66, 0.05]] as const) this.noiseBurst(c, t + at, out, 0.34, 620, vol);
    });
  }

  /** The lights going: a clunk, and everything that hummed winds down. */
  lightsOut(): void {
    this.play((c, t, out) => {
      this.noiseBurst(c, t, out, 0.08, 500, 0.6);
      this.tone(c, t, out, 'sine', 120, 28, 1.4, 0.3);
      this.tone(c, t + 0.03, out, 'sawtooth', 100, 22, 1.1, 0.05);
      for (let i = 0; i < 4; i++) this.noiseBurst(c, t + 0.1 + i * 0.13, out, 0.02, 6000, 0.08);
    });
  }

  /** And coming back: relays, then tubes catching one after another. */
  lightsOn(): void {
    this.play((c, t, out) => {
      this.noiseBurst(c, t, out, 0.05, 900, 0.5);
      this.tone(c, t + 0.05, out, 'sine', 50, 100, 0.7, 0.16);
      for (const at of [0.15, 0.24, 0.42, 0.5, 0.78]) {
        this.noiseBurst(c, t + at, out, 0.025, 7000, 0.12);
        this.tone(c, t + at, out, 'triangle', 2400, 2300, 0.03, 0.05);
      }
    });
  }

  /** A load picked up (a grunt of cloth and metal), or set down (the thud of its weight). */
  load(down: boolean): void {
    if (this.real(down ? 'unload' : 'load')) return;
    this.play((c, t, out) => {
      if (down) {
        this.noiseBurst(c, t, out, 0.14, 420, 0.5);
        this.tone(c, t, out, 'sine', 110, 48, 0.16, 0.5);
        this.ring(c, t + 0.03, out, [270, 610], 0.12, 0.03);
      } else {
        this.noiseBurst(c, t, out, 0.18, 1300, 0.18);
        this.noiseBurst(c, t + 0.12, out, 0.1, 700, 0.18);
      }
    });
  }

  /** A footstep on tile, concrete, gravel or water. `soft`: put down with care. */
  step(surface: 'tile' | 'concrete' | 'gravel' | 'water' | 'metal', soft = false): void {
    if (this.real(`step:${surface}`, (0.85 + Math.random() * 0.3) * (soft ? 0.35 : 1), soft ? 0.88 : 1)) return;
    this.play((c, t, out) => {
      // No two steps alike: each varies a little in brightness and weight, and lands heel then toe,
      // so a walk doesn't tick like a clock.
      const v = (0.85 + Math.random() * 0.3) * (soft ? 0.75 : 1);
      const w = (1.25 + Math.random() * 0.55) * (soft ? 0.35 : 1);
      const toe = 0.035 + Math.random() * 0.025;
      if (surface === 'tile') {
        this.noiseBurst(c, t, out, 0.05, 3200 * v, 0.12 * w);
        this.tone(c, t, out, 'triangle', 320 * v, 180, 0.05, 0.05 * w);
        this.noiseBurst(c, t + toe, out, 0.03, 4200 * v, 0.05 * w);
      } else if (surface === 'concrete') {
        this.noiseBurst(c, t, out, 0.07, 1400 * v, 0.16 * w);
        this.noiseBurst(c, t + toe, out, 0.04, 2600 * v, 0.06 * w);
      } else if (surface === 'metal') {
        // Steel plank or a rung: the boot, and the frame ringing a little after it.
        this.noiseBurst(c, t, out, 0.05, 1900 * v, 0.13 * w);
        this.ring(c, t + 0.004, out, soft ? [620 * v, 1510 * v] : [240 * v, 655 * v, 1130 * v], soft ? 0.16 : 0.24, 0.035 * w);
      } else if (surface === 'gravel') {
        for (const dt of [0, 0.018, 0.04, toe + 0.03]) this.noiseBurst(c, t + dt * v, out, 0.05, 2400 * v, 0.09 * w);
      } else {
        this.noiseBurst(c, t, out, 0.14, 900 * v, 0.14 * w);
        this.tone(c, t + 0.02, out, 'sine', 600 * v, 300, 0.1, 0.05 * w);
        // Water closing over the foot.
        this.noiseBurst(c, t + 0.09, out, 0.12, 1500 * v, 0.05 * w);
      }
    });
  }

  /** A weapon landing: a bat thocks, a machete slices, an axe chops. */
  hit(weapon: string): void {
    if (this.real(`hit:${weapon === 'machete' || weapon === 'axe' ? weapon : 'bat'}`)) return;
    this.play((c, t, out) => {
      const v = 0.9 + Math.random() * 0.2;
      if (weapon === 'machete') {
        this.noiseBurst(c, t, out, 0.12, 5200 * v, 0.3);
        this.tone(c, t, out, 'sawtooth', 1800 * v, 900, 0.08, 0.06);
        this.tone(c, t + 0.03, out, 'sine', 160 * v, 70, 0.14, 0.4);
      } else if (weapon === 'axe') {
        this.noiseBurst(c, t, out, 0.18, 900 * v, 0.7);
        this.tone(c, t, out, 'triangle', 140 * v, 50, 0.2, 0.3);
      } else {
        this.tone(c, t, out, 'triangle', 420 * v, 160, 0.09, 0.4);
        this.noiseBurst(c, t, out, 0.08, 1600 * v, 0.4);
      }
    });
  }

  /** Tyres squealing in a hard swerve. */
  squeal(): void {
    if (!this.gate('squeal', 0.45)) return;
    this.playOn(this.ambBus, (c, t, out) => {
      if (this.layers('squeal', c, t, out)) return;
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(1150, t);
      o.frequency.linearRampToValueAtTime(950, t + 0.35);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1900;
      bp.Q.value = 8;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      o.connect(bp).connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.4);
      this.noiseBurst(c, t, out, 0.3, 4000, 0.05);
    });
  }

  /**
   * True if the sound `key` may start now: the same effect can't restart within `gap` seconds.
   * Without it a burst of hits, coins or near misses in one frame stacked the same sound several
   * times over, a loud phasey smear on top of the music.
   */
  private gate(key: string, gap: number): boolean {
    const now = this.ctx?.currentTime ?? 0;
    const last = this.lastAt.get(key) ?? -Infinity;
    if (now - last < gap) return false;
    this.lastAt.set(key, now);
    return true;
  }

  private playOn(bus: GainNode | null, fn: (c: Ctx, t: number, out: AudioNode) => void): void {
    if (this._muted || !this.ctx || !bus || this.ctx.state !== 'running') return;
    try {
      fn(this.ctx, this.ctx.currentTime, bus);
    } catch {
      /* ignore */
    }
  }

  /** Where in the ears play() puts a sound just now, -1 left .. 1 right. */
  private side = 0;

  private play(fn: (c: Ctx, t: number, out: AudioNode) => void): void {
    if (this._muted || !this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    try {
      let out: AudioNode = this.sfxBus;
      if (this.side) {
        const p = this.ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, this.side));
        p.connect(out);
        out = p;
      }
      fn(this.ctx, this.ctx.currentTime, out);
    } catch {
      /* ignore */
    }
  }

  private tone(c: Ctx, t: number, out: AudioNode, type: OscillatorType, f0: number, f1: number, dur: number, vol: number): void {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /**
   * A tone that swells in over `attack` seconds, holds, and fades out, through a low-pass at
   * `cutoff`. For sounds heard from a distance, where tone()'s hard start would bark.
   */
  private swell(c: Ctx, t: number, out: AudioNode, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, cutoff: number, attack: number): void {
    const o = c.createOscillator();
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    f.Q.value = 0.5;
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.linearRampToValueAtTime(f1, t + dur);
    const a = Math.max(0.01, attack);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.setValueAtTime(vol, t + Math.max(a, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /**
   * A siren going past: one oscillator wailing between lo and hi every `period` seconds, fading
   * up as it nears and away as it goes, muffled by the buildings in between.
   */
  private wail(c: Ctx, t: number, out: AudioNode, dur: number, lo: number, hi: number, period: number, vol: number): void {
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(lo, t);
    for (let k = 0; k * period < dur; k++) {
      o.frequency.linearRampToValueAtTime(hi, t + k * period + period / 2);
      o.frequency.linearRampToValueAtTime(lo, t + (k + 1) * period);
    }
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.linearRampToValueAtTime(2200, t + dur * 0.45);
    f.frequency.linearRampToValueAtTime(800, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Struck metal: inharmonic partials, each ringing down on its own (higher ones die sooner). */
  private ring(c: Ctx, t: number, out: AudioNode, freqs: number[], dur: number, vol: number): void {
    const g = c.createGain();
    g.gain.value = vol;
    g.connect(out);
    freqs.forEach((f, i) => {
      const o = c.createOscillator();
      o.frequency.value = f;
      const e = c.createGain();
      const d = dur / (1 + i * 0.5);
      e.gain.setValueAtTime(1 / (1 + i * 0.4), t);
      e.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(e).connect(g);
      o.start(t);
      o.stop(t + d + 0.02);
    });
  }

  /** Glass and small debris: `n` short high pings scattered over `spread` seconds. */
  private shards(c: Ctx, t: number, out: AudioNode, n: number, spread: number, vol: number): void {
    for (let i = 0; i < n; i++) {
      const at = t + Math.pow(Math.random(), 1.6) * spread;
      const f = 2600 + Math.random() * 4200;
      this.tone(c, at, out, 'sine', f, f * 0.94, 0.04 + Math.random() * 0.06, vol * (1 - (at - t) / (spread * 1.3)));
    }
  }

  private noiseBurst(c: Ctx, t: number, out: AudioNode, dur: number, cutoff: number, vol: number): void {
    if (!this.noise) return;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t);
    s.stop(t + dur + 0.02);
  }
}

/** How far over full scale the ceiling still takes in. */
const CEILING_IN = 2.5;

/** The ceiling's curve: untouched up to 0.72 of full scale, then bending smoothly to stay under 1. */
export function softCeiling(n = 2049): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(n);
  const knee = 0.72;
  const left = 0.985 - knee;
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * CEILING_IN;
    const a = Math.abs(x);
    curve[i] = a <= knee ? x : Math.sign(x) * (knee + left * Math.tanh((a - knee) / left));
  }
  return curve;
}
