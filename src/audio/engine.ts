/**
 * Engine and road sounds for every ride, made in code with Web Audio (no recordings).
 *
 * An engine is a pitched tone (the exhaust note) shaped by a pulse at the firing rate, through a
 * low-pass that opens as it revs. Each ride has its own voice: the auto's two-stroke putter, a
 * scooter's buzz, a 350's thump, a sports bike's howl, a petrol hatch's hum, a diesel's rumble
 * and clatter, the e-rickshaw's whine. Under it, tyre roar that grows with speed (a hiss on wet
 * roads), and a misfire when the engine is badly damaged.
 */

export type EngineKind = 'twostroke' | 'scooter' | 'single' | 'sport' | 'petrol' | 'diesel' | 'electric';

export interface EngineVoice {
  kind: EngineKind;
  /** Exhaust note at idle and at full revs, Hz. */
  idle: number;
  top: number;
  /** Firing pulses per second at idle and full revs (the putter or thump). */
  pulseIdle: number;
  pulseTop: number;
  /** How hard the pulse chops the note, 0 smooth to 1 choppy. */
  pulseDepth: number;
  /** Low-pass at idle and full revs, Hz. */
  lpIdle: number;
  lpTop: number;
  wave: OscillatorType;
  /** A sub-octave under the note for weight, 0..1. */
  sub: number;
  /** Diesel injector clatter (noise ticking with the pulse), 0..1. */
  clatter: number;
  /** Overall loudness. */
  level: number;
}

/**
 * Each ride's engine. Two-wheelers rev higher; diesels sit low and clatter. The filter tops stay
 * under about 1.5 kHz: above that a sawtooth's buzz sits right in the music's melody and grates
 * when the revs climb.
 */
export const ENGINES: Record<string, EngineVoice> = {
  auto: { kind: 'twostroke', idle: 38, top: 72, pulseIdle: 9, pulseTop: 23, pulseDepth: 0.45, lpIdle: 240, lpTop: 520, wave: 'sawtooth', sub: 0.5, clatter: 0, level: 0.07 },
  eauto: { kind: 'electric', idle: 150, top: 420, pulseIdle: 0, pulseTop: 0, pulseDepth: 0, lpIdle: 900, lpTop: 1100, wave: 'sine', sub: 0, clatter: 0, level: 0.022 },
  scooter: { kind: 'scooter', idle: 62, top: 150, pulseIdle: 16, pulseTop: 46, pulseDepth: 0.35, lpIdle: 500, lpTop: 950, wave: 'sawtooth', sub: 0.2, clatter: 0, level: 0.06 },
  bike: { kind: 'single', idle: 34, top: 78, pulseIdle: 6, pulseTop: 15, pulseDepth: 0.75, lpIdle: 200, lpTop: 520, wave: 'square', sub: 0.7, clatter: 0, level: 0.075 },
  sportsbike: { kind: 'sport', idle: 90, top: 320, pulseIdle: 30, pulseTop: 110, pulseDepth: 0.2, lpIdle: 700, lpTop: 1500, wave: 'sawtooth', sub: 0.3, clatter: 0, level: 0.06 },
  hatch: { kind: 'petrol', idle: 46, top: 120, pulseIdle: 24, pulseTop: 64, pulseDepth: 0.15, lpIdle: 300, lpTop: 760, wave: 'sawtooth', sub: 0.4, clatter: 0, level: 0.055 },
  cab: { kind: 'petrol', idle: 40, top: 98, pulseIdle: 20, pulseTop: 52, pulseDepth: 0.22, lpIdle: 260, lpTop: 660, wave: 'sawtooth', sub: 0.5, clatter: 0, level: 0.058 },
  jeep: { kind: 'petrol', idle: 34, top: 84, pulseIdle: 14, pulseTop: 40, pulseDepth: 0.3, lpIdle: 220, lpTop: 600, wave: 'square', sub: 0.6, clatter: 0, level: 0.065 },
  suv: { kind: 'diesel', idle: 30, top: 72, pulseIdle: 13, pulseTop: 36, pulseDepth: 0.3, lpIdle: 180, lpTop: 520, wave: 'sawtooth', sub: 0.8, clatter: 0.5, level: 0.07 },
  van: { kind: 'diesel', idle: 34, top: 80, pulseIdle: 14, pulseTop: 38, pulseDepth: 0.32, lpIdle: 200, lpTop: 560, wave: 'sawtooth', sub: 0.7, clatter: 0.7, level: 0.068 },
  rig: { kind: 'diesel', idle: 27, top: 66, pulseIdle: 12, pulseTop: 33, pulseDepth: 0.35, lpIdle: 170, lpTop: 480, wave: 'sawtooth', sub: 0.9, clatter: 0.6, level: 0.075 },
};

/** The note, firing rate and filter for a voice at revs `k` (0 idle, 1 full). */
export function engineAt(v: EngineVoice, k: number): { note: number; pulse: number; lp: number } {
  const r = Math.max(0, Math.min(1, k));
  return { note: v.idle + (v.top - v.idle) * r, pulse: v.pulseIdle + (v.pulseTop - v.pulseIdle) * r, lp: v.lpIdle + (v.lpTop - v.lpIdle) * r };
}

