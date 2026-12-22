import { describe, it, expect } from 'vitest';
import { createSession } from '../../src/sim/session.js';
import { DIFFICULTY, FREE_SAIL } from '../../src/data/difficulty.js';

const course = {
  id: 'test',
  name: 'Test',
  level: 'easy',
  wind: { dir: 0, speed: 12 },
  start: { x: 0, y: 0, heading: 90 },
  marks: [
    { name: 'Mark 1', x: 60, y: 0, leg: 'Beam reach' },
    { name: 'Finish', x: 130, y: 0, leg: 'Beam reach' },
  ],
};
const DT = 1 / 60;
function run(session, seconds, until) {
  for (let t = 0; t < seconds; t += DT) {
    session.step(DT);
    if (until && until(session)) return;
  }
}

describe('session', () => {
  it('starts the boat trimmed for its heading', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy });
    expect(s.boat.tack).toBe('port');
    expect(s.boat.jib.starboard.onWinch).toBe(true);
    expect(s.boat.efficiency).toBeGreaterThan(0.95);
    expect(s.nextMark().name).toBe('Mark 1');
  });

  it('asks a question after rounding a mark, and waits for the answer', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy, rng: () => 0 });
    run(s, 120, (x) => x.quiz);
    expect(s.markIndex).toBe(1);
    expect(s.quiz).not.toBeNull();
    const x = s.boat.x;
    run(s, 2);
    expect(s.boat.x).toBe(x);

    const result = s.answer(s.quiz.answer);
    expect(result.correct).toBe(true);
    s.resume();
    expect(s.quiz).toBeNull();
    run(s, 1);
    expect(s.boat.x).toBeGreaterThan(x);
  });

  it('records wrong answers so they come back', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy, rng: () => 0 });
    run(s, 120, (x) => x.quiz);
    const wrong = s.quiz.options.find((o) => o !== s.quiz.answer);
    expect(s.answer(wrong).correct).toBe(false);
    expect(s.stats.quiz).toHaveLength(1);
    expect(s.quizStats.wrong[s.stats.quiz[0].kind]).toBe(1);
  });

  it('finishes at the last mark and reports the time', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy, rng: () => 0 });
    for (let i = 0; i < 20000 && !s.finished; i += 1) {
      s.step(DT);
      if (s.quiz) {
        s.answer(s.quiz.answer);
        s.resume();
      }
    }
    expect(s.finished).toBe(true);
    expect(s.stats.time).toBeGreaterThan(20);
    expect(s.stats.time).toBeLessThan(120);
  });

  it('counts a turn still in hand at the finish in the review', () => {
    const s = createSession({ course, settings: { ...DIFFICULTY.easy, quizzes: false } });
    s.boat.x = 100;
    s.markIndex = 1;
    s.manoeuvre = null;
    s.call('tack');
    s.manoeuvre.crossed = true;
    run(s, 30, (x) => x.finished);
    expect(s.finished).toBe(true);
    expect(s.stats.manoeuvres).toHaveLength(1);
  });

  it('starts a called manoeuvre and slows time while it runs', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy });
    expect(s.timeScale()).toBe(1);
    s.call('tack');
    expect(s.manoeuvre.type).toBe('tack');
    expect(s.timeScale()).toBe(0.5);
    s.call('gybe');
    expect(s.manoeuvre.type).toBe('gybe');
  });

  it('notices a tack that was not called', () => {
    const s = createSession({ course: null, settings: FREE_SAIL });
    s.boat.rudder = -1; // heading east, wind from the north: turn to port, through the wind
    run(s, 30, (x) => x.stats.tacks > 0);
    expect(s.stats.tacks).toBe(1);
    expect(s.manoeuvre.type).toBe('tack');
    expect(s.stats.mistakes.map((m) => m.id)).toContain('not-called');
  });

  it('reports each mistake to the interface as it happens', () => {
    const s = createSession({ course: null, settings: FREE_SAIL });
    s.boat.rudder = -1;
    const seen = [];
    for (let t = 0; t < 30 && s.stats.tacks === 0; t += DT) seen.push(...s.step(DT));
    const mistakes = seen.filter((e) => e.type === 'mistake');
    expect(mistakes.map((e) => e.id)).toContain('not-called');
    expect(mistakes[0].text).toContain('No call');
  });

  it('asks no questions in free sail', () => {
    const s = createSession({ course: null, settings: FREE_SAIL });
    s.boat.rudder = -1;
    run(s, 30, (x) => x.stats.tacks > 0);
    run(s, 5);
    expect(s.quiz).toBeNull();
    expect(s.nextMark()).toBeNull();
  });

  it('counts time spent badly trimmed', () => {
    const s = createSession({ course: null, settings: FREE_SAIL });
    s.boat.mainSheet = 0;
    s.boat.jib.starboard.value = 0;
    run(s, 5);
    expect(s.stats.badTrimTime).toBeGreaterThan(4);
  });
});
