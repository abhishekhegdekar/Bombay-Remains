import { wind } from './wind';
import type { Renderer3D } from './renderer3d';
import { RAIN_MAX, SNOW_MAX } from './roadKit';

/** Rain and snow over the road. */

export function resetDrop(r3: Renderer3D, i: number, y: number): void {
  const p = r3.rainPos;
  // Start upwind by about the distance the gust will carry it on the way down, so the
  // shower stays centred on the camera instead of piling up downwind.
  const fallT = y / (r3.map.weather === 'rain' ? 24 : 16);
  const x = (Math.random() - 0.5) * 30 - r3.windV.x * 1.6 * fallT;
  const z = (Math.random() - 0.5) * 50 - r3.windV.y * 1.6 * fallT;
  p[i * 6] = x;
  p[i * 6 + 1] = y;
  p[i * 6 + 2] = z;
  p[i * 6 + 3] = x + 0.12;
  p[i * 6 + 4] = y + 0.75;
  p[i * 6 + 5] = z - 0.1;
}

export function resetFlake(r3: Renderer3D, i: number, y: number): void {
  const p = r3.snowPos;
  const fallT = y / 1.8;
  p[i * 3] = (Math.random() - 0.5) * 34 - r3.windV.x * 0.45 * fallT;
  p[i * 3 + 1] = y;
  p[i * 3 + 2] = (Math.random() - 0.5) * 54 - r3.windV.y * 0.45 * fallT;
  r3.snowPhase[i] = Math.random() * 6.28;
}

/** Snow drifts down slowly and sways; it is drawn as soft round points. */
export function updateSnow(r3: Renderer3D, dt: number, cx: number, cz: number): void {
  if (!r3.snow.visible) return;
  const p = r3.snowPos;
  // Flakes ride the shared wind (slowly: they are light and the air near the ground is slower).
  wind.at(cx, cz, r3.windV);
  const wx = r3.windV.x * 0.45 * dt;
  const wz = r3.windV.y * 0.45 * dt;
  for (let i = 0; i < SNOW_MAX; i++) {
    const ph = r3.snowPhase[i]!;
    p[i * 3] = p[i * 3]! + Math.sin(r3.time * 1.3 + ph) * 0.6 * dt + wx;
    p[i * 3 + 2] = p[i * 3 + 2]! + wz;
    p[i * 3 + 1] = p[i * 3 + 1]! - (1.3 + (ph % 1)) * dt;
    p[i * 3 + 2] = p[i * 3 + 2]! + Math.cos(r3.time * 0.9 + ph) * 0.3 * dt;
    if (p[i * 3 + 1]! < 0) resetFlake(r3, i, 14 + Math.random() * 3);
  }
  r3.snow.position.set(cx, 0, cz);
  r3.snow.geometry.attributes.position!.needsUpdate = true;
}

export function updateRain(r3: Renderer3D, dt: number, cx: number, cz: number): void {
  updateSnow(r3, dt, cx, cz);
  if (r3.rainCount === 0) return;
  const p = r3.rainPos;
  const fallV = r3.map.weather === 'rain' ? 24 : 16;
  const fall = fallV * dt;
  // Rain is blown by the shared wind: each streak slants with the gust where it falls, and the
  // streak itself leans the same way (its top end trails upwind).
  for (let i = 0; i < r3.rainCount; i++) {
    wind.at(cx + p[i * 6]!, cz + p[i * 6 + 2]!, r3.windV);
    const sx = r3.windV.x * 1.6 * dt;
    const sz = r3.windV.y * 1.6 * dt;
    p[i * 6 + 1] = p[i * 6 + 1]! - fall;
    p[i * 6 + 4] = p[i * 6 + 4]! - fall;
    p[i * 6] = p[i * 6]! + sx;
    p[i * 6 + 2] = p[i * 6 + 2]! + sz;
    // Top end: upwind of the bottom by the slant of the fall.
    p[i * 6 + 3] = p[i * 6]! - (r3.windV.x * 1.6 / fallV) * (p[i * 6 + 4]! - p[i * 6 + 1]!);
    p[i * 6 + 5] = p[i * 6 + 2]! - (r3.windV.y * 1.6 / fallV) * (p[i * 6 + 4]! - p[i * 6 + 1]!);
    if (p[i * 6 + 1]! < 0) resetDrop(r3, i, 16 + Math.random() * 4);
  }
  r3.rain.position.set(cx, 0, cz);
  r3.rain.geometry.attributes.position!.needsUpdate = true;
}

export function setRain(r3: Renderer3D, n: number): void {
  const want = Math.round(Math.min(RAIN_MAX, n));
  if (want === r3.rainCount) return;
  for (let i = r3.rainCount; i < want; i++) resetDrop(r3, i, Math.random() * 18);
  r3.rainCount = want;
  r3.rain.visible = want > 0;
  r3.rain.geometry.setDrawRange(0, want * 2);
}
