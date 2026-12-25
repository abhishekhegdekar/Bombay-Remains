import * as THREE from 'three';
import generic from '../assets/tex/generic.webp?url';
import asphalt from '../assets/tex/asphalt.webp?url';
import concrete from '../assets/tex/concrete.webp?url';
import brick from '../assets/tex/brick.webp?url';
import sand from '../assets/tex/sand.webp?url';
import grass from '../assets/tex/grass.webp?url';
import fabric from '../assets/tex/fabric.webp?url';
import rock from '../assets/tex/rock.webp?url';
import wood from '../assets/tex/wood.webp?url';
import metal from '../assets/tex/metal.webp?url';
import plaster from '../assets/tex/plaster.webp?url';
import tile from '../assets/tex/tile.webp?url';
import leaf from '../assets/tex/leaf.webp?url';
import { wind, WIND_GUST_GLSL } from './wind';

/**
 * Surface detail for the low-poly world: a texture array of tileable surfaces (made by
 * tools/bake-textures.mjs), projected from three sides in world space so no model needs texture
 * coordinates. Each texel packs a normal (R, G) and a colour detail (B) that shades the flat
 * vertex colour. Vertices pick a surface through a `surf` attribute (see GeoBuilder.surface).
 *
 * Loads after the menu shows; until then (and on Low graphics) materials look as they did.
 */
/**
 * `None` stays smooth and plain; `Blade` is grass: plain too, but lit by its own soft normals. `Metal`
 * is ribbed sheet that rusts from the ground up (roofs, shutters, gates): painted machines, pipes and
 * pots are `None`. `Wreck` is the paint of a car left out in the rains: smooth, with rust coming through.
 * `Pane` is a closed car window: as `None`, but told apart so that no dust or rust is put on it.
 */
export const Surf = { None: -1, Generic: 0, Asphalt: 1, Concrete: 2, Brick: 3, Sand: 4, Grass: 5, Fabric: 6, Rock: 7, Wood: 8, Metal: 9, Plaster: 10, Tile: 11, Leaf: 12, Blade: -2, Pane: -1.25, Wreck: -4 } as const;
export type Surf = (typeof Surf)[keyof typeof Surf];

const URLS = [generic, asphalt, concrete, brick, sand, grass, fabric, rock, wood, metal, plaster, tile, leaf];
const LAYERS = URLS.length;
/** Metres covered by one tile of each surface. */
const TILE_M = [5, 2.6, 3, 1.1, 2.4, 2.4, 0.35, 4, 2.4, 2.2, 2.2, 1.7, 2.1];
/** How strongly each surface bends the light. */
/** How far each layer's warm and cool patches (its alpha) shift the colour. None on the generated ones. */
const TINT = [0, 0.5, 0.6, 0.7, 0.6, 1, 0, 0.8, 0.8, 0.8, 0.7, 0.5, 0];
/** How much each layer shines where the sun or a lamp catches it: glazed tile and metal, a worn road. */
const GLOSS = [0, 0.16, 0.05, 0, 0, 0, 0, 0.07, 0.06, 0.5, 0, 0.6, 0.1];
const BUMP = [0.12, 0.55, 0.42, 0.85, 0.55, 0.6, 0.35, 0.9, 0.6, 0.75, 0.32, 0.6, 0.5];

const GLSL = /* glsl */ `
uniform highp sampler2DArray uSurfTex;
uniform float uSurfOn;
uniform float uSurfPlain;
uniform float uSurfFixed;
uniform float uSurfTile[${LAYERS}];
uniform float uSurfBump[${LAYERS}];
uniform float uSurfTint[${LAYERS}];
uniform float uSurfGloss[${LAYERS}];
varying vec3 vSurfPos;
varying vec3 vSurfN;
varying float vSurf;
`;

/**
 * Weather on the world's surfaces (not on people): rain streaks down walls from every ledge, damp
 * and moss creeping up from the ground, rust blooming on sheet metal from its lower edges. Read from
 * the generic layer, stretched, so it costs two more texture reads and no extra memory.
 */
