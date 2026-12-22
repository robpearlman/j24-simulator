import { describe, it, expect } from 'vitest';
import { createSession } from '../../src/sim/session.js';
import { DIFFICULTY, FREE_SAIL } from '../../src/data/difficulty.js';
import { buildCourse } from '../../src/data/courses.js';

// A short course sailed in a straight line east along y = -30: across the start
// line, past Mark 1 (which lies to port), and across a separate finish line.
const course = buildCourse({
  id: 'test',
  name: 'Test',
  level: 'easy',
  wind: { dir: 0, speed: 12 },
  start: { x: -20, y: -30, heading: 90 },
  line: [{ x: 0, y: -60 }, { x: 0, y: 30 }],
  finish: [{ x: 130, y: -60 }, { x: 130, y: 30 }],
  marks: [{ name: 'Mark 1', x: 60, y: -20 }],
});
const DT = 1 / 60;
function run(session, seconds, until) {
  const seen = [];
  for (let t = 0; t < seconds; t += DT) {
    seen.push(...session.step(DT));
    if (until && until(session)) break;
  }
  return seen;
}

describe('session', () => {
  it('starts the boat trimmed for its heading, behind the start line', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy });
    expect(s.boat.tack).toBe('port');
    expect(s.boat.jib.starboard.onWinch).toBe(true);
    expect(s.boat.efficiency).toBeGreaterThan(0.95);
    expect(s.target().type).toBe('start');
    expect(s.started).toBe(false);
  });

  it('starts the clock when the boat crosses the start line', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy });
    run(s, 2);
    expect(s.stats.time).toBe(0);
    const seen = run(s, 30, (x) => x.started);
    expect(seen.map((e) => e.type)).toContain('start');
    expect(s.target().name).toBe('Mark 1');
    expect(s.boat.x).toBeGreaterThan(0);
    expect(s.boat.x).toBeLessThan(1);
    run(s, 1);
    expect(s.stats.time).toBeGreaterThan(0.9);
  });

  it('does not start a boat that passes outside the end of the line', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy });
    s.boat.y = 50;
    const seen = run(s, 15);
    expect(s.boat.x).toBeGreaterThan(0);
    expect(s.started).toBe(false);
    expect(seen.filter((e) => e.type === 'hint').map((e) => e.id)).toEqual(['outside-line']);
  });

  it('explains the rounding on the way to a mark when the difficulty shows it', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy });
    const seen = run(s, 60, (x) => x.targetIndex === 2);
    const advice = seen.filter((e) => e.type === 'approach');
    expect(advice).toHaveLength(1);
    expect(advice[0].text).toContain('leave it to port');
    expect(s.targetNote()).toBe('Cross between the committee boat and the pin');
  });

  it('asks about the rounding on the way to a mark at medium', () => {
    const s = createSession({ course, settings: DIFFICULTY.medium });
    run(s, 20, (x) => x.quiz);
    expect(s.quiz.kind).toBe('rounding');
    expect(s.targetIndex).toBe(1);
    expect(s.targetNote()).toBe('Leave to port');
    expect(s.answer('Neither').correct).toBe(true);
  });

  it('counts a mark only when it is left to port', () => {
    const s = createSession({ course, settings: { ...DIFFICULTY.easy, quizzes: false } });
    s.targetIndex = 1;
    s.started = true;
    // South of the mark and heading west: it passes to starboard.
    s.boat.x = 64;
    s.boat.heading = 270;
    const seen = run(s, 15);
    expect(s.boat.x).toBeLessThan(60);
    expect(s.targetIndex).toBe(1);
    expect(seen.filter((e) => e.type === 'hint').map((e) => e.id)).toEqual(['wrong-way']);
  });

  it('asks a question after rounding a mark, and waits for the answer', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy, rng: () => 0 });
    run(s, 120, (x) => x.quiz);
    expect(s.targetIndex).toBe(2);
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

  it('finishes at the finish line and reports the time', () => {
    const s = createSession({ course, settings: DIFFICULTY.easy, rng: () => 0 });
    for (let i = 0; i < 20000 && !s.finished; i += 1) {
      s.step(DT);
      if (s.quiz) {
        s.answer(s.quiz.answer);
        s.resume();
      }
    }
    expect(s.finished).toBe(true);
    expect(s.boat.x).toBeGreaterThan(130);
    expect(s.target()).toBeNull();
    expect(s.stats.time).toBeGreaterThan(20);
    expect(s.stats.time).toBeLessThan(120);
  });

  it('counts a turn still in hand at the finish in the review', () => {
    const s = createSession({ course, settings: { ...DIFFICULTY.easy, quizzes: false } });
    s.boat.x = 100;
    s.targetIndex = 2;
    s.started = true;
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
    expect(s.target()).toBeNull();
  });

  it('counts time spent badly trimmed', () => {
    const s = createSession({ course: null, settings: FREE_SAIL });
    s.boat.mainSheet = 0;
    s.boat.jib.starboard.value = 0;
    run(s, 5);
    expect(s.stats.badTrimTime).toBeGreaterThan(4);
  });
});
