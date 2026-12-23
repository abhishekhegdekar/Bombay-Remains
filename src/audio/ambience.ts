import { hasClip, seamless } from './clips';
import type { Sfx } from './sfx';

/**
 * Background beds that run under everything else, made in code like the rest of the audio:
 * monsoon rain on the city, wind on the open road and the mountains, surf on the coast, and the
 * camp (people talking low, a generator, fires crackling). Each bed is a looped noise source
 * through its own filters, faded in and out; `set` picks the mix and the change is smoothed.
 */
export interface AmbienceMix {
  rain?: number;
  wind?: number;
  sea?: number;
  camp?: number;
  /** The city falling, heard from a way off: sirens, horns, people. Recorded only. */
  city?: number;
  /** Forest on the ghats: crickets, birds, water. Recorded only. */
  hills?: number;
  /** The air in a tunnel, or in a big building with the power off: a hollow drone, and water dripping. */
  deep?: number;
}

type Bed = keyof AmbienceMix;
const BEDS: Bed[] = ['rain', 'wind', 'sea', 'camp', 'city', 'hills', 'deep'];
/** Beds with a recording, and how loud it plays at 1. Until it has loaded, the bed made in code stands in. */
const RECORDED: Partial<Record<Bed, { file: string; level: number }>> = {
  sea: { file: 'bed/shore', level: 0.55 },
  camp: { file: 'bed/camp', level: 0.6 },
  city: { file: 'bed/city', level: 0.5 },
  hills: { file: 'bed/hills', level: 0.5 },
};

/** Loudness of each bed at 1, before the Background slider. */
const LEVEL: Record<Bed, number> = { rain: 0.1, wind: 0.09, sea: 0.12, camp: 0.16, city: 1, hills: 1, deep: 0.08 };

export class Ambience {
  private gains: Partial<Record<Bed, GainNode>> = {};
  private key = '';
  /** The mix last set, for tests. */
  get mixKey(): string {
    return this.key;
  }
  private started = false;
  /** Each bed's sound made in code, so a recording can take its place. */
  private readonly inner: Partial<Record<Bed, GainNode>> = {};
  private readonly asked = new Set<Bed>();
  /** Beds wired to the output now. A silent bed is cut off, so its noise loops and filters stop running. */
  private readonly live = new Set<Bed>();
  private readonly offTimers: Partial<Record<Bed, number>> = {};
  private out: AudioNode | null = null;

  constructor(private readonly sfx: Sfx) {}

  /** Fades to this mix (0..1 per bed; missing beds fade out). Cheap to call every frame. */
  set(mix: AmbienceMix): void {
    const key = BEDS.map((b) => (mix[b] ?? 0).toFixed(2)).join(',');
    if (key === this.key) return;
    const c = this.sfx.context;
    const out = this.sfx.ambOut;
    if (!c || !out) return;
    try {
      if (!this.started) this.build(c, out);
      this.key = key;
      const t = c.currentTime;
      for (const b of BEDS) {
        const g = this.gains[b];
        if (!g) continue;
        const want = (mix[b] ?? 0) * LEVEL[b];
        g.gain.setTargetAtTime(want, t, 0.8);
        this.wire(b, g, want > 0);
        if (want > 0) this.useRecording(c, b, g);
      }
    } catch {
      /* audio never breaks the game */
    }
  }

  /** Swaps a bed's sound made in code for its recording, the first time the bed is heard. */
  private useRecording(c: AudioContext, b: Bed, bed: GainNode): void {
    const r = RECORDED[b];
    if (!r || this.asked.has(b) || !hasClip(r.file)) return;
    this.asked.add(b);
    void this.sfx.clips.load(c, r.file).then((buf) => {
      if (!buf) return;
      const src = c.createBufferSource();
      src.buffer = seamless(c, buf);
      src.loop = true;
      const g = c.createGain();
      const t = c.currentTime;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(r.level / LEVEL[b], t + 1.5);
      src.connect(g).connect(bed);
      src.start(t);
      const old = this.inner[b];
      if (!old) return;
      old.gain.linearRampToValueAtTime(0, t + 1.5);
      window.setTimeout(() => old.disconnect(), 1700);
    }).catch(() => undefined);
  }

