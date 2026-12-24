export type VehicleId = 'auto' | 'scooter' | 'bike' | 'hatch' | 'eauto' | 'sportsbike' | 'suv' | 'van' | 'jeep' | 'cab' | 'rig';

/**
 * Each ride's signature move, used from a charge bar that fills as you drive.
 * - jugaad: squeeze through; for a moment, knocks cost no dent, only a scrape and some speed.
 * - wheelie: front wheel up; potholes, puddles, vents and speed breakers pass underneath.
 * - shove: barge stopped cars, wrecks, carts and barriers out of the way.
 * - horn: a long blast that sends people, cows and cyclists ahead scurrying off the road.
 */
export type AbilityKind = 'jugaad' | 'wheelie' | 'shove' | 'horn';

export interface VehicleDef {
  id: VehicleId;
  name: string;
  /** Size in metres. */
  width: number;
  length: number;
  dents: number;
  /** Seconds to move one lane. */
  laneChangeTime: number;
  /** Top-speed factor on the shared speed curve. */
  speedMul: number;
  /** Ratings out of 5, for the garage card. */
  speedRating: number;
  handlingRating: number;
  /** Coins to buy; 0 = free. */
  price: number;
  /** One line about what makes it special. */
  perk: string;
  /** Coins picked up are worth this much. */
  coinMul: number;
  /** Near-miss points multiplier. */
  nearMissMul: number;
  /** Small potholes and puddles cost no dent. */
  shrugSmall: boolean;
  /** No pothole costs a dent. */
  shrugAll: boolean;
  /** Carts, barricades and roadworks are ploughed aside with a jolt instead of a dent. */
  plough: boolean;
  /** Wet and snowy roads never slow its lane changes. */
  allWeather: boolean;
  /** Timed power-ups last this much longer. */
  powerMul: number;
  /** The ability bar fills this much faster. */
  chargeMul: number;
  ability: AbilityKind;
  /** Stock body colour (custom paint replaces it). Null when the livery is fixed. */
  paint: string | null;
}

const base = {
  coinMul: 1,
  nearMissMul: 1,
  shrugSmall: false,
  shrugAll: false,
  plough: false,
  allWeather: false,
  powerMul: 1,
  chargeMul: 1,
};

