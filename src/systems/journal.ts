import { boardQuests, campTrust, questOpen, type QuestId } from '../data/quests';
import { campaignNodes, CAMPS, chapterAt, isCampId, kmDone, routeKm, type CampId } from '../data/campaign';
import type { CampaignSave } from '../storage/save';

/**
 * What Raj's quest book says: where the story stands, what to do now, the jobs in the camp and who
 * is along. Worked out from the save alone, so the page and its tests read the same thing.
 */

export type JobState = 'done' | 'open' | 'locked';

export interface JobLine {
  id: QuestId;
  title: string;
  giver: string;
  text: string;
  state: JobState;
  needed: boolean;
  tracked: boolean;
}

export interface ChapterLine {
  num: number;
  title: string;
  state: 'done' | 'now';
}

export interface Journal {
  camp: string | null;
  /** The road picked: km behind them and in all. Null before a road is picked. */
  road: { done: number; total: number } | null;
  /** The chapters so far. The ones to come stay unwritten. */
  chapters: ChapterLine[];
  /** At the camp, the jobs on its board; before that, none, and a word on when they open. */
  jobs: JobLine[];
  jobsNote: string;
  trust: { have: number; max: number } | null;
  /** The camp job he means to do next. */
  tracked: QuestId | null;
}

/** The story has reached the camp's notice board. */
export function atCamp(c: CampaignSave): boolean {
  if (!isCampId(c.camp)) return false;
  const nodes = campaignNodes(c.camp);
  return c.node >= nodes.findIndex((n) => n.kind === 'hub');
}

/** The job he follows: the one picked, while it can be done; else the next one the camp needs; else the first open. */
export function trackedJob(c: CampaignSave): QuestId | null {
  if (!atCamp(c)) return null;
  const open = boardQuests('', c.flags).filter((q) => questOpen(q, c.quests));
  return (open.find((q) => q.id === c.track) ?? open.find((q) => q.required) ?? open[0])?.id ?? null;
}

export function journal(c: CampaignSave): Journal {
  const camp: CampId | null = isCampId(c.camp) ? c.camp : null;
  const chapters: ChapterLine[] = [];
  if (c.started) {
    const now = chapterAt(camp, c.node)[0];
    for (let i = 0; i <= c.node; i++) {
      const [num, title] = chapterAt(camp, i);
      if (chapters[chapters.length - 1]?.num !== num) chapters.push({ num, title, state: num === now ? 'now' : 'done' });
    }
  }
  const there = atCamp(c);
  const tracked = trackedJob(c);
  const board = there ? boardQuests(CAMPS[camp!].name, c.flags) : [];
  const jobs = board.map((q): JobLine => {
    const state: JobState = c.quests.includes(q.id) ? 'done' : questOpen(q, c.quests) ? 'open' : 'locked';
    const before = board.find((x) => x.id === q.after);
    return {
      id: q.id, title: q.title, giver: q.giver, state, needed: !!q.required, tracked: q.id === tracked,
      text: state === 'done' ? q.doneTitle : state === 'locked' && before ? `After “${before.title}”` : q.blurb,
    };
  });
  // What can be done comes first, what is done last.
  const rank = (j: JobLine): number => (j.tracked ? 0 : j.state === 'open' ? (j.needed ? 1 : 2) : j.state === 'locked' ? 3 : 4);
  jobs.sort((a, b) => rank(a) - rank(b));
  const trust = there ? campTrust(c.quests, c.flags) : null;
  return {
    camp: camp && CAMPS[camp].name,
    road: camp ? { done: Math.round(kmDone(camp, c.node)), total: Math.round(routeKm(camp)) } : null,
    chapters,
    jobs,
    jobsNote: there ? '' : camp ? `People at ${CAMPS[camp].name} will need help. Their jobs are written here once you are through the gate.` : 'Once you have picked a camp and reached it, the jobs its people have for you are written here.',
    trust: trust && { have: trust.trust, max: trust.max },
    tracked,
  };
}
