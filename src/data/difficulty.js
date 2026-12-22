/**
 * Difficulty is a set of independent switches (design section 4).
 * steps: 'guided' (shown, next step highlighted on the boat) | 'checklist' | 'hidden'.
 * labels: 'on' | 'quiz-hidden' | 'off' (tack and point-of-sail names).
 */
export const DIFFICULTY = {
  easy: {
    level: 'easy',
    name: 'Easy',
    steps: 'guided',
    forgiving: true,
    labels: 'on',
    variableWind: false,
    noGoOnWater: true,
    suggestedRoute: true,
    trimMarkers: true,
    manoeuvreTimeScale: 0.5,
    diagram: true,
    quizzes: true,
  },
  medium: {
    level: 'medium',
    name: 'Medium',
    steps: 'checklist',
    forgiving: false,
    labels: 'quiz-hidden',
    variableWind: false,
    noGoOnWater: true,
    suggestedRoute: false,
    trimMarkers: false,
    manoeuvreTimeScale: 0.75,
    diagram: true,
    quizzes: true,
  },
  hard: {
    level: 'hard',
    name: 'Hard',
    steps: 'hidden',
    forgiving: false,
    labels: 'off',
    variableWind: true,
    noGoOnWater: false,
    suggestedRoute: false,
    trimMarkers: false,
    manoeuvreTimeScale: 1,
    diagram: false,
    quizzes: true,
  },
};

/** Free sail: every aid on, no course and no questions. */
export const FREE_SAIL = {
  ...DIFFICULTY.easy,
  level: 'free',
  name: 'Free sail',
  suggestedRoute: false,
  quizzes: false,
};
