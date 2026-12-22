import { describe, it, expect } from 'vitest';
import { createBoat, stepBoat, steerAuthority, pullSheet, toggleWinch } from '../../src/sim/boat.js';
import { createWind } from '../../src/sim/wind.js';
import { optimalSheet, MAIN_MIN, MAIN_MAX, JIB_MIN, JIB_MAX } from '../../src/rules/trim.js';

const DT = 1 / 60;

function run(boat, wind, seconds, until) {
  const events = [];
  for (let t = 0; t < seconds; t += DT) {
    events.push(...stepBoat(boat, wind, DT));
    if (until && until(boat)) break;
  }
  return events;
}

describe('sheet helpers', () => {
  it('pulls and eases a sheet on its winch within 0 to 1', () => {
    const s = { onWinch: true, value: 0.9 };
    pullSheet(s, 0.3);
    expect(s.value).toBe(1);
    pullSheet(s, -2);
    expect(s.value).toBe(0);
  });
  it('cannot pull a sheet that is off its winch', () => {
    const s = { onWinch: false, value: 0 };
    pullSheet(s, 0.3);
    expect(s.value).toBe(0);
  });
  it('lets the sheet run free when taken off the winch', () => {
    const s = { onWinch: true, value: 0.7 };
    toggleWinch(s);
    expect(s).toEqual({ onWinch: false, value: 0 });
    toggleWinch(s);
    expect(s.onWinch).toBe(true);
  });
});

describe('steering authority', () => {
  it('is zero when stopped and full at speed', () => {
    expect(steerAuthority(0)).toBe(0);
    expect(steerAuthority(3)).toBe(1);
    expect(steerAuthority(6)).toBe(1);
  });
});

