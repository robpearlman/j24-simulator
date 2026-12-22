import { isTouch } from './touch.js';
import * as THREE from 'three';
import { PARTS, GROUPS, TACK_MEANINGS } from '../data/parts.js';
import { pickPartQuestion, recordPartAnswer } from '../rules/partsQuiz.js';

/**
 * "Learn the boat": a dot on every named part of the still boat. Click a dot
 * to read about the part, or use "Test me" to be asked for parts both ways
 * round. stats is saved by the caller: { wrong: { id: count }, asked, right }.
 */
export function createLearn(root, { anchors, onHighlight, onExit, stats, onStatsChanged }) {
  const touch = isTouch();
  const el = document.createElement('div');
  el.className = 'learn-layer';
  el.hidden = true;
  el.innerHTML = `
    <div class="spots"></div>
    <div class="panel learn-panel">
      <h2>Learn the boat</h2>
      <p class="muted">${touch ? 'Drag to look around, pinch to zoom.' : 'Drag to look around, scroll to zoom.'}</p>
      <div class="learn-row groups">
        ${GROUPS.map((g) => `<button data-group="${g.id}" aria-pressed="true">${g.name}</button>`).join('')}
      </div>
      <div class="learn-row modes">
        <button data-mode="explore" aria-pressed="true">Explore</button>
        <button data-mode="test" aria-pressed="false">Test me</button>
      </div>
      <div class="card"></div>
      <details class="tack-note">
        <summary>"Tack" means three things</summary>
        <ol>${TACK_MEANINGS.map((line) => `<li>${line}</li>`).join('')}</ol>
      </details>
      <button class="exit">Back to the start screen</button>
    </div>`;
  root.appendChild(el);

  const spotsEl = el.querySelector('.spots');
  const card = el.querySelector('.card');
  const spots = PARTS.map((part) => {
    const button = document.createElement('button');
    button.className = `spot ${part.group}`;
    button.setAttribute('aria-label', part.name);
    button.innerHTML = `<span class="spot-name">${part.name}</span>`;
    button.addEventListener('click', () => clickPart(part));
    spotsEl.appendChild(button);
    return { part, button };
  });

  const groupsOn = new Set(GROUPS.map((g) => g.id));
  let mode = 'explore';
  let selected = null;
  let question = null;
  let answered = false;
  let session = { asked: 0, right: 0 };

  const shownParts = () => PARTS.filter((p) => groupsOn.has(p.group));
  const describe = (part) => `
    <h3>${part.name}</h3>
    <p>${part.what}</p>
    ${part.when ? `<p class="muted">${part.when}</p>` : ''}`;

  function render() {
    el.dataset.mode = mode;
    el.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    el.querySelectorAll('[data-group]').forEach((b) => b.setAttribute('aria-pressed', String(groupsOn.has(b.dataset.group))));

    if (mode === 'explore') {
      card.innerHTML = selected ? describe(selected) : `<p>${touch ? 'Tap' : 'Click'} a dot on the boat to see what that part is called and what it does.</p>`;
      onHighlight(selected?.objects ?? []);
    } else if (!question) {
      card.innerHTML = '<p>Switch on at least one group to be tested.</p>';
      onHighlight([]);
    } else {
      const { part } = question;
      const score = `<p class="muted score">This session: ${session.right} of ${session.asked} right.</p>`;
      if (question.mode === 'find') {
        card.innerHTML = answered
          ? `${verdict()}${describe(part)}<button class="next">Next <kbd>Enter</kbd></button>${score}`
          : `<p class="muted">Click the part on the boat.</p><h3>Where is the ${lower(part.name)}?</h3>${score}`;
      } else {
        card.innerHTML = `
          <p class="muted">What is the part marked with the ring?</p>
          <div class="options">
            ${question.options.map((name, i) => `<button data-name="${name}" ${answered ? 'disabled' : ''} class="${answered ? (name === part.name ? 'right' : name === question.given ? 'wrong' : '') : ''}"><kbd>${i + 1}</kbd> ${name}</button>`).join('')}
          </div>
          ${answered ? `${verdict()}${describe(part)}<button class="next">Next <kbd>Enter</kbd></button>` : ''}
          ${score}`;
        card.querySelectorAll('[data-name]').forEach((b) => b.addEventListener('click', () => answerName(b.dataset.name)));
      }
      card.querySelector('.next')?.addEventListener('click', nextQuestion);
      // In "find" the part is only lit once answered, or it would give itself away.
      onHighlight(answered || question.mode === 'name' ? part.objects ?? [] : []);
    }

    for (const { part, button } of spots) {
      const inGroup = groupsOn.has(part.group);
      let visible = inGroup;
      let active = false;
      if (mode === 'explore') active = part === selected;
      else if (question) {
        if (question.mode === 'name') visible = part === question.part;
        active = part === question.part && (answered || question.mode === 'name');
        button.classList.toggle('missed', answered && question.mode === 'find' && part.id === question.given && !question.correct);
      }
      if (mode === 'explore' || !question) button.classList.remove('missed');
      button.dataset.visible = String(visible);
      button.classList.toggle('active', active);
    }
  }

  // Names read as ordinary words mid-sentence, except the brand name Windex.
  const lower = (name) => (name === 'Windex' ? name : name[0].toLowerCase() + name.slice(1));
  const verdict = () => `<div class="verdict ${question.correct ? 'good' : 'bad'}">${question.correct ? 'Right.' : question.mode === 'find' ? 'Not quite. It is the one now ringed.' : `Not quite. It is the ${lower(question.part.name)}.`}</div>`;

  function finishAnswer(correct, given) {
    answered = true;
    question.correct = correct;
    question.given = given;
    session.asked += 1;
    if (correct) session.right += 1;
    recordPartAnswer(stats, question.part.id, correct);
    onStatsChanged();
    render();
  }

  function answerName(name) {
    if (!question || answered || question.mode !== 'name') return;
    finishAnswer(name === question.part.name, name);
  }

  function clickPart(part) {
    if (mode === 'explore') {
      selected = part === selected ? null : part;
      render();
    } else if (question && !answered && question.mode === 'find') {
      finishAnswer(part.id === question.part.id, part.id);
    }
  }

  function nextQuestion() {
    question = pickPartQuestion(shownParts(), stats, Math.random, question?.part.id ?? null);
    answered = false;
    render();
  }

  function setMode(next) {
    mode = next;
    selected = null;
    question = null;
    answered = false;
    if (mode === 'test') {
      session = { asked: 0, right: 0 };
      nextQuestion();
    } else {
      render();
    }
  }

  el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  el.querySelectorAll('[data-group]').forEach((b) => b.addEventListener('click', () => {
    const { group } = b.dataset;
    if (groupsOn.has(group)) groupsOn.delete(group);
    else groupsOn.add(group);
    if (selected && !groupsOn.has(selected.group)) selected = null;
    if (mode === 'test' && (!question || !answered)) nextQuestion();
    else render();
  }));
  el.querySelector('.exit').addEventListener('click', onExit);

  window.addEventListener('keydown', (e) => {
    if (el.hidden || mode !== 'test' || !question || e.repeat) return;
    if (!answered && question.mode === 'name' && /^Digit[1-4]$/.test(e.code)) {
      answerName(question.options[Number(e.code.slice(5)) - 1]);
    } else if (answered && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) {
      e.preventDefault();
      nextQuestion();
    }
  });

  const point = new THREE.Vector3();

  /** Move every dot onto its part as seen by the camera. */
  function update(camera) {
    if (el.hidden) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    for (const { part, button } of spots) {
      if (button.dataset.visible !== 'true') {
        button.style.display = 'none';
        continue;
      }
      anchors.position(part.id, point).project(camera);
      if (point.z > 1) {
        button.style.display = 'none';
        continue;
      }
      button.style.display = '';
      button.style.transform = `translate(${((point.x * 0.5 + 0.5) * width).toFixed(1)}px, ${((-point.y * 0.5 + 0.5) * height).toFixed(1)}px)`;
    }
  }

  function show() {
    el.hidden = false;
    setMode('explore');
  }

  function hide() {
    el.hidden = true;
    onHighlight([]);
  }

  return { show, hide, update };
}
