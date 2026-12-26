import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { GeoBuilder } from './geo';
import { farBlock } from './masonry';
import { Surf } from './surfaces';

/**
 * Back Bay at twenty to three: the Queen's Necklace seen from the hill at its north end, the old
 * fronts along the drive, the towers of Nariman Point and the city behind, whose lights go out in
 * `BLOCKS` steps from the near end of the curve to the far one. The water shows every lamp as a
 * streak towards the eye, and loses it with the lamp.
 *
 * Axes: the viewer's own rooftop is round the origin; the bay's middle is at (`BX`, `BZ`).
 */

export const BLOCKS = 9;
const [BX, BZ, BR] = [-230, -170, 230];
/** The drive runs from this bearing to that one, as seen from the middle of the bay. */
const [FROM, TO] = [0.78, -0.95];
const LAMPS = 74;

export interface Bay {
  solid: GeoBuilder;
  /** The lights of each block, in the order they go out. */
  glows: GeoBuilder[];
  water: THREE.Mesh;
}

/** How many blocks are dark; the water reads it. */
export const bayDark = { value: 0 };

/** Dark water in the curve of the drive: a slow swell, the sky at a low angle, and the lamps drawn out over it. */
function water(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: { value: 0 }, uSky: { value: new THREE.Color('#4a4a66') } },
    vertexShader: /* glsl */ `
#include <fog_pars_vertex>
varying vec3 vBay;
varying vec2 vOwn;
void main() {
  vOwn = position.xz;
  vBay = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 mvPosition = viewMatrix * vec4(vBay, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uT;
uniform float uDark;
uniform vec3 uSky;
varying vec3 vBay;
varying vec2 vOwn;
float bHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float bNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x), mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec3 v = cameraPosition - vBay;
  float away = length(v);
  v /= away;
  float swell = bNoise(vOwn * vec2(0.045, 0.1) + uT * 0.08) * 0.6 + bNoise(vOwn * vec2(0.16, 0.3) - uT * 0.16) * 0.4;
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(v.y, 0.0, 1.0), 4.0);
  vec3 c = mix(vec3(0.010, 0.018, 0.032), uSky, fres * (0.4 + 0.8 * swell));
  // On from the eye over the water, to where that line of sight comes ashore: the lamps there are the ones it shows.
  vec2 d = -normalize(v.xz);
  vec2 q = vOwn - vec2(${BX.toFixed(1)}, ${BZ.toFixed(1)});
  float along = dot(q, d);
  float go = -along + sqrt(max(0.0, along * along - dot(q, q) + ${(BR * BR).toFixed(1)}));
  vec2 shore = q + d * go;
  float s = (${FROM.toFixed(3)} - atan(shore.y, shore.x)) / ${(FROM - TO).toFixed(3)};
  float on = smoothstep(-0.02, 0.06, s) * smoothstep(1.0, 0.72, s) * step(uDark, floor(s * ${BLOCKS.toFixed(1)}) + 0.5);
  float beat = abs(fract(s * ${LAMPS.toFixed(1)} + (bNoise(vOwn * vec2(0.5, 0.35) + uT * 0.6) - 0.5) * (0.3 + go * 0.02)) - 0.5) * 2.0;
  float streak = smoothstep(0.7, 0.0, beat) * exp(-go * 0.013) + 0.3 * exp(-go * 0.007);
  float broken = 0.35 + 0.65 * smoothstep(0.25, 0.75, bNoise(vOwn * 0.4 - uT * 0.5) * 0.6 + bNoise(vOwn * 1.1 + uT * 0.8) * 0.4);
  c += vec3(1.0, 0.6, 0.24) * on * streak * broken * 0.8;
  // The moon behind the cloud, as a broad broken path.
  vec3 n = normalize(vec3((bNoise(vOwn * vec2(0.5, 0.9) + uT * 0.4) - 0.5) * 0.3, 1.0, (bNoise(vOwn.yx * vec2(0.9, 0.5) - uT * 0.35) - 0.5) * 0.3));
  c += vec3(0.62, 0.7, 0.9) * pow(max(0.0, dot(reflect(-v, n), normalize(vec3(-0.25, 0.3, -0.92)))), 60.0) * 0.3;
  gl_FragColor = vec4(c, 1.0);
  #include <fog_fragment>
}`,
  });
  m.uniforms.uDark = bayDark;
  // Round the curve of the drive on the land's side, and out to the open sea on the other.
  const edge = Array.from({ length: 65 }, (_, i) => {
    const a = FROM + ((TO - FROM) * i) / 64;
    return new THREE.Vector2(BX + Math.cos(a) * (BR - 2), -(BZ + Math.sin(a) * (BR - 2)));
  });
  const [near, far] = [edge[0]!, edge[64]!];
  const shape = new THREE.Shape([...edge, new THREE.Vector2(far.x - 30, 700), new THREE.Vector2(-900, 700), new THREE.Vector2(-900, near.y - 60), new THREE.Vector2(near.x - 90, near.y - 60)]);
  const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, 0.15, 0);
  const mesh = new THREE.Mesh(g, m);
  mesh.userData.ownsMaterial = mesh.userData.backdrop = mesh.userData.noCast = true;
  return mesh;
}

