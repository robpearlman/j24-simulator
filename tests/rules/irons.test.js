import { describe, it, expect } from 'vitest';
import { inIrons, ironsAdvice } from '../../src/rules/irons.js';

// twa > 0: wind over the starboard side. rudder +1: tiller pushed fully to port.
const boat = (over = {}) => ({ absTwa: 10, twa: 10, speed: 0.2, rudder: 0, jibSail: { backed: false }, ...over });

describe('in irons', () => {
  it('means stopped inside the no-go zone', () => {
    expect(inIrons(boat())).toBe(true);
    expect(inIrons(boat({ speed: -0.4 }))).toBe(true); // drifting backwards
    expect(inIrons(boat({ speed: 3 }))).toBe(false); // still carrying way through a tack
    expect(inIrons(boat({ absTwa: 60, twa: 60 }))).toBe(false);
  });

  it('first says to back the jib on the windward side', () => {
    const advice = ironsAdvice(boat());
    expect(advice).toContain('take the port jib sheet off its winch');
    expect(advice).toContain('put the starboard one on and pull it in');
    expect(advice).toContain('turns the bow to port');
    expect(ironsAdvice(boat({ twa: -10 }))).toContain('take the starboard jib sheet off its winch');
  });

  it('then says to push the tiller the way the bow should go', () => {
    const advice = ironsAdvice(boat({ jibSail: { backed: true } }));
    expect(advice).toContain('pushing the bow to port');
    expect(advice).toContain('push the tiller to port too');
    // The tiller pushed the wrong way still gets the same advice.
    expect(ironsAdvice(boat({ jibSail: { backed: true }, rudder: -1 }))).toContain('push the tiller to port too');
  });

  it('then says to hold both until clear', () => {
    expect(ironsAdvice(boat({ jibSail: { backed: true }, rudder: 1 }))).toContain('Hold the backed jib and the tiller to port');
    expect(ironsAdvice(boat({ twa: -10, jibSail: { backed: true }, rudder: -1 }))).toContain('tiller to starboard');
  });

  it('says to swap the jib back once out of the no-go zone', () => {
    const clear = boat({ absTwa: 55, twa: 55, speed: 1, jibSail: { backed: true } });
    expect(ironsAdvice(clear)).toContain('Let the starboard jib sheet go, pull in the port one');
  });

  it('says nothing when sailing normally', () => {
    expect(ironsAdvice(boat({ absTwa: 90, twa: 90, speed: 5 }))).toBeNull();
  });
});
