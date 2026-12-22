import { createBoat, stepBoat } from './boat.js';
import { createWind, stepWind } from './wind.js';
import { signedTwa } from '../rules/angles.js';
import { leewardSide, NO_GO_HALF } from '../rules/pointsOfSail.js';
import { optimalSheet, MAIN_MIN, MAIN_MAX, JIB_MIN, JIB_MAX } from '../rules/trim.js';
import { bearingTo, distanceTo, suggestedRoute } from '../rules/navigation.js';
import { createManoeuvre, MISTAKES } from '../rules/manoeuvres.js';
import { pickQuestion, roundingQuestion } from '../rules/quiz.js';
import { lineCrossing, roundingStep } from '../rules/rounding.js';

const QUIZ_DELAY = 1.5; // seconds between the trigger and the question
const QUIZ_GAP = 15; // least time between two questions
const BAD_TRIM = 0.7; // efficiency below this counts as badly trimmed
const START_SPEED = 4;
const APPROACH = 130; // metres from a mark at which its rounding is explained or asked about
const WRONG_WAY_RANGE = 90; // metres from a mark within which passing the wrong side earns a hint
const HINT_GAP = 12; // seconds between hints about the same thing

const HINTS = {
  'wrong-way': (target) => `You left ${target.name} to starboard. It has to be left to port: go back and round it anticlockwise, with the mark on your left.`,
  'outside-line': (target) => `You passed outside the ${target.type === 'start' ? 'start' : 'finish'} line. Go back and cross it between the committee boat and the pin.`,
};

const other = (side) => (side === 'port' ? 'starboard' : 'port');

/**
 * One outing: a course (or free sail when course is null) at a set of
 * difficulty switches. Owns the boat, the wind, progress round the course, the
 * manoeuvre in hand, the questions and the statistics for the review.
 *
 * A course is sailed like a race: cross the start line (the clock starts
 * there), leave each mark to port, cross the finish line. course.targets lists
 * those in order and targetIndex is the one being sailed for.
 */
