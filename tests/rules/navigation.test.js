import { describe, it, expect } from 'vitest';
import { bearingTo, distanceTo, turnAdvice, suggestedRoute } from '../../src/rules/navigation.js';

describe('bearing and distance', () => {
  it('measures bearings clockwise from north', () => {
    expect(bearingTo({ x: 0, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(0);
    expect(bearingTo({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(90);
    expect(bearingTo({ x: 0, y: 0 }, { x: 0, y: -10 })).toBeCloseTo(180);
    expect(bearingTo({ x: 0, y: 0 }, { x: -10, y: 0 })).toBeCloseTo(270);
  });
  it('measures distance', () => {
    expect(distanceTo({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});

describe('turnAdvice (wind from the north)', () => {
  // currentTwa > 0 means wind over starboard (starboard tack).
  it('says neither when the wind stays on the same side', () => {
    // Beam reach heading east (wind over port), mark to the south-east.
    expect(turnAdvice(-90, 0, 135).action).toBe('neither');
  });
  it('says tack when the shorter turn goes through the wind', () => {
    // Close-hauled on starboard heading 315, mark to the north-east (bearing 50).
    expect(turnAdvice(45, 0, 50).action).toBe('tack');
  });
  it('says gybe when the shorter turn goes stern through the wind', () => {
    // Broad reach heading 150 (wind over port), mark to the south-west (bearing 210).
    expect(turnAdvice(-150, 0, 210).action).toBe('gybe');
  });
  it('says tack from a beam reach to the opposite beam reach when upwind is shorter', () => {
    // Heading east, mark to the west-north-west: 90 + 70 = 160 < 180.
    expect(turnAdvice(-90, 0, 290).action).toBe('tack');
  });
  it('says gybe from a beam reach to a mark behind and downwind', () => {
    // Heading east, mark to the west-south-west: 90 + 110 = 200 > 180.
    expect(turnAdvice(-90, 0, 250).action).toBe('gybe');
  });
  it('flags a half-circle turn as open: a tack or a gybe would do', () => {
    // Heading east on a beam reach, mark dead astern to the west.
    const advice = turnAdvice(-90, 0, 270);
    expect(advice.open).toBe(true);
    expect(advice.reason).toContain('Tacking is the safer choice');
    expect(turnAdvice(-90, 0, 290).open).toBeUndefined();
  });
  it('flags a mark inside the no-go zone as upwind', () => {
    const advice = turnAdvice(45, 0, 10);
    expect(advice.action).toBe('neither');
    expect(advice.upwind).toBe(true);
  });
});

describe('suggestedRoute', () => {
  it('goes straight when the mark can be pointed at', () => {
    const route = suggestedRoute({ x: 0, y: 0 }, { x: 100, y: 0 }, 0, -90);
    expect(route).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
  });
  it('beats to a mark dead upwind in two close-hauled legs', () => {
    // Starboard tack (wind over starboard) sails north-west first.
    const route = suggestedRoute({ x: 0, y: 0 }, { x: 0, y: 100 }, 0, 45);
    expect(route).toHaveLength(3);
    expect(route[1].x).toBeCloseTo(-50);
    expect(route[1].y).toBeCloseTo(50);
    expect(route[2]).toEqual({ x: 0, y: 100 });
  });
  it('starts on port tack toward the north-east', () => {
    const route = suggestedRoute({ x: 0, y: 0 }, { x: 0, y: 100 }, 0, -45);
    expect(route[1].x).toBeCloseTo(50);
  });
});
