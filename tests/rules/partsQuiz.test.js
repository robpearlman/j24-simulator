import { describe, it, expect } from 'vitest';
import { pickPartQuestion, recordPartAnswer } from '../../src/rules/partsQuiz.js';
import { PARTS } from '../../src/data/parts.js';

function seeded(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

describe('pickPartQuestion', () => {
  it('asks both ways round', () => {
    const rng = seeded();
    const modes = new Set();
    for (let i = 0; i < 40; i += 1) modes.add(pickPartQuestion(PARTS, { wrong: {} }, rng).mode);
    expect([...modes].sort()).toEqual(['find', 'name']);
  });

  it('offers four different names including the right one', () => {
    const rng = seeded(3);
    for (let i = 0; i < 200; i += 1) {
      const q = pickPartQuestion(PARTS, { wrong: {} }, rng);
      if (q.mode !== 'name') continue;
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.part.name);
    }
  });

  it('only asks about the parts it is given', () => {
    const sails = PARTS.filter((p) => p.group === 'sails');
    const names = sails.map((p) => p.name);
    const rng = seeded(11);
    for (let i = 0; i < 100; i += 1) {
      const q = pickPartQuestion(sails, { wrong: {} }, rng);
      expect(q.part.group).toBe('sails');
      for (const option of q.options ?? []) expect(names).toContain(option);
    }
  });

  it('does not ask the same part twice running', () => {
    const rng = seeded(5);
    let last = null;
    for (let i = 0; i < 100; i += 1) {
      const q = pickPartQuestion(PARTS, { wrong: {} }, rng, last);
      expect(q.part.id).not.toBe(last);
      last = q.part.id;
    }
  });

  it('asks about parts answered wrongly more often', () => {
    const rng = seeded(9);
    let hits = 0;
    for (let i = 0; i < 800; i += 1) {
      if (pickPartQuestion(PARTS, { wrong: { clew: 3 } }, rng).part.id === 'clew') hits += 1;
    }
    // An even pick over forty parts would give about 20.
    expect(hits).toBeGreaterThan(70);
  });

  it('returns nothing when no parts are on show', () => {
    expect(pickPartQuestion([], { wrong: {} })).toBeNull();
  });
});

describe('recordPartAnswer', () => {
  it('counts answers and remembers the wrong ones', () => {
    const stats = { wrong: {} };
    recordPartAnswer(stats, 'clew', false);
    recordPartAnswer(stats, 'clew', false);
    recordPartAnswer(stats, 'luff', true);
    expect(stats).toEqual({ wrong: { clew: 2 }, asked: 3, right: 1 });
    recordPartAnswer(stats, 'clew', true);
    expect(stats.wrong.clew).toBe(1);
  });
});
