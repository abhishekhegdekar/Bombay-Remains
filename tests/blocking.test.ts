import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CAMP_ORDER, campaignNodes, ending, type Line, type Scene } from '../src/data/campaign';
import { BEATS, type Beat, type BeatName, type Mark } from '../src/render3d/blocking';
import { COMPANY, type Company, type CompanyName } from '../src/render3d/company';
import { NightRide } from '../src/render3d/nightRide';
import { StoryStage } from '../src/render3d/stage';
import { pickShot, moodOf, type Shot } from '../src/systems/staging';

// The picture itself is not looked at here, only who is where.
vi.mock('../src/render3d/post', async (real) => ({ ...(await real<object>()), present: () => undefined }));
vi.mock('../src/render3d/warm', async (real) => ({ ...(await real<object>()), warmScene: () => undefined }));

interface Stop { road: string; place: string; scene: Scene }

const stops: Stop[] = CAMP_ORDER.flatMap((road) =>
  campaignNodes(road).flatMap((n) => (n.kind === 'scene' ? [{ road, place: n.place, scene: n.scene }] : [])));
/** The last scene of each road, at its fullest and its emptiest. Lines with a flag are all in it. */
const endings: Stop[] = CAMP_ORDER.flatMap((road) => [3, 0].map((helpers) => {
  const jobs = helpers ? ['note', 'lights', 'chotu', 'tower', 'medicine', 'signal', 'road'] : [];
  const e = ending(helpers, 0, road, helpers ? ['Sunita'] : [], jobs, helpers ? 99 : 0);
  return { road, place: e.title, scene: { bg: 'camp', company: 'home', lines: e.lines } as Scene };
}));
const company = (s: Scene): Company => (s.company ? COMPANY[s.company as CompanyName] : {});
const beatOf = (l: Line): Beat | null => (l.beat ? BEATS[l.beat as BeatName] : null);
/** Told only once, however many roads it is told on. */
const once = (list: Stop[]): Stop[] => {
  const seen = new Set<string>();
  return list.filter((s) => {
    const k = `${s.scene.bg}|${s.scene.company}|${s.scene.lines.map((l) => l.text).join('|')}`;
    return !seen.has(k) && !!seen.add(k);
  });
};

