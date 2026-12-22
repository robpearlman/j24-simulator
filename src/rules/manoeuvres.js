import { NO_GO_HALF } from './pointsOfSail.js';

const LOADED_SLACK = 0.04; // sheet value that counts as "slack taken up"
const JIB_PULLED = 0.4;
const BOOM_CENTRED = 0.6; // matches the crash-gybe limit in the boat
const NEARLY_BEHIND = 155; // degrees
const LATE_RELEASE = 1; // seconds after the bow crosses
const IRONS_TIME = 1.5;
const IRONS_SPEED = 0.5; // knots
const SETTLED = 0.85; // trim efficiency
const GIVE_UP_BEFORE = 45; // seconds waiting for the turn
const GIVE_UP_AFTER = 30; // seconds waiting for the trim

export const MISTAKES = {
  'released-early': 'Old jib sheet released too early. The jib flapped and the boat lost drive before the turn.',
  'released-late': 'Old jib sheet released too late. The jib backed and shoved the bow round.',
  'not-loaded': 'The new jib sheet was not on its winch, so the jib flogged after the tack.',
  'not-called': 'No call before the turn. Say "Ready about" or "Prepare to gybe" so the crew is ready.',
  'in-irons': 'Stuck in irons: turned too slowly or with too little speed, and stopped head to wind.',
  'crash-gybe': 'Crash gybe: the boom slammed across because the mainsheet was not pulled in first.',
};

const other = (side) => (side === 'port' ? 'starboard' : 'port');
const cap = (word) => word[0].toUpperCase() + word.slice(1);
const arrow = (side) => (side === 'port' ? '←' : '→');

function tackSteps(oldSide, newSide) {
  return [
    { id: 'load', label: `Put the ${newSide} jib sheet on its winch and take up the slack`, part: `${cap(newSide)} winch` },
    { id: 'call', label: 'Call "Ready about" (T)', part: null },
    { id: 'steer', label: `Steer up into the wind: push the tiller to ${oldSide} (${arrow(oldSide)})`, part: 'Tiller' },
    { id: 'release', label: `As the jib starts to flap, take the ${oldSide} jib sheet off its winch`, part: `${cap(oldSide)} winch` },
    { id: 'pull', label: `As the bow passes through the wind, pull in the ${newSide} jib sheet`, part: `${cap(newSide)} winch` },
    { id: 'trim', label: 'Trim jib and main, and settle close-hauled', part: 'Mainsheet' },
  ];
}

function gybeSteps(oldSide, newSide) {
  // Bearing away takes the tiller toward the wind, which is the side the old jib sheet is not on.
  return [
    { id: 'bearaway', label: `Bear away until the wind is nearly behind: tiller to ${newSide} (${arrow(newSide)})`, part: 'Tiller' },
    { id: 'call', label: `Call "Prepare to gybe" (G) and put the ${newSide} jib sheet on its winch`, part: `${cap(newSide)} winch` },
    { id: 'centre', label: 'Pull the mainsheet in to bring the boom to the middle', part: 'Mainsheet' },
    { id: 'steer', label: `Steer the stern through the wind: tiller to ${newSide} (${arrow(newSide)})`, part: 'Tiller' },
    { id: 'ease', label: 'As the boom crosses, ease the mainsheet out smoothly', part: 'Mainsheet' },
    { id: 'jib', label: `Release the ${oldSide} jib sheet and trim the ${newSide} one`, part: `${cap(oldSide)} winch` },
  ];
}

/**
 * Follows one tack or gybe from the call to the boat settling on the new
 * course, ticking off steps and noting mistakes.
 *
 * options.called: the manoeuvre was announced. options.crossed: the boat has
 * already turned through the wind (it was not announced). options.crash: that
 * turn was a crash gybe.
 */