/** The drive itself round the water: sea wall, promenade, six lanes, a lamp on either side, and the Art Deco fronts. */
function drive(b: GeoBuilder, glows: GeoBuilder[], rng: Rng): void {
  const n = 140;
  const seg = (BR * (FROM - TO)) / n;
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) / n;
    const a = FROM + (TO - FROM) * s;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const turn = Math.PI / 2 - a;
    /** A box `out` metres inland of the water's edge. */
    const ring = (w: number, h: number, d: number, out: number, y: number, col: string): void => b.box(w, h, d, BX + ca * (BR + out), y, BZ + sa * (BR + out), col, 0, turn, 0);
    b.surface = Surf.Concrete;
    ring(seg + 0.05, 1.2, 1.2, -1.5, 0.6, '#8a8272');
    ring(seg + 0.05, 0.3, 5, 1.5, 0.15, '#6a655c');
    ring(seg + 0.05, 0.36, 2.2, 14, 0.18, '#55564e');
    b.surface = Surf.Asphalt;
    ring(seg + 0.05, 0.2, 20, 14, 0.1, '#2b2d33');
    b.surface = Surf.None;
    if (i % 3 === 0) for (const out of [9, 19]) ring(1.4, 0.02, 0.14, out, 0.215, '#8d8a80');
    const g = glows[Math.min(BLOCKS - 1, Math.floor(s * BLOCKS))]!;
    if (i % 2 === 0) for (const out of [3.4, 24.5]) {
      const [x, z] = [BX + ca * (BR + out), BZ + sa * (BR + out)];
      b.box(0.16, 8, 0.16, x, 4, z, '#4a4d52');
      g.box(1, 0.35, 1, x, 7.9, z, '#ffc873');
      // Its light on the road under it.
      g.addPainted(pool().translate(x + (out > 9 ? -ca : ca) * 2.4, 0.33, z + (out > 9 ? -sa : sa) * 2.4));
    }
    if (i % 6 === 3) deco(b, g, rng, a, seg * 5.6, i);
  }
}

/** Lamplight lying on the road: warm under the lamp, gone into the tar at its rim. */
function pool(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(4.2, 14).rotateX(-Math.PI / 2);
  const [mid, rim] = [new THREE.Color('#5c4322'), new THREE.Color('#0d1220')];
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) (i ? rim : mid).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g.toNonIndexed();
}

/** One of the old fronts facing the sea: bands of balcony wrapped round its corners, a stair tower, and its roof as the hill sees it. */
function deco(b: GeoBuilder, g: GeoBuilder, rng: Rng, a: number, w: number, i: number): void {
  const [ca, sa, turn] = [Math.cos(a), Math.sin(a), Math.PI / 2 - a];
  const [x, z, fh] = [BX + ca * (BR + 36), BZ + sa * (BR + 36), 3.3];
  const floors = rng.int(5, 8);
  const h = floors * fh;
  const wall = ['#8e8676', '#7d8a80', '#93806e', '#84808c'][(i / 6 | 0) % 4]!;
  const pale = `#${new THREE.Color(wall).lerp(new THREE.Color('#d8cfb8'), 0.4).getHexString()}`;
  const put = (to: GeoBuilder, wide: number, tall: number, deep: number, along: number, y: number, out: number, col: string): void =>
    to.box(wide, tall, deep, x - ca * out - sa * along, y, z - sa * out + ca * along, col, 0, turn, 0);
  b.surface = Surf.Plaster;
  put(b, w, h, 13.4, 0, h / 2, 0, wall);
  b.surface = Surf.None;
  const cols = 6;
  for (let f = 0; f < floors; f++) {
    const y = f * fh;
    put(b, w + 0.7, 0.75, 14.8, 0, y + fh - 0.1, 0, pale);
    put(b, w + 0.5, 0.1, 14.6, 0, y + fh + 0.62, 0, '#5b5a55');
    for (let k = 0; k < cols; k++) {
      const along = -w / 2 + (w * (k + 0.5)) / cols;
      const lit = rng.chance(0.28);
      put(lit ? g : b, (w / cols) * 0.72, 1.5, 0.08, along, y + 1.65, 6.75, lit ? ['#e8a860', '#d99a58', '#c9b48a'][rng.int(0, 3)]! : '#1b2028');
    }
  }
  put(b, 2.4, h + 3, 1.4, w * 0.1, (h + 3) / 2, 7.1, pale);
  put(b, 0.5, h + 4.6, 1.5, w * 0.1, (h + 4.6) / 2, 7.2, wall);
  put(b, w + 0.4, 0.3, 14.4, 0, h + 0.1, 0, '#3f3f42');
  for (const o of [-7.1, 7.1]) put(b, w + 0.6, 0.9, 0.3, 0, h + 0.5, o, pale);
  put(b, 3, 2.6, 3.4, w * 0.2, h + 1.5, -3, wall);
  b.cylinder(1.1, 1.8, x + sa * w * 0.22, h + 1.2, z - ca * w * 0.22, '#191a1e', 10);
}

