import { driveBeats, RADIO } from '../src/data/beats';
import { CAMP_ORDER, campaignNodes, CAMPS, chapterAt, PROLOGUE_LENGTH, type CampId, type Line } from '../src/data/campaign';
import { LAMP_LINES } from '../src/data/lamp';
import { questsFor } from '../src/data/quests';
import { ROPE_LINES } from '../src/data/rope';
import { TOWER_LINES } from '../src/data/tower';
import type { FootLevel } from '../src/systems/foot';

/**
 * Every spoken line of the story once, in the order worth recording: the shared opening, the first
 * stretch of each road (up to meeting Sheru), then each road to its end.
 */
export function storyLines(): Line[] {
  const seen = new Set<string>();
  const out: Line[] = [];
  const add = (l: Line): void => {
    const key = `${l.who}|${l.name ?? ''}|${l.text}`;
    if (l.who === 'sheru' || !/[a-z]{2}/i.test(l.text.replace(/s?h{3,}/gi, '')) || seen.has(key)) return;
    seen.add(key);
    out.push(l);
  };
  const road = (camp: CampId | null, from: number, to: number): void => {
    campaignNodes(camp).slice(from, to).forEach((n, i) => {
      const at = from + i;
      if (n.kind === 'scene') {
        n.scene.lines.forEach(add);
        for (const o of n.scene.choice?.options ?? []) o.reply.forEach(add);
      } else if (n.kind === 'drive') {
        for (const b of driveBeats({ camp: camp!, place: n.place, theme: n.theme, time: n.time, crew: [], radio: chapterAt(camp, at)[0] < 5, seed: at * 3, alone: n.alone })) b.lines.forEach(add);
      }
    });
  };
  road(null, 0, PROLOGUE_LENGTH);
  for (const c of CAMP_ORDER) {
    const nodes = campaignNodes(c);
    const met = nodes.findIndex((n) => n.kind === 'scene' && n.scene.lines.some((l) => l.who === 'sheru'));
    road(c, PROLOGUE_LENGTH, met + 1);
  }
  for (const c of CAMP_ORDER) road(c, PROLOGUE_LENGTH, Infinity);
  RADIO.forEach((text) => add({ who: 'kavita', text }));
  // Last, what is said during the missions on foot, on the roads and then at the camp.
  const mission = (level: FootLevel): void => {
    for (const s of level.tasks ?? []) for (const l of [...(s.say ?? []), ...(s.parts ?? [])]) add(l);
  };
  for (const c of [null, ...CAMP_ORDER]) for (const n of campaignNodes(c)) if (n.kind === 'foot') mission(n.level);
  for (const q of questsFor(CAMPS.north.name)) if (q.level) mission(q.level);
  for (const moments of [TOWER_LINES, LAMP_LINES, ROPE_LINES]) for (const said of Object.values(moments) as Line[][]) said.forEach(add);
  return out;
}