const WEATHER = /* glsl */ `
        {
          float wall = 1.0 - smoothstep(0.35, 0.6, abs(nW.y));
          bool masonry = li == 2 || li == 3 || li == 10 || li == 7;
          if (masonry || li == 9) {
            // Long vertical streaks: noise squashed tall, different on every face.
            float st = texture(uSurfTex, vec3(vec2(vSurfPos.x + vSurfPos.z, vSurfPos.y * 0.06) * 0.35, 0.0)).b;
            float streak = smoothstep(0.44, 0.72, st) * wall;
            float blot = texture(uSurfTex, vec3((vSurfPos.xz + vSurfPos.y) * 0.05, 0.0)).b;
            float ground = 1.0 - smoothstep(0.0, 1.1 + blot * 0.8, vSurfPos.y);
            if (masonry) {
              diffuseColor.rgb *= 1.0 - k * (0.22 * streak + 0.25 * ground * wall);
              // Moss and damp at the foot of walls and rocks.
              float moss = ground * wall * smoothstep(0.42, 0.55, blot);
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.78, 0.45), k * moss * 0.8);
            } else {
              // Rust: blooms of orange-brown, heavier toward the ground and where water runs.
              float rust = smoothstep(0.5, 0.62, blot + ground * 0.25 + streak * 0.15);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.22, 0.11) * (0.7 + det), k * rust * 0.75);
            }
          } else if (vSurfPos.y > -0.2) {
            // Everything else that stands on the ground (crates, doors, posts, tree trunks, kerbs)
            // is shaded at its foot, where the sky and the bounce off the street can't reach: it
            // sits on the ground instead of floating over it.
            float foot = 1.0 - smoothstep(0.0, 0.8, vSurfPos.y);
            diffuseColor.rgb *= 1.0 - k * 0.2 * foot * wall;
          }
        }`;

/**
 * Living green (not on people). Crowns break up into leaves at their edges and show dark gaps
 * between lit clumps, so a few smooth shapes read as foliage; and each gust runs over open grass
 * as a pale wave of bent blades, on the same wind that sways the trees.
 */
const GREEN = /* glsl */ `
        if (li == 12) {
          vec3 vV = normalize(vViewPosition);
          float facing = abs(dot(normalize((viewMatrix * vec4(nW, 0.0)).xyz), vV));
          float clump = texture(uSurfTex, vec3(vSurfPos.xz * 0.11 + vSurfPos.y * 0.13, 0.0)).b;
          // Seen edge on, only the outer leaves are left standing against the sky.
          // (Not on the flat underside of a crown: from below, the gaps draw out into long strands.)
          float ragged = 1.0 - smoothstep(0.3, 0.6, abs(nW.y));
          if (facing < 0.5 * k * ragged && det < (0.62 - facing * 1.15) * ragged) discard;
          diffuseColor.rgb *= mix(1.0, mix(0.72, 1.2, smoothstep(0.4, 0.56, clump)), k * 0.8);
          // Young leaves at the top of a clump are yellower.
          diffuseColor.rgb *= mix(vec3(1.0), vec3(1.14, 1.05, 0.72), k * smoothstep(0.5, 0.68, det) * max(nW.y, 0.0));
        } else if (li == 5 && nW.y > 0.5) {
          vec3 at = vec3(vSurfPos.x, 0.0, vSurfPos.z);
          float along = at.x * uWind.x + at.z * uWind.y;
          float across = at.z * uWind.x - at.x * uWind.y;
          // Two trains of waves, bent and broken by noise, moving with the gust front.
          float patchy = texture(uSurfTex, vec3(at.xz * 0.021, 0.0)).b;
          // Meadows are never one green: drier and lusher patches, metres wide.
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.8, 0.93, 0.82), vec3(1.2, 1.06, 0.82), smoothstep(0.36, 0.58, patchy)), k * 0.75);
          float rag = patchy * 9.0;
          float w1 = sin(along * 0.42 - uWindT * 2.6 + rag + sin(across * 0.13) * 1.6);
          float w2 = sin(along * 0.95 - uWindT * 3.9 + rag * 1.7 + across * 0.21);
          float wave = smoothstep(0.35, 1.0, w1 * 0.72 + w2 * 0.38) * uWind.z * brGust(at);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.42, 1.38, 1.02) + vec3(0.012, 0.016, 0.004), clamp(wave, 0.0, 1.0) * k * 0.6);
        }`;

/**
 * The paint of a car that nobody has come back to: rust in blooms from the sills and seams up, each
 * with a stained rim, on the sides more than on top. Two reads of the generic layer.
 */
