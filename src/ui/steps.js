import { withoutKeys } from './touch.js';
const LINGER = 7; // seconds a finished manoeuvre stays on screen

const TITLES = { tack: 'Tacking', gybe: 'Gybing' };

/**
 * The manoeuvre panel: the steps of the tack or gybe in hand, ticked off as
 * they are done, and anything that went wrong. How much it shows follows the
 * difficulty: 'guided' points at the next step, 'checklist' lists them,
 * 'hidden' shows only the outcome.
 */
export function createStepsPanel(root) {
  const el = document.createElement('div');
  el.className = 'panel steps';
  root.appendChild(el);
  // On a phone the steps show as a row of dots; a tap opens the full list.
  el.addEventListener('click', () => el.classList.toggle('open'));
  let shown = '';
  let finishedFor = 0;
  let lastManoeuvre = null;

  function render(html) {
    if (html === shown) return;
    shown = html;
    el.innerHTML = html;
  }

  const idle = `
    <div class="steps-idle">
      <div><kbd>T</kbd> Call "Ready about" to tack</div>
      <div><kbd>G</kbd> Call "Prepare to gybe"</div>
    </div>`;

  function update(session, dt) {
    const m = session.manoeuvre;
    if (m !== lastManoeuvre) {
      lastManoeuvre = m;
      finishedFor = 0;
    }
    const over = m && (m.complete || m.cancelled);
    if (over) finishedFor += dt;
    if (!m || (over && finishedFor > LINGER) || (m.cancelled && !m.crossed)) {
      render(idle);
      return;
    }

    const mode = session.settings.steps;
    const next = over ? null : m.nextStep();
    const mistakes = session.stats.mistakes
      .filter((entry) => m.mistakes.includes(entry.id) && entry.manoeuvre === m.type)
      .slice(-m.mistakes.length);
    const mistakeLines = [...new Set(mistakes.map((entry) => entry.text))]
      .map((text) => `<li class="mistake">${text}</li>`).join('');

    let body = '';
    if (mode !== 'hidden') {
      body = `<ol>${m.steps.map((s) => {
        const state = s.done ? 'done' : s.missed ? 'missed' : (mode === 'guided' && s === next) ? 'next' : '';
        const tick = s.done ? '✓' : s.missed ? '✕' : '';
        return `<li class="${state}"><span class="tick">${tick}</span><span>${withoutKeys(s.label)}</span></li>`;
      }).join('')}</ol>`;
    }
    let outcome = '';
    if (over) {
      outcome = m.mistakes.length
        ? ''
        : `<div class="clean">Clean ${m.type}. Well done.</div>`;
    }
    render(`
      <h3>${TITLES[m.type]}${over ? ': finished' : ''}</h3>
      ${body}
      ${mistakeLines ? `<ul class="mistakes">${mistakeLines}</ul>` : ''}
      ${outcome}`);
  }

  return { update };
}
