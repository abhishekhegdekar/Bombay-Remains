import * as THREE from 'three';
import { Birds, type BirdKind } from './birds';
import { Breeze, type Litter } from './breeze';
import { GeoBuilder } from './geo';
import type { WindPlace } from './wind';

/** Kinds of open place, by what the wind carries there and what flies over it. */
export type Outside = 'city' | 'highway' | 'village' | 'farm' | 'ghat' | 'temple' | 'coast' | 'river' | 'camp' | 'peaks';

interface Air {
  wind: WindPlace;
  litter: Litter;
  /** How thick it is in the air (0..1). */
  much: number;
  day: readonly BirdKind[];
  night: readonly BirdKind[];
}

export const OUTSIDE: Record<Outside, Air> = {
  city: { wind: 'city', litter: 'street', much: 0.55, day: ['crow', 'pigeon'], night: ['bat'] },
  highway: { wind: 'highway', litter: 'dry', much: 0.6, day: ['egret', 'kite'], night: ['bat'] },
  village: { wind: 'highway', litter: 'dry', much: 0.65, day: ['parakeet', 'egret'], night: ['bat'] },
  farm: { wind: 'highway', litter: 'straw', much: 0.7, day: ['egret', 'parakeet'], night: ['bat'] },
  ghat: { wind: 'ghat', litter: 'green', much: 0.8, day: ['kite', 'parakeet'], night: ['bat'] },
  temple: { wind: 'ghat', litter: 'petals', much: 1, day: ['parakeet', 'kite'], night: ['bat'] },
  coast: { wind: 'coast', litter: 'coast', much: 0.5, day: ['gull', 'egret'], night: ['bat'] },
  river: { wind: 'highway', litter: 'green', much: 0.6, day: ['egret', 'kite'], night: ['bat'] },
  camp: { wind: 'highway', litter: 'ash', much: 0.5, day: ['crow', 'egret'], night: ['bat'] },
  // Snow country: nothing on the wind but the snow, and one or two kites very high.
  peaks: { wind: 'ghat', litter: 'dry', much: 0, day: ['kite'], night: [] },
};

/** The living air of a scene: what the breeze carries and the birds over it. Add `root` to the scene. */
export class Outdoors {
  readonly root = new THREE.Group();
  readonly breeze = new Breeze();
  readonly birds = new Birds();

  constructor() {
    this.root.add(this.breeze.mesh, this.birds.mesh);
    this.set(null);
  }

  /** `wet`: rain keeps the birds in and most of the leaves on the ground. `bare`: no trees near, nothing blows. */
  set(place: Outside | null, look: { night?: boolean; wet?: boolean; bare?: boolean; yard?: Parameters<Birds['set']>[1] } = {}): void {
    const a = place && OUTSIDE[place];
    this.breeze.set(a ? a.litter : null, a ? a.much * (GeoBuilder.leafFine ? 1 : 0.5) * (look.bare ? 0 : look.wet ? 0.5 : 1) : 0);
    this.birds.set(!a || look.wet ? [] : look.night ? a.night : a.day, look.night || look.wet ? undefined : look.yard);
  }

  update(dt: number, camera: THREE.Camera, ground: number | null = 0, near?: ReadonlyArray<{ x: number; z: number }>): void {
    this.breeze.update(dt, camera, ground);
    this.birds.update(dt, camera, near);
  }

  dispose(): void {
    this.breeze.dispose();
    this.birds.dispose();
  }
}
