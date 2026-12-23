import type { Journal } from '../systems/journal';
import type { QuestId } from '../data/quests';

/** What he is doing this minute, from the drive or the stop itself. */
export interface NowPage {
  /** Where he is. */
  place: string;
  goal: string;
  /** The steps of a mission: those behind him, then the one in hand (with its count). */
  steps: Array<{ text: string; done: boolean; count?: string }>;
}

export interface BookPage {
  journal: Journal | null;
  now: NowPage | null;
  /** The goal and its mark on the compass are shown while playing. */
  guided: boolean;
  /** Free Run's missions. */
  missions: Array<{ text: string; done: boolean; count: string }>;
  /** Names and numbers for the last part. */
  facts: Array<[string, string]>;
  crew: string[];
  /** The family's heart: how full, and the word for it. */
  morale: { k: number; word: string } | null;
}

export interface BookActs {
  guide(on: boolean): void;
  track(id: QuestId): void;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => {
  const n = document.createElement(tag);
  n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

type Part = (name: string, cls?: string) => HTMLElement;

function roadPart(part: Part, j: Journal): void {
  const s = part('The long road');
  if (j.road) {
    const line = make('div', 'qb-road');
    const bar = make('span', 'qb-bar');
    bar.style.setProperty('--k', (j.road.total ? j.road.done / j.road.total : 0).toFixed(3));
    bar.append(make('i', ''));
    line.append(bar, make('b', '', `${j.road.done} of ${j.road.total} km`));
    s.append(make('p', 'qb-place', `To ${j.camp}`), line);
  }
  const list = make('ol', 'qb-steps');
  for (const c of j.chapters) {
    const li = make('li', c.state === 'done' ? 'is-done' : 'is-now');
    li.append(make('span', 'qb-tick'), make('span', 'qb-step', `Chapter ${c.num}: ${c.title}`));
    list.append(li);
  }
  s.append(list);
}

function jobsPart(part: Part, j: Journal, acts: BookActs): void {
  const jobs = part('Jobs at the camp');
  if (j.trust) {
    const line = make('div', 'qb-road');
    const bar = make('span', 'qb-bar is-trust');
    bar.style.setProperty('--k', (j.trust.max ? j.trust.have / j.trust.max : 0).toFixed(3));
    bar.append(make('i', ''));
    line.append(bar, make('b', '', `Trust ${j.trust.have} of ${j.trust.max}`));
    jobs.append(line);
  }
  if (j.jobsNote) jobs.append(make('p', 'qb-note', j.jobsNote));
  for (const q of j.jobs) {
    const row = make('div', `qb-job is-${q.state}${q.tracked ? ' is-tracked' : ''}`);
    const head = make('div', 'qb-job-head');
    head.append(make('span', 'qb-tick'), make('b', '', q.title));
    if (q.needed && q.state !== 'done') head.append(make('span', 'qb-tag', 'Needed'));
    if (q.state === 'open') {
      const pin = make('button', 'qb-pin', q.tracked ? 'Tracked' : 'Track');
      pin.type = 'button';
      pin.dataset.job = q.id;
      pin.setAttribute('aria-pressed', String(q.tracked));
      pin.setAttribute('aria-label', `Track ${q.title}`);
      pin.addEventListener('click', () => acts.track(q.id));
      head.append(pin);
    }
    row.append(head, make('p', 'qb-text', q.text));
    if (q.state !== 'done') row.append(make('p', 'qb-giver', q.giver));
    jobs.append(row);
  }
}

/** Writes the open pages of the quest book. Built afresh each time it opens: it is never up while the game runs. */
export function writeBook(into: HTMLElement, p: BookPage, acts: BookActs): void {
  into.textContent = '';
  const part = (name: string, cls = ''): HTMLElement => {
    const s = make('section', `qb-part ${cls}`.trim());
    s.append(make('h3', 'qb-h', name));
    into.append(s);
    return s;
  };
  const j = p.journal;

  if (p.now) {
    const s = part('Now', 'is-now');
    const pin = make('button', 'qb-pin', p.guided ? 'On screen' : 'Hidden');
    pin.type = 'button';
    pin.id = 'btnBookGuide';
    pin.setAttribute('aria-pressed', String(p.guided));
    pin.setAttribute('aria-label', 'Show this goal while playing');
    pin.addEventListener('click', () => acts.guide(!p.guided));
    s.append(pin, make('p', 'qb-place', p.now.place), make('p', 'qb-goal', p.now.goal));
    if (p.now.steps.length > 1) {
      const list = make('ul', 'qb-steps');
      for (const x of p.now.steps) {
        const li = make('li', x.done ? 'is-done' : 'is-now');
        li.append(make('span', 'qb-tick'), make('span', 'qb-step', x.text));
        if (x.count) li.append(make('b', 'qb-count', x.count));
        list.append(li);
      }
      s.append(list);
    }
  }

  if (j) {
    // Inside the camp its jobs are what matters; on the way there, the road.
    if (j.jobs.length) {
      jobsPart(part, j, acts);
      roadPart(part, j);
    } else {
      roadPart(part, j);
      jobsPart(part, j, acts);
    }
  }

  if (p.missions.length) {
    const s = part('Missions');
    const list = make('ul', 'qb-steps');
    for (const m of p.missions) {
      const li = make('li', m.done ? 'is-done' : '');
      li.append(make('span', 'qb-tick'), make('span', 'qb-step', m.text), make('b', 'qb-count', m.count));
      list.append(li);
    }
    s.append(list);
  }

  const s = part(j ? 'The family' : 'So far');
  if (p.morale) {
    const line = make('div', 'qb-road');
    const bar = make('span', 'qb-bar is-heart');
    bar.style.setProperty('--k', p.morale.k.toFixed(3));
    bar.append(make('i', ''));
    line.append(bar, make('b', '', p.morale.word));
    s.append(line);
  }
  if (p.crew.length) s.append(make('p', 'qb-text', `Riding along: ${p.crew.join(', ')}.`));
  const dl = make('dl', 'qb-facts');
  for (const [k, v] of p.facts) {
    const d = make('div', '');
    d.append(make('dt', '', k), make('dd', '', v));
    dl.append(d);
  }
  s.append(dl);
}
