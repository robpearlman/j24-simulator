import { describe, it, expect } from 'vitest';
import {
  MAIN_MIN, MAIN_MAX, JIB_MIN, JIB_MAX,
  sheetLimit, optimalAngle, optimalSheet, sailAngle, luffAmount, trimEfficiency, jibState,
} from '../../src/rules/trim.js';

const on = (value) => ({ onWinch: true, value });
const off = () => ({ onWinch: false, value: 0 });

describe('sheet and sail angle', () => {
  it('maps sheet 0 to fully out and 1 to fully in', () => {
    expect(sheetLimit(0, MAIN_MIN, MAIN_MAX)).toBe(80);
    expect(sheetLimit(1, MAIN_MIN, MAIN_MAX)).toBe(5);
  });
  it('sets the best sail angle to half the wind angle, within limits', () => {
    expect(optimalAngle(90, MAIN_MIN, MAIN_MAX)).toBe(45);
    expect(optimalAngle(180, MAIN_MIN, MAIN_MAX)).toBe(80);
    expect(optimalAngle(4, MAIN_MIN, MAIN_MAX)).toBe(5);
  });
  it('gives the sheet value for the best angle', () => {
    expect(optimalSheet(90, MAIN_MIN, MAIN_MAX)).toBeCloseTo(35 / 75);
    expect(optimalSheet(180, MAIN_MIN, MAIN_MAX)).toBe(0);
  });
  it('lets the sail out to the sheet limit but not past the wind', () => {
    expect(sailAngle(80, 45)).toBe(45);
    expect(sailAngle(20, 45)).toBe(20);
  });
});

describe('luffing and efficiency', () => {
  it('luffs fully when the sail streams with the wind and not at all at best trim', () => {
    expect(luffAmount(45, 45)).toBe(1);
    expect(luffAmount(22.5, 45)).toBe(0);
    expect(luffAmount(39, 45)).toBeCloseTo(0.5);
  });
  it('is fully efficient at the best angle', () => {
    expect(trimEfficiency(45, 90, MAIN_MIN, MAIN_MAX)).toBe(1);
  });
  it('loses a little when slightly eased and a lot when streaming', () => {
    expect(trimEfficiency(55, 90, MAIN_MIN, MAIN_MAX)).toBeGreaterThan(0.7);
    expect(trimEfficiency(45, 45, MAIN_MIN, MAIN_MAX)).toBeLessThan(0.35);
  });
  it('punishes over-tight sails harder on a reach than upwind', () => {
    const upwind = trimEfficiency(12.5, 45, MAIN_MIN, MAIN_MAX);
    const reach = trimEfficiency(50, 120, MAIN_MIN, MAIN_MAX);
    expect(upwind).toBeGreaterThan(0.85);
    expect(reach).toBeLessThan(0.65);
  });
  it('never drops below the floor', () => {
    expect(trimEfficiency(5, 180, MAIN_MIN, MAIN_MAX)).toBe(0.15);
  });
});

describe('jibState', () => {
  it('sets on the leeward side at the sheet limit when the leeward sheet is working', () => {
    const j = jibState(90, on(optimalSheet(90, JIB_MIN, JIB_MAX)), off());
    expect(j.side).toBe('leeward');
    expect(j.backed).toBe(false);
    expect(j.angle).toBeCloseTo(45);
    expect(j.efficiency).toBeCloseTo(1);
    expect(j.luff).toBe(0);
  });
  it('streams and luffs when neither sheet is on a winch', () => {
    const j = jibState(45, off(), off());
    expect(j.angle).toBe(45);
    expect(j.luff).toBe(1);
    expect(j.efficiency).toBeLessThan(0.35);
  });
  it('is not backed by a lazy sheet with only the slack taken up', () => {
    const j = jibState(45, on(0.8), on(0.2));
    expect(j.backed).toBe(false);
  });
  it('is backed when the windward sheet is holding it and the leeward sheet is not', () => {
    const j = jibState(45, off(), on(0.8));
    expect(j.backed).toBe(true);
    expect(j.side).toBe('windward');
    expect(j.efficiency).toBe(0);
    expect(j.angle).toBeCloseTo(sheetLimit(0.8, JIB_MIN, JIB_MAX));
  });
});
