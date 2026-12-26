import * as THREE from 'three';
import { addPaintGloss, GlassMaterial, newPaintUniforms, type PaintUniforms } from './finish';
import { captureGlass } from './cars';
import { captureLamps } from './panels';
import { playerVehicleGeo, withoutRider } from './props';
import { Rider } from './riders';
import type { Look } from './rig';
import { addSurfaces } from './surfaces';
import { captureWheels, wheelTravel, WheelRig } from './wheels';

/** What a scene's sky looks like in the paint and glass. */
export interface RideSky {
  top: THREE.ColorRepresentation;
  low: THREE.ColorRepresentation;
  ground: THREE.ColorRepresentation;
  /** Street lamps sliding over the paint, 0 to 1. */
  lamps?: number;
  night?: boolean;
}

/**
 * A player ride as the road shows it, for cut scenes and the menu: clear-coat paint, see-through
 * glass, wheels that roll, and the lamps moulded into its body as parts that light up. Every
 * material is this ride's own, so a scene can light it without touching the drive.
 */
export class SceneRide {
  readonly group = new THREE.Group();
  readonly wheels: WheelRig;
  readonly glass = new GlassMaterial();
  private readonly paint: PaintUniforms = newPaintUniforms();
  private readonly head = new THREE.MeshLambertMaterial({ color: '#d8d0b0', emissive: '#fff1c8', emissiveIntensity: 0.15 });
  private readonly tail = new THREE.MeshLambertMaterial({ color: '#7a1410', emissive: '#ff2a1a', emissiveIntensity: 0.3 });

  /** `ride` is one of the player's rides by id, or anything else that builds a car. */
  constructor(ride: string | (() => THREE.BufferGeometry), paint: string | undefined, props: THREE.Material, sky: RideSky, driver: Look | null = null) {
    const id = typeof ride === 'string' ? ride : 'hatch';
    const make = typeof ride === 'string' ? (): THREE.BufferGeometry => playerVehicleGeo(ride, paint) : ride;
    const body = new THREE.MeshLambertMaterial({ vertexColors: true });
    addSurfaces(body, -1, 0.35);
    addPaintGloss(body, undefined, this.paint);
    const { result: { result: cap, lamps }, wheels } = captureWheels(() => captureLamps(() => captureGlass(() => withoutRider(make))));
    const add = (geo: THREE.BufferGeometry | null, mat: THREE.Material, solid = true): void => {
      if (!geo) return;
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = solid;
      m.userData.ownsMaterial = true;
      if (!solid) m.renderOrder = 3;
      this.group.add(m);
    };
    add(cap.result, body);
    add(cap.glass, this.glass, false);
    add(lamps.head, this.head);
    add(lamps.tail, this.tail);
    const amber = new THREE.MeshLambertMaterial({ color: '#c8741c', emissive: '#ff9a2a', emissiveIntensity: 0.12 });
    add(lamps.left, amber);
    add(lamps.right, amber);
    this.wheels = new WheelRig(wheels, body, wheelTravel(id));
    this.group.add(this.wheels.group);
    const rider = driver ? Rider.of(id, props, driver) : null;
    if (rider) this.group.add(rider.root);
    this.sky(sky);
  }

  sky(s: RideSky): void {
    const p = this.paint;
    p.uPaintTop.value.set(s.top);
    p.uPaintLow.value.set(s.low);
    p.uPaintGround.value.set(s.ground);
    p.uPaintLamps.value = s.lamps ?? 0;
    this.glass.setSky(s.top, s.low, !!s.night);
  }

  /** Headlamps from 0 (off) to 1 (main beam), tail lamps from 0 to 1 (braking). */
  lamps(head: number, tail = head * 0.35): void {
    this.head.emissiveIntensity = 0.15 + head * 2.6;
    this.tail.emissiveIntensity = 0.3 + tail * 2.7;
  }
}
