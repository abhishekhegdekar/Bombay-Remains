import type { CityStyle } from '../data/maps';

/**
 * How high the ground lies beside the road. The road itself is at 0; the kerb and the footpath (or, out of
 * town, a dusty shoulder; on a bridge, a footway) are raised. Whatever stands, walks, parks or falls there
 * asks here, so that nobody wades through the paving.
 */
export type Verge = 'footpath' | 'shoulder' | 'footway';

export const KERB_W = 0.35;
export const FOOTPATH_W = 2.6;
/** The top of each kind, and of the kerb in front of it. */
export const VERGE_H: Record<Verge, number> = { footpath: 0.16, shoulder: 0.06, footway: 0.245 };
export const KERB_H: Record<Verge, number> = { footpath: 0.22, shoulder: 0.16, footway: 0.22 };
const VERGE_W: Record<Verge, number> = { footpath: FOOTPATH_W, shoulder: 2.2, footway: 1.1 };

export const vergeOf = (terrain: CityStyle['terrain'], bridge = false): Verge => (bridge ? 'footway' : terrain === 'city' ? 'footpath' : 'shoulder');

/** The ground's height `x` metres from the middle of a road `half` wide each side. A foot is lifted just before the kerb. */
export function groundBeside(verge: Verge, half: number, x: number): number {
  const out = Math.abs(x) - half;
  if (out <= -0.12) return 0;
  if (out < 0) return KERB_H[verge] * (1 + out / 0.12);
  if (out < KERB_W) return KERB_H[verge];
  const across = out - KERB_W;
  if (across < 0.12) return KERB_H[verge] + (VERGE_H[verge] - KERB_H[verge]) * (across / 0.12);
  return across < VERGE_W[verge] ? VERGE_H[verge] : 0;
}
