import { describe, expect, it } from 'vitest';
import { sideTilt } from '../src/core/input';

describe('tilt steering', () => {
  it('reads the sideways lean whichever way the phone is held', () => {
    expect(sideTilt(10, 20, 0)).toBe(20);
    expect(sideTilt(10, 20, 180)).toBe(-20);
    expect(sideTilt(10, 20, 90)).toBe(10);
    expect(sideTilt(10, 20, 270)).toBe(-10);
    expect(sideTilt(10, 20, -90)).toBe(-10);
  });
});
