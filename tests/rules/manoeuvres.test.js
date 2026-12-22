import { describe, it, expect } from 'vitest';
import { createManoeuvre } from '../../src/rules/manoeuvres.js';

// A minimal boat snapshot. Starboard tack: boom and working jib sheet are to port.
function boatOn(tack, over = {}) {
  const lee = tack === 'starboard' ? 'port' : 'starboard';
  const windward = lee === 'port' ? 'starboard' : 'port';
  return {
    tack,
    boomSide: lee,
    absTwa: 45,
    speed: 5,
    mainSheet: 0.8,
    efficiency: 1,
    main: { optimalSheet: 0.8 },
    jibSail: { side: lee, backed: false, efficiency: 1 },
    jib: {
      [lee]: { onWinch: true, value: 0.8 },
      [windward]: { onWinch: false, value: 0 },
    },
    ...over,
  };
}
const ids = (list) => list.map((s) => s.id);
const done = (m) => m.steps.filter((s) => s.done).map((s) => s.id);
const types = (out, type) => out.filter((o) => o.type === type).map((o) => o.id);

describe('tack', () => {
  it('lists the six steps in order, naming the sides', () => {
    const m = createManoeuvre('tack', boatOn('starboard'), { called: true });
    expect(ids(m.steps)).toEqual(['load', 'call', 'steer', 'release', 'pull', 'trim']);
    expect(m.steps[0].label).toContain('starboard');
    expect(m.steps[3].label).toContain('port');
    expect(m.steps[0].part).toBe('Starboard winch');
  });

  it('completes cleanly when every step is done in order', () => {
    const boat = boatOn('starboard');
    const m = createManoeuvre('tack', boat, { called: false });
    boat.jib.starboard = { onWinch: true, value: 0.1 };
    m.update(boat, [], 0.1);
    expect(done(m)).toEqual(['load']);
    m.call();
    m.update(boat, [], 0.1);
    expect(done(m)).toEqual(['load', 'call']);
    expect(m.nextStep().id).toBe('steer');

    boat.absTwa = 20;
    m.update(boat, [], 0.1);
    expect(done(m)).toContain('steer');

    boat.jib.port = { onWinch: false, value: 0 };
    m.update(boat, [], 0.1);
    expect(done(m)).toContain('release');

    // Bow passes through the wind.
    Object.assign(boat, { tack: 'port', boomSide: 'starboard', absTwa: 20, efficiency: 0.3 });
    boat.jibSail = { side: 'starboard', backed: false, efficiency: 0.2 };
    m.update(boat, [{ type: 'tack', tack: 'port' }], 0.1);
    expect(m.complete).toBe(false);

    boat.jib.starboard.value = 0.8;
    m.update(boat, [], 0.1);
    expect(done(m)).toContain('pull');

    Object.assign(boat, { absTwa: 45, efficiency: 0.95 });
    const out = m.update(boat, [], 0.1);
    expect(types(out, 'complete')).toHaveLength(1);
    expect(m.complete).toBe(true);
    expect(m.mistakes).toEqual([]);
  });

  it('flags releasing the old sheet too early', () => {
    const boat = boatOn('starboard');
    const m = createManoeuvre('tack', boat, { called: true });
    boat.jib.port = { onWinch: false, value: 0 }; // still at 45 degrees
    const out = m.update(boat, [], 0.1);
    expect(types(out, 'mistake')).toEqual(['released-early']);
  });

  it('flags releasing the old sheet too late', () => {
    const boat = boatOn('starboard');
    const m = createManoeuvre('tack', boat, { called: true });
    boat.jib.starboard = { onWinch: true, value: 0.1 };
    Object.assign(boat, { tack: 'port', boomSide: 'starboard', absTwa: 15 });
    m.update(boat, [{ type: 'tack', tack: 'port' }], 0.1);
    let out = [];
    for (let i = 0; i < 20; i += 1) out = out.concat(m.update(boat, [], 0.1));
    expect(types(out, 'mistake')).toEqual(['released-late']);
  });

  it('flags a new sheet that was not on its winch, and a tack that was not called', () => {
    const boat = boatOn('starboard');
    const m = createManoeuvre('tack', boat, { called: false });
    Object.assign(boat, { tack: 'port', boomSide: 'starboard', absTwa: 15 });
    const out = m.update(boat, [{ type: 'tack', tack: 'port' }], 0.1);
    expect(types(out, 'mistake').sort()).toEqual(['not-called', 'not-loaded']);
  });

  it('flags getting stuck in irons once', () => {
    const boat = boatOn('starboard', { absTwa: 10, speed: 0.1 });
    const m = createManoeuvre('tack', boat, { called: true });
    let out = [];
    for (let i = 0; i < 30; i += 1) out = out.concat(m.update(boat, [], 0.1));
    expect(types(out, 'mistake').filter((id) => id === 'in-irons')).toHaveLength(1);
  });

  it('starts already crossed when the boat tacked without warning', () => {
    const boat = boatOn('port', { absTwa: 20 });
    boat.jib.starboard = { onWinch: false, value: 0 }; // the new sheet was never loaded
    const m = createManoeuvre('tack', boat, { crossed: true });
    expect(m.mistakes).toContain('not-called');
    expect(m.mistakes).toContain('not-loaded');
    expect(done(m)).toContain('steer');
    // It was on starboard tack before, so the old working sheet is the port one.
    expect(m.steps[3].label).toContain('port');
  });
});

