import { pointOfSail, leewardSide } from './pointsOfSail.js';
import { turnAdvice } from './navigation.js';

export const QUESTION_KINDS = [
  'tack', 'pointOfSail', 'turn', 'workingSheet', 'windward', 'leeward', 'sails', 'turnName', 'giveWay',
];

const POINT_NAMES = ['Close-hauled', 'Close reach', 'Beam reach', 'Broad reach', 'Run'];
const POINT_BOUNDARIES = [40, 50, 80, 100, 160];
const BOUNDARY_MARGIN = 3; // degrees: too close to call fairly
const AMBIGUOUS_SIDE = 8; // degrees from dead ahead or dead astern

const POINT_REASONS = {
  'Close-hauled': 'You are sailing as close to the wind as the boat can, about 45° off it, with the sails pulled right in.',
  'Close reach': 'The wind is forward of the beam but you are not hard on it: between close-hauled and a beam reach.',
  'Beam reach': 'The wind is coming straight across the side of the boat, at about 90°.',
  'Broad reach': 'The wind is coming over the back corner of the boat, behind the beam but not straight behind.',
  Run: 'The wind is behind you and the sails are let right out.',
};

const cap = (word) => word[0].toUpperCase() + word.slice(1);
const other = (side) => (side === 'port' ? 'starboard' : 'port');
const sideClear = (boat) => boat.absTwa >= AMBIGUOUS_SIDE && boat.absTwa <= 180 - AMBIGUOUS_SIDE;

const builders = {
  tack({ boat }) {
    const windSide = other(leewardSide(boat.twa));
    const reason = windSide === boat.tack
      ? `The wind is coming over the ${boat.tack} side and the boom is out to ${boat.boomSide}, so this is ${boat.tack} tack.`
      : `The boom is out to ${boat.boomSide}. The tack is named for the side opposite the boom, so this is ${boat.tack} tack.`;
    return {
      prompt: 'Which tack are you on?',
      options: ['Port tack', 'Starboard tack'],
      answer: `${cap(boat.tack)} tack`,
      reason,
    };
  },

  pointOfSail({ boat }) {
    const a = boat.absTwa;
    if (a < POINT_BOUNDARIES[0]) return null;
    if (POINT_BOUNDARIES.some((edge) => Math.abs(a - edge) < BOUNDARY_MARGIN)) return null;
    const answer = pointOfSail(a);
    return {
      prompt: 'What point of sail is this?',
      options: POINT_NAMES,
      answer,
      reason: POINT_REASONS[answer],
    };
  },

  turn({ boat, windDir, targetBearing }) {
    if (targetBearing === null || targetBearing === undefined) return null;
    // The boom decides which side the wind counts as being on, even slightly by the lee.
    const current = (boat.tack === 'starboard' ? 1 : -1) * boat.absTwa;
    const advice = turnAdvice(current, windDir, targetBearing);
    if (advice.upwind || advice.open) return null;
    return {
      prompt: 'To head for the next mark from here, do you tack, gybe, or neither?',
      options: ['Tack', 'Gybe', 'Neither'],
      answer: cap(advice.action),
      reason: advice.reason,
    };
  },

  workingSheet({ boat }) {
    if (boat.absTwa < POINT_BOUNDARIES[0] || boat.jibSail.backed || !sideClear(boat)) return null;
    const lee = leewardSide(boat.twa);
    return {
      prompt: 'Which jib sheet is doing the work right now?',
      options: ['Port jib sheet', 'Starboard jib sheet'],
      answer: `${cap(lee)} jib sheet`,
      reason: `The jib is out on the ${lee} side, away from the wind, so the ${lee} sheet holds it. The ${other(lee)} one is the lazy sheet.`,
    };
  },

  windward({ boat }) {
    if (!sideClear(boat)) return null;
    const windward = other(leewardSide(boat.twa));
    return {
      prompt: 'Which side of the boat is windward?',
      options: ['Port', 'Starboard'],
      answer: cap(windward),
      reason: `Windward is the side the wind reaches first. The wind is coming over the ${windward} side.`,
    };
  },

  leeward({ boat }) {
    if (!sideClear(boat)) return null;
    const lee = leewardSide(boat.twa);
    return {
      prompt: 'Which side of the boat is leeward?',
      options: ['Port', 'Starboard'],
      answer: cap(lee),
      reason: `Leeward is the side away from the wind, where the sails are. The wind is coming over the ${other(lee)} side, so leeward is ${lee}.`,
    };
  },

  sails(ctx, rng) {
    const toward = rng() < 0.5;
    return {
      prompt: toward
        ? 'You are about to turn toward the wind. What do you do with the sails?'
        : 'You are about to turn away from the wind. What do you do with the sails?',
      options: ['Pull them in', 'Let them out', 'Leave them as they are'],
      answer: toward ? 'Pull them in' : 'Let them out',
      reason: toward
        ? 'The closer you point to the wind, the further in the sails come. Heading up: sheets in.'
        : 'The further you turn from the wind, the further out the sails go. Bearing away: sheets out.',
    };
  },

  turnName({ boat }, rng) {
    if (!sideClear(boat)) return null;
    const direction = rng() < 0.5 ? 'port' : 'starboard';
    const windward = other(leewardSide(boat.twa));
    const up = direction === windward;
    return {
      prompt: `If you turn the bow to ${direction} now, is that heading up or bearing away?`,
      options: ['Heading up', 'Bearing away'],
      answer: up ? 'Heading up' : 'Bearing away',
      reason: up
        ? `The wind is on the ${windward} side, so turning to ${direction} turns toward the wind. That is heading up.`
        : `The wind is on the ${windward} side, so turning to ${direction} turns away from it. That is bearing away.`,
    };
  },

  giveWay({ boat, level }) {
    if (level === 'easy') return null;
    const port = boat.tack === 'port';
    return {
      prompt: 'A boat on the other tack is on a collision course with you. Who gives way?',
      options: ['I do', 'They do'],
      answer: port ? 'I do' : 'They do',
      reason: port
        ? 'Port tack gives way to starboard tack. You are on port tack, so you keep clear.'
        : 'Port tack gives way to starboard tack. You are on starboard tack, so they keep clear and you hold your course.',
    };
  },
};

