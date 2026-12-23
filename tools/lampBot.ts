import { Beam, HARBOUR, SHIP } from '../src/systems/beam';

/**
 * Somebody at the lamp, for the tests and for how long the story takes: keeps the light a little way
 * ahead of the boat along a way through the gaps, pumps when it goes yellow, and lets the ship go by.
 */
const WAYS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[-54, -196], [-50, -158], [-24, -136], [4, -112], [24, -88], [46, -66], [HARBOUR.x, HARBOUR.z]],
  [[-150, -206], [-72, -200], [-50, -158], [-24, -136], [4, -112], [24, -88], [46, -66], [HARBOUR.x, HARBOUR.z]],
  [[88, -284], [70, -206], [70, -160], [84, -112], [88, -72], [HARBOUR.x, HARBOUR.z]],
];

export interface Hand { ahead: number; slack: number; pumpAt: number }
export const SURE: Hand = { ahead: 15, slack: 2.5, pumpAt: 0.45 };
export const EASY: Hand = { ahead: 19, slack: 5.5, pumpAt: 0.36 };

/** One of them, deciding afresh every step where the stick goes and whether to pump. */
export function lampHand(hand: Hand, dt: number): (g: Beam) => { x: number; y: number; pump: boolean } {
  let leg = 0;
  let boat = -1;
  let hold = 0;
  let pumping = false;
  let was = 0;
  return (g) => {
    const b = g.boat;
    if (!b) return { x: 0, y: 0, pump: false };
    // (Holed, she starts again from where she came.)
    if (g.i !== boat || Math.hypot(b.x, b.z) > was + 20) [boat, leg] = [g.i, 0];
    was = Math.hypot(b.x, b.z);
    const way = WAYS[g.i]!;
    let to = way[Math.min(leg, way.length - 1)]!;
    if (leg < way.length - 1 && Math.hypot(b.x - to[0], b.z - to[1]) < 13) to = way[++leg]!;
    const [dx, dz] = [to[0] - b.x, to[1] - b.z];
    const d = Math.hypot(dx, dz) || 1;
    // Not in front of the ship: the light is laid on the boat herself until the ship is past.
    const wait = g.i === 2 && g.ship.on && b.z < SHIP.z && b.z > SHIP.z - 62 && g.ship.x + SHIP.long / 2 > b.x - 14;
    const ahead = wait ? -4 : Math.min(d, b.led ? hand.ahead : 6);
    const [tx, tz] = [b.x + (dx / d) * ahead, b.z + (dz / d) * ahead];
    const [a, r] = [Math.atan2(tx, -tz), Math.hypot(tx, tz)];
    const [ex, ey] = [(a - g.a) * r, r - g.r];
    const stick = (e: number): number => (Math.abs(e) < hand.slack ? 0 : Math.max(-1, Math.min(1, e / 16)));
    if (g.tank < hand.pumpAt) pumping = true;
    if (g.tank > 0.92) pumping = false;
    hold -= dt;
    const pump = pumping && hold <= 0;
    if (pump) hold = 0.3;
    return { x: stick(ex), y: stick(ey), pump };
  };
}

export function playLamp(hand: Hand, limit = 900): { secs: number; knocks: number; done: boolean } {
  const g = new Beam();
  const dt = 1 / 60;
  const at = lampHand(hand, dt);
  while (!g.done && g.t < limit) {
    const { x, y, pump } = at(g);
    g.step(dt, x, y, pump);
    g.clearEvents();
  }
  return { secs: g.t, knocks: g.knocks, done: g.done };
}