export function createSession({ course = null, settings, rng = Math.random, quizStats } = {}) {
  const wind = createWind({
    dir: course?.wind.dir ?? 0,
    speed: course?.wind.speed ?? 12,
    variable: settings.variableWind,
  });

  const start = course?.start ?? { x: 0, y: 0, heading: 90 };
  const twa = signedTwa(start.heading, wind.dir);
  const lee = leewardSide(twa);
  const boat = createBoat({
    x: start.x,
    y: start.y,
    heading: start.heading,
    speed: START_SPEED,
    boomSide: lee,
    forgiving: settings.forgiving,
  });
  boat.mainSheet = optimalSheet(Math.abs(twa), MAIN_MIN, MAIN_MAX);
  boat.jib[lee] = { onWinch: true, value: optimalSheet(Math.abs(twa), JIB_MIN, JIB_MAX) };
  boat.jib[other(lee)] = { onWinch: false, value: 0 };
  stepBoat(boat, wind, 0);

  const session = {
    course,
    settings,
    boat,
    wind,
    targetIndex: 0,
    started: !course,
    manoeuvre: null,
    quiz: null,
    quizResult: null,
    finished: false,
    quizStats: quizStats ?? { wrong: {}, lastKind: null },
    stats: {
      time: 0, tacks: 0, gybes: 0, badTrimTime: 0, quiz: [], mistakes: [], manoeuvres: [],
    },
    target,
    targetNote,
    distanceToTarget,
    route,
    timeScale,
    call,
    step,
    answer,
    resume,
  };

  let quizDue = null; // seconds until the next question, or null
  let sinceQuiz = QUIZ_GAP;

  const approached = new Set(); // targets whose rounding has been explained or asked
  let hintWait = 0;

  /** What is being sailed for: the start line, a mark or the finish line. Null in free sail and at the end. */
  function target() {
    return course && !session.finished ? course.targets[session.targetIndex] ?? null : null;
  }

  /** One line on how to pass the target. The side is a rule; the turn is advice, shown only when the difficulty allows. */
  function targetNote() {
    const t = target();
    if (!t) return null;
    if (t.type !== 'mark') return 'Cross between the committee boat and the pin';
    return settings.roundingAdvice === 'shown' ? `Leave to port, and ${t.turn.summary}` : 'Leave to port';
  }

  function distanceToTarget() {
    const t = target();
    return t ? distanceTo(boat, t.mark ?? t) : null;
  }

  /** The suggested route to the target, when the difficulty shows one. */
  function route() {
    const t = target();
    if (!t || !settings.suggestedRoute) return null;
    return suggestedRoute(boat, t, wind.dir, boat.twa);
  }

  function hint(id, t, out) {
    if (hintWait > 0) return;
    hintWait = HINT_GAP;
    out.push({ type: 'hint', id, text: HINTS[id](t) });
  }

  /** Whether the move from `before` to where the boat is now passed the target properly. */
  function passed(t, before, out) {
    if (t.type === 'mark') {
      const result = roundingStep(before, boat, t.mark, t.ray);
      if (result === 'wrong-way' && distanceTo(boat, t.mark) < WRONG_WAY_RANGE) hint('wrong-way', t, out);
      return result === 'rounded';
    }
    const crossing = lineCrossing(before, boat, t.line);
    if (!crossing || crossing.toSide !== t.toSide) return false;
    if (!crossing.between && crossing.along > -1.5 && crossing.along < 2.5) hint('outside-line', t, out);
    return crossing.between;
  }

  /** Coming up to a mark: explain the rounding, or ask about it, as the difficulty says. */
  function approach(t, out) {
    if (t.type !== 'mark' || approached.has(t) || distanceTo(boat, t.mark) > APPROACH) return;
    const mode = settings.roundingAdvice;
    if (mode === 'shown') {
      approached.add(t);
      out.push({ type: 'approach', target: t, text: `${t.name}: leave it to port. ${t.turn.reason}` });
    } else if (mode === 'quiz' && settings.quizzes && !active() && !session.quiz) {
      approached.add(t);
      const after = course.targets[session.targetIndex + 1];
      session.quiz = roundingQuestion(t, after);
      session.quizResult = null;
      out.push({ type: 'quiz', question: session.quiz });
    }
  }

  const active = () => session.manoeuvre && !session.manoeuvre.complete && !session.manoeuvre.cancelled;

  function timeScale() {
    return active() ? settings.manoeuvreTimeScale : 1;
  }

  function noteMistakes(ids, manoeuvre, out) {
    for (const id of ids) {
      const entry = { id, manoeuvre, text: MISTAKES[id], time: session.stats.time };
      session.stats.mistakes.push(entry);
      out.push({ type: 'mistake', ...entry });
    }
  }

  /** Announce a tack ("Ready about") or a gybe ("Prepare to gybe"). */
  function call(type) {
    if (session.quiz || session.finished) return;
    if (active() && session.manoeuvre.type === type && !session.manoeuvre.crossed) {
      session.manoeuvre.call();
      return;
    }
    session.manoeuvre = createManoeuvre(type, boat, { called: true });
  }

  function askSoon() {
    if (settings.quizzes && quizDue === null) quizDue = QUIZ_DELAY;
  }

  function finishManoeuvre(m, out) {
    session.stats.manoeuvres.push({
      type: m.type,
      mistakes: [...m.mistakes],
      steps: m.steps.map((s) => ({ id: s.id, done: s.done })),
    });
    out.push({ type: 'manoeuvre-complete', manoeuvre: m });
    askSoon();
  }

  /** Advance by dt seconds of real time. Returns what happened, for the interface. */
  function step(dt) {
    const out = [];
    if (session.quiz || session.finished) return out;
    const t = dt * timeScale();
    if (session.started) session.stats.time += t; // the clock starts at the start line
    sinceQuiz += t;
    hintWait -= t;

    const before = { x: boat.x, y: boat.y };
    stepWind(wind, t);
    const events = stepBoat(boat, wind, t);

    for (const event of events) {
      if (event.type === 'tack') session.stats.tacks += 1;
      else session.stats.gybes += 1;
      out.push(event);
      const m = session.manoeuvre;
      const expected = active() && m.type === event.type && !m.crossed;
      if (!expected) {
        // Turned through the wind without a matching call, or turned straight back.
        if (active()) m.update(boat, [event], 0);
        session.manoeuvre = createManoeuvre(event.type, boat, { crossed: true, crash: event.crash });
        noteMistakes(session.manoeuvre.mistakes, event.type, out);
        events.splice(events.indexOf(event), 1, { type: 'handled' });
      }
    }

    if (active()) {
      const m = session.manoeuvre;
      const results = m.update(boat, events, t);
      noteMistakes(results.filter((r) => r.type === 'mistake').map((r) => r.id), m.type, out);
      if (m.complete || (m.cancelled && m.crossed)) finishManoeuvre(m, out);
    } else if (boat.absTwa >= NO_GO_HALF && boat.efficiency < BAD_TRIM) {
      session.stats.badTrimTime += t;
    }

    const current = target();
    if (current && passed(current, before, out)) {
      session.targetIndex += 1;
      if (current.type === 'finish') {
        session.finished = true;
        // A turn still being tidied up at the line counts in the review.
        if (active() && session.manoeuvre.crossed) finishManoeuvre(session.manoeuvre, out);
        out.push({ type: 'finish' });
        return out;
      }
      if (current.type === 'start') {
        session.started = true;
        out.push({ type: 'start', next: target() });
      } else {
        out.push({ type: 'mark', target: current, next: target() });
        askSoon();
      }
    } else if (current) {
      approach(current, out);
      if (session.quiz) return out;
    }

    // Wait for a manoeuvre in hand to finish, and leave a gap between questions.
    if (quizDue !== null && !active()) {
      quizDue -= t;
      if (quizDue <= 0 && sinceQuiz >= QUIZ_GAP) {
        quizDue = null;
        const aim = target();
        const question = pickQuestion({
          boat,
          windDir: wind.dir,
          targetBearing: aim ? bearingTo(boat, aim) : null,
          level: settings.level,
        }, session.quizStats, rng);
        if (question) {
          session.quiz = question;
          session.quizResult = null;
          out.push({ type: 'quiz', question });
        }
      }
    }
    return out;
  }

  /** Answer the question on screen. It stays up, with its reason, until resume(). */
  function answer(option) {
    const q = session.quiz;
    if (!q || session.quizResult) return session.quizResult;
    const correct = option === q.answer;
    session.quizResult = { correct, given: option, answer: q.answer, reason: q.reason };
    session.stats.quiz.push({ kind: q.kind, prompt: q.prompt, ...session.quizResult });
    session.quizStats.lastKind = q.kind;
    if (!correct) session.quizStats.wrong[q.kind] = (session.quizStats.wrong[q.kind] ?? 0) + 1;
    else if (session.quizStats.wrong[q.kind]) session.quizStats.wrong[q.kind] -= 1;
    return session.quizResult;
  }

  function resume() {
    session.quiz = null;
    session.quizResult = null;
    sinceQuiz = 0;
  }

  return session;
}
