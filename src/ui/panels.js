const KEY = 'j24-simulator-layout-v1';

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

function save(layout) {
  try {
    localStorage.setItem(KEY, JSON.stringify(layout));
  } catch {
    // Storage can be full or blocked; the panels still work for this visit.
  }
}

const layout = load();
const movable = [];

/**
 * Give a panel a slim bar along its top: drag the bar to move the panel, press
 * its button to fold the panel down to just the bar, double-click the bar to
 * send the panel back to where it started. The layout is kept in this browser.
 * options: fixed (no dragging: the panel only folds), startMin (folded until opened).
 */
export function makeMovable(el, id, title, { fixed = false, startMin = false } = {}) {
  const state = layout[id] ?? { min: startMin };
  const grip = document.createElement('div');
  grip.className = 'grip';
  grip.title = fixed ? '' : 'Drag to move. Double-click to put back.';
  grip.classList.toggle('fixed', fixed);
  grip.innerHTML = `<span class="grip-title">${title}</span><button class="grip-min"></button>`;
  const button = grip.querySelector('.grip-min');

  // Some panels redraw their whole contents; put the bar back when they do.
  const keep = () => {
    if (grip.parentElement !== el || el.firstChild !== grip) el.prepend(grip);
  };
  keep();
  new MutationObserver(keep).observe(el, { childList: true });

  function apply() {
    el.classList.toggle('min', Boolean(state.min));
    button.textContent = state.min ? '+' : '–';
    button.setAttribute('aria-label', `${state.min ? 'Open' : 'Minimise'} the ${title} panel`);
    if (state.left === undefined) {
      for (const side of ['left', 'top', 'right', 'bottom', 'transform']) el.style[side] = '';
      return;
    }
    const maxLeft = Math.max(0, window.innerWidth - el.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - el.offsetHeight);
    el.style.left = `${Math.min(Math.max(0, state.left), maxLeft)}px`;
    el.style.top = `${Math.min(Math.max(0, state.top), maxTop)}px`;
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    el.style.transform = 'none';
  }

  function remember() {
    layout[id] = state;
    save(layout);
  }

  button.addEventListener('click', (event) => {
    event.stopPropagation();
    state.min = !state.min;
    apply();
    remember();
  });
  button.addEventListener('pointerdown', (event) => event.stopPropagation());
  grip.addEventListener('click', (event) => event.stopPropagation());

  // A fixed panel only folds and unfolds: tap anywhere on its bar.
  if (fixed) {
    grip.addEventListener('click', () => button.click());
    apply();
    movable.push(apply);
    return;
  }

  grip.addEventListener('dblclick', () => {
    delete state.left;
    delete state.top;
    apply();
    remember();
  });

  let drag = null;
  grip.addEventListener('pointerdown', (event) => {
    const box = el.getBoundingClientRect();
    drag = { dx: event.clientX - box.left, dy: event.clientY - box.top, moved: false };
    grip.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  grip.addEventListener('pointermove', (event) => {
    if (!drag) return;
    drag.moved = true;
    state.left = event.clientX - drag.dx;
    state.top = event.clientY - drag.dy;
    apply();
  });
  const drop = () => {
    if (drag?.moved) remember();
    drag = null;
  };
  grip.addEventListener('pointerup', drop);
  grip.addEventListener('pointercancel', drop);

  apply();
  movable.push(apply);
}

// Keep moved panels on screen when the window changes size.
window.addEventListener('resize', () => movable.forEach((apply) => apply()));