/** Tyre roar for a speed share (0 stopped, 1 flat out): level and the band it sits in. */
export function roadAt(speedK: number, wet: boolean): { level: number; band: number } {
  const s = Math.max(0, Math.min(1, speedK));
  return { level: s < 0.02 ? 0 : (wet ? 0.05 : 0.03) * Math.sqrt(s), band: (wet ? 2600 : 700) + s * (wet ? 1800 : 900) };
}

interface Nodes {
  osc: OscillatorNode;
  sub: OscillatorNode;
  subGain: GainNode;
  lfo: OscillatorNode;
  lfoDepth: GainNode;
  filter: BiquadFilterNode;
  am: GainNode;
  clatter: GainNode;
  clatterSrc: AudioBufferSourceNode;
  gain: GainNode;
  road: GainNode;
  roadFilter: BiquadFilterNode;
  roadSrc: AudioBufferSourceNode;
}

/** One running engine and its road noise. Built when first needed; voices switch in place. */
export class EngineSound {
  private n: Nodes | null = null;
  private voice: EngineVoice = ENGINES.auto!;
  private level = -1;
  private roadLevel = -1;
  private misfireAt = 0;

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly noise: AudioBuffer | null) {}

  private build(): Nodes {
    const c = this.ctx;
    const osc = c.createOscillator();
    const sub = c.createOscillator();
    sub.type = 'square';
    const subGain = c.createGain();
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    // A gentle slope. A resonant one (Q 3) whistled as it swept up with the revs.
    filter.Q.value = 0.7;
    const am = c.createGain();
    am.gain.value = 0.5;
    const lfo = c.createOscillator();
    // A rounded pulse: a square one chopped the note into a harsh buzz at high firing rates.
    lfo.type = 'sine';
    const lfoDepth = c.createGain();
    lfo.connect(lfoDepth).connect(am.gain);
    const gain = c.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    sub.connect(subGain).connect(filter);
    filter.connect(am).connect(gain).connect(this.out);
    // Diesel clatter: high noise chopped by the same firing pulse.
    const clatterSrc = c.createBufferSource();
    const clatter = c.createGain();
    clatter.gain.value = 0;
    if (this.noise) {
      clatterSrc.buffer = this.noise;
      clatterSrc.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3200;
      bp.Q.value = 2;
      const chop = c.createGain();
      chop.gain.value = 0;
      lfo.connect(chop.gain);
      clatterSrc.connect(bp).connect(chop).connect(clatter).connect(gain);
      clatterSrc.start();
    }
    // Tyre roar: noise through a band-pass that climbs with speed.
    const roadSrc = c.createBufferSource();
    const roadFilter = c.createBiquadFilter();
    roadFilter.type = 'bandpass';
    roadFilter.Q.value = 0.8;
    const road = c.createGain();
    road.gain.value = 0;
    if (this.noise) {
      roadSrc.buffer = this.noise;
      roadSrc.loop = true;
      roadSrc.connect(roadFilter).connect(road).connect(this.out);
      roadSrc.start();
    }
    osc.start();
    sub.start();
    lfo.start();
    return { osc, sub, subGain, lfo, lfoDepth, filter, am, clatter, clatterSrc, gain, road, roadFilter, roadSrc };
  }

  /**
   * Call every frame. `id` picks the ride's voice, `k` is revs (0 idle to 1), `speedK` the share of
   * top speed for tyre roar, `wet` for rain, `health` 1 healthy to 0 nearly dead (it misfires).
   */
  update(on: boolean, id: string, k: number, speedK: number, wet: boolean, health: number): void {
    const n = (this.n ??= this.build());
    const t = this.ctx.currentTime;
    const v = ENGINES[id] ?? ENGINES.auto!;
    if (v !== this.voice) {
      this.voice = v;
      this.level = -1;
    }
    n.osc.type = v.wave;
    const e = engineAt(v, k);
    // Revs glide rather than jump, so a gear change or a tap of the throttle doesn't yelp.
    n.osc.frequency.setTargetAtTime(e.note, t, 0.2);
    n.sub.frequency.setTargetAtTime(e.note / 2, t, 0.2);
    n.subGain.gain.setTargetAtTime(v.sub, t, 0.1);
    n.lfo.frequency.setTargetAtTime(Math.max(0.01, e.pulse), t, 0.2);
    n.lfoDepth.gain.setTargetAtTime(v.pulseDepth, t, 0.1);
    n.filter.frequency.setTargetAtTime(e.lp, t, 0.25);
    n.clatter.gain.setTargetAtTime(v.clatter * (0.6 + 0.4 * (1 - k)), t, 0.1);
    // A badly damaged engine coughs: the note drops out for a beat now and then.
    let level = on ? v.level : 0;
    if (on && health < 0.34 && t >= this.misfireAt) {
      this.misfireAt = t + 0.6 + Math.random() * 1.4;
      n.gain.gain.setTargetAtTime(v.level * 0.15, t, 0.01);
      n.gain.gain.setTargetAtTime(v.level, t + 0.09, 0.03);
      this.level = v.level;
    } else if (level !== this.level) {
      this.level = level;
      n.gain.gain.setTargetAtTime(level, t, on ? 0.3 : 0.12);
    }
    const r = roadAt(on ? speedK : 0, wet);
    n.roadFilter.frequency.setTargetAtTime(r.band, t, 0.2);
    if (Math.abs(r.level - this.roadLevel) > 0.001) {
      this.roadLevel = r.level;
      n.road.gain.setTargetAtTime(r.level, t, 0.25);
    }
  }
}
