import { CABIN, PACE, PERCH, PYLONS, Ride } from '../src/systems/ride';

/** Somebody on the wire, for the tests and for how long the story takes: leans against the swing, waits for the wind, slows for the pylons. */
export interface Rider { /** How soon they lean, radians a second; how much swing they cross a pylon with; how hard they drive the winch. */ feel: number; dare: number; push: number }
export const STEADY: Rider = { feel: 0.05, dare: 0.15, push: 0.2 };
export const LOOSE: Rider = { feel: 0.13, dare: 0.24, push: 0.75 };

export function rideHand(r: Rider): (g: Ride) => { x: number; y: number; act: boolean } {
  let n = 0;
  return (g) => {
    n++;
    const act = n % 20 === 0;
    let x = Math.abs(g.spin) > r.feel ? -Math.sign(g.spin) : 0;
    if (g.gust === 'blow' && Math.abs(g.spin) < 0.25) x = -g.side;
    if (g.phase === 'out') {
      const p = PYLONS.find((q) => g.s < q + PERCH.near + 0.4) ?? CABIN;
      const to = p - g.s;
      let y = 1;
      if (g.gust === 'blow') y = 0.4;
      if (p === PYLONS[0] && to < 7) {
        // Lean away from them, and go by while it holds.
        x = g.spin > 0.12 ? 0.2 : 1;
        if (to > 2.6 && to < 4 && (g.swing < PERCH.clear + 0.02 || g.swing > 0.17 || Math.abs(g.spin) > 0.12)) y = 0;
      } else if (p !== CABIN && to > 1.4 && to < 3.2 && Math.abs(g.swing) + Math.abs(g.spin) * 0.4 > r.dare) y = 0;
      if (p === CABIN && to < 6) y = 0.6;
      return { x, y, act: false };
    }
    if (g.phase === 'step') return { x, y: 0, act: act && g.gap < 0.06 };
    if (g.phase === 'back') {
      const near = PYLONS.some((p) => g.s - p < 7 && g.s - p > -1);
      const y = g.left >= 0 ? 1 : near ? (r.push > 0.5 ? 0.1 : -0.15) : g.strain > 0.6 ? -0.2 : Math.min(r.push, (PACE.easy - 3) / 2.4 + r.push);
      return { x, y, act };
    }
    return { x, y: 0, act };
  };
}

export interface RideLog { secs: number; hp: number; strands: number; done: boolean; seen: Record<string, number> }

export function playRide(r: Rider | null, limit = 600, assist = false): RideLog {
  const g = new Ride();
  g.assist = assist;
  const dt = 1 / 60;
  const hand = r ? rideHand(r) : null;
  const seen: Record<string, number> = {};
  let n = 0;
  while (!g.done && g.t < limit) {
    // (With nobody's hand on it: full ahead, and the button pressed twice a second.)
    const { x, y, act } = hand ? hand(g) : { x: 0, y: 1, act: ++n % 30 === 0 };
    g.step(dt, x, y, act);
    for (const [k, v] of Object.entries(g.events)) if (v === true || (typeof v === 'number' && v >= 0)) seen[k] = (seen[k] ?? 0) + 1;
    g.clearEvents();
  }
  return { secs: g.t, hp: g.hp, strands: g.strands, done: g.done, seen };
}
