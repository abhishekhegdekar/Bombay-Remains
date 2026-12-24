import type { DriveNode, Line, SceneBg, Speaker, TimeOfDay } from '../data/campaign';
import type { BeatName } from '../render3d/blocking';

/**
 * Story staging rules with no DOM or WebGL: how a line feels, which camera shot it gets,
 * which lines play given the choices made so far, and how the short-cut fork changes a drive.
 */

export type Mood = 'calm' | 'tense' | 'sad' | 'warm';
export type Shot = 'wide' | 'two' | 'ots' | 'close' | 'radio';

const TENSE = /\b(drive|hurry|run|stop|go|bite|eyes|coming|screaming|blocked|down)\b/i;
const SAD = /(…|\.\.\.|crying|tired|could not|did not stop|alone|dark road|one puff)/i;
const WARM = /\b(made it|safe|thank|shukriya|bless|good luck|promise|all of us|sheru too)\b/i;

/** The feeling of a line: set on the line, or read from its words. */
export function moodOf(l: Line): Mood {
  if (l.mood) return l.mood;
  if (l.who === 'alert') return 'tense';
  if (l.who === 'sheru') return l.text.includes('Grr') ? 'tense' : 'warm';
  if (WARM.test(l.text)) return 'warm';
  if (l.text.trim().endsWith('!') || TENSE.test(l.text)) return 'tense';
  if (SAD.test(l.text)) return 'sad';
  return 'calm';
}

/**
 * The camera for a line. The scene opens wide; the narrator stays wide; the radio holds on the
 * SUV; tense lines go close; otherwise it moves between over-the-shoulder, two-shot and close-up,
 * never the same framing twice in a row unless the speaker repeats a close-up.
 */
export function pickShot(index: number, who: Speaker, mood: Mood, prev: Shot | null): Shot {
  if (who === 'narrator') return 'wide';
  if (who === 'kavita' || who === 'alert') return 'radio';
  if (index === 0) return 'wide';
  if (mood === 'tense' || mood === 'sad') return 'close';
  const cycle: Shot[] = ['ots', 'two', 'close'];
  let s = cycle[index % cycle.length]!;
  if (s === prev) s = cycle[(index + 1) % cycle.length]!;
  return s;
}

/** Lines that play given the story flags: a line with `if` needs the flag, one with `unless` needs it missing. */
/** True when any flag in `cond` ('a' or 'a|b|c') is set. */
export function anyFlag(cond: string, flags: readonly string[]): boolean {
  return cond.split('|').some((f) => flags.includes(f));
}

/** Whether a line or choice with `if` and `unless` conditions is shown for these story flags. */
export function flagsAllow(c: { if?: string; unless?: string }, flags: readonly string[]): boolean {
  return (!c.if || anyFlag(c.if, flags)) && (!c.unless || !anyFlag(c.unless, flags));
}

export function visibleLines(lines: Line[], flags: readonly string[]): Line[] {
  return lines.filter((l) => flagsAllow(l, flags));
}

/** Whether water comes down the cliff beside this stop: the two ghat viewpoints. */
export const byFalls = (place = ''): boolean => /fall|viewpoint/i.test(place);

/** The short-cut fork: which road the next drive takes. */
export type RoadPick = 'short' | 'safe' | null;

/** A drive after the fork: the short cut is quicker but busier, the safe road longer and quieter. */
export function forkDrive(n: DriveNode, pick: RoadPick): DriveNode {
  // The place stays the same: the drive's scripted lines are looked up by it.
  if (pick === 'short') return { ...n, danger: Math.min(1, n.danger + 0.2) };
  if (pick === 'safe') return { ...n, danger: Math.max(0.15, n.danger - 0.15) };
  return n;
}

/** Game metres for a drive after the fork: the short cut is a fifth shorter, the safe road a sixth longer. */
export function forkMetres(metres: number, pick: RoadPick): number {
  return Math.round(metres * (pick === 'short' ? 0.8 : pick === 'safe' ? 1.16 : 1));
}

/** The light a staged scene is lit by: the backdrop decides when it can, else the last drive's time. */
export function stageTime(bg: SceneBg, lastDrive: TimeOfDay | null): TimeOfDay {
  if (bg === 'night' || bg === 'camp') return 'night';
  if (bg === 'dawn') return 'dawn';
  return lastDrive ?? 'night';
}

/** Characters typed per second by the dialogue box. */
export const TYPE_CPS = 55;

/** How many characters of a line show after `t` seconds of typing. */
export function typedChars(text: string, t: number): number {
  return Math.min(text.length, Math.max(0, Math.floor(t * TYPE_CPS)));
}

/**
 * Every beat this scene can reach, the answers to its choice included: whoever only comes on in an
 * answer has to be made with the rest, or the line plays to an empty road.
 */
export function beatsIn(scene: { lines: Line[]; choice?: { options: { reply: Line[] }[] } }, flags: readonly string[]): BeatName[] {
  const answers = scene.choice?.options.flatMap((o) => o.reply) ?? [];
  return [...visibleLines(scene.lines, flags), ...answers].flatMap((l) => l.beat ?? []);
}