describe('stepBoat', () => {
  it('reaches table speed on a well trimmed beam reach on starboard tack', () => {
    const wind = createWind({ dir: 90, speed: 12 });
    const boat = createBoat({ heading: 0, boomSide: 'port' });
    boat.mainSheet = optimalSheet(90, MAIN_MIN, MAIN_MAX);
    boat.jib.port = { onWinch: true, value: optimalSheet(90, JIB_MIN, JIB_MAX) };
    boat.jib.starboard = { onWinch: false, value: 0 };
    run(boat, wind, 60);
    expect(boat.speed).toBeCloseTo(6.4, 1);
    expect(boat.tack).toBe('starboard');
    expect(boat.pointOfSail).toBe('Beam reach');
    expect(boat.y).toBeGreaterThan(100);
    expect(Math.abs(boat.x)).toBeLessThan(1);
  });

  it('is slower with the sails left too far out', () => {
    const wind = createWind({ dir: 90, speed: 12 });
    const boat = createBoat({ heading: 0, boomSide: 'port' });
    boat.mainSheet = 0;
    boat.jib.port = { onWinch: true, value: 0 };
    run(boat, wind, 60);
    expect(boat.speed).toBeLessThan(2);
    expect(boat.main.luff).toBeGreaterThan(0);
  });

  it('stops and drifts backwards when pointed into the wind', () => {
    const wind = createWind({ dir: 0, speed: 12 });
    const boat = createBoat({ heading: 0, speed: 0 });
    run(boat, wind, 20);
    expect(boat.speed).toBeLessThan(0);
    expect(boat.speed).toBeGreaterThanOrEqual(-0.5);
    expect(boat.pointOfSail).toBe('No-go zone');
  });

  it('tacks from starboard to port when steered through the wind with speed', () => {
    const wind = createWind({ dir: 0, speed: 12 });
    const boat = createBoat({ heading: 315, speed: 5, boomSide: 'port' });
    expect(run(boat, wind, 0.02).length).toBe(0);
    expect(boat.tack).toBe('starboard');
    boat.rudder = 1;
    const events = run(boat, wind, 20, (b) => b.heading > 50 && b.heading < 90);
    expect(events).toContainEqual({ type: 'tack', tack: 'port' });
    expect(boat.boomSide).toBe('starboard');
    expect(boat.tack).toBe('port');
  });

  it('holds the boom slightly by the lee, then gybes', () => {
    const wind = createWind({ dir: 0, speed: 12 });
    const boat = createBoat({ heading: 170, speed: 4.5, boomSide: 'starboard' });
    boat.mainSheet = 0.8; // boom brought to the middle, so the gybe is controlled
    boat.rudder = 1;
    let events = run(boat, wind, 20, (b) => b.heading > 185);
    expect(boat.heading).toBeLessThan(189);
    expect(boat.boomSide).toBe('starboard');
    expect(events.length).toBe(0);
    events = run(boat, wind, 20, (b) => b.heading > 200);
    expect(events).toContainEqual({ type: 'gybe', tack: 'starboard' });
    expect(boat.boomSide).toBe('port');
  });

  it('crash gybes when the boom crosses with the mainsheet eased', () => {
    const wind = createWind({ dir: 0, speed: 12 });
    const boat = createBoat({ heading: 185, speed: 4.5, boomSide: 'starboard' });
    boat.mainSheet = 0;
    boat.rudder = 1;
    const before = boat.speed;
    const events = run(boat, wind, 20, (b) => b.boomSide === 'port');
    expect(events).toContainEqual({ type: 'gybe', tack: 'starboard', crash: true });
    expect(boat.speed).toBeLessThan(before * 0.7);
    // The boat rounds up toward the wind even with the rudder let go.
    boat.rudder = 0;
    const twaBefore = boat.absTwa;
    run(boat, wind, 1);
    expect(boat.absTwa).toBeLessThan(twaBefore - 10);
  });

  it('softens a crash gybe when the boat is set to forgiving', () => {
    const wind = createWind({ dir: 0, speed: 12 });
    const boat = createBoat({ heading: 185, speed: 4.5, boomSide: 'starboard', forgiving: true });
    boat.mainSheet = 0;
    boat.rudder = 1;
    const events = run(boat, wind, 20, (b) => b.boomSide === 'port');
    expect(events).toContainEqual({ type: 'gybe', tack: 'starboard', crash: true });
    expect(boat.speed).toBeGreaterThan(3.5);
    expect(boat.roundUp).toBe(0);
  });

  it('is pushed away from the wind by a backed jib', () => {
    const wind = createWind({ dir: 0, speed: 12 });
    const boat = createBoat({ heading: 315, speed: 0, boomSide: 'port' });
    boat.jib.port = { onWinch: false, value: 0 };
    boat.jib.starboard = { onWinch: true, value: 0.8 };
    run(boat, wind, 2);
    expect(boat.jibSail.backed).toBe(true);
    expect(boat.jibSail.side).toBe('starboard');
    expect(boat.absTwa).toBeGreaterThan(50);
  });

  it('reports the felt wind forward of the true wind when moving', () => {
    const wind = createWind({ dir: 90, speed: 12 });
    const boat = createBoat({ heading: 0, speed: 6, boomSide: 'port' });
    boat.mainSheet = optimalSheet(90, MAIN_MIN, MAIN_MAX);
    boat.jib.port = { onWinch: true, value: optimalSheet(90, JIB_MIN, JIB_MAX) };
    run(boat, wind, 0.1);
    expect(boat.apparent.angle).toBeGreaterThan(55);
    expect(boat.apparent.angle).toBeLessThan(75);
  });

  it('heels to leeward when close-hauled and stays upright on a run', () => {
    const wind = createWind({ dir: 0, speed: 12 });
    const upwind = createBoat({ heading: 315, speed: 5, boomSide: 'port' });
    upwind.mainSheet = optimalSheet(45, MAIN_MIN, MAIN_MAX);
    run(upwind, wind, 5);
    expect(upwind.heel).toBeLessThan(-10);
    const downwind = createBoat({ heading: 180, speed: 4, boomSide: 'port' });
    downwind.mainSheet = 0;
    run(downwind, wind, 5);
    expect(Math.abs(downwind.heel)).toBeLessThan(1);
  });
});
