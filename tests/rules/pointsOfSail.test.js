import { describe, it, expect } from 'vitest';
import {
  NO_GO_HALF, pointOfSail, tackFromBoom, leewardSide, nextBoomSide,
} from '../../src/rules/pointsOfSail.js';

describe('pointOfSail', () => {
  it('names each band, including the boundaries', () => {
    expect(NO_GO_HALF).toBe(40);
    expect(pointOfSail(0)).toBe('No-go zone');
    expect(pointOfSail(39.9)).toBe('No-go zone');
    expect(pointOfSail(40)).toBe('Close-hauled');
    expect(pointOfSail(49.9)).toBe('Close-hauled');
    expect(pointOfSail(50)).toBe('Close reach');
    expect(pointOfSail(80)).toBe('Beam reach');
    expect(pointOfSail(90)).toBe('Beam reach');
    expect(pointOfSail(100)).toBe('Beam reach');
    expect(pointOfSail(101)).toBe('Broad reach');
    expect(pointOfSail(159.9)).toBe('Broad reach');
    expect(pointOfSail(160)).toBe('Run');
    expect(pointOfSail(180)).toBe('Run');
  });
});

describe('tack and boom side', () => {
  it('names the tack for the side opposite the boom', () => {
    expect(tackFromBoom('port')).toBe('starboard');
    expect(tackFromBoom('starboard')).toBe('port');
  });
  it('puts leeward opposite the wind', () => {
    expect(leewardSide(90)).toBe('port');
    expect(leewardSide(-90)).toBe('starboard');
  });
  it('moves the boom to leeward when the wind changes sides', () => {
    expect(nextBoomSide('starboard', 45)).toBe('port');
    expect(nextBoomSide('port', -45)).toBe('starboard');
    expect(nextBoomSide('port', 45)).toBe('port');
  });
  it('holds the boom when sailing slightly by the lee on a run', () => {
    expect(nextBoomSide('starboard', 175)).toBe('starboard');
    expect(nextBoomSide('port', -172)).toBe('port');
  });
  it('gybes the boom once the wind is more than 10 degrees past the stern', () => {
    expect(nextBoomSide('starboard', 169)).toBe('port');
    expect(nextBoomSide('port', -169)).toBe('starboard');
  });
  it('holds the boom when exactly head to wind', () => {
    expect(nextBoomSide('port', 0)).toBe('port');
    expect(nextBoomSide('starboard', 1)).toBe('starboard');
  });
});
