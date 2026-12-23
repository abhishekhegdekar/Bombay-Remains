/**
 * How each person sounds in the short murmur that stands in for a line with no recording: the
 * pitch of the voice and where its vowel sits. Kept free of Web Audio so it can be tested.
 */
import { portraitKey } from '../ui/portraits';

export interface Timbre {
  /** Hz, the voice at rest. */
  pitch: number;
  /** The two resonances that make it a man's, a woman's or a child's. */
  f1: number;
  f2: number;
  radio?: boolean;
}

const MAIN: Record<string, Timbre> = {
  raj: { pitch: 118, f1: 650, f2: 1100 },
  tanvi: { pitch: 205, f1: 800, f2: 1450 },
  lara: { pitch: 300, f1: 900, f2: 1900 },
  kavita: { pitch: 190, f1: 700, f2: 1300, radio: true },
};

const MAN: Timbre = { pitch: 126, f1: 620, f2: 1150 };
const WOMAN: Timbre = { pitch: 202, f1: 780, f2: 1420 };
const CHILD: Timbre = { pitch: 292, f1: 900, f2: 1850 };
const OLD_MAN: Timbre = { pitch: 142, f1: 560, f2: 1020 };
const OLD_WOMAN: Timbre = { pitch: 176, f1: 690, f2: 1240 };

/** By portrait, so the voice always fits the face beside it. Anyone not named here is a man. */
const KIND: Record<string, Timbre> = {};
for (const [t, keys] of [
  [WOMAN, 'kavita meera farah agnes sunita shalini sana priya mother latha rekha sonali nalini asmita'],
  [OLD_WOMAN, 'aaji desai kashibai kaki philomena'],
  [CHILD, 'meenu tara chotu rohan veer mohit nandu aarav om'],
  [OLD_MAN, 'pinto sewadar kulkarni ramdas keeper joshi nana kaka vastad subedar baban khalil'],
] as const) for (const k of keys.split(' ')) KIND[k] = t;

/** The voice of a speaker; `name` tells the survivors apart. Null for anyone who makes no sound of their own. */
export function timbreOf(who: string, name = ''): Timbre | null {
  if (MAIN[who]) return MAIN[who];
  if (who !== 'survivor') return null;
  const key = portraitKey(name);
  if (key === 'radio') return { ...MAN, radio: true };
  const t = KIND[key] ?? MAN;
  // Everyone sits a little higher or lower than the next, always at the same place.
  let h = 7;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997;
  const k = 0.93 + (h / 997) * 0.14;
  return { pitch: t.pitch * k, f1: t.f1 * (0.96 + (k - 0.93)), f2: t.f2 * (0.96 + (k - 0.93)) };
}
