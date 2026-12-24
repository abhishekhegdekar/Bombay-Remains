import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';
import { hairFor, hairGeometry, skull } from './hair';
import { drawHat, isHat } from './hats';
import { humanBody, type HumanBody } from './human';
import { dupatta, hangingCloth, pallu, scarf, type Dressed } from './dress';
import { sexOf, drapeRibbon, shadeHex, type Extra, type Look } from './rig';

/**
 * The kit a real human body (human.ts) wears over its painted clothes: hair and headwear fitted to
 * its skull, brows, collars, plackets, pockets, straps, bags, belts' pouches, a sari's pallu and
 * skirt, coat tails, glasses. Everything is laid on the body's measured surface (DepthMap), in the
 * figure's frame; Figure moves each part onto its joint.
 */
export type KitJoint = 'hips' | 'torso' | 'head' | 'armL' | 'armR' | 'foreL' | 'foreR';
export interface KitPart {
  joint: KitJoint;
  geo: THREE.BufferGeometry;
  glow?: boolean;
}

export function humanKit(hb: HumanBody, L: Look, dressed: Dressed, low: boolean): KitPart[] {
  const out: KitPart[] = [];
  const J = hb.joints;
  const ex = new Set<Extra>(L.extras ?? []);
  const zombie = !!L.eyes;
  const wear = zombie ? 0 : L.wear ?? 0;
  const style = L.topStyle;
  const sari = style === 'sari' || style === 'habit';
  const top = L.top;
  const trim = L.top2 ?? shadeHex(top, 0.75);
  const S = J.armR!;
  const neckY = J.neck!.y;
  const hipY = J.legL!.y;
  const kneeY = J.shinL!.y;
  const ankleY = J.footL!.y;
  const waistY = dressed.waistY;
  const torso = dressed.trunk;
  /** The top of the shoulder at x: the highest row the torso covers there. */
  const topAt = (x: number): number => {
    for (let y = neckY; y > S.y - 0.2; y -= 0.005) if (torso.frontAt(x, y, Number.NaN) === torso.frontAt(x, y, Number.NaN) && Number.isFinite(torso.frontAt(x, y, Number.NaN))) return y;
    return S.y;
  };
  const part = (joint: KitJoint, b: GeoBuilder, glow = false): void => {
    const geo = b.build();
    if (!geo.getAttribute('position')) {
      geo.dispose();
      return;
    }
    out.push({ joint, geo, glow });
  };

  // ---- Head: real hair, and what is worn over it. ----
  const strands = hairFor(L, hb.spec.kind);
  const real = strands && hairGeometry(strands, hb, humanBody({ kind: hb.spec.kind, heavy: 0, lean: 0, muscle: 0, low: hb.spec.low }), L.hair, low || zombie, zombie, L.hairStyle);
  if (real) out.push({ joint: 'head', geo: real });
  if (isHat(L.hairStyle)) {
    const b = new GeoBuilder();
    drawHat(b, L, skull(hb), J.neck!, low || zombie);
    part('head', b);
  }
  const head = hb.depth(['head']);
  const fz = (x: number, y: number): number => head.frontAt(x, y, J.head!.z + 0.1);
  {
    const b = new GeoBuilder();
    b.surface = Surf.None;
    const eyeY = J.eyeL!.y;
    const ex0 = Math.abs(J.eyeL!.x);
    // A mechanic's, or a conductor's: a pencil behind the ear.
    if (ex.has('pencil')) {
      const at = skull(hb);
      const y = eyeY + 0.022;
      const pencil = new THREE.CylinderGeometry(0.0034, 0.0034, 0.12, 6).rotateX(Math.PI / 2);
      b.add(pencil, '#e8b830', at.rx + 0.009, y + 0.004, 0.034, 0.12, -0.04);
      b.add(new THREE.ConeGeometry(0.0034, 0.013, 6).rotateX(Math.PI / 2), '#e8d0a0', at.rx + 0.0065, y - 0.0044, 0.1, 0.12, -0.04);
    }
    if (ex.has('bindi') && !zombie) b.ellipsoid(0.0045, 0.0045, 0.002, 0, eyeY + 0.03, fz(0, eyeY + 0.03) + 0.001, '#c8281f', 6);
    if (ex.has('glasses')) {
      // They rest on the bridge of the nose, clear of the brows and lashes.
      const gz = Math.max(fz(0, eyeY - 0.004), fz(ex0, eyeY + 0.02), fz(ex0, eyeY - 0.022)) + 0.006;
      for (const s of [-1, 1]) {
        b.add(new THREE.TorusGeometry(0.0235, 0.0018, 5, 20), '#1c1c1e', s * ex0, eyeY, gz);
        b.box(0.004, 0.004, 0.1, s * (ex0 + 0.032), eyeY + 0.004, gz - 0.05, '#1c1c1e');
      }
      b.box(0.022, 0.004, 0.004, 0, eyeY + 0.006, gz + 0.002, '#1c1c1e');
    }
    part('head', b);
    if (zombie) {
      const g = new GeoBuilder();
      for (const s of [-1, 1]) {
        const x = s * ex0;
        g.ellipsoid(0.0105, 0.0075, 0.003, x, eyeY, fz(x, eyeY) + 0.001, L.eyes!, 8);
      }
      part('head', g, true);
    }
  }

  // ---- Torso: kit lying on the chest and back. ----
  {
    // Kit is laid out for an average adult chest and stretched to this one's width, so a child's
    // straps and pockets land on her chest and not off its sides.
    const wk = Math.min(1.2, Math.max(0.6, torso.halfWidth(S.y - 0.15) / 0.165));
    const front = (x: number, y: number): number => torso.frontAt(x * wk, y, 0.1);
    const back = (x: number, y: number): number => torso.backAt(x * wk, y, -0.1);
    const side = (y: number): number => torso.halfWidth(y) / wk;
    const b = new GeoBuilder();
    b.surface = Surf.Fabric;
    const neckline = neckY - 0.035;
    const vTip = neckline - 0.09;
    const ribbon = (path: (q: number) => [number, number], w: number, colour: string, lift = 0.008, backSide = false): void => {
      // Painted clothes stand off the measured surface; straps and plackets lie on top of them.
      const l = lift + dressed.puff;
      b.add(drapeRibbon(path, backSide ? back : front, w, 0, backSide ? -l : l), colour, 0, 0, 0);
    };
    const button = (y: number, colour: string): void => b.ellipsoid(0.007, 0.007, 0.003, 0, y, front(0, y) + 0.009, colour, 6);
    const tuckBottom = style === 'office' || style === 'uniform' || style === 'school' ? waistY + 0.03 : dressed.hemY + 0.02;
    switch (style) {
      case 'checked':
      case 'shirt':
      case 'office':
      case 'uniform':
      case 'school': {
        const open = ex.has('labcoat') ? S.y - 0.27 : vTip;
        ribbon((q) => [0.0, open - q * (open - tuckBottom)], 0.026, shadeHex(ex.has('labcoat') ? '#f6f5f0' : top, 0.88), 0.008);
        for (let y = open - 0.03; y > tuckBottom + 0.02; y -= 0.09) button(y, style === 'checked' ? '#e8e4d8' : shadeHex(top, 0.75));
        if (style === 'uniform' && !low) {
          // Chest pockets.
          for (const x of [-0.09, 0.09]) {
            const y = S.y - 0.12;
            ribbon((q) => [x, y + 0.05 - q * 0.1], 0.085, shadeHex(top, 0.85), 0.012);
            ribbon((q) => [x, y + 0.055 - q * 0.03], 0.09, shadeHex(top, 0.75), 0.016);
          }
        }
        if (style === 'uniform') {
          // Shoulder straps along the top of each shoulder, under any scarf.
          const shoulder = hb.depth(['torso']);
          const ridge = (x: number): number => {
            let y = neckY;
            while (y > S.y - 0.05 && !Number.isFinite(shoulder.frontAt(x, y, Number.NaN))) y -= 0.005;
            return y;
          };
          // (Short of the arm, turned down to it and set low: the body was measured with its arms held out, and a shoulder drops as they come to the side.)
          const slope = Math.atan2(ridge(0.08) - ridge(0.15), 0.07) + 0.17;
          const lift = dressed.puff - 0.011;
          for (const s of [-1, 1]) {
            const x = s * 0.112;
            const y = ridge(0.112);
            const z = (shoulder.frontAt(x, y - 0.02, 0.03) + shoulder.backAt(x, y - 0.02, -0.03)) / 2;
            b.box(0.09, 0.018, 0.05, x, y + lift, z, trim, 0, 0, -s * slope);
            if (ex.has('pips')) b.box(0.03, 0.01, 0.03, s * 0.132, y + lift + 0.011 - 0.02 * Math.tan(slope), z, '#d8b040', 0, 0, -s * slope);
          }
        }
        break;
      }
      case 'jacket': {
        // Zip down the open front and a high collar.
        ribbon((q) => [0.036, neckline - q * (neckline - dressed.hemY - 0.02)], 0.012, shadeHex(top, 0.7), 0.009);
        ribbon((q) => [-0.036, neckline - q * (neckline - dressed.hemY - 0.02)], 0.012, shadeHex(top, 0.7), 0.009);
        break;
      }
      case 'kurta':
        ribbon((q) => [0, neckline - q * 0.16], 0.03, trim, 0.008);
        break;
      default:
        break;
    }
    if (ex.has('tie')) {
      const col = L.top2 ?? '#8a2a2a';
      ribbon((q) => [0, neckline - 0.03 - q * (neckline - 0.03 - waistY - 0.04)], 0.045, col, 0.012);
      b.ellipsoid(0.018, 0.016, 0.01, 0, neckline - 0.022, front(0, neckline - 0.022) + 0.012, col, 8);
    }
    if (ex.has('badge')) b.box(0.05, 0.06, 0.01, -0.1, S.y - 0.09, front(-0.1, S.y - 0.09) + 0.014, '#d8b040');
    if (ex.has('stethoscope')) {
      const tube = '#25292f';
      for (const s of [-1, 1]) ribbon((q) => [s * (0.055 + q * 0.01), neckline + 0.01 - q * 0.2], 0.014, tube, 0.016);
      b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 10), '#c0c8d0', 0.065, neckline - 0.2, front(0.065, neckline - 0.2) + 0.02, Math.PI / 2);
    }
    if (ex.has('cross')) {
      const y = S.y - 0.1;
      b.box(0.07, 0.022, 0.006, -0.09, y, front(-0.09, y) + 0.01, '#c8281f');
      b.box(0.022, 0.07, 0.006, -0.09, y, front(-0.09, y) + 0.01, '#c8281f');
    }
    if (ex.has('crucifix')) {
      ribbon((q) => [0, neckline - q * 0.12], 0.006, '#3a2a1e', 0.01);
      b.box(0.018, 0.05, 0.01, 0, neckline - 0.14, front(0, neckline - 0.14) + 0.012, '#8a6a3a');
      b.box(0.038, 0.014, 0.01, 0, neckline - 0.13, front(0, neckline - 0.13) + 0.013, '#8a6a3a');
    }
    if (ex.has('pearls')) {
      // Three rows, each hanging a little lower than the one inside it.
      for (let row = 0; row < 3; row++) {
        const n = 17 + row * 4;
        for (let i = 0; i <= n; i++) {
          const q = (i / n) * 2 - 1;
          const [x, y] = [Math.sin(q * 1.35) * (0.066 + row * 0.011), neckline + 0.028 - Math.cos(q * 1.35) * (0.03 + row * 0.026)];
          b.ellipsoid(0.0072, 0.0072, 0.0072, x, y, front(x, y) + 0.011, '#f6f0e2', 8);
        }
      }
    }
    if (ex.has('satchel')) {
      const strap = (q: number): [number, number] => [-0.15 + q * 0.33, S.y + 0.03 - q * (S.y + 0.03 - hipY - 0.055)];
      // Over the end of a sari, too.
      const over = sari ? 0.03 : 0.012;
      ribbon(strap, 0.04, '#4e3521', over);
      ribbon(strap, 0.04, '#4e3521', over, true);
      // The bag lies on the back of the hip, turned with it, out of the way of the hand that hangs there.
      const bx = side(hipY) * 0.72;
      const [bz, turn] = [Math.min(back(bx, hipY - 0.1), back(bx, hipY + 0.1), back(bx * 0.6, hipY)) - 0.045 - dressed.puff, -0.5];
      const flap = (x: number, z: number): [number, number] => [bx + x * Math.cos(turn) + z * Math.sin(turn), bz - x * Math.sin(turn) + z * Math.cos(turn)];
      b.rbox(0.25, 0.22, 0.08, bx, hipY - 0.03, bz, '#6b4a2f', 0.022, 2, 0, turn);
      const [fx, fz] = flap(0, -0.012);
      b.rbox(0.26, 0.12, 0.084, fx, hipY + 0.04, fz, '#5a3e26', 0.022, 2, 0, turn);
      const [cx, cz] = flap(0, -0.056);
      b.rbox(0.035, 0.05, 0.008, cx, hipY - 0.015, cz, '#c8a45a', 0.003, 1, 0, turn);
    }
    if (ex.has('backpack')) {
      const pc = L.top2 ?? '#c8281f';
      const y = S.y - 0.2;
      const bz = back(0, y) - 0.085;
      b.rbox(0.3, 0.38, 0.16, 0, y, bz, pc, 0.05, 3);
      b.rbox(0.24, 0.13, 0.05, 0, y - 0.1, bz - 0.09, shadeHex(pc, 0.8), 0.02, 2);
      const y0 = topAt(0.09 * wk) - 0.004;
      for (const s of [-1, 1]) ribbon((q) => [s * (0.09 + q * q * 0.05), y0 - q * 0.34], 0.036, '#2a2a2e', 0.01);
    }
    if (ex.has('toolbelt')) {
      for (const s of [-1, 1]) {
        const x = s * 0.15;
        b.box(0.09, 0.13, 0.06, x, waistY - 0.06, front(x, waistY - 0.03) + 0.025, '#6b4a2f');
      }
      b.box(0.022, 0.18, 0.022, 0.19, waistY - 0.05, front(0.15, waistY - 0.03) + 0.05, '#9aa2aa');
    }
    if (ex.has('holster')) {
      const x = side(hipY) + 0.035 / wk;
      b.box(0.06, 0.15, 0.08, x, hipY - 0.02, (front(0, hipY) + back(0, hipY)) / 2 + 0.03, '#2a2620');
      b.box(0.04, 0.05, 0.05, x, hipY + 0.07, (front(0, hipY) + back(0, hipY)) / 2 + 0.03, '#16181c');
    }
    if (ex.has('lathi')) b.add(new THREE.CylinderGeometry(0.014, 0.014, 0.95, 6), '#b08a4a', side(hipY) + 0.03 / wk, hipY - 0.02, 0.05, 0.35, 0, 0.12);
    if (ex.has('net')) {
      b.box(0.1, 0.36, 0.24, -0.17, S.y - 0.06, 0, '#7a7a5c', 0, 0, 0.25);
      for (const z of [-0.1, 0, 0.1]) b.box(0.06, 0.06, 0.06, -0.25, S.y - 0.25, z, '#e0602a');
    }
    if (ex.has('dupatta') && !sari) {
      const d = new GeoBuilder();
      d.surface = Surf.Fabric;
      d.addPainted(dupatta(torso, waistY, S, trim, dressed.puff + 0.01));
      part('torso', d);
    }
    if (ex.has('scarf') && !zombie) out.push({ joint: 'torso', geo: scarf(torso, J.neck!, S, L.scarf ?? '#c4552d', ex.has('seated') || ex.has('backpack') ? 'none' : /braid|long|ponytail|french/.test(L.hairStyle) ? 'side' : 'both') });
    if (style === 'sari') {
      const p = new GeoBuilder();
      p.surface = Surf.Fabric;
      p.addPainted(pallu(torso, waistY, J.armL!, top, L.top2 ?? '#d8a530', dressed.puff + 0.008));
      part('torso', p);
    }
    {
      const geo = b.build();
      if (geo.getAttribute('position')) {
        geo.scale(wk, 1, 1);
        out.push({ joint: 'torso', geo });
      }
    }
    if (ex.has('torch')) {
      const y = S.y - 0.1;
      const x = -0.1 * wk;
      const t = new GeoBuilder();
      t.cylinder(0.035, 0.09, x, y, front(x / wk, y) + 0.034, '#2a2a2e', 10);
      part('torso', t);
      const g = new GeoBuilder();
      g.box(0.045, 0.045, 0.02, x, y + 0.045, front(x / wk, y) + 0.034, '#fff4cc');
      part('torso', g, true);
    }
  }

  // ---- Hanging cloth from the hips: a sari's or habit's skirt, kurta and coat tails, a skirt. ----
  {
    const cloth: THREE.BufferGeometry[] = [];
    if (sari && !ex.has('seated')) cloth.push(hangingCloth(hb, waistY, ankleY - 0.035, top, 1.16, { map: dressed.whole, border: style === 'sari' ? L.top2 ?? '#d8a530' : undefined }));
    if (style === 'kurta') cloth.push(hangingCloth(hb, Math.max(hipY - 0.02, dressed.hemY + 0.07), kneeY + 0.08, top, 1.12, { map: dressed.whole, lined: true, border: L.top2 ? shadeHex(L.top2, 1) : undefined, folds: 7 }));
    if (ex.has('labcoat')) cloth.push(hangingCloth(hb, Math.min(waistY + 0.02, Math.max(hipY, dressed.hemY + 0.15)), kneeY + 0.02, '#f6f5f0', 1.12, { map: dressed.whole, open: true, folds: 6 }));
    if (style === 'school' && sexOf(L) === 'f') cloth.push(hangingCloth(hb, waistY - 0.02, kneeY + 0.1, L.top2 ?? '#2a3a6a', 1.2, { map: dressed.whole, lined: true, folds: 12 }));
    // A belt round a tucked shirt, or a tool belt.
    const belted = (style === 'office' || style === 'uniform' || style === 'school') && !ex.has('labcoat');
    if (belted || ex.has('toolbelt')) {
      const half = ex.has('toolbelt') ? 0.03 : 0.02;
      const belt = new GeoBuilder();
      belt.surface = Surf.Fabric;
      belt.addPainted(hangingCloth(hb, waistY - 0.026 + half, waistY - 0.026 - half, ex.has('toolbelt') ? '#5a3e26' : '#2a2420', 1.02, { map: dressed.whole, snug: true, folds: 0 }));
      part('hips', belt);
    }
    for (const g of cloth) {
      const b = new GeoBuilder();
      b.surface = Surf.Fabric;
      b.addPainted(g);
      part('hips', b);
      // It swings with the legs under it (Figure.skin).
      out[out.length - 1]!.geo.userData.drape = true;
    }
  }
  void wear;
  return out;
}
