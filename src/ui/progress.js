const KEY = 'j24-simulator-progress-v1';

const empty = () => ({
  courses: {},
  quiz: { wrong: {}, lastKind: null, asked: 0, right: 0 },
  parts: { wrong: {}, asked: 0, right: 0 },
});

/** Progress kept in this browser only: courses completed and quiz results. */
export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.courses && saved.quiz) {
      return {
        ...empty(),
        ...saved,
        quiz: { ...empty().quiz, ...saved.quiz },
        parts: { ...empty().parts, ...saved.parts },
      };
    }
  } catch {
    // Unreadable or blocked storage: start fresh.
  }
  return empty();
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Storage can be full or blocked; the simulator still works without it.
  }
}

export function recordCourse(progress, courseId, time) {
  const entry = progress.courses[courseId] ?? { times: 0, best: null };
  entry.times += 1;
  entry.best = entry.best === null ? time : Math.min(entry.best, time);
  progress.courses[courseId] = entry;
  saveProgress(progress);
}

export function formatTime(seconds) {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
