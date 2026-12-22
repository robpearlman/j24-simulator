import { describe, it, expect } from 'vitest';
import { lineSide, lineCrossing, roundingRay, roundingStep, bestTurn } from '../../src/rules/rounding.js';

// x = metres east, y = metres north.
const line = { a: { x: 0, y: -30 }, b: { x: 0, y: 30 } }; // runs north along x = 0

describe('lineCrossing', () => {
  it('knows which side of a line a point is on', () => {
    expect(lineSide(line, { x: -5, y: 0 })).toBe(1); // west is to the left of a line running north
    expect(lineSide(line, { x: 5, y: 0 })).toBe(-1);
  });
  it('reports a crossing between the ends, and the side arrived on', () => {
    const c = lineCrossing({ x: -1, y: 10 }, { x: 1, y: 10 }, line);
    expect(c.between).toBe(true);
    expect(c.toSide).toBe(-1);
    expect(c.along).toBeCloseTo(40 / 60);
    expect(lineCrossing({ x: 1, y: 10 }, { x: -1, y: 10 }, line).toSide).toBe(1);
  });
  it('reports a crossing beyond an end as not between', () => {
    expect(lineCrossing({ x: -1, y: 45 }, { x: 1, y: 45 }, line).between).toBe(false);
  });
  it('reports nothing when the line is not crossed', () => {
    expect(lineCrossing({ x: -3, y: 0 }, { x: -1, y: 0 }, line)).toBeNull();
  });
});

describe('rounding a mark to port', () => {
  const mark = { x: 100, y: 0 };

  it('puts the outside of an out-and-back corner straight beyond the mark', () => {
    const ray = roundingRay({ x: 0, y: 0 }, mark, { x: 0, y: 0 });
    expect(ray.x).toBeCloseTo(1);
    expect(ray.y).toBeCloseTo(0);
  });
  it('puts the outside of a left-hand corner on the far side from the turn', () => {
    // In heading east, out heading north: the outside is to the south-east.
    const ray = roundingRay({ x: 0, y: 0 }, mark, { x: 100, y: 100 });
    expect(ray.x).toBeCloseTo(Math.SQRT1_2);
    expect(ray.y).toBeCloseTo(-Math.SQRT1_2);
  });
  it('puts the outside to the right when the course runs straight on', () => {
    const ray = roundingRay({ x: 0, y: 0 }, mark, { x: 200, y: 0 });
    expect(ray.x).toBeCloseTo(0);
    expect(ray.y).toBeCloseTo(-1);
  });

  const ray = { x: 1, y: 0 }; // out-and-back: the outside is east of the mark
  it('counts a boat that passes south of the mark and turns north round it', () => {
    // Heading east it left the mark on its port side; now it sweeps north across the line beyond it.
    expect(roundingStep({ x: 115, y: -1 }, { x: 115, y: 1 }, mark, ray)).toBe('rounded');
  });
  it('flags a boat that passes north of the mark and turns south round it', () => {
    expect(roundingStep({ x: 115, y: 1 }, { x: 115, y: -1 }, mark, ray)).toBe('wrong-way');
  });
  it('ignores a boat that has not reached the mark', () => {
    expect(roundingStep({ x: 80, y: -1 }, { x: 80, y: 1 }, mark, ray)).toBeNull();
    expect(roundingStep({ x: 110, y: -8 }, { x: 112, y: -6 }, mark, ray)).toBeNull();
  });
});

describe('bestTurn (wind from the north)', () => {
  const windDir = 0;
  const turn = (from, mark, to) => bestTurn({ from, mark, to, windDir });

  it('is a tack from a beam reach back onto the opposite beam reach', () => {
    const t = turn({ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 0, y: 0 });
    expect(t.action).toBe('tack');
    expect(t.summary).toBe('tack round it');
    expect(t.exit).toBe('Beam reach');
  });
  it('is a gybe from one broad reach to the other', () => {
    // In heading south-west (wind over starboard), out heading south-east.
    const t = turn({ x: 100, y: 100 }, { x: 0, y: 0 }, { x: 100, y: -100 });
    expect(t.action).toBe('gybe');
    expect(t.reason).toContain('stern through the wind');
  });
  it('is bearing away, with no tack or gybe, at a windward mark', () => {
    // Beat up to the mark, then away to the south-west on a broad reach.
    const t = turn({ x: 0, y: 0 }, { x: 0, y: 300 }, { x: -150, y: 150 });
    expect(t.action).toBe('neither');
    expect(t.change).toBe('bear away');
    expect(t.upwindIn).toBe(true);
    expect(t.summary).toBe('bear away round it');
    expect(t.reason).toContain('Bearing away means turning the bow away from the wind');
    expect(t.reason).toContain('starboard tack');
  });
  it('is heading up, with no tack or gybe, from a port broad reach onto a beat', () => {
    // In heading south-east (wind over port), next mark dead upwind.
    const t = turn({ x: -100, y: 100 }, { x: 0, y: 0 }, { x: 0, y: 300 });
    expect(t.action).toBe('neither');
    expect(t.change).toBe('head up');
    expect(t.upwindOut).toBe(true);
    expect(t.exit).toBe('Close-hauled');
    expect(t.reason).toContain('Heading up means turning the bow toward the wind');
    expect(t.reason).toContain('tack your way there');
  });
  it('is a gybe first when a starboard run has to turn left onto a beat', () => {
    // In heading just west of south (wind over starboard, boom to port).
    const t = turn({ x: 20, y: 200 }, { x: 0, y: 0 }, { x: 10, y: 300 });
    expect(t.action).toBe('gybe');
    expect(t.upwindOut).toBe(true);
  });
  it('follows the wind when it is not from the north', () => {
    // North to a mark and back south, turning left (west) round it.
    const legs = { from: { x: 0, y: 0 }, mark: { x: 0, y: 300 }, to: { x: 0, y: 0 } };
    // Wind from the west: the left turn is toward the wind, so the bow goes through it.
    expect(bestTurn({ ...legs, windDir: 270 }).action).toBe('tack');
    // Wind from the east: the left turn is away from the wind, so the stern goes through it.
    expect(bestTurn({ ...legs, windDir: 90 }).action).toBe('gybe');
  });
});
