import type { MapDef } from '../data/maps';
import type { GraphicsQuality } from '../storage/save';
import type { VehicleId } from '../data/vehicles';

/** What the game needs from a renderer. Both the 3D and the 2D fallback renderer implement it. */
export interface GameRenderer {
  resize(wCss: number, hCss: number, devicePixelRatio: number): void;
  resetRun(): void;
  addShake(amount: number): void;
  /** Dust and debris at a world position (x across the road, y along it, metres). */
  burst(x: number, y: number): void;
  crash(dir: number): void;
  popText(text: string, x: number, y: number, colour: string, size: number): void;
  /** `mode` lets the 3D camera frame the title screen differently from a run. */
  draw(alpha: number, frameDt: number, running: boolean, mode?: ViewMode): void;
  setQuality(q: GraphicsQuality): void;
  /** Speed effect strength, 0..1, for the HUD vignette. */
  readonly speedFx: number;
  /** Switches city look, lighting and weather. Optional: the 2D fallback has one look. */
  setMap?(map: MapDef): void;
  /** True when the next frame of the road has to build it first (3D view only). */
  readonly roadDue?: boolean;
  /** Roof gun shot at a world position (Story Mode). */
  shot?(x: number, y: number): void;
  /** Swaps the player's vehicle model. */
  setVehicle?(id: VehicleId, paint?: string): void;
  /** Pushes the garage's turntable round by an angle in radians (3D view only). */
  turnRide?(by: number): void;
  /** What the cockpit's dials and phone show, and whether that view is on (3D view only). */
  readonly dash?: import('../render3d/dashScreen').DashInfo;
  readonly inCockpit?: boolean;
  /** True when the road being driven is a night one. */
  readonly nightDrive?: boolean;
  setPassengers?(survivors: number, alone?: boolean): void;
  /** The camp's beacon on the final drives (3D view only). `goal` is the drive's length in metres. */
  setBeacon?(on: boolean, goal: number): void;
  setBlood?(on: boolean): void;
  /** Lightning flash brightness (0..1) for the screen overlay. */
  readonly lightning?: number;
  stage?(kind: import('../data/beats').SetPiece): void;
  /** The set pieces of the drive about to start, so what takes long to make is made behind the curtain. */
  readyPieces?(kinds: ReadonlyArray<import('../data/beats').SetPiece>): void;
  /** Real places built into the road, each from `from` metres along it, again every `every` (3D view only). */
  setSights?(list: Array<{ kind: import('../data/beats').Sight; from: number; every?: number; sign?: import('../render3d/signs').RoadSignId }>): void;
  /** Adaptive resolution, 1 = full. */
  setRenderScale?(scale: number): void;
  /** Vehicle body reactions. */
  jolt?(kind: 'bump' | 'hit' | 'ram', dir?: number, n?: number): void;
  /** A ride ability went off (3D view only). */
  ability?(kind: import('../data/vehicles').AbilityKind): void;
  /** Photo mode orbit camera (3D view only), and a snapshot of the view as a PNG data URL. */
  photo?: { yaw: number; pitch: number; dist: number } | null;
  snapshot?(filter: string): string;
  /** Scrap armour plates on Raj's SUV (3D view only). */
  setArmour?(level: number): void;
}

export type ViewMode = 'menu' | 'game' | 'garage';
