import { describe, it, expect } from 'vitest';
import { buildQuestion, pickQuestion, roundingQuestion, QUESTION_KINDS } from '../../src/rules/quiz.js';
import { COURSES } from '../../src/data/courses.js';

// Wind from the north throughout. twa > 0 = wind over starboard.
function boatAt(twa, over = {}) {
  const tack = twa >= 0 ? 'starboard' : 'port';
  const lee = tack === 'starboard' ? 'port' : 'starboard';
  return {
    twa,
    absTwa: Math.abs(twa),
    tack,
    boomSide: lee,
    jibSail: { side: lee, backed: false },
    ...over,
  };
}
const ctx = (twa, extra = {}) => ({ boat: boatAt(twa), windDir: 0, targetBearing: null, level: 'medium', ...extra });
const first = () => 0;
const last = () => 0.999;

describe('questions answered from the boat state', () => {
  it('names the tack', () => {
    expect(buildQuestion('tack', ctx(60)).answer).toBe('Starboard tack');
    expect(buildQuestion('tack', ctx(-120)).answer).toBe('Port tack');
  });
  it('names the tack from the boom when by the lee', () => {
    const boat = boatAt(175, { tack: 'port', boomSide: 'starboard' });
    expect(buildQuestion('tack', { ...ctx(175), boat }).answer).toBe('Port tack');
  });
  it('names the point of sail', () => {
    expect(buildQuestion('pointOfSail', ctx(45)).answer).toBe('Close-hauled');
    expect(buildQuestion('pointOfSail', ctx(-65)).answer).toBe('Close reach');
    expect(buildQuestion('pointOfSail', ctx(90)).answer).toBe('Beam reach');
    expect(buildQuestion('pointOfSail', ctx(-130)).answer).toBe('Broad reach');
    expect(buildQuestion('pointOfSail', ctx(175)).answer).toBe('Run');
  });
  it('does not ask the point of sail on a boundary or in the no-go zone', () => {
    expect(buildQuestion('pointOfSail', ctx(79))).toBeNull();
    expect(buildQuestion('pointOfSail', ctx(20))).toBeNull();
  });
  it('says whether to tack, gybe or neither for the next mark', () => {
    expect(buildQuestion('turn', ctx(45, { targetBearing: 60 })).answer).toBe('Tack');
    expect(buildQuestion('turn', ctx(-150, { targetBearing: 210 })).answer).toBe('Gybe');
    expect(buildQuestion('turn', ctx(-90, { targetBearing: 135 })).answer).toBe('Neither');
  });
  it('does not ask about the turn without a mark, or when the mark is upwind', () => {
    expect(buildQuestion('turn', ctx(45))).toBeNull();
    expect(buildQuestion('turn', ctx(45, { targetBearing: 10 }))).toBeNull();
  });
  it('names the working jib sheet as the leeward one', () => {
    expect(buildQuestion('workingSheet', ctx(60)).answer).toBe('Port jib sheet');
    expect(buildQuestion('workingSheet', ctx(-60)).answer).toBe('Starboard jib sheet');
  });
  it('names windward and leeward', () => {
    expect(buildQuestion('windward', ctx(60)).answer).toBe('Starboard');
    expect(buildQuestion('leeward', ctx(60)).answer).toBe('Port');
    expect(buildQuestion('windward', ctx(-100)).answer).toBe('Port');
  });
  it('says sails come in when heading up and go out when bearing away', () => {
    const up = buildQuestion('sails', ctx(60), first);
    expect(up.prompt).toContain('toward the wind');
    expect(up.answer).toBe('Pull them in');
    const away = buildQuestion('sails', ctx(60), last);
    expect(away.prompt).toContain('away from the wind');
    expect(away.answer).toBe('Let them out');
  });
  it('names a turn toward the windward side as heading up', () => {
    // Starboard tack: wind over starboard. rng first = port, last = starboard.
    expect(buildQuestion('turnName', ctx(60), first).answer).toBe('Bearing away');
    expect(buildQuestion('turnName', ctx(60), last).answer).toBe('Heading up');
    expect(buildQuestion('turnName', ctx(-60), first).answer).toBe('Heading up');
  });
  it('makes port tack give way', () => {
    expect(buildQuestion('giveWay', ctx(-60)).answer).toBe('I do');
    expect(buildQuestion('giveWay', ctx(60)).answer).toBe('They do');
    expect(buildQuestion('giveWay', ctx(60, { level: 'easy' }))).toBeNull();
  });
  it('always includes the answer among the options, with a reason', () => {
    for (const kind of QUESTION_KINDS) {
      const q = buildQuestion(kind, ctx(60, { targetBearing: 60 }), first);
      expect(q, kind).not.toBeNull();
      expect(q.options, kind).toContain(q.answer);
      expect(q.reason.length, kind).toBeGreaterThan(10);
    }
  });
});

describe('roundingQuestion', () => {
  it('asks what turn the next mark calls for, from the course plan', () => {
    const { targets } = COURSES.find((c) => c.id === 'out-and-back');
    const q = roundingQuestion(targets[1], targets[2]);
    expect(q.kind).toBe('rounding');
    expect(q.prompt).toContain('leave the Turning mark to port');
    expect(q.prompt).toContain('the finish line');
    expect(q.options).toEqual(['Tack', 'Gybe', 'Neither']);
    expect(q.answer).toBe('Tack');
    expect(q.reason).toContain('bow through the wind');
  });
  it('does not ask the open-water turn question when either turn would do', () => {
    // Beam reach heading east (wind from the north over port), target dead astern.
    const boat = { tack: 'port', absTwa: 90 };
    expect(buildQuestion('turn', { boat, windDir: 0, targetBearing: 270 })).toBeNull();
  });
});

describe('pickQuestion', () => {
  it('returns a question that can be asked in the current state', () => {
    const q = pickQuestion(ctx(20), { wrong: {} }, first);
    expect(q).not.toBeNull();
    expect(q.kind).not.toBe('pointOfSail');
  });
  it('favours kinds that were answered wrongly', () => {
    let seed = 1;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    let hits = 0;
    for (let i = 0; i < 400; i += 1) {
      if (pickQuestion(ctx(60), { wrong: { windward: 3 } }, rng).kind === 'windward') hits += 1;
    }
    // Eight kinds can be asked here; an unweighted pick would give about 50.
    expect(hits).toBeGreaterThan(120);
  });
  it('avoids repeating the last kind', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(pickQuestion(ctx(60), { wrong: {}, lastKind: 'tack' }, Math.random).kind).not.toBe('tack');
    }
  });
});
