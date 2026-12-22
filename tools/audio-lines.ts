import { driveBeats } from '../src/data/beats';
import { CAMP_ORDER, campaignNodes, chapterAt, PROLOGUE_LENGTH, type CampId, type Line } from '../src/data/campaign';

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
        for (const b of driveBeats({ camp: camp!, place: n.place, theme: n.theme, time: n.time, crew: [], radio: chapterAt(camp, at)[0] < 5, seed: at * 3 })) b.lines.forEach(add);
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
  return out;
}