export function createManoeuvre(type, boat, { called = false, crossed = false, crash = false } = {}) {
  // The working jib sheet is on the same side as the boom.
  const newSide = crossed ? boat.boomSide : other(boat.boomSide);
  const oldSide = other(newSide);
  const steps = (type === 'tack' ? tackSteps : gybeSteps)(oldSide, newSide)
    .map((step) => ({ ...step, done: false, missed: false }));
  const step = Object.fromEntries(steps.map((s) => [s.id, s]));

  const m = {
    type,
    steps,
    mistakes: [],
    called,
    crossed,
    complete: false,
    cancelled: false,
    oldSide,
    newSide,
    nextStep: () => steps.find((s) => !s.done && !s.missed) ?? null,
    call: () => { m.called = true; },
    update,
  };

  let sinceStart = 0;
  let sinceCross = 0;
  let ironsTime = 0;
  let judgedRelease = false;
  const loaded = (b) => b.jib[newSide].onWinch && b.jib[newSide].value >= LOADED_SLACK;

  function mark(id, out) {
    if (step[id].done) return;
    step[id].done = true;
    step[id].missed = false;
    out.push({ type: 'step', id });
  }
  function mistake(id, out) {
    if (m.mistakes.includes(id)) return;
    m.mistakes.push(id);
    out.push({ type: 'mistake', id });
  }
  function miss(id) {
    if (!step[id].done) step[id].missed = true;
  }

  /** What is judged at the moment the boat turns through the wind. */
  function cross(b, out, crashed) {
    m.crossed = true;
    if (!m.called) mistake('not-called', out);
    mark('steer', out);
    if (type === 'tack') {
      if (!b.jib[newSide].onWinch) mistake('not-loaded', out);
      miss('load');
      miss('call');
    } else {
      if (crashed) mistake('crash-gybe', out);
      mark('bearaway', out);
      miss('call');
      miss('centre');
    }
  }

  if (crossed) {
    // Nothing was seen before the turn, so the old sheet's release cannot be judged.
    const out = [];
    judgedRelease = true;
    if (type === 'tack' && loaded(boat)) step.load.done = true;
    cross(boat, out, crash);
  }

  function update(b, events, dt) {
    const out = [];
    if (m.complete || m.cancelled) return out;
    sinceStart += dt;

    for (const event of events) {
      if (event.type !== 'tack' && event.type !== 'gybe') continue;
      if (event.type !== type || m.crossed) {
        m.cancelled = true;
        out.push({ type: 'cancelled' });
        return out;
      }
      cross(b, out, event.crash);
    }

    const released = !b.jib[oldSide].onWinch;

    if (type === 'tack') {
      if (!m.crossed) {
        if (loaded(b)) mark('load', out);
        if (m.called && step.load.done) mark('call', out);
        if (b.absTwa < NO_GO_HALF) mark('steer', out);
      }
      if (released) {
        if (!judgedRelease && !m.crossed && b.absTwa >= NO_GO_HALF) mistake('released-early', out);
        judgedRelease = true;
        mark('release', out);
      }
      if (b.absTwa < NO_GO_HALF && Math.abs(b.speed) < IRONS_SPEED) {
        ironsTime += dt;
        if (ironsTime >= IRONS_TIME) mistake('in-irons', out);
      }
      if (m.crossed) {
        sinceCross += dt;
        if (!released && !judgedRelease && sinceCross >= LATE_RELEASE) {
          judgedRelease = true;
          mistake('released-late', out);
        }
        if (b.jib[newSide].onWinch && b.jib[newSide].value >= JIB_PULLED) mark('pull', out);
        if (step.release.done && step.pull.done && b.absTwa >= NO_GO_HALF && b.efficiency >= SETTLED) {
          mark('trim', out);
        }
      }
    } else if (!m.crossed) {
      if (b.absTwa >= NEARLY_BEHIND) mark('bearaway', out);
      if (m.called && b.jib[newSide].onWinch) mark('call', out);
      if (step.bearaway.done && b.mainSheet >= BOOM_CENTRED) mark('centre', out);
    } else {
      sinceCross += dt;
      if (b.mainSheet <= b.main.optimalSheet + 0.2) mark('ease', out);
      if (released && b.jibSail.efficiency >= 0.8) mark('jib', out);
    }

    const last = steps[steps.length - 1];
    const settled = type === 'tack' ? last.done : step.ease.done && last.done;
    if (settled || sinceCross >= GIVE_UP_AFTER) {
      m.complete = true;
      out.push({ type: 'complete' });
    } else if (!m.crossed && sinceStart >= GIVE_UP_BEFORE) {
      m.cancelled = true;
      out.push({ type: 'cancelled' });
    }
    return out;
  }

  return m;
}
