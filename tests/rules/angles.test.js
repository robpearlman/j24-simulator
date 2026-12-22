import { describe, it, expect } from 'vitest';
import { wrap360, wrap180, signedTwa, absTwa, clamp, lerp } from '../../src/rules/angles.js';

describe('angles', () => {
  it('wraps to [0, 360)', () => {
    expect(wrap360(370)).toBe(10);
    expect(wrap360(-10)).toBe(350);
    expect(wrap360(360)).toBe(0);
  });
  it('wraps to (-180, 180]', () => {
    expect(wrap180(190)).toBe(-170);
    expect(wrap180(180)).toBe(180);
    expect(wrap180(-180)).toBe(180);
    expect(wrap180(-90)).toBe(-90);
  });
  it('gives positive true wind angle when wind is over the starboard side', () => {
    expect(signedTwa(0, 90)).toBe(90);
    expect(signedTwa(350, 10)).toBe(20);
  });
  it('gives negative true wind angle when wind is over the port side', () => {
    expect(signedTwa(0, 270)).toBe(-90);
    expect(signedTwa(10, 350)).toBe(-20);
  });
  it('gives absolute true wind angle', () => {
    expect(absTwa(180, 0)).toBe(180);
    expect(absTwa(0, 0)).toBe(0);
    expect(absTwa(10, 350)).toBe(20);
  });
  it('clamps and interpolates', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(lerp(10, 20, 0.5)).toBe(15);
  });
});