const RUSTED = /* glsl */ `
      if (!surfUse && uSurfOn > 0.0 && uSurfFixed < 0.0 && vSurf < -3.5) {
        float up = smoothstep(0.45, 0.8, abs(normalize(vSurfN).y));
        vec2 at = mix(vec2(vSurfPos.x + vSurfPos.z, vSurfPos.y), vSurfPos.xz, up);
        float grain = texture(uSurfTex, vec3(at * 1.9, 0.0)).b;
        float bloom = texture(uSurfTex, vec3(at * 0.37 + 0.31, 0.0)).b + (grain - 0.47) * 0.7;
        bloom += 0.042 * (1.0 - smoothstep(0.2, 0.95, vSurfPos.y)) - 0.018 * up;
        float stain = smoothstep(0.65, 0.695, bloom);
        float rust = smoothstep(0.69, 0.705, bloom);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.7, 0.54), stain * uSurfOn);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.085, 0.032) * (0.35 + grain * 1.5), rust * 0.92 * uSurfOn);
      }`;

/** Shared uniforms: every material that uses surfaces sees the same texture and fade. */
const uniforms = {
  uSurfTex: { value: null as THREE.DataArrayTexture | null },
  uSurfOn: { value: 0 },
  uSurfPlain: { value: 0 },
  uSurfTile: { value: TILE_M.map((m) => 1 / m) },
  uSurfBump: { value: BUMP },
  uSurfTint: { value: TINT },
  uSurfGloss: { value: GLOSS },
};

let loading: Promise<void> | null = null;

/** Starts loading the textures once (on every quality). Fades them in when ready. */
export function loadSurfaces(gl: THREE.WebGLRenderer): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    // Phones and small tablets get half-size layers: a quarter of the memory, and the detail
    // is still finer than their pixels at the distances the camera keeps.
    const small = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 900;
    const open = async (u: string): Promise<ImageBitmap> => createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const first = await open(URLS[0]!);
    const size = small ? Math.min(512, first.width) : first.width;
    const data = new Uint8Array(size * size * 4 * URLS.length);
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    // One at a time: all of them open at once would take 50 MB, at the moment a phone has the least to spare.
    for (let i = 0; i < URLS.length; i++) {
      const bmp = i === 0 ? first : await open(URLS[i]!);
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(bmp, 0, 0, size, size);
      data.set(ctx.getImageData(0, 0, size, size).data, i * size * size * 4);
      bmp.close();
    }
    const tex = new THREE.DataArrayTexture(data, size, size, URLS.length);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    uniforms.uSurfTex.value = tex;
    // Fade the detail in over half a second so nothing pops.
    const t0 = performance.now();
    const fade = (): void => {
      uniforms.uSurfOn.value = Math.min(1, (performance.now() - t0) / 500);
      if (uniforms.uSurfOn.value < 1) requestAnimationFrame(fade);
    };
    requestAnimationFrame(fade);
  })().catch(() => {
    // Without the textures the game still looks as it did before.
  });
  return loading;
}

/** Low graphics (`plain`) keep the pictures of walls and floors, read once instead of ten times: no bumps, weather or shine. `deep` (Ultra) cuts the bumps deeper. */
export function setSurfacesPlain(plain: boolean, deep = false): void {
  uniforms.uSurfPlain.value = plain ? 1 : 0;
  uniforms.uSurfBump.value = deep ? BUMP.map((b) => b * 1.7) : BUMP;
  if (uniforms.uSurfTex.value) uniforms.uSurfOn.value = 1;
}

