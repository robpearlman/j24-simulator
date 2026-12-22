import { describe, it, expect } from 'vitest';
import { PARTS, GROUPS, TACK_MEANINGS } from '../../src/data/parts.js';

// The parts named in section 10 of the design.
const REQUIRED = {
  sails: ['Mainsail', 'Jib', 'Head', 'Tack', 'Clew', 'Luff', 'Leech', 'Foot', 'Battens', 'Telltales'],
  rig: [
    'Mast', 'Boom', 'Spreaders', 'Forestay', 'Backstay', 'Shrouds', 'Main halyard', 'Jib halyard',
    'Mainsheet', 'Jib sheets', 'Vang', 'Outhaul', 'Cunningham', 'Traveller', 'Winches', 'Cleats', 'Windex',
  ],
  hull: [
    'Bow', 'Stern', 'Transom', 'Port', 'Starboard', 'Hull', 'Keel', 'Rudder', 'Tiller', 'Tiller extension',
    'Cockpit', 'Pulpit', 'Lifelines',
  ],
};

describe('parts of the boat', () => {
  it('has the three groups', () => {
    expect(GROUPS.map((g) => g.id)).toEqual(['sails', 'rig', 'hull']);
  });
  for (const [group, names] of Object.entries(REQUIRED)) {
    it(`lists every ${group} part from the design`, () => {
      const inGroup = PARTS.filter((p) => p.group === group).map((p) => p.name);
      for (const name of names) {
        expect(inGroup.some((n) => n === name || n.startsWith(`${name} (`)), name).toBe(true);
      }
    });
  }
  it('has unique ids and names, and says what each part does', () => {
    expect(new Set(PARTS.map((p) => p.id)).size).toBe(PARTS.length);
    expect(new Set(PARTS.map((p) => p.name)).size).toBe(PARTS.length);
    for (const part of PARTS) expect(part.what.length, part.id).toBeGreaterThan(15);
  });
  it('explains the three meanings of tack', () => {
    expect(TACK_MEANINGS).toHaveLength(3);
  });
});
