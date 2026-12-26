import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { GeoBuilder } from './geo';
import { louvres, pane } from './fronts';
import { Surf } from './surfaces';

/** Old shutters, as they fade. */
const LEAVES = ['#4d6e5a', '#5a7488', '#74503a', '#7d7a58'];

/**
 * Building fronts with depth: windows set in frames with sills, Mumbai's iron window grilles
 * and AC boxes, floor ledges and roof parapets. All of it merges into the block's one geometry.
 * With GeoBuilder.facade off (Low graphics) only the plain pane is drawn, as before.
 *
 * `face` is the wall's x on the street side, `side` which way the street is (-1 or 1). The
 * street-side direction is -side.
 */

/** A window on a wall: frame, pane (dark or lit), sill and sometimes a grille cage, shutters or (with room `below` it) an AC. */
export function framedWindow(
  b: GeoBuilder, glow: GeoBuilder, rng: Rng, face: number, side: number, y: number, z: number,
  w: number, h: number, lit: boolean, dark: string, litPane: string, frame: string, india: boolean, below = true,
): void {
  const out = -side;
  if (!GeoBuilder.facade) {
    if (lit) pane(b, glow, rng, face, side, 0.045, y, z, w, h, true, dark, litPane);
    else b.box(0.08, h, w, face, y, z, dark);
    return;
  }
  const was = b.surface;
  b.surface = Surf.Plaster;
  // Frame: a raised surround, a little bigger than the pane.
  b.box(0.08, h + 0.18, w + 0.18, face + out * 0.02, y, z, frame);
  b.surface = Surf.Generic;
  // The pane sits proud of the frame's face so the two never share a plane.
  pane(b, glow, rng, face, side, 0.075, y, z, w, h, lit, dark, litPane);
  // A cross bar: two panes, not one sheet. (Like the grille's rods, thinner than a pixel from far off.)
  b.closeOnly = true;
  b.box(0.03, h, 0.05, face + out * 0.1, y, z, frame);
  b.box(0.03, 0.045, w, face + out * 0.1, y + h * 0.18, z, frame);
  b.closeOnly = false;
  // Sill with a drip lip.
  b.surface = Surf.Concrete;
  b.box(0.22, 0.07, w + 0.3, face + out * 0.1, y - h / 2 - 0.08, z, frame);
  // The chhajja: a thin concrete sunshade over the window, as on nearly every Mumbai building.
  if (india && rng.chance(0.6)) {
    b.surface = Surf.Concrete;
    b.box(0.5, 0.07, w + 0.4, face + out * 0.25, y + h / 2 + 0.2, z, new THREE.Color(frame).multiplyScalar(0.82), 0, 0, side * 0.12);
  }
  b.surface = Surf.Generic;
  if (india && rng.chance(0.38)) {
    // An iron grille box, pushed out from the wall: three uprights and top and bottom rails.
    const g = '#2e2f33';
    const d = 0.35;
    const gx = face + out * (d + 0.06);
    b.closeOnly = true;
    for (const k of [-0.5, 0, 0.5]) b.box(0.03, h + 0.1, 0.03, gx, y, z + k * w, g);
    for (const ky of [-0.5, 0.5]) {
      b.box(0.03, 0.03, w + 0.06, gx, y + ky * (h + 0.1), z, g);
      b.box(d, 0.03, 0.03, face + out * (d / 2 + 0.06), y + ky * (h + 0.1), z - w / 2, g);
      b.box(d, 0.03, 0.03, face + out * (d / 2 + 0.06), y + ky * (h + 0.1), z + w / 2, g);
    }
    b.closeOnly = false;
    // Pots or a towel on some of them.
    if (rng.chance(0.4)) b.box(0.18, 0.2, 0.2, face + out * 0.3, y - h / 2 + 0.06, z + rng.range(-w / 3, w / 3), rng.chance(0.5) ? '#b0583a' : '#3f7d3a');
  } else if (india && rng.chance(0.2)) {
    louvres(b, face, side, y, z, w, h, LEAVES[rng.int(0, LEAVES.length)]!);
  } else if (india && below && rng.chance(0.24)) {
    // A split AC's outdoor box on a bracket under the window.
    b.surface = Surf.Metal;
    b.box(0.32, 0.5, 0.75, face + out * 0.2, y - h / 2 - 0.45, z + rng.range(-0.15, 0.15), '#e6e4de');
    b.box(0.02, 0.36, 0.36, face + out * 0.37, y - h / 2 - 0.45, z, '#5a5d62');
    b.surface = Surf.Generic;
  }
  b.surface = was;
}

/** A thin projecting ledge along the wall at a floor line. */
export function floorLedge(b: GeoBuilder, face: number, side: number, y: number, cz: number, width: number, col: string): void {
  if (!GeoBuilder.facade) return;
  const was = b.surface;
  b.surface = Surf.Concrete;
  b.box(0.16, 0.12, width, face - side * 0.06, y, cz, col);
  b.surface = was;
}

/**
 * A low wall round the roof, so a building's top reads as a terrace and not a lid, with a darker
 * weathered roof slab inside it. Sits on top of a building of height `h` centred at (cx, cz).
 */
export function roofParapet(b: GeoBuilder, cx: number, cz: number, depth: number, width: number, h: number, wall: string, roof: string): void {
  if (!GeoBuilder.facade) return;
  const was = b.surface;
  const t = 0.2;
  const ph = 0.75;
  b.surface = Surf.Plaster;
  for (const s of [-1, 1]) {
    b.box(depth, ph, t, cx, h + ph / 2, cz + s * (width / 2 - t / 2), wall);
    b.box(t, ph, width - t * 2, cx + s * (depth / 2 - t / 2), h + ph / 2, cz, wall);
  }
  b.surface = Surf.Concrete;
  // The terrace floor: 2 cm up, inside the walls, so no face is shared.
  b.box(depth - t * 2 - 0.02, 0.04, width - t * 2 - 0.02, cx, h + 0.02, cz, roof);
  b.surface = was;
}