/** Adds surface detail to a shader in an onBeforeCompile hook. `fixed` picks one surface for the whole material. */
export function surfaceShader(shader: THREE.WebGLProgramParametersWithUniforms, fixed = -1, strength = 1, objectSpace = false): void {
  Object.assign(shader.uniforms, uniforms);
  shader.uniforms.uSurfFixed = { value: fixed };
  shader.uniforms.uSurfStrength = { value: strength };
  if (!objectSpace) {
    shader.uniforms.uWind = wind.uWind;
    shader.uniforms.uWindT = wind.uWindT;
  }
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float surf;\nvarying vec3 vSurfPos;\nvarying vec3 vSurfN;\nvarying float vSurf;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      ${objectSpace
        ? `vSurfPos = position;
      vSurfN = normalize(normal);`
        : `vSurfPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vSurfN = normalize(mat3(modelMatrix) * objectNormal);`}
      vSurf = surf;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${GLSL}\nuniform float uSurfStrength;\n${objectSpace ? '' : WIND_GUST_GLSL}\nvec3 surfW; vec3 surfDet; vec3 surfN0; bool surfUse; float surfGloss = 0.0;${objectSpace ? '\nuniform mat3 normalMatrix;' : ''}`)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      surfDet = vec3(0.0, 0.0, 0.47);
      // Surf + 16 is that surface woven in checks (a checked shirt): darker bands across and down.
      float surfPlaid = step(15.5, vSurf);
      float surfV = vSurf - surfPlaid * 16.0;
      if (surfPlaid > 0.0) {
        // Woven round the body: across the chest and back, and front to back down the sides.
        vec3 wn = abs(vSurfN);
        vec2 q = fract(vec2(wn.x > wn.z ? vSurfPos.z : vSurfPos.x, vSurfPos.y) / 0.065 + vec2(0.5, 0.0));
        float bx = smoothstep(0.24, 0.2, abs(q.x - 0.15));
        float by = smoothstep(0.24, 0.2, abs(q.y - 0.15));
        float thin = smoothstep(0.035, 0.015, abs(q.x - 0.62)) + smoothstep(0.035, 0.015, abs(q.y - 0.62));
        diffuseColor.rgb *= (1.0 - 0.3 * bx) * (1.0 - 0.3 * by);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75), clamp(thin, 0.0, 1.0) * 0.25);
      }
      // Surf.None (-1) marks parts that stay smooth, such as faces and hands.
      surfUse = uSurfOn > 0.0 && (uSurfFixed >= 0.0 || surfV > -0.5);
      if (surfUse && uSurfPlain > 0.5) {
        int li = int(uSurfFixed >= 0.0 ? uSurfFixed : floor(surfV + 0.5));
        vec3 a = abs(vSurfN);
        vec2 at = (a.y > a.x && a.y > a.z ? vSurfPos.xz : a.x > a.z ? vSurfPos.zy : vSurfPos.xy) * uSurfTile[li];
        // (Leaves and grass keep their soft shapes: there the picture only darkens a little.)
        float det = textureGrad(uSurfTex, vec3(at, float(li)), dFdx(vSurfPos.xz + vSurfPos.y) * uSurfTile[li], dFdy(vSurfPos.xz + vSurfPos.y) * uSurfTile[li]).b;
        if (li == 10) det = 0.47 + (max(det, 0.42) - 0.47) * 0.6;
        diffuseColor.rgb *= mix(1.0, clamp(det / 0.47, 0.6, 1.4), uSurfOn * uSurfStrength * (li == 12 || li == 5 ? 0.45 : 0.85));
        surfUse = false;
      }
      if (surfUse) {
        int li = int(uSurfFixed >= 0.0 ? uSurfFixed : floor(surfV + 0.5));
        float layer = float(li);
        float tile = uSurfTile[li];
        vec3 nW = normalize(vSurfN);
        surfN0 = nW;
        surfW = pow(abs(nW), vec3(4.0));
        // A side that would hardly show is left out: a wall or a road reads its picture once, not three times.
        surfW = max(surfW / (surfW.x + surfW.y + surfW.z) - 0.04, 0.0);
        surfW /= (surfW.x + surfW.y + surfW.z);
        vec3 p = vSurfPos * tile;
        vec3 px = dFdx(p);
        vec3 py = dFdy(p);
        vec4 tx = vec4(0.0);
        vec4 ty = vec4(0.0);
        vec4 tz = vec4(0.0);
        if (surfW.x > 0.0) tx = textureGrad(uSurfTex, vec3(p.zy, layer), px.zy, py.zy);
        if (surfW.y > 0.0) ty = textureGrad(uSurfTex, vec3(p.xz, layer), px.xz, py.xz);
        if (surfW.z > 0.0) tz = textureGrad(uSurfTex, vec3(p.xy, layer), px.xy, py.xy);
        float det = tx.b * surfW.x + ty.b * surfW.y + tz.b * surfW.z;
        float k = uSurfOn * uSurfStrength;
        float worn = 1.0;
        if (li == 10) {
          // Plaster only comes away here and there: a whole street of bare patches reads as camouflage.
          worn = smoothstep(0.53, 0.64, texture(uSurfTex, vec3(vec2(vSurfPos.x + vSurfPos.z, vSurfPos.y * 0.8) * 0.031, 0.0)).b);
          det = mix(0.47 + (max(det, 0.42) - 0.47) * 0.6, max(det, 0.3), worn);
        }
        diffuseColor.rgb *= mix(1.0, clamp(det / 0.47, li == 12 ? 0.3 : 0.55, 1.45), k);
        // Warm and cool patches from the photo.
        float warm = (tx.a * surfW.x + ty.a * surfW.y + tz.a * surfW.z - 0.8) * 6.667 * uSurfTint[li] * k * worn;
        diffuseColor.rgb *= vec3(1.0 + 0.2 * warm, 1.0 + 0.02 * warm, 1.0 - 0.24 * warm);
        surfGloss = uSurfGloss[li] * k * smoothstep(0.3, 0.55, det);${objectSpace ? '' : WEATHER + (fixed >= 0 && fixed !== Surf.Leaf ? GREEN.replace('discard', '{}') : GREEN)}
        // Whiteout blend of the three normal samples, in world space.
        float bump = uSurfBump[li] * k;
        vec2 nx = (tx.rg * 2.0 - 1.0) * bump;
        vec2 ny = (ty.rg * 2.0 - 1.0) * bump;
        vec2 nz = (tz.rg * 2.0 - 1.0) * bump;
        vec3 bx = vec3(nW.x, nx.y + nW.y, nx.x + nW.z);
        vec3 by = vec3(ny.x + nW.x, nW.y, ny.y + nW.z);
        vec3 bz = vec3(nz.x + nW.x, nz.y + nW.y, nW.z);
        surfDet = normalize(bx * surfW.x + by * surfW.y + bz * surfW.z);
      }${objectSpace ? '' : RUSTED}`,
    )
    // A soft shine on top of the matt light. Lambert has none of its own; how lit the spot already is
    // (against how lit it would be in the open) stands in for the shadow.
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      if (surfGloss > 0.0) {
        vec3 sL = directionalLights[0].direction;
        vec3 sV = normalize(vViewPosition);
        float open = max(dot(normal, sL), 0.0);
        vec3 full = diffuseColor.rgb * directionalLights[0].color * open * RECIPROCAL_PI;
        float seen = clamp(dot(reflectedLight.directDiffuse, vec3(1.0)) / max(dot(full, vec3(1.0)), 1e-4), 0.0, 1.0) * step(0.02, open);
        float nh = max(dot(normal, normalize(sL + sV)), 0.0);
        float rim = pow(1.0 - max(dot(normal, sV), 0.0), 4.0);
        totalEmissiveRadiance += directionalLights[0].color * surfGloss * seen * (pow(nh, 40.0) * 0.5 + pow(nh, 10.0) * 0.08) * (1.0 + 3.0 * rim);
      }
      #endif
      #if NUM_POINT_LIGHTS > 0
      if (surfGloss > 0.0) {
        // Lamps pool on a polished floor and stretch towards you.
        vec3 pV = normalize(vViewPosition);
        vec3 pL; float pD; float pN;
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
          pL = pointLights[i].position + vViewPosition;
          pD = length(pL);
          pN = max(dot(normal, normalize(pL / pD + pV)), 0.0);
          totalEmissiveRadiance += pointLights[i].color * getDistanceAttenuation(pD, pointLights[i].distance, pointLights[i].decay) * surfGloss * (pow(pN, 60.0) * 0.6 + pow(pN, 12.0) * 0.07);
        }
        #pragma unroll_loop_end
      }
      #endif`)
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      if (surfUse) normal = normalize(${objectSpace
        // Object space: the texture is pinned to the rest pose (so it doesn't swim on a bending
        // limb); its bump is added to the posed normal so the light still follows the joints.
        ? 'normal + normalMatrix * (surfDet - surfN0)'
        : '(viewMatrix * vec4(surfDet, 0.0)).xyz'});${objectSpace ? '' : `
      // Leaves and grass are round and soft even where there is no texture (Low graphics).
      else if (abs(vSurf - 12.0) < 0.5 || (vSurf < -1.5 && vSurf > -3.5)) normal = normalize((viewMatrix * vec4(vSurfN, 0.0)).xyz);`}`,
    );
}

/** Gives a material surface detail; keeps any onBeforeCompile it already has. */
export function addSurfaces(mat: THREE.Material, fixed = -1, strength = 1, objectSpace = false): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    surfaceShader(shader, fixed, strength, objectSpace);
  };
  mat.customProgramCacheKey = () => `${prevKey()}|surf11${fixed}:${strength}:${objectSpace}`;
}
