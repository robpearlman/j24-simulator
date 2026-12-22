import { createBoat, stepBoat } from './boat.js';
import { createWind, stepWind } from './wind.js';
import { signedTwa } from '../rules/angles.js';
import { leewardSide, NO_GO_HALF } from '../rules/pointsOfSail.js';
import { optimalSheet, MAIN_MIN, MAIN_MAX, JIB_MIN, JIB_MAX } from '../rules/trim.js';
import { bearingTo, distanceTo, suggestedRoute } from '../rules/navigation.js';
import { createManoeuvre, MISTAKES } from '../rules/manoeuvres.js';
import { pickQuestion } from '../rules/quiz.js';
import { MARK_RADIUS } from '../data/courses.js';

const QUIZ_DELAY = 1.5; // seconds between the trigger and the question
const QUIZ_GAP = 15; // least time between two questions
const BAD_TRIM = 0.7; // efficiency below this counts as badly trimmed
const START_SPEED = 4;

const other = (side) => (side === 'port' ? 'starboard' : 'port');

/**
 * One outing: a course (or free sail when course is null) at a set of
 * difficulty switches. Owns the boat, the wind, progress round the marks, the
 * manoeuvre in hand, the questions and the statistics for the review.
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
    markIndex: 0,
    manoeuvre: null,
    quiz: null,
    quizResult: null,
    finished: false,
    quizStats: quizStats ?? { wrong: {}, lastKind: null },
    stats: {
      time: 0, tacks: 0, gybes: 0, badTrimTime: 0, quiz: [], mistakes: [], manoeuvres: [],
    },
    nextMark,
    distanceToMark,
    route,
    timeScale,
    call,
    step,
    answer,
    resume,
  };

  let quizDue = null; // seconds until the next question, or null
  let sinceQuiz = QUIZ_GAP;

  function nextMark() {
    return course && !session.finished ? course.marks[session.markIndex] ?? null : null;
  }

  function distanceToMark() {
    const mark = nextMark();
    return mark ? distanceTo(boat, mark) : null;
  }

  /** The suggested route to the next mark, when the difficulty shows one. */
  function route() {
    const mark = nextMark();
    if (!mark || !settings.suggestedRoute) return null;
    return suggestedRoute(boat, mark, wind.dir, boat.twa);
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
    session.stats.time += t;
    sinceQuiz += t;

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

    const mark = nextMark();
    if (mark && distanceTo(boat, mark) <= (course.radius ?? MARK_RADIUS)) {
      session.markIndex += 1;
      if (session.markIndex >= course.marks.length) {
        session.finished = true;
        // A turn still being tidied up at the line counts in the review.
        if (active() && session.manoeuvre.crossed) finishManoeuvre(session.manoeuvre, out);
        out.push({ type: 'finish' });
        return out;
      }
      out.push({ type: 'mark', mark });
      askSoon();
    }

    // Wait for a manoeuvre in hand to finish, and leave a gap between questions.
    if (quizDue !== null && !active()) {
      quizDue -= t;
      if (quizDue <= 0 && sinceQuiz >= QUIZ_GAP) {
        quizDue = null;
        const target = nextMark();
        const question = pickQuestion({
          boat,
          windDir: wind.dir,
          targetBearing: target ? bearingTo(boat, target) : null,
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
