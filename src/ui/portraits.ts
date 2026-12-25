import type { Speaker } from '../data/campaign';
import { portraitKey } from './portraitKey';

/**
 * The pictures beside the story's words: who is speaking.
 */

/** Photographs of the 3D people, one file each, made by tools/bake-faces.mjs. */
const files = import.meta.glob('../assets/faces/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const FACES: Record<string, string> = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url]));

/** A two-way radio, for a voice with nobody to show. */
const RADIO = `<rect x="24" y="30" width="52" height="40" rx="6" fill="#2a2e36" stroke="#5a5e66" stroke-width="3"/>
    <path d="M30 30L58 12" stroke="#5a5e66" stroke-width="3"/><circle cx="40" cy="50" r="10" fill="#1a1c22"/><circle cx="40" cy="50" r="6" fill="#3a3e46"/>
    <rect x="56" y="40" width="14" height="6" rx="1" fill="#7ad08a"/><circle cx="60" cy="58" r="3" fill="#9aa2aa"/><circle cx="68" cy="58" r="3" fill="#9aa2aa"/>`;

/** A phone with the government's warning on it. */
const PHONE = `
        <rect x="28" y="12" width="44" height="80" rx="8" fill="#1e2026" stroke="#5a5e66" stroke-width="3"/>
        <rect x="33" y="20" width="34" height="58" rx="3" fill="#c8281f"/>
        <path d="M50 30l14 26H36z" fill="#ffc21a"/><rect x="48" y="38" width="4" height="10" fill="#1e1712"/><circle cx="50" cy="52" r="2" fill="#1e1712"/>
        <rect x="37" y="62" width="26" height="3" rx="1" fill="#f7f2e7"/><rect x="40" y="68" width="20" height="3" rx="1" fill="#f7f2e7"/>`;

const svg = (art: string): string => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${art}</svg>`;

/** The picture beside a speaker's words: the person themselves as they stand in the scene, or the thing that speaks. */
export function portrait(who: Speaker, name = ''): string {
  if (who === 'narrator') return '';
  if (who === 'alert') return svg(PHONE);
  const face = FACES[who === 'survivor' ? portraitKey(name) : who];
  return face ? `<img src="${face}" alt="" draggable="false">` : svg(RADIO);
}

export const SPEAKER_NAMES: Record<Speaker, string> = {
  narrator: '',
  raj: 'Raj',
  tanvi: 'Tanvi',
  lara: 'Lara',
  kavita: 'Major Kavita · radio',
  alert: 'Phone alert',
  sheru: 'Sheru',
  survivor: '',
};

/** Each speaker's colour, for the name tag in the dialogue box. */
export const SPEAKER_COLOUR: Record<Speaker, string> = {
  narrator: '#6a4a1a',
  raj: '#24497a',
  tanvi: '#c0501f',
  lara: '#b0241c',
  kavita: '#2f6a3a',
  alert: '#a01818',
  sheru: '#8a5a2a',
  survivor: '#6a347a',
};
