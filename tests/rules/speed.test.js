import { describe, it, expect } from 'vitest';
import { polarSpeed, windFactor, targetSpeed } from '../../src/rules/speed.js';

describe('speed', () => {
  it('reads table rows exactly', () => {
    expect(polarSpeed(0)).toBe(0);
    expect(polarSpeed(30)).toBe(0);
    expect(polarSpeed(40)).toBeCloseTo(4.6);
    expect(polarSpeed(90)).toBeCloseTo(6.4);
    expect(polarSpeed(180)).toBeCloseTo(4.9);
  });
  it('interpolates between rows', () => {
    expect(polarSpeed(35)).toBeCloseTo(2.3);
    expect(polarSpeed(75)).toBeCloseTo(6.15);
  });
  it('is faster on a broad reach than on a dead run', () => {
    expect(polarSpeed(120)).toBeGreaterThan(polarSpeed(180));
  });
  it('scales with wind strength within limits', () => {
    expect(windFactor(12)).toBeCloseTo(1);
    expect(windFactor(6)).toBeLessThan(1);
    expect(windFactor(100)).toBe(1.25);
    expect(windFactor(0)).toBe(0.3);
  });
  it('multiplies table speed, wind factor and trim efficiency', () => {
    expect(targetSpeed(90, 12, 0.5)).toBeCloseTo(3.2);
  });
});
