import { describe, it, expect } from 'vitest';
import { createWind, stepWind } from '../../src/sim/wind.js';
import { wrap180 } from '../../src/rules/angles.js';

describe('wind', () => {
  it('stays steady by default', () => {
    const wind = createWind({ dir: 20, speed: 12 });
    for (let i = 0; i < 1000; i += 1) stepWind(wind, 0.5);
    expect(wind.dir).toBe(20);
    expect(wind.speed).toBe(12);
  });
  it('shifts within 15 degrees and gusts within a quarter when variable', () => {
    const wind = createWind({ dir: 350, speed: 12, variable: true });
    let maxShift = 0;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < 4000; i += 1) {
      stepWind(wind, 0.25);
      maxShift = Math.max(maxShift, Math.abs(wrap180(wind.dir - 350)));
      lo = Math.min(lo, wind.speed);
      hi = Math.max(hi, wind.speed);
    }
    expect(maxShift).toBeGreaterThan(8);
    expect(maxShift).toBeLessThanOrEqual(15);
    expect(lo).toBeGreaterThanOrEqual(9);
    expect(hi).toBeLessThanOrEqual(15);
    expect(hi - lo).toBeGreaterThan(3);
  });
});