/**
 * Build one question from the state of the boat, or null when it cannot be
 * asked fairly right now. ctx: { boat, windDir, targetBearing, level }.
 */
export function buildQuestion(kind, ctx, rng = Math.random) {
  const question = builders[kind](ctx, rng);
  return question ? { kind, ...question } : null;
}

/**
 * The question asked on the way to a mark: what turn will leaving it to port
 * call for? target and after are entries of course.targets.
 */
export function roundingQuestion(target, after) {
  const onward = after.type === 'finish' ? 'the finish line' : `the ${after.name}`;
  return {
    kind: 'rounding',
    prompt: `You have to leave the ${target.name} to port and then head for ${onward}. Will that turn be a tack, a gybe, or neither?`,
    options: ['Tack', 'Gybe', 'Neither'],
    answer: cap(target.turn.action),
    reason: target.turn.reason,
  };
}

/** Pick a question, favouring kinds answered wrongly before. stats: { wrong: { kind: count }, lastKind }. */
export function pickQuestion(ctx, stats = { wrong: {} }, rng = Math.random) {
  let candidates = QUESTION_KINDS.map((kind) => buildQuestion(kind, ctx, rng)).filter(Boolean);
  if (candidates.length > 1) candidates = candidates.filter((q) => q.kind !== stats.lastKind);
  if (!candidates.length) return null;
  const weights = candidates.map((q) => 1 + 2 * Math.min(stats.wrong?.[q.kind] ?? 0, 3));
  let pick = rng() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < candidates.length; i += 1) {
    pick -= weights[i];
    if (pick < 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}
