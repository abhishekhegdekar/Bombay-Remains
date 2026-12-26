import * as THREE from 'three';
import { BEND_PARS, bendUniform } from './bend';
import { wind, WIND_GUST_GLSL } from './wind';

/**
 * Water for the sea, lakes and rivers: one shader that moves. Small waves bend the light, the sky
 * shows in the surface at a slant, the sun or the moon leaves a glint, and along a shore the
 * waves wash up and back over the sand with a line of foam.
 *
 * Water is built as strips (see waterStrip). Each vertex knows how far it is from the shore, so
 * the foam and the wash need no extra geometry.
 */

/** A flat strip of water from x0 to x1 (x0 is the shore side), z0 to z1, at height y. */
export function waterStrip(x0: number, x1: number, z0: number, z1: number, y: number, colour: THREE.ColorRepresentation, shore: boolean): THREE.BufferGeometry {
  // A few columns near the shore so the distance (and the foam) is smooth there.
  const xs = shore ? [0, 0.5, 1, 2, 3.5, 6, 10, 18, 40, 80, 160].filter((d) => d < Math.abs(x1 - x0)).concat([Math.abs(x1 - x0)]) : [0, Math.abs(x1 - x0)];
  const dir = Math.sign(x1 - x0) || 1;
  const pos: number[] = [];
  const dist: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color(colour);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = x0 + dir * xs[i]!;
    const b = x0 + dir * xs[i + 1]!;
    const da = shore ? xs[i]! : 99;
    const db = shore ? xs[i + 1]! : 99;
    // Two triangles, facing up whichever way the strip runs.
    const quad: Array<[number, number, number]> = dir > 0
      ? [[a, z0, da], [b, z1, db], [b, z0, db], [a, z0, da], [a, z1, da], [b, z1, db]]
      : [[a, z0, da], [b, z0, db], [b, z1, db], [a, z0, da], [b, z1, db], [a, z1, da]];
    for (const [x, z, d] of quad) {
      pos.push(x, y, z);
      dist.push(d);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('shoreDist', new THREE.Float32BufferAttribute(dist, 1));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * A sheet of falling water: `rows` from the top down, each with its two ends. The shader draws the
 * strands and moves them, so the sheet goes by its own measure: the colour carries metres across and
 * metres down, and a shore distance below -10 says that it falls (-10 one side, -12 the other).
 */
export function waterFall(rows: ReadonlyArray<readonly [THREE.Vector3, THREE.Vector3]>): THREE.BufferGeometry {
  const [pos, dist, col]: [number[], number[], number[]] = [[], [], []];
  let down = 0;
  const downs = rows.map(([a], i) => (down += i ? a.distanceTo(rows[i - 1]![0]) : 0));
  for (let i = 1; i < rows.length; i++) {
    for (const [r, e] of [[i - 1, 0], [i, 0], [i - 1, 1], [i - 1, 1], [i, 0], [i, 1]] as const) {
      const [a, c] = rows[r]!;
      const at = e ? c : a;
      pos.push(at.x, at.y, at.z);
      dist.push(-10 - e * 2);
      col.push(e * a.distanceTo(c), downs[r]!, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('shoreDist', new THREE.Float32BufferAttribute(dist, 1));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const VERT = /* glsl */ `
attribute float shoreDist;
attribute vec3 color;
varying vec3 vWorld;
varying float vShore;
varying vec3 vCol;
#include <fog_pars_vertex>
${BEND_PARS}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vShore = shoreDist;
  vCol = color;
  vec4 mvPosition = viewMatrix * vec4(brBend(wp.xyz), 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uSky;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uAmbient;
uniform float uDetail;
uniform float uCalm;
uniform vec3 uPathDir;
uniform vec3 uPathCol;
#ifdef LAMP
uniform vec4 uLamp;
uniform vec3 uLampAt;
uniform vec3 uLampCol;
#endif
${WIND_GUST_GLSL}
varying vec3 vWorld;
varying float vShore;
varying vec3 vCol;
#include <fog_pars_fragment>

float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
// How much of a wave of length L is left when a pixel covers px metres of water: far off, waves too
// short to draw would come out as crawling stripes, so they flatten away instead.
float px;
float left(float L) { return 1.0 - smoothstep(0.12, 0.42, px / L); }
// Height of the small waves: a few travelling sines and a little noise.
float waves(vec2 p, float t) {
  float h = sin(dot(p, vec2(0.62, 0.21)) * 1.1 + t * 1.3) * 0.5 * left(8.7);
  h += sin(dot(p, vec2(-0.33, 0.74)) * 1.7 + t * 1.7) * 0.3 * left(4.6);
  h += sin(dot(p, vec2(0.91, -0.4)) * 2.9 + t * 2.3) * 0.15 * left(2.2);
  h += (vnoise(p * 1.6 + t * 0.4) - 0.5) * 0.5 * uDetail * left(1.2);
  // A slow river has no waves in ranks: long slicks that slide over each other instead.
  if (uCalm > 0.0) h = h * (1.0 - uCalm * 0.86) + (vnoise(p * vec2(0.16, 0.1) + vec2(t * 0.05, t * 0.11)) + 0.5 * vnoise(p * 0.37 - t * 0.09) - 0.75) * 1.1 * uCalm * left(9.0);
  // Chop raised by the shared wind: short waves running downwind, stronger as a gust passes,
  // so the gust fronts that bend the palms darken and roughen the water in bands.
  float wk = uWind.z * brGust(vec3(p.x, 0.0, p.y));
  h += sin(dot(p, uWind.xy) * 2.4 - t * 2.8) * 0.16 * wk * left(2.6);
  h += sin(dot(p, vec2(-uWind.y, uWind.x) * 0.6 + uWind.xy) * 3.7 - t * 3.3) * 0.06 * wk * left(1.5);
  return h;
}

// Water coming down a rock face: strands that tear apart as they drop, whiter where they are thick.
vec4 falling(float t) {
  vec2 q = vCol.rg;
  float side = abs(-11.0 - vShore);
  float fine = vnoise(vec2(q.x * 13.0, q.y * 0.55 - t * 3.4));
  float broad = vnoise(vec2(q.x * 4.2 + 7.0, q.y * 0.3 - t * 2.3));
  float drops = vnoise(vec2(q.x * 22.0, q.y * 2.6 - t * 9.0));
  float body = broad * 0.55 + fine * 0.45 + (drops - 0.5) * 0.22;
  float alpha = smoothstep(0.24, 0.62, body + 0.3 * (1.0 - side)) * (1.0 - smoothstep(0.55, 1.0, side + (fine - 0.5) * 0.5));
  vec3 white = (uAmbient * 0.9 + uSunCol * 0.45) * mix(vec3(0.42, 0.56, 0.64), vec3(0.88, 0.97, 1.0), smoothstep(0.35, 0.8, body));
  return vec4(white, alpha * 0.9);
}

void main() {
  vec2 p = vWorld.xz;
  float t = uTime;
  if (vShore < -9.0) {
    gl_FragColor = falling(t);
    #include <fog_fragment>
    return;
  }
  float e = 0.15;
  // (Seen at a slant a pixel is long and thin: the long side is what stripes.)
  px = max(length(dFdx(p)), length(dFdy(p)));
  float h = waves(p, t);
  vec3 n = normalize(vec3(-(waves(p + vec2(e, 0.0), t) - h) / e * 0.22, 1.0, -(waves(p + vec2(0.0, e), t) - h) / e * 0.22));
  vec3 view = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(n, view), 0.0), 4.0) * 0.85 + 0.08;

  // Deeper water further from the shore; shallow water shows a lighter, greener colour.
  float depth = smoothstep(0.0, 14.0, vShore);
  vec3 shallow = mix(vCol, vec3(0.45, 0.78, 0.74), 0.45);
  vec3 body = mix(shallow, vCol * 0.8, depth);
  vec3 lit = body * (uAmbient + uSunCol * max(dot(n, uSunDir), 0.0) * 0.6);
  vec3 col = mix(lit, uSky, fres);
#ifndef LAMP
  // The glint of the sun or the moon. (From the top of a lighthouse the sun is down, and has its path below.)
  vec3 hv = normalize(uSunDir + view);
  col += uSunCol * pow(max(dot(n, hv), 0.0), 180.0) * 1.6;
#endif

  // The broken path of light under a sun or a moon that stands low over the far side.
  if (uPathCol.b > 0.0) {
    vec3 rough = normalize(vec3(n.x * 1.7, 1.0, n.z * 1.7));
    float d = max(dot(rough, normalize(uPathDir + view)), 0.0);
    // A wide soft sheen that the swell moves through, and small glints that come and go on its crests.
    float spark = smoothstep(0.5, 0.85, vnoise(p * vec2(1.6, 4.2) * (1.0 - 0.7 * uCalm) + vec2(t * 0.35, -t * 0.8)));
#ifdef LAMP
    // (From high up, over a sun that is already down: a narrow road, not a sheet. Its waves run in ranks
    // that look woven from up here, so it goes by their gentlest slope, broken up by glints alone.)
    float road = pow(max(dot(normalize(vec3(n.x * 0.3, 1.0, n.z * 0.3)), normalize(uPathDir + view)), 0.0), 60.0);
    float broken = vnoise(p * vec2(0.09, 0.32) + vec2(t * 0.07, -t * 0.21)) * 0.6 + vnoise(p * vec2(0.4, 1.3) - vec2(t * 0.16, t * 0.3)) * 0.4;
    col += uPathCol * (0.36 * road * smoothstep(0.25, 0.7, broken) + 0.4 * spark * pow(road, 2.2));
#else
    col += uPathCol * (0.21 * pow(d, 9.0) + 0.42 * spark * pow(d, 110.0));
#endif
  }

#ifdef LAMP
  // The round light of a lamp: the water shows its own green in it, and every wave catches it on one side.
  {
    float d = length(p - uLamp.xy) / uLamp.z;
    float pool = uLamp.w * (smoothstep(1.12, 0.6, d) * 0.8 + 0.3 * exp(-d * d * 0.9));
    vec3 to = normalize(uLampAt - vWorld);
    vec3 tilted = normalize(vec3(n.x * 2.4, 1.0, n.z * 2.4));
    float glint = pow(max(dot(tilted, normalize(to + view)), 0.0), 34.0);
    float side = clamp(0.5 + 2.4 * dot(vec2(n.x, n.z), normalize(to.xz)), 0.0, 1.0);
    vec3 green = mix(vec3(0.46, 0.52, 0.42), vec3(0.14, 0.36, 0.33), smoothstep(0.1, 1.05, d));
    col += uLampCol * pool * (green * (0.35 + 0.95 * side) + 0.75 * glint);
  }
#endif

  // The wash: waves run up the sand and slide back, leaving a line of foam.
  float alpha = 1.0;
  if (vShore < 30.0) {
    float wash = 1.6 + 1.3 * sin(t * 0.9 + p.y * 0.07) + 0.4 * sin(t * 1.7 + p.y * 0.23);
    float edge = vShore - (2.6 - wash);
    alpha = smoothstep(0.0, 0.5, edge);
    float foamN = vnoise(p * vec2(3.0, 1.2) + vec2(t * 0.6, 0.0));
    float foam = (1.0 - smoothstep(0.0, 0.9 + foamN * 0.6, edge)) * alpha;
    // Breakers further out, parallel to the shore.
    float breaker = smoothstep(0.92, 1.0, sin(vShore * 0.45 - t * 1.2 + foamN * 0.8)) * smoothstep(1.5, 3.0, vShore) * (1.0 - smoothstep(6.0, 12.0, vShore));
    foam = max(foam, breaker * 0.45 * smoothstep(0.35, 0.7, foamN));
    col = mix(col, (uAmbient + uSunCol * 0.7) * 0.95, clamp(foam, 0.0, 1.0));
  }
  gl_FragColor = vec4(col, alpha);
  #include <fog_fragment>
}
`;

/** Where the moon stands over a far bank at night, and the colour it lays on the water. */
const MOON_LOW = new THREE.Vector3(0.16, 0.5, -0.85).normalize();
const MOON_PATH = new THREE.Color().setRGB(0.46, 0.6, 0.86);

export class WaterMaterial extends THREE.ShaderMaterial {
  /** `lit`: a lamp's light may fall on it (see `lamp`). */
  constructor(lit = false) {
    super({
      defines: lit ? { LAMP: 1 } : {},
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      fog: true,
      side: THREE.DoubleSide,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          brB: bendUniform,
          uSky: { value: new THREE.Color('#9ec8e0') },
          uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
          uSunCol: { value: new THREE.Color('#ffffff') },
          uAmbient: { value: new THREE.Color('#6a7a88') },
          uDetail: { value: 1 },
          // 1: a slow river, with no waves in ranks.
          uCalm: { value: 0 },
          uPathDir: { value: MOON_LOW.clone() },
          uPathCol: { value: new THREE.Color(0) },
          // x, z, radius and power of the light; where the lamp is; its colour.
          uLamp: { value: new THREE.Vector4(0, 0, 1, 0) },
          uLampAt: { value: new THREE.Vector3() },
          uLampCol: { value: new THREE.Color('#fff0cf') },
        },
      ]),
    });
    // Shared, not copied: the wind field moves them once a frame for everything.
    this.uniforms.uWind = wind.uWind;
    this.uniforms.uWindT = wind.uWindT;
  }

  /** Follows the scene's light: call once a frame. */
  sync(time: number, sky: THREE.Color, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight): void {
    const u = this.uniforms;
    u.uTime!.value = time;
    (u.uSky!.value as THREE.Color).copy(sky);
    (u.uSunDir!.value as THREE.Vector3).copy(sun.position).sub(sun.target.position).normalize();
    (u.uSunCol!.value as THREE.Color).copy(sun.color).multiplyScalar(Math.min(1.4, sun.intensity));
    (u.uAmbient!.value as THREE.Color).copy(hemi.color).multiplyScalar(hemi.intensity * 0.55);
  }

  /** Lays a path of light on the water towards a low sun; with nothing given, the moon's; `null` takes it off. */
  path(dir: THREE.Vector3 | null = MOON_LOW, col = MOON_PATH): void {
    if (dir) (this.uniforms.uPathDir!.value as THREE.Vector3).copy(dir);
    const c = this.uniforms.uPathCol!.value as THREE.Color;
    if (dir) c.copy(col);
    else c.setScalar(0);
  }
}
