import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';
import { hairFor, hairGeometry, skull } from './hair';
import { drawHat, isHat } from './hats';
import { Feature, HUMAN_BONES, humanBody, type HumanBody } from './human';
import { castNet, dhoti, dupatta, hangingCloth, pallu, sariSkirt, scarf, soilCloth, uparna, type Dressed } from './dress';
import { sexOf, shadeHex, type Extra, type Look } from './rig';
import { drapeRibbon } from './posedBody';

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

/** Height of the upper lip's top edge. */
function lipLine(hb: HumanBody): number {
  let y = -Infinity;
  for (let i = 0; i < hb.n; i++) if (hb.feature[i] === Feature.Lips) y = Math.max(y, hb.pos[i * 3 + 1]!);
  return y;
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
  if (real) {
    // What hangs below the neck lies on the clothes, not in them.
    const p = real.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      if (y > J.neck!.y - 0.03) continue;
      const behind = z < J.neck!.z;
      const on = behind ? dressed.trunk.backAt(x, y, Number.NaN) : dressed.trunk.frontAt(x, y, Number.NaN);
      const clear = dressed.puff + 0.007 + (i % 3) * 0.0012;
      if (Number.isFinite(on)) p.setZ(i, behind ? Math.min(z, on - clear) : Math.max(z, on + clear));
    }
    out.push({ joint: 'head', geo: real });
  }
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
    if (ex.has('tilak') && !zombie) {
      // Three lines of sandal paste across the brow, and a spot of red.
      const brow = (x: number, y: number): number => head.frontAt(x, y, fz(0, y));
      for (const [i, half] of [0.027, 0.03, 0.027].entries()) b.add(drapeRibbon((q) => [(q * 2 - 1) * half, eyeY + 0.043 + i * 0.0085], brow, 0.0048, 0, 0.0014), '#f0dc9a', 0, 0, 0);
      b.ellipsoid(0.0052, 0.0052, 0.002, 0, eyeY + 0.0515, fz(0, eyeY + 0.0515) + 0.0022, '#c8281f', 8);
    }
    if (ex.has('whiskers') && !zombie) {
      // A thick moustache, combed out to both sides over the corners of the mouth.
      const lip = lipLine(hb);
      const N = 14;
      for (const s of [-1, 1]) for (let lock = 0; lock < (low ? 3 : 5); lock++) {
        const v = lock / (low ? 2 : 4);
        const pts = Array.from({ length: N + 1 }, (_, i) => {
          const q = i / N;
          const x = s * (0.0015 + q * (0.036 - v * 0.006));
          const y = lip + 0.0125 - v * 0.0075 - q * q * (0.0135 - v * 0.004) + Math.sin(q * 3) * 0.0015;
          return new THREE.Vector3(x, y, fz(x, y) + 0.0032 * (1 - q * 0.55) - 0.0005);
        });
        const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, 0.0032, 6);
        // It tapers to its tip.
        const p = g.getAttribute('position');
        for (let i = 0; i <= N; i++) for (let k = 0; k <= 6; k++) {
          const at = i * 7 + k;
          const t = Math.sqrt(Math.max(0.02, 1 - (i / N) ** 3)) * (i ? 1 : 0.7);
          p.setXYZ(at, pts[i]!.x + (p.getX(at) - pts[i]!.x) * t, pts[i]!.y + (p.getY(at) - pts[i]!.y) * t, pts[i]!.z + (p.getZ(at) - pts[i]!.z) * t);
        }
        g.computeVertexNormals();
        b.add(g, shadeHex(L.hair, 0.86 + ((lock * 2 + (s > 0 ? 1 : 0)) % 3) * 0.07), 0, 0, 0);
      }
    }
    if (ex.has('shikha') && !zombie) {
      // The lock left at the back of a shaven head, tied and falling.
      const at = skull(hb);
      const y = at.crown - 0.052;
      const nape = (q: number): number => head.backAt(0, y - q * 0.075, at.z0);
      b.ellipsoid(0.02, 0.018, 0.006, 0, y, nape(0) + 0.001, shadeHex(L.hair, 0.86), 10);
      for (const s of [-1, 0, 1]) {
        const lock = [0, 0.3, 0.65, 1].map((q) => new THREE.Vector3(s * 0.006 * (1 - q * 0.6), y - q * 0.075, Math.min(nape(q), nape(0)) - 0.006 - Math.sin(q * Math.PI) * 0.004));
        b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lock), 8, 0.0055, 6), shadeHex(L.hair, 0.88 + s * 0.05), 0, 0, 0);
      }
      b.ellipsoid(0.0125, 0.006, 0.009, 0, y - 0.012, Math.min(nape(0.16), nape(0)) - 0.007, '#c8281f', 8);
    }
    if (ex.has('glasses')) {
      // They rest on the bridge of the nose, clear of the brows and lashes.
      const sk = skull(hb);
      const earZ = sk.z1 - (sk.z1 - sk.z0) * 0.52;
      const gz = Math.max(fz(0, eyeY - 0.004), fz(ex0, eyeY + 0.02), fz(ex0, eyeY - 0.022)) + 0.006;
      // Each arm runs straight from a hinge beside the lens to the top of the ear, clear of the temple.
      const side: Array<[number, number]> = [];
      for (let i = 0; i < hb.n; i++) {
        const [x, y, z] = [Math.abs(hb.pos[i * 3]!), hb.pos[i * 3 + 1]!, hb.pos[i * 3 + 2]!];
        if (HUMAN_BONES[hb.bone[i]!] === 'head' && Math.abs(y - eyeY - 0.005) < 0.016 && z > earZ + 0.012 && z < gz) side.push([x + 0.003, (z - earZ) / (gz - earZ)]);
      }
      const ear = Math.max(ex0 + 0.03, ...side.map((q) => q[0]));
      const hinge = Math.max(ex0 + 0.029, ...side.filter((q) => q[1] > 0.15).map(([x, t]) => (x - ear * (1 - t)) / t));
      for (const s of [-1, 1]) {
        b.add(new THREE.TorusGeometry(0.0235, 0.0018, 5, 20), '#1c1c1e', s * ex0, eyeY, gz);
        b.box(hinge - ex0 - 0.02, 0.004, 0.004, s * (hinge + ex0 + 0.022) * 0.5, eyeY + 0.004, gz, '#1c1c1e');
        b.box(0.003, 0.004, Math.hypot(gz - earZ, ear - hinge), s * (hinge + ear) * 0.5, eyeY + 0.004, (gz + earZ) / 2, '#1c1c1e', 0, s * Math.atan2(hinge - ear, gz - earZ));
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
    // A flat piece sewn or pinned on: it bends with the chest as one smooth sheet, not with every small step of it.
    const panel = (x: number, y0: number, y1: number, w: number, colour: string, lift: number): void => {
      const N = 5;
      const g = new THREE.PlaneGeometry(w, y1 - y0, N, N);
      const p = g.getAttribute('position');
      const near = (px: number, py: number): number => {
        let sum = 0;
        let most = -Infinity;
        for (const dx of [-0.008, 0, 0.008]) for (const dy of [-0.008, 0, 0.008]) {
          const z = front(px + dx, py + dy);
          sum += z / 9;
          most = Math.max(most, z);
        }
        return (sum + most) / 2;
      };
      for (let i = 0; i < p.count; i++) {
        const [px, py] = [x + p.getX(i), (y0 + y1) / 2 + p.getY(i)];
        p.setXYZ(i, px, py, near(px, py) + dressed.puff + lift);
      }
      g.computeVertexNormals();
      b.add(g, colour, 0, 0, 0);
    };
    const button = (y: number, colour: string): void => b.ellipsoid(0.007, 0.007, 0.003, 0, y, front(0, y) + dressed.puff + 0.0045, colour, 6);
    const tuckBottom = style === 'office' || style === 'uniform' || style === 'school' ? waistY + 0.03 : dressed.hemY + 0.02;
    switch (style) {
      case 'checked':
      case 'shirt':
      case 'office':
      case 'uniform':
      case 'school': {
        const open = ex.has('labcoat') ? S.y - 0.27 : vTip;
        ribbon((q) => [0.0, open - q * (open - tuckBottom)], 0.026, shadeHex(ex.has('labcoat') ? '#f6f5f0' : top, 0.88), 0.003);
        if (!ex.has('tie')) for (let y = open - 0.03; y > tuckBottom + 0.02; y -= 0.09) button(y, style === 'checked' ? '#e8e4d8' : shadeHex(top, 0.75));
        if (style === 'uniform' && !low) {
          // Chest pockets.
          for (const x of [-0.09, 0.09]) {
            const y = S.y - 0.12;
            panel(x, y - 0.05, y + 0.05, 0.085, shadeHex(top, 0.85), 0.006);
            panel(x, y + 0.025, y + 0.055, 0.09, shadeHex(top, 0.75), 0.009);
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
        ribbon((q) => [0.036, neckline - q * (neckline - dressed.hemY - 0.02)], 0.012, shadeHex(top, 0.7), 0.004);
        ribbon((q) => [-0.036, neckline - q * (neckline - dressed.hemY - 0.02)], 0.012, shadeHex(top, 0.7), 0.004);
        break;
      }
      case 'kurta':
        ribbon((q) => [0, neckline - q * 0.16], 0.03, ex.has('dhoti') ? shadeHex(top, 0.86) : trim, 0.003);
        break;
      default:
        break;
    }
    if (ex.has('tie')) {
      const col = L.top2 ?? '#8a2a2a';
      ribbon((q) => [0, neckline - 0.03 - q * (neckline - 0.03 - waistY - 0.04)], 0.045, col, 0.008);
      b.ellipsoid(0.018, 0.016, 0.01, 0, neckline - 0.022, front(0, neckline - 0.022) + 0.012, col, 8);
    }
    if (ex.has('badge')) {
      // Pinned flat to the cloth.
      panel(-0.092, S.y - 0.118, S.y - 0.07, 0.04, '#8f7228', 0.0125);
      panel(-0.092, S.y - 0.115, S.y - 0.073, 0.034, '#d8b040', 0.0145);
    }
    if (ex.has('stethoscope')) {
      // A rubber tube round the back of the neck and down both sides, the two ends meeting low on the
      // chest in the one that carries the disc; the ear-pieces hang off the other end.
      const rubber = '#2b3a44';
      const on = (x: number, y: number, lift = 0.012): [number, number, number] => [x, y, front(x, y) + dressed.puff + lift];
      const nape = back(0, neckY - 0.01) - 0.016;
      for (const s of [-1, 1]) {
        b.tube([[0, neckY + 0.012, nape], [s * 0.05, neckY + 0.012, nape * 0.6], [s * 0.074, neckline + 0.055, front(s * 0.07, neckline) * 0.35], on(s * 0.07, neckline - 0.015, 0.018), on(s * 0.052, neckline - 0.1), on(s * 0.02, neckline - 0.17), on(0, neckline - 0.19)], 0.0055, rubber, 0.03, 7);
      }
      b.tube([on(0, neckline - 0.185), on(0.004, neckline - 0.22), on(0.03, neckline - 0.262, 0.014)], 0.0062, rubber, 0.02, 7);
      const [dx, dy, dz] = on(0.036, neckline - 0.274, 0.012);
      b.add(new THREE.CylinderGeometry(0.021, 0.018, 0.013, 16), '#c6ccd2', dx, dy, dz, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.0165, 0.0165, 0.004, 16), '#e9edf0', dx, dy, dz + 0.008, Math.PI / 2);
    }
    if (ex.has('cross')) {
      const y = S.y - 0.1;
      ribbon((q) => [-0.112 + q * 0.05, y], 0.016, '#c8281f', 0.004);
      ribbon((q) => [-0.087, y + 0.025 - q * 0.05], 0.016, '#c8281f', 0.004);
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
          b.ellipsoid(0.0072, 0.0072, 0.0072, x, y, front(x, y) + 0.017, '#f6f0e2', 8);
        }
      }
    }
    if (ex.has('satchel')) {
      const bag = L.bag ?? '#6b4a2f';
      const leather = shadeHex(bag, 0.73);
      // Over the end of a sari, too.
      const over = sari ? 0.03 : 0.01;
      // One strap: up from the bag, across the back, over the far shoulder, across the chest and round the side to the bag.
      const y0 = topAt(0.1 * wk) - 0.004;
      const y1 = hipY + 0.13;
      const edge = side(y1) * 0.9;
      const across = (to: number, low: number) => (q: number): [number, number] => [-0.1 + (to + 0.1) * q ** 1.15, y0 - q * (y0 - low)];
      ribbon(across(edge, y1), 0.036, leather, over);
      ribbon(across(edge * 0.85, hipY + 0.06), 0.036, leather, over, true);
      const zf = front(edge, y1) + dressed.puff + over;
      const zb = back(edge, y1) - dressed.puff - over;
      const out = side(y1 - 0.02) * 1.03 + (dressed.puff + 0.006) / wk;
      b.tube([[edge * 0.96, y1 + 0.012, zf], [out * 0.99, y1 - 0.012, zf * 0.62 + zb * 0.38], [out, y1 - 0.03, zf * 0.3 + zb * 0.7], [side(hipY) * 0.95, hipY + 0.075, zb - 0.012]], 0.0115, leather, 0.02, 7);
      // The bag lies on the back of the hip, turned with it, out of the way of the hand that hangs there.
      const bx = side(hipY) * 0.72;
      const [bz, turn] = [Math.min(back(bx, hipY - 0.1), back(bx, hipY + 0.1), back(bx * 0.6, hipY)) - 0.045 - dressed.puff, -0.5];
      const flap = (x: number, z: number): [number, number] => [bx + x * Math.cos(turn) + z * Math.sin(turn), bz - x * Math.sin(turn) + z * Math.cos(turn)];
      b.rbox(0.25, 0.22, 0.08, bx, hipY - 0.03, bz, bag, 0.022, 2, 0, turn);
      const [fx, fz] = flap(0, -0.012);
      b.rbox(0.26, 0.12, 0.084, fx, hipY + 0.04, fz, shadeHex(bag, 0.84), 0.022, 2, 0, turn);
      const [cx, cz] = flap(0, -0.056);
      b.rbox(0.035, 0.05, 0.008, cx, hipY - 0.015, cz, '#c8a45a', 0.003, 1, 0, turn);
    }
    if (ex.has('backpack')) {
      const pc = L.top2 ?? '#c8281f';
      const y = S.y - 0.2;
      // Its flat side rests on the shoulder blades.
      const bz = Math.min(back(0, y + 0.1), back(0.08, y + 0.1), back(0, y - 0.1)) - 0.066 - dressed.puff;
      b.rbox(0.3, 0.38, 0.14, 0, y, bz, pc, 0.05, 3);
      b.rbox(0.24, 0.13, 0.05, 0, y - 0.1, bz - 0.08, shadeHex(pc, 0.8), 0.02, 2);
      // Each strap runs over the shoulder, down the front, round under the arm and back to the pack.
      const strap = '#2a2a2e';
      const y0 = topAt(0.09 * wk) - 0.004;
      const y1 = S.y - 0.3;
      const edge = side(y1) * 0.9;
      for (const s of [-1, 1]) {
        ribbon((q) => [s * (0.09 + (edge - 0.09) * q ** 2.2), y0 - q * (y0 - y1)], 0.034, strap, 0.008);
        const [zf, zb] = [front(edge, y1) + dressed.puff + 0.008, back(edge, y1) - dressed.puff - 0.008];
        b.tube([[s * edge * 0.97, y1 + 0.004, zf], [s * side(y1) * 1.04, y1, (zf * 2 + zb) / 3], [s * side(y1) * 1.04, y1 - 0.004, (zf + zb * 2) / 3], [s * edge * 0.95, y1 - 0.01, zb], [s * 0.12, y1 - 0.03, bz + 0.03]], 0.0105, strap, 0.03, 7);
      }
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
      const n = new GeoBuilder();
      n.surface = Surf.Fabric;
      castNet(n, torso, waistY, S, dressed.puff + 0.008);
      part('torso', n);
    }
    if (ex.has('dupatta') && !sari) {
      const d = new GeoBuilder();
      d.surface = Surf.Fabric;
      d.addPainted(dupatta(torso, waistY, S, trim, dressed.puff + 0.01));
      part('torso', d);
    }
    if (ex.has('uparna')) {
      const u = new GeoBuilder();
      u.surface = Surf.Fabric;
      u.addPainted(uparna(torso, waistY, S, trim, '#a8341c', dressed.puff + 0.007));
      part('torso', u);
    }
    if (ex.has('mala')) {
      // A string of dark beads down the front, over the shirt.
      for (let i = 0; i <= 26; i++) {
        const q = (i / 26) * 2 - 1;
        const x = Math.sin(q * 1.4) * 0.074;
        const y = neckline + 0.03 - Math.cos(q * 1.4) * 0.17;
        b.ellipsoid(0.0066, 0.0066, 0.0066, x, y, front(x, y) + 0.009, i % 2 ? '#6b3418' : '#7d4120', 6);
      }
    }
    if (ex.has('scarf') && !zombie) out.push({ joint: 'torso', geo: scarf(torso, J.neck!, S, L.scarf ?? '#c4552d', ex.has('seated') || ex.has('backpack') ? 'none' : /braid|long|ponytail|french/.test(L.hairStyle) ? 'side' : 'both') });
    if (style === 'habit' && L.hairStyle === 'veil') {
      // The white collar stands close round the neck, its ends under the veil.
      const pos: number[] = [];
      const on = (i: number, k: number): [number, number, number] => {
        const a = ((i / 24) * 2 - 1) * 1.75;
        const u = k / 5;
        const ahead = Math.cos(a);
        const r = 0.069 + 0.042 * u ** 1.4;
        return [Math.sin(a) * r * (1 + 0.2 * u), neckY + 0.034 - ahead * 0.02 - u * (0.066 + ahead * 0.012), J.neck!.z + 0.004 + ahead * r];
      };
      for (let i = 0; i < 24; i++) for (let k = 0; k < 5; k++) for (const [p, q] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] as const) pos.push(...on(i + p, k + q));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      const c = new GeoBuilder();
      c.surface = Surf.Fabric;
      c.add(g, '#f2efe6', 0, 0, 0);
      part('torso', c);
    }
    if (style === 'sari') {
      const p = new GeoBuilder();
      p.surface = Surf.Fabric;
      p.addPainted(pallu(torso, waistY, J.armL!, top, L.top2 ?? '#d8a530', dressed.puff + 0.01, ex.has('seated') ? waistY + 0.02 : hipY - 0.06, !hb.spec.low));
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
    if (style === 'sari' && !ex.has('seated')) cloth.push(sariSkirt(hb, dressed.whole, waistY + 0.03, ankleY - 0.035, top, L.top2 ?? '#d8a530'));
    if (style === 'habit' && !ex.has('seated')) cloth.push(hangingCloth(hb, waistY, ankleY - 0.035, top, 1.16, { map: dressed.whole }));
    // (Over a dhoti the kurta is cut shorter, to show it.)
    if (ex.has('dhoti')) cloth.push(dhoti(hb, dressed.whole, kneeY + 0.25, ankleY + 0.05, L.legs, trim));
    if (style === 'kurta') cloth.push(hangingCloth(hb, Math.max(hipY + (ex.has('dhoti') ? 0.04 : -0.02), dressed.hemY + 0.07), kneeY + (ex.has('dhoti') ? 0.2 : 0.08), top, ex.has('dhoti') ? 1.18 : 1.12, { map: dressed.whole, lined: true, border: L.top2 && !ex.has('dhoti') ? shadeHex(L.top2, 1) : undefined, folds: 7 }));
    if (ex.has('labcoat')) cloth.push(hangingCloth(hb, Math.min(waistY + 0.02, Math.max(hipY, dressed.hemY + 0.15)), kneeY + 0.02, '#f6f5f0', 1.12, { map: dressed.whole, open: true, folds: 6 }));
    if (style === 'school' && sexOf(L) === 'f') cloth.push(hangingCloth(hb, waistY - 0.02, kneeY + 0.1, L.top2 ?? '#2a3a6a', 1.2, { map: dressed.whole, lined: true, folds: 12 }));
    // A belt round a tucked shirt, or a tool belt.
    const belted = (style === 'office' || style === 'uniform' || style === 'school') && !ex.has('labcoat');
    if (belted || ex.has('toolbelt')) {
      const half = ex.has('toolbelt') ? 0.03 : 0.02;
      const belt = new GeoBuilder();
      belt.surface = Surf.Fabric;
      belt.addPainted(hangingCloth(hb, dressed.beltY + half, dressed.beltY - half, ex.has('toolbelt') ? '#5a3e26' : '#2a2420', 1.02, { map: dressed.whole, snug: true, folds: 0 }));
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
  if (zombie) for (const q of out) if (!q.glow && q.geo !== real) soilCloth(q.geo, L);
  return out;
}
