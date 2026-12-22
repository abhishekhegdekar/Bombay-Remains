import type { Line } from '../data/campaign';

/** Whose voice says a line: Major Kavita is a "survivor" once the family meets her in person. */
export function clipVoice(l: Pick<Line, 'who' | 'name'>): string {
  return l.who === 'survivor' ? (l.name === 'Major Kavita' ? 'kavita' : (l.name ?? '').toLowerCase().replace(/[^a-z]+/g, '-')) : l.who;
}

/** The file name of a line's recording: the speaker and a hash (FNV-1a) of the exact words. */
export function clipId(l: Pick<Line, 'who' | 'name' | 'text'>): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < l.text.length; i++) h = Math.imul(h ^ l.text.charCodeAt(i), 0x01000193);
  return `${clipVoice(l)}-${(h >>> 0).toString(16).padStart(8, '0')}`;
}