/** Our own roof in the foreground: its parapet, tanks on their stand, a dish, an aerial, washing nobody has taken in. */
function rooftop(b: GeoBuilder): void {
  b.surface = Surf.Concrete;
  b.box(16, 0.3, 12, 0, 18, 10, '#4a4c50');
  b.box(16, 1, 0.3, 0, 18.6, 4.2, '#5a5c60');
  b.surface = Surf.None;
  for (const [x, z] of [[-3.6, 4.9], [-2.1, 5.6]] as const) {
    b.cylinder(0.75, 1.7, x, 19.75, z, '#1a1c20', 18);
    b.box(1.7, 0.6, 1.7, x, 18.45, z, '#24262a');
  }
  b.ellipsoid(0.55, 0.55, 0.1, 3.2, 19.9, 5, '#2a2c30', 16, -0.4, 0.5, 0);
  b.box(0.06, 3.4, 0.06, 2.4, 20.3, 4.7, '#2a2c30');
  for (const y of [21.2, 21.7]) b.box(1.4, 0.04, 0.04, 2.4, y, 4.7, '#2a2c30');
}

export function buildBay(rng: Rng): Bay {
  const b = new GeoBuilder();
  const glows = Array.from({ length: BLOCKS }, () => new GeoBuilder());
  rooftop(b);
  b.surface = Surf.Concrete;
  b.box(800, 0.2, 800, 0, -0.1, -200, '#191c22');
  b.surface = Surf.None;
  drive(b, glows, rng);
  // Nariman Point at the far end of the curve.
  const last = glows[BLOCKS - 1]!;
  const [ex, ez] = [BX + Math.cos(TO - 0.08) * (BR + 30), BZ + Math.sin(TO - 0.08) * (BR + 30)];
  for (const [dx, dz, h, w] of [[-4, -6, 86, 14], [14, 4, 70, 16], [-20, 10, 64, 13], [6, 24, 92, 15], [28, -10, 58, 14]] as const) {
    farBlock(b, last, rng, ex + dx, ez + dz, w, 14, h, '#5a6070', 0.2);
    last.box(0.6, 0.6, 0.6, ex + dx, h + 5, ez + dz, '#ff3a2a');
  }
  // The city behind the drive, in its grid: the old low blocks near us, and towers standing out of them.
  const walls = ['#5f6470', '#6e6860', '#5d6a6c', '#746a5c', '#5c6078', '#6b5f64'];
  for (let gx = -220; gx <= 220; gx += 15) for (let gz = -20; gz >= -360; gz -= 15) {
    if (rng.chance(0.15) || Math.hypot(gx - BX, gz - BZ) < BR + 52 || gx > 100 - gz * 0.8) continue;
    const tower = rng.chance(0.08);
    const h = tower ? rng.range(40, 70) : rng.range(11, 27) - gz / 36;
    const [x, z] = [gx + rng.range(-2, 2), gz + rng.range(-2, 2)];
    const g = glows[Math.min(BLOCKS - 1, Math.floor(((gx + 220) / 440) * BLOCKS))]!;
    farBlock(b, g, rng, x, z, rng.range(8, 12), rng.range(8, 11), h, walls[rng.int(0, walls.length)]!, 0.22, gz < -110);
    if (rng.chance(0.5)) g.box(0.5, 0.25, 0.5, x + rng.range(-3, 3), 6, z + 8.5, '#ffc27a');
  }
  return { solid: b, glows, water: water() };
}
