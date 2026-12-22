/**
 * The question asked after a tack, gybe or mark rounding. The boat stays in
 * view so the answer can be read from the sails and the wind.
 */
export function createQuizPanel(root, { onAnswer, onContinue }) {
  const el = document.createElement('div');
  el.className = 'panel quiz';
  el.hidden = true;
  root.appendChild(el);
  let question = null;
  let answered = false;

  function show(q) {
    question = q;
    answered = false;
    el.hidden = false;
    el.innerHTML = `
      <div class="muted">Quick question. The boat is paused: look at the sails and the wind.</div>
      <h3>${q.prompt}</h3>
      <div class="options">
        ${q.options.map((option, i) => `<button data-option="${option}"><kbd>${i + 1}</kbd> ${option}</button>`).join('')}
      </div>
      <div class="result" hidden></div>`;
    el.querySelectorAll('.options button').forEach((button) => {
      button.addEventListener('click', () => choose(button.dataset.option));
    });
  }

  function choose(option) {
    if (!question || answered) return;
    answered = true;
    const result = onAnswer(option);
    el.querySelectorAll('.options button').forEach((button) => {
      button.disabled = true;
      if (button.dataset.option === result.answer) button.classList.add('right');
      else if (button.dataset.option === option) button.classList.add('wrong');
    });
    const box = el.querySelector('.result');
    box.hidden = false;
    box.innerHTML = `
      <div class="${result.correct ? 'verdict good' : 'verdict bad'}">${result.correct ? 'Right.' : `Not quite. It is: ${result.answer}.`}</div>
      <p>${result.reason}</p>
      <button class="continue">Carry on <kbd>Enter</kbd></button>`;
    box.querySelector('.continue').addEventListener('click', close);
  }

  function close() {
    if (!question) return;
    question = null;
    el.hidden = true;
    onContinue();
  }

  window.addEventListener('keydown', (e) => {
    if (!question || e.repeat) return;
    if (!answered && /^Digit[1-9]$/.test(e.code)) {
      const option = question.options[Number(e.code.slice(5)) - 1];
      if (option) choose(option);
    } else if (answered && (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter')) {
      e.preventDefault();
      close();
    }
  });

  return { show, hide: () => { question = null; el.hidden = true; }, isOpen: () => Boolean(question) };
}
