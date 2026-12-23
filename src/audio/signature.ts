/**
 * What the dead with a name are heard by (Rise.name in systems/footTasks.ts): the thing they never
 * put down, on its own slow clock, before they are seen and for as long as they are up.
 */
export type Signature = 'cornet' | 'bugle' | 'iron' | 'stone' | 'wood' | 'keys' | 'cycle' | 'whistle' | 'coins' | 'mask' | 'none';

export const SIGNATURES: Record<string, Signature> = {
  'The bandmaster': 'cornet',
  'The bugler': 'bugle',
  'The lorry driver': 'iron',
  'Ranjit the champion': 'stone',
  'The boat thief': 'wood',
  'The gatekeeper': 'wood',
  'The security man': 'wood',
  'The night manager': 'keys',
  'The postman': 'cycle',
  'The ticket examiner': 'whistle',
  'The patrolman': 'whistle',
  'The moneylender': 'coins',
  'The night surgeon': 'mask',
  'The man in white': 'mask',
};

export const signatureOf = (name: string): Signature => SIGNATURES[name] ?? 'none';

/** Seconds until it is heard again: sooner the nearer and the more it is hurt. */
export function signatureEvery(near: number, hp01: number, roll: number): number {
  return (5.5 - 1.6 * near) * (0.65 + 0.35 * Math.max(0, Math.min(1, hp01))) + roll * 2.2;
}
