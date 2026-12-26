import * as THREE from 'three';
import { FireLayer } from './fire';
import { buildBlock, CHUNK_M, poolTexture, roadShine, roadTexture, type Puddle, type SightHook } from './city';
import { crowdMesh } from './crowd';
import { addLampFlicker, lampUniforms, LAMP_FAIL } from './lamps';
import { createSignAtlas } from './signs';
import { addSurfaces, Surf } from './surfaces';
import type { CityStyle } from '../data/maps';
import { STORY_ROAD } from '../data/story';

export interface StreetOptions {
  /** World z of the first block's near edge; the street runs on from there towards -z. */
  from: number;
  blocks: number;
  seed: number;
  /** Something built into one of the blocks (by its number), as on a drive. */
  hooks?: ReadonlyMap<number, SightHook>;
  /** Share of windows still lit. */
  litRate?: number;
  /** The street of another time than the siren night's. */
  style?: CityStyle;
  /** Its lamps burn as they should. */
  steady?: boolean;
  /** People on the footpaths (on the siren night, infected). */
  crowd?: boolean;
}

/**
 * A stretch of the story's night street for the cut scenes, made of the same blocks, tar, shop
 * boards, lamp haloes and light pools as the drive that follows it, wet from the rain. A cut scene
 * used to lay a plain grey strip between the buildings, so the picture changed the moment the
 * player took over.
 */
export class NightStreet {
  readonly group = new THREE.Group();
  private readonly pools: THREE.MeshBasicMaterial;
  private readonly glow: THREE.MeshBasicMaterial;
  private readonly textures: THREE.Texture[] = [];
  private readonly fires = new FireLayer();
  private readonly before = { fail: lampUniforms.uLampFail.value, wet: lampUniforms.uWet.value };

  constructor(gl: THREE.WebGLRenderer, mat: THREE.Material, roadW: number, private readonly o: StreetOptions) {
    const base = o.style ?? STORY_ROAD.style;
    const style = { ...base, litRate: o.litRate ?? base.litRate };
    const atlas = createSignAtlas();
    this.textures.push(atlas.texture);
    const signMat = new THREE.MeshLambertMaterial({ map: atlas.texture, side: THREE.DoubleSide });
    const poolTex = poolTexture();
    this.textures.push(poolTex);
    this.pools = new THREE.MeshBasicMaterial({ map: poolTex, vertexColors: true, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false });
    this.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    addLampFlicker(this.pools);
    addLampFlicker(this.glow);
    const roads = [0, 1].map((i) => this.road(gl, roadW, o.seed + i));
    const roadGeo = new THREE.PlaneGeometry(roadW, CHUNK_M).rotateX(-Math.PI / 2).translate(0, 0, -CHUNK_M / 2);
    for (let i = 0; i < o.blocks; i++) {
      const g = buildBlock(style, o.seed + i * 77, roadW, atlas.cells[style.signs], o.hooks?.get(i));
      const parts: THREE.Mesh[] = [
        new THREE.Mesh(g.main, mat),
        new THREE.Mesh(g.glow, this.glow),
        new THREE.Mesh(g.pools, this.pools),
        new THREE.Mesh(g.signs, signMat),
        new THREE.Mesh(roadGeo, roads[i % roads.length]!),
      ];
      parts[2]!.renderOrder = 2;
      if (o.crowd !== false) parts.push(crowdMesh(g.crowd));
      else g.crowd.dispose();
      g.water.dispose();
      for (let f = 0; f < g.fires.length; f += 4) this.fires.add(g.fires[f]!, g.fires[f + 1]!, g.fires[f + 2]! + o.from - i * CHUNK_M, g.fires[f + 3]!);
      for (const m of parts) {
        m.position.z = o.from - i * CHUNK_M;
        this.group.add(m);
      }
    }
    const burning = this.fires.build();
    if (burning) this.group.add(burning);
  }

  /** Two different tiles of wet tar, as the drive's: puddles catch the lamps most. */
  private road(gl: THREE.WebGLRenderer, roadW: number, seed: number): THREE.Material {
    const puddles: Puddle[] = [];
    const canvas = roadTexture(3, roadW, false, seed, false, puddles);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const shine = new THREE.CanvasTexture(roadShine(canvas.width, canvas.height, puddles));
    this.textures.push(map, shine);
    const m = new THREE.MeshPhongMaterial({ map, color: '#a3a9b8', specular: '#8a93a8', shininess: 70, specularMap: shine });
    addSurfaces(m, Surf.Asphalt, 0.85);
    return m;
  }

  /** Runs the failing lamps: call once a frame while the street is on screen. */
  update(t: number): void {
    this.fires.update(t);
    lampUniforms.uLampFail.value = this.o.steady ? 0 : LAMP_FAIL.outbreak * 0.6;
    lampUniforms.uWet.value = 1;
    lampUniforms.uLampT.value = t;
  }

  /** Another place is on screen: its lamps and its weather are no longer this street's. */
  rest(): void {
    lampUniforms.uLampFail.value = this.before.fail;
    lampUniforms.uWet.value = this.before.wet;
  }

  /** Frees the pictures (the scene frees meshes and materials) and gives the lamps back to the drive. */
  dispose(): void {
    this.fires.dispose();
    for (const t of this.textures) t.dispose();
    this.rest();
  }
}
