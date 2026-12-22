import { describe, it, expect } from 'vitest';
import { apparentWind } from '../../src/rules/apparentWind.js';

describe('apparentWind', () => {
  it('equals the true wind when the boat is stopped', () => {
    const a = apparentWind(70, 12, 0);
    expect(a.angle).toBeCloseTo(70);
    expect(a.speed).toBeCloseTo(12);
  });
  it('moves forward and strengthens on a beam reach', () => {
    const a = apparentWind(90, 12, 6);
    expect(a.angle).toBeCloseTo(63.43, 1);
    expect(a.speed).toBeCloseTo(13.42, 1);
  });
  it('keeps the sign of the side the wind is on', () => {
    expect(apparentWind(-90, 12, 6).angle).toBeCloseTo(-63.43, 1);
  });
  it('weakens on a run and stays behind', () => {
    const a = apparentWind(180, 12, 5);
    expect(Math.abs(a.angle)).toBeCloseTo(180);
    expect(a.speed).toBeCloseTo(7);
  });
});