  /**
   * Connects a bed while it is heard; once it has faded (five time constants), disconnects it.
   * Web Audio only runs nodes that feed the output, so a silent bed then costs nothing.
   */
  private wire(b: Bed, g: GainNode, on: boolean): void {
    window.clearTimeout(this.offTimers[b]);
    if (on) {
      if (!this.live.has(b) && this.out) {
        g.connect(this.out);
        this.live.add(b);
      }
      return;
    }
    if (!this.live.has(b)) return;
    this.offTimers[b] = window.setTimeout(() => {
      try {
        g.disconnect();
      } catch {
        /* already off */
      }
      this.live.delete(b);
    }, 4200);
  }

  private build(c: AudioContext, out: AudioNode): void {
    this.out = out;
    this.started = true;
    const sr = c.sampleRate;
    // Four seconds of noise, so the loop never sounds like a loop.
    const len = Math.floor(sr * 4);
    const white = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = white.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    // Brown noise for wind and surf: a slow random walk.
    const brown = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = brown.getChannelData(ch);
      let v = 0;
      for (let i = 0; i < len; i++) {
        v = (v + (Math.random() * 2 - 1) * 0.02) * 0.998;
        d[i] = v * 3.5;
      }
    }
    // Fire crackle: silence with sparse sharp pops.
    const crackle = c.createBuffer(1, len, sr);
    {
      const d = crackle.getChannelData(0);
      for (let k = 0; k < 90; k++) {
        const at = Math.floor(Math.random() * (len - 400));
        const n = 40 + Math.floor(Math.random() * 300);
        const amp = 0.3 + Math.random() * 0.7;
        for (let i = 0; i < n; i++) d[at + i] = (Math.random() * 2 - 1) * amp * Math.pow(1 - i / n, 3);
      }
    }
    const loop = (buf: AudioBuffer): AudioBufferSourceNode => {
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.loopStart = 0;
      s.start(c.currentTime + Math.random() * 0.05, Math.random() * 3);
      return s;
    };
    const filter = (type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode => {
      const n = c.createBiquadFilter();
      n.type = type;
      n.frequency.value = f;
      n.Q.value = q;
      return n;
    };
    const lfo = (rate: number, depth: number, target: AudioParam): void => {
      const o = c.createOscillator();
      o.frequency.value = rate;
      const g = c.createGain();
      g.gain.value = depth;
      o.connect(g).connect(target);
      o.start();
    };
    const bed = (b: Bed): GainNode => {
      const g = c.createGain();
      g.gain.value = 0;
      // Connected when the bed is first asked for (see wire).
      this.gains[b] = g;
      const inner = c.createGain();
      inner.connect(g);
      this.inner[b] = inner;
      return inner;
    };
    bed('city');
    bed('hills');

    // Rain, in layers, kept soft: the far wash of rain on the whole city (a band of noise with
    // the harsh top taken off), a low rumble under it, and close drops, each a short ping at its
    // own pitch scattered left and right. It breathes with slow gusts instead of hissing flat.
    // (It used to be a full-band hiss from 0.9 to 7 kHz with a loud patter: harsh and tiring.)
    const rain = bed('rain');
    const breath = c.createGain();
    breath.gain.value = 0.85;
    lfo(0.06, 0.15, breath.gain);
    breath.connect(rain);
    const wash = c.createGain();
    wash.gain.value = 0.55;
    loop(white).connect(filter('highpass', 380)).connect(filter('lowpass', 2600)).connect(filter('peaking', 1200, 0.6)).connect(wash).connect(breath);
    const rumble = c.createGain();
    rumble.gain.value = 0.35;
    loop(brown).connect(filter('lowpass', 320)).connect(rumble).connect(breath);
    const drops = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = drops.getChannelData(ch);
      for (let k = 0; k < 260; k++) {
        const at = Math.floor(Math.random() * (len - 800));
        const f = 1400 + Math.random() * 2600;
        const n = 120 + Math.floor(Math.random() * 500);
        const amp = 0.12 + Math.random() * 0.35;
        for (let i = 0; i < n; i++) d[at + i] = Math.sin((i / sr) * f * Math.PI * 2) * amp * Math.pow(1 - i / n, 4);
      }
    }
    const near = c.createGain();
    near.gain.value = 0.3;
    loop(drops).connect(filter('lowpass', 5200)).connect(near).connect(breath);