describe('gybe', () => {
  it('completes cleanly when every step is done in order', () => {
    const boat = boatOn('port', { absTwa: 120, mainSheet: 0.3, main: { optimalSheet: 0.3 } });
    const m = createManoeuvre('gybe', boat, { called: true });
    expect(ids(m.steps)).toEqual(['bearaway', 'call', 'centre', 'steer', 'ease', 'jib']);
    m.update(boat, [], 0.1);
    expect(done(m)).toEqual([]);

    boat.absTwa = 165;
    boat.jib.port = { onWinch: true, value: 0.1 };
    m.update(boat, [], 0.1);
    expect(done(m)).toEqual(['bearaway', 'call']);

    boat.mainSheet = 0.75;
    m.update(boat, [], 0.1);
    expect(done(m)).toContain('centre');

    Object.assign(boat, { tack: 'starboard', boomSide: 'port', absTwa: 165, efficiency: 0.5 });
    boat.jibSail = { side: 'port', backed: false, efficiency: 0.5 };
    boat.main = { optimalSheet: 0.03 };
    m.update(boat, [{ type: 'gybe', tack: 'starboard' }], 0.1);
    expect(done(m)).toContain('steer');
    expect(done(m)).not.toContain('ease');

    boat.mainSheet = 0.1;
    m.update(boat, [], 0.1);
    expect(done(m)).toContain('ease');

    boat.jib.starboard = { onWinch: false, value: 0 };
    boat.jibSail.efficiency = 0.95;
    boat.efficiency = 0.95;
    const out = m.update(boat, [], 0.1);
    expect(types(out, 'complete')).toHaveLength(1);
    expect(m.mistakes).toEqual([]);
  });

  it('flags a crash gybe', () => {
    const boat = boatOn('port', { absTwa: 170, mainSheet: 0.05 });
    const m = createManoeuvre('gybe', boat, { called: true });
    boat.jib.port = { onWinch: true, value: 0.1 };
    Object.assign(boat, { tack: 'starboard', boomSide: 'port' });
    const out = m.update(boat, [{ type: 'gybe', tack: 'starboard', crash: true }], 0.1);
    expect(types(out, 'mistake')).toEqual(['crash-gybe']);
    expect(done(m)).not.toContain('centre');
  });

  it('is cancelled if the boat tacks instead', () => {
    const boat = boatOn('port', { absTwa: 120 });
    const m = createManoeuvre('gybe', boat, { called: true });
    const out = m.update(boat, [{ type: 'tack', tack: 'starboard' }], 0.1);
    expect(types(out, 'cancelled')).toHaveLength(1);
    expect(m.cancelled).toBe(true);
  });
});