export const VEHICLES: Record<VehicleId, VehicleDef> = {
  auto: {
    ...base,
    id: 'auto', name: 'Auto-rickshaw', width: 1.35, length: 2.5, dents: 3, laneChangeTime: 0.15, speedMul: 1,
    speedRating: 2, handlingRating: 3, price: 0, perk: 'Sturdy starter. Jugaad: squeeze through a knock without a dent.', ability: 'jugaad', paint: '#1d8a4a',
  },
  scooter: {
    ...base,
    id: 'scooter', name: 'Scooter', width: 0.75, length: 1.8, dents: 1, laneChangeTime: 0.11, speedMul: 1.06,
    speedRating: 3, handlingRating: 5, price: 150, perk: 'Fastest lane change. Wheelie over potholes. One knock and you are out.', ability: 'wheelie', paint: '#3fa7c9',
  },
  bike: {
    ...base,
    id: 'bike', name: 'Commuter bike', width: 0.8, length: 2.0, dents: 2, laneChangeTime: 0.13, speedMul: 1.12,
    speedRating: 4, handlingRating: 4, price: 600, perk: 'Coins are worth 1.2×. Wheelie over potholes.', coinMul: 1.2, ability: 'wheelie', paint: '#b8262b',
  },
  hatch: {
    ...base,
    id: 'hatch', name: 'Hatchback', width: 1.7, length: 3.7, dents: 3, laneChangeTime: 0.15, speedMul: 1.12,
    speedRating: 4, handlingRating: 3, price: 1500, perk: 'Small potholes and puddles cost no dent. Horn clears the road ahead.', shrugSmall: true, ability: 'horn', paint: '#d8432f',
  },
  eauto: {
    ...base,
    id: 'eauto', name: 'Electric auto', width: 1.35, length: 2.5, dents: 3, laneChangeTime: 0.13, speedMul: 1.08,
    speedRating: 3, handlingRating: 4, price: 1800, perk: 'Quiet and quick off the line. Jugaad charges 50% faster.',
    chargeMul: 1.5, ability: 'jugaad', paint: '#2b6fb0',
  },
  sportsbike: {
    ...base,
    id: 'sportsbike', name: 'Sports bike', width: 0.8, length: 2.1, dents: 1, laneChangeTime: 0.1, speedMul: 1.2,
    speedRating: 5, handlingRating: 5, price: 3000, perk: 'Near misses score double. Wheelie over potholes.', nearMissMul: 2, ability: 'wheelie', paint: '#22a35a',
  },
  suv: {
    ...base,
    id: 'suv', name: 'SUV', width: 1.95, length: 4.5, dents: 4, laneChangeTime: 0.17, speedMul: 1.06,
    speedRating: 3, handlingRating: 2, price: 5000, perk: 'Rolls over every pothole and ploughs through carts. Shoves stopped cars aside.', shrugSmall: true, shrugAll: true, plough: true, ability: 'shove', paint: '#e8e4da',
  },
  van: {
    ...base,
    id: 'van', name: 'Delivery van', width: 1.9, length: 4.8, dents: 4, laneChangeTime: 0.16, speedMul: 1.08,
    speedRating: 3, handlingRating: 2, price: 4000, perk: 'Power-ups last 50% longer. Ploughs carts, shoves stopped cars.',
    powerMul: 1.5, plough: true, ability: 'shove', paint: '#f2efe6',
  },
  jeep: {
    ...base,
    id: 'jeep', name: 'Open jeep', width: 1.75, length: 3.9, dents: 4, laneChangeTime: 0.15, speedMul: 1.1,
    speedRating: 4, handlingRating: 3, price: 7000, perk: 'Rain and snow never slow its steering. Ploughs carts, shoves stopped cars.',
    allWeather: true, plough: true, ability: 'shove', paint: '#5b6b3a',
  },
  cab: {
    ...base,
    id: 'cab', name: 'City cab', width: 1.75, length: 4.2, dents: 3, laneChangeTime: 0.13, speedMul: 1.12,
    speedRating: 4, handlingRating: 4, price: 8000, perk: 'Tips: +25% coins. Horn clears the road ahead.', coinMul: 1.25, ability: 'horn', paint: null,
  },
  /** Story Mode only: Raj's SUV with a ram bar and a roof gun. Not sold in the Garage. */
  rig: {
    ...base,
    id: 'rig', name: "Raj's SUV", width: 1.95, length: 4.6, dents: 5, laneChangeTime: 0.16, speedMul: 1.0,
    speedRating: 3, handlingRating: 3, price: 0, perk: 'Ram bar, roof gun and a family to protect.', shrugSmall: true, plough: true, ability: 'shove', paint: '#5f6a4c',
  },
};

export const VEHICLE_ORDER: VehicleId[] = ['auto', 'scooter', 'bike', 'hatch', 'eauto', 'sportsbike', 'suv', 'van', 'jeep', 'cab'];

export function isVehicleId(x: unknown): x is VehicleId {
  return typeof x === 'string' && x in VEHICLES;
}

/** Free Run paint jobs. "Stock" is each ride's own colour; the rest are bought once and work on every ride. */
export const RIDE_PAINTS: Array<{ id: string; name: string; colour: string | null; price: number }> = [
  { id: 'stock', name: 'Stock', colour: null, price: 0 },
  { id: 'red', name: 'Chilli red', colour: '#c8281f', price: 300 },
  { id: 'blue', name: 'Monsoon blue', colour: '#2b5aa8', price: 300 },
  { id: 'white', name: 'Pearl white', colour: '#ecebe4', price: 300 },
  { id: 'black', name: 'Midnight', colour: '#232428', price: 400 },
  { id: 'gold', name: 'Mango gold', colour: '#e8a614', price: 400 },
  { id: 'teal', name: 'Peacock', colour: '#14857a', price: 500 },
  { id: 'pink', name: 'Rani pink', colour: '#c2307a', price: 500 },
  // Secret paints: never sold, each earned by a hidden goal (see SECRETS in systems/freeRun.ts).
  { id: 'chrome', name: 'Chrome', colour: '#c9ced6', price: -1 },
  { id: 'saffron', name: 'Saffron', colour: '#ff9933', price: -1 },
  { id: 'galaxy', name: 'Galaxy', colour: '#3b2a6b', price: -1 },
  { id: 'candy', name: 'Candy stripe', colour: '#e8455a', price: -1 },
  { id: 'ember', name: 'Ember', colour: '#a8431f', price: -1 },
];

/** The colour to paint a ride with, or undefined for its stock look. */
export function ridePaintColour(v: VehicleDef, paintId: string | undefined): string | undefined {
  if (v.paint === null) return undefined;
  return RIDE_PAINTS.find((p) => p.id === paintId)?.colour ?? undefined;
}