    // Wind: brown noise through a band that drifts, gusting slowly.
    const wind = bed('wind');
    const wf = filter('bandpass', 420, 0.9);
    lfo(0.07, 160, wf.frequency);
    const gust = c.createGain();
    gust.gain.value = 0.7;
    lfo(0.11, 0.3, gust.gain);
    loop(brown).connect(wf).connect(gust).connect(wind);

    // Surf: low swells every seven seconds or so, with a wash of foam on top.
    const sea = bed('sea');
    const swell = c.createGain();
    swell.gain.value = 0.55;
    lfo(0.14, 0.45, swell.gain);
    loop(brown).connect(filter('lowpass', 700)).connect(swell).connect(sea);
    const foam = c.createGain();
    foam.gain.value = 0.18;
    lfo(0.14, 0.16, foam.gain);
    loop(white).connect(filter('bandpass', 2400, 0.6)).connect(foam).connect(sea);

    // The camp: people talking low (noise through a voice band that wanders), the generator's hum,
    // and fires crackling.
    const camp = bed('camp');
    const talk = filter('bandpass', 520, 3);
    lfo(0.9, 140, talk.frequency);
    const talkG = c.createGain();
    talkG.gain.value = 0.7;
    lfo(2.3, 0.35, talkG.gain);
    loop(white).connect(talk).connect(talkG).connect(camp);
    const hum = c.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 50;
    const humG = c.createGain();
    humG.gain.value = 0.08;
    hum.connect(filter('lowpass', 180)).connect(humG).connect(camp);
    hum.start();
    const fire = c.createGain();
    fire.gain.value = 0.6;
    loop(crackle).connect(filter('highpass', 600)).connect(fire).connect(camp);

    // Underground, or a dead building: air moving through a long hollow, two low notes that beat
    // slowly against each other, and drips with their own echo.
    const deep = bed('deep');
    const hollow = filter('bandpass', 138, 5);
    lfo(0.05, 26, hollow.frequency);
    const hollowG = c.createGain();
    hollowG.gain.value = 1.5;
    loop(brown).connect(hollow).connect(hollowG).connect(deep);
    for (const f of [48, 48.7]) {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = c.createGain();
      g.gain.value = 0.28;
      o.connect(g).connect(deep);
      o.start();
    }
    const drip = c.createBuffer(2, sr * 9, sr);
    for (let k = 0; k < 5; k++) {
      const at0 = (0.6 + k * 1.6 + Math.random() * 0.9) * sr;
      const f = 1050 + Math.random() * 900;
      const side = Math.random();
      for (let echo = 0; echo < 5; echo++) {
        const at = Math.floor(at0 + echo * sr * (0.17 + side * 0.05));
        const amp = 0.34 * 0.48 ** echo;
        for (let ch = 0; ch < 2; ch++) {
          const d = drip.getChannelData(ch);
          const pan = ch === (echo % 2) ? 1 : 0.45;
          for (let i = 0; i < 1500 && at + i < d.length; i++) d[at + i] = d[at + i]! + Math.sin((i / sr) * f * (1 + i / 5200) * Math.PI * 2) * amp * pan * (1 - i / 1500) ** 3;
        }
      }
    }
    loop(drip).connect(filter('lowpass', 2600)).connect(deep);
  }
}