describe('the picture and the words of a scene', () => {
  it('use every beat there is, and bring on only people who are at the stop', () => {
    const used = new Set<string>();
    for (const { place, scene } of [...stops, ...endings]) {
      const people = Object.keys(company(scene).people ?? {});
      for (const l of [...scene.lines, ...(scene.choice?.options.flatMap((o) => o.reply ?? []) ?? [])]) {
        if (!l.beat) continue;
        used.add(l.beat);
        const b = beatOf(l);
        expect(b, `${place}: ${l.beat}`).toBeTruthy();
        for (const n of Object.keys(b!.others ?? {})) expect(people, `${place}: ${l.beat} brings ${n}`).toContain(n);
        // Whoever speaks in a beat is in its picture.
        const own = l.who === 'raj' || l.who === 'tanvi' || l.who === 'lara' ? b![l.who] : undefined;
        expect(own, `${place}: ${l.who} speaks out of the picture in ${l.beat}`).not.toBeNull();
      }
    }
    expect([...used].sort()).toEqual(Object.keys(BEATS).sort());
    const met = new Set([...stops, ...endings].map((s) => s.scene.company).filter(Boolean));
    expect([...met].sort()).toEqual(Object.keys(COMPANY).sort());
  });

  it('show what the words name', () => {
    const has = (s: Scene, prop: string): boolean => (company(s).props as readonly string[] | undefined ?? []).includes(prop);
    const count = (s: Scene): number => Object.keys(company(s).people ?? {}).length;
    const told: [RegExp, string, (s: Scene, l: Line) => boolean][] = [
      [/six men/i, 'six men', (s) => count(s) >= 6],
      [/My two nursing students/, 'the students', (s) => s.company === 'students'],
      [/bullock/i, 'the bullock', (s, l) => l.beat === 'patil' || s.bg === 'farm' || l.who !== 'narrator'],
      [/a dog too! Look, a little white one/, 'the white dog', (s) => has(s, 'whiteDog')],
      [/asleep with her head on Sheru/, 'Lara asleep on Sheru', (s, l) => s.bg === 'ride' && l.beat === 'dozing'],
      [/overtake/, 'the car that overtakes', (s, l) => s.bg === 'ride' && l.beat === 'flash'],
      [/Those are eyes/, 'the eyes', (s, l) => s.bg === 'ride' && l.beat === 'eyes'],
    ];
    const met = new Set<string>();
    for (const { place, scene } of stops) for (const l of scene.lines) for (const [re, what, ok] of told) {
      if (!re.test(l.text)) continue;
      met.add(what);
      expect(ok(scene, l), `${place}: "${l.text}" without ${what}`).toBe(true);
    }
    expect([...met].sort()).toEqual(told.map((t) => t[1]).sort());
  });

  it('bring each of the last night to the fence on the line that names them', () => {
    const muster = Object.keys(COMPANY.muster.people);
    for (const { place, scene } of stops.filter((s) => s.scene.company === 'muster')) {
      const came = new Set<string>();
      for (const l of scene.lines) {
        const others = Object.keys(beatOf(l)?.others ?? {});
        for (const n of others) came.add(n);
        for (const n of muster) {
          if (l.who !== 'narrator' || !new RegExp(`\\b${n}\\b`).test(l.text)) continue;
          expect(came.has(n) || !l.beat, `${place}: "${l.text}" does not show ${n}`).toBe(true);
        }
      }
      expect(came.size, place).toBeGreaterThan(8);
    }
  });

  it('show everybody the ending names, on the line that says what became of them', () => {
    let named = 0;
    for (const { place, scene } of endings) for (const l of scene.lines) {
      if (l.if && /^(gave|left|saved|gang|boat|boats|latha|sonali|vastad|nair|baban|lamp|rope)/.test(l.if)) expect(l.beat, `${place}: "${l.text}" has no picture`).toBeTruthy();
      const people = COMPANY.home.people as Readonly<Record<string, unknown>>;
      const came = Object.keys(beatOf(l)?.others ?? {});
      if (!came.length) continue;
      named++;
      for (const n of came) expect(people[n], `${place}: ${n}`).toBeTruthy();
    }
    expect(named).toBeGreaterThan(40);
  });

  it('put nobody inside anybody else, on any line of any scene', () => {
    const gl = { shadowMap: { enabled: false }, toneMappingExposure: 1, domElement: { width: 1280, height: 720 }, render: () => undefined } as unknown as THREE.WebGLRenderer;
    type Actor = { who: string; extra?: string; name?: string; fig: { root: THREE.Group }; mark?: Mark | null };
    const close: string[] = [];
    let pairs = 0;
    for (const { place, scene } of once([...stops, ...endings.filter((s) => s.road === 'north')].filter((s) => s.scene.bg !== 'ride' && s.scene.lines.some((l) => l.beat)))) {
      const stage = new StoryStage(gl);
      const named = scene.lines.find((l) => l.who === 'survivor')?.name ?? null;
      stage.resize(1280, 720);
      stage.build(scene.bg, scene.time ?? 'day', { dog: true, survivor: named, crew: 2, place, company: scene.company as CompanyName, beats: scene.lines.flatMap((l) => (l.beat as BeatName | undefined) ?? []) });
      let last: Shot = 'wide';
      scene.lines.forEach((l, i) => {
        const mood = moodOf(l);
        last = l.enter ? 'wide' : pickShot(i, l.who, mood, last);
        stage.speak(l.who, mood, last, l.act, l.text, l.beat as BeatName | undefined, l.name);
        const b = beatOf(l);
        if (!b || b.hug || l.act === 'hug') return;
        // Long enough for whoever is running to have got there.
        for (let k = 0; k < 70; k++) stage.draw(0.1);
        const here = (stage as unknown as { actors: Actor[] }).actors.filter((a) => a.fig.root.visible);
        for (let p = 0; p < here.length; p++) for (let q = p + 1; q < here.length; q++) {
          const [u, v] = [here[p]!, here[q]!];
          pairs++;
          const d = Math.hypot(u.fig.root.position.x - v.fig.root.position.x, u.fig.root.position.z - v.fig.root.position.z);
          if (d < 0.38) close.push(`${place} [${l.beat}]: ${u.extra ?? u.who} and ${v.extra ?? v.who}, ${d.toFixed(2)} m`);
        }
      });
      stage.dispose();
    }
    expect(pairs).toBeGreaterThan(300);
    expect(close).toEqual([]);
  }, 120_000);
});

describe('the night drive', () => {
  const ride = (): { r: NightRide; car: THREE.Object3D } => {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const r = new NightRide(new THREE.Scene(), mat, new THREE.MeshBasicMaterial(), undefined, 'coast', { top: '#8090c0', low: '#141826', ground: '#0c0c10', night: true });
    return { r, car: r.overtaking };
  };

  it('is told in the moving SUV on all three roads, in the order things happen', () => {
    const drives = stops.filter((s) => s.scene.bg === 'ride');
    expect(drives.map((s) => s.road)).toEqual([...CAMP_ORDER]);
    for (const { scene } of drives) {
      expect(scene.lines.flatMap((l) => l.beat ?? [])).toEqual(['highway', 'dozing', 'flash', 'taped', 'pressed', 'glass', 'growl', 'eyes']);
    }
  });

  it('lets the other car come past without touching the SUV', () => {
    const { r, car } = ride();
    let ahead = false;
    let before = Infinity;
    for (const beat of ['flash', 'taped', 'pressed', 'glass'] as const) {
      r.line('narrator', beat, () => 'neutral');
      for (let t = 0; t < 12; t += 0.1) {
        r.update(0.1, t, t);
        expect(car.visible).toBe(true);
        // Beside each other they are a lane apart.
        if (Math.abs(car.position.z) < 4.7) expect(car.position.x, `${beat} at ${t.toFixed(1)} s`).toBeGreaterThan(2.4);
        if (beat === 'glass') {
          expect(car.position.z).toBeLessThanOrEqual(before + 1e-6);
          before = car.position.z;
        }
      }
      ahead = car.position.z < -20;
    }
    expect(ahead).toBe(true);
    r.line('sheru', 'growl', () => 'neutral');
    r.update(0.1, 0, 0);
    expect(car.visible).toBe(false);
  });

  it('slows for what is in the headlights and never reaches it', () => {
    const { r } = ride();
    r.line('tanvi', 'eyes', () => 'afraid');
    for (let t = 0; t < 40; t += 0.1) {
      r.update(0.1, t, t);
      expect(r.crowdAhead).toBeLessThan(-9);
    }
  });
});
