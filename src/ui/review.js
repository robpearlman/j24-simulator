import { MISTAKES } from '../rules/manoeuvres.js';
import { formatTime } from './progress.js';

/** The end-of-course review. No points and no leaderboard: just what happened and why. */
export function createReview(root, { onAgain, onMenu }) {
  const el = document.createElement('div');
  el.className = 'review-screen';
  el.hidden = true;
  root.appendChild(el);

  function show(session) {
    const { stats, course } = session;
    const right = stats.quiz.filter((q) => q.correct).length;
    const clean = stats.manoeuvres.filter((m) => m.mistakes.length === 0).length;
    const counts = {};
    for (const entry of stats.mistakes) counts[entry.id] = (counts[entry.id] ?? 0) + 1;
    const share = stats.time > 0 ? Math.round((stats.badTrimTime / stats.time) * 100) : 0;

    el.hidden = false;
    el.innerHTML = `
      <div class="panel review">
        <h1>Course complete</h1>
        <p class="muted">${course.name}</p>
        <div class="figures">
          <div><strong>${formatTime(stats.time)}</strong><span>Time</span></div>
          <div><strong>${stats.tacks}</strong><span>${stats.tacks === 1 ? 'Tack' : 'Tacks'}</span></div>
          <div><strong>${stats.gybes}</strong><span>${stats.gybes === 1 ? 'Gybe' : 'Gybes'}</span></div>
          <div><strong>${formatTime(stats.badTrimTime)}</strong><span>Badly trimmed (${share}% of the time)</span></div>
        </div>

        <h2>Manoeuvres</h2>
        ${stats.manoeuvres.length
          ? `<p>${clean} of ${stats.manoeuvres.length} with no mistakes.</p>`
          : '<p class="muted">No tacks or gybes.</p>'}
        ${Object.keys(counts).length ? `<ul class="mistakes">${Object.entries(counts).map(([id, n]) => `<li>${MISTAKES[id]}${n > 1 ? ` (${n} times)` : ''}</li>`).join('')}</ul>` : ''}

        <h2>Questions</h2>
        ${stats.quiz.length ? `<p>${right} of ${stats.quiz.length} right.</p>` : '<p class="muted">No questions were asked.</p>'}
        <ul class="answers">
          ${stats.quiz.map((q) => `
            <li class="${q.correct ? 'good' : 'bad'}">
              <div><span class="tick">${q.correct ? '✓' : '✕'}</span> ${q.prompt}</div>
              <div class="muted">${q.correct ? `You said: ${q.given}.` : `You said: ${q.given}. Answer: ${q.answer}.`} ${q.reason}</div>
            </li>`).join('')}
        </ul>

        <div class="review-buttons">
          <button class="again">Sail it again</button>
          <button class="back">Back to the courses</button>
        </div>
      </div>`;
    el.querySelector('.again').addEventListener('click', onAgain);
    el.querySelector('.back').addEventListener('click', onMenu);
  }

  function hide() {
    el.hidden = true;
    el.innerHTML = '';
  }

  return { show, hide };
}
