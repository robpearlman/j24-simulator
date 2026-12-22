import { isTouch } from './touch.js';
import { COURSES } from '../data/courses.js';
import { DIFFICULTY } from '../data/difficulty.js';
import { formatTime } from './progress.js';

const LEVEL_NOTES = {
  easy: 'Steps shown and ringed on the boat, time slowed in manoeuvres, mistakes softened.',
  medium: 'Steps as a checklist only. Mistakes have their full effect. No route or trim markers.',
  hard: 'No steps, no labels, no no-go zone on the water. The wind shifts and gusts.',
};

/** The start screen: free sail or one of the courses. */
export function createMenu(root, { onStart, onLearn }) {
  const el = document.createElement('div');
  el.className = 'menu-screen';
  root.appendChild(el);

  function show(progress) {
    el.hidden = false;
    el.innerHTML = `
      <div class="panel menu">
        <h1>J/24 Sailing Simulator</h1>
        <p class="muted">You steer with the tiller and handle the mainsheet and both jib sheets.</p>
        <button class="choice free" data-course="">
          <strong>Free sail</strong>
          <span>Open water, steady wind, every aid on. No course and no questions.</span>
        </button>
        <button class="choice learn-choice">
          <strong>Learn the boat</strong>
          <span>The J/24 sits still. ${isTouch() ? 'Tap' : 'Click'} any part for its name and what it does, then test yourself.${progress.parts.asked ? ` ${progress.parts.right} of ${progress.parts.asked} test answers right so far.` : ''}</span>
        </button>
        ${Object.keys(DIFFICULTY).map((level) => `
          <h2>${DIFFICULTY[level].name}</h2>
          <p class="muted level-note">${LEVEL_NOTES[level]}</p>
          <div class="choices">
            ${COURSES.filter((c) => c.level === level).map((c) => {
              const done = progress.courses[c.id];
              return `
                <button class="choice" data-course="${c.id}">
                  <strong>${c.name}</strong>
                  <span>${c.practises}</span>
                  <span class="done">${done ? `Completed ${done.times === 1 ? 'once' : `${done.times} times`}. Best time ${formatTime(done.best)}` : 'Not sailed yet'}</span>
                </button>`;
            }).join('')}
          </div>`).join('')}
      </div>`;
    el.querySelector('.learn-choice').addEventListener('click', onLearn);
    el.querySelectorAll('.choice[data-course]').forEach((button) => {
      button.addEventListener('click', () => {
        onStart(COURSES.find((c) => c.id === button.dataset.course) ?? null);
      });
    });
  }

  function hide() {
    el.hidden = true;
    el.innerHTML = '';
  }

  return { show, hide };
}
