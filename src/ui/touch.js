const SWING = 34; // degrees the on-screen tiller swings each way

/** Whether to lay the simulator out for a phone or tablet. ?touch forces it, for trying it with a mouse. */
export function isTouch() {
  return window.matchMedia('(pointer: coarse)').matches || new URLSearchParams(window.location.search).has('touch');
}

/** Text for the screen: on a phone, without the keyboard keys it names in brackets, such as " (W)". Arrows stay: they show which way to slide the tiller. */
export function withoutKeys(text) {
  return document.documentElement.classList.contains('touch')
    ? text.replace(/ \((?:[A-Z]|[A-Z] or [A-Z])\)/g, '')
    : text;
}

/**
 * The on-screen controls for a phone held sideways: a tiller under the left
 * thumb, "Tack" and "Gybe" call buttons above it, and a pause button. The
 * sheets are the usual rope panel, moved under the right thumb by the styles.
 * They feed the same input as the keyboard.
 */
export function createTouchControls(root, { input, onToggleDiagram }) {
  document.documentElement.classList.add('touch');

  const el = document.createElement('div');
  el.className = 'touch-ui';
  el.innerHTML = `
    <div class="calls">
      <button class="call" data-key="KeyT"><b>Tack</b><span>“Ready about”</span></button>
      <button class="call" data-key="KeyG"><b>Gybe</b><span>“Prepare to gybe”</span></button>
    </div>
    <div class="tiller-pad" role="slider" aria-label="Tiller">
      <svg viewBox="0 0 200 124" aria-hidden="true">
        <defs>
          <linearGradient id="tiller-wood" x1="0" x2="1">
            <stop offset="0" stop-color="#8a5a2b"/>
            <stop offset="0.5" stop-color="#c98f52"/>
            <stop offset="1" stop-color="#8a5a2b"/>
          </linearGradient>
        </defs>
        <path d="M 39 41 A 98 98 0 0 1 161 41" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2" stroke-linecap="round"/>
        <line x1="100" y1="12" x2="100" y2="22" stroke="rgba(255,255,255,0.5)" stroke-width="2" stroke-linecap="round"/>
        <g class="tiller-arm">
          <path d="M 95 112 L 97 30 Q 100 24 103 30 L 105 112 Z" fill="url(#tiller-wood)" stroke="#5a3814" stroke-width="1"/>
          <circle cx="100" cy="27" r="13" fill="#e8c9a0" stroke="#5a3814" stroke-width="1.5"/>
          <circle cx="100" cy="27" r="5" fill="#b07a3f"/>
        </g>
        <circle cx="100" cy="112" r="8" fill="#c9cfd4" stroke="#6f757c" stroke-width="1.5"/>
      </svg>
      <div class="tiller-note"></div>
    </div>
    <button class="pause-chip" aria-label="Pause"><span></span><span></span></button>
  `;
  root.appendChild(el);

  // Shown by the styles when a phone is held upright.
  const rotate = document.createElement('div');
  rotate.className = 'rotate-hint';
  rotate.innerHTML = '<div><b>Turn your phone sideways</b><br>The simulator needs the width to show the boat and its controls.</div>';
  document.body.appendChild(rotate);

  // Calls and pause act once per press.
  el.querySelectorAll('.call').forEach((button) => {
    button.addEventListener('click', () => input.press(button.dataset.key));
  });
  el.querySelector('.pause-chip').addEventListener('click', () => input.press('Escape'));

  // The wind panel opens the overhead diagram, as the M key does; so does a tap on the diagram.
  root.querySelector('.windpanel').addEventListener('click', onToggleDiagram);
  root.querySelector('.diagram').addEventListener('click', onToggleDiagram);
  root.querySelector('.windpanel .caption').innerHTML = 'Felt wind<span class="more"><br>Tap for more</span>';
  root.querySelector('.resume-hint').textContent = 'Tap to carry on';
  root.querySelector('.close-hint').textContent = 'Tap to close';
  // Shorter names fit the narrow columns under the thumb.
  root.querySelector('.rope.port .rope-name').textContent = 'Port jib';
  root.querySelector('.rope.main .rope-name').textContent = 'Main';
  root.querySelector('.rope.starboard .rope-name').textContent = 'Starboard jib';

  // The tiller follows the thumb: slide left to push it to port.
  const pad = el.querySelector('.tiller-pad');
  const arm = el.querySelector('.tiller-arm');
  const note = el.querySelector('.tiller-note');
  const follow = (event) => {
    const box = pad.getBoundingClientRect();
    input.steer((box.left + box.width / 2 - event.clientX) / (box.width * 0.36));
  };
  pad.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    try {
      pad.setPointerCapture(event.pointerId);
    } catch {
      // No capture for this pointer; the pad still follows it while it stays over the pad.
    }
    pad.classList.add('held');
    follow(event);
  });
  pad.addEventListener('pointermove', (event) => {
    if (pad.classList.contains('held')) follow(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    pad.addEventListener(type, () => {
      pad.classList.remove('held');
      input.steer(null);
    });
  }

  // Nothing on the controls should scroll, zoom or select the page.
  for (const type of ['contextmenu', 'gesturestart', 'dblclick']) {
    document.addEventListener(type, (event) => event.preventDefault());
  }

  let shown; // the side last described, so the caption is only rewritten when it changes
  /** Show where the rudder really is, whichever control moved it. */
  function update(boat) {
    arm.setAttribute('transform', `rotate(${(-boat.rudder * SWING).toFixed(1)} 100 112)`);
    const side = boat.rudder > 0.12 ? 'port' : boat.rudder < -0.12 ? 'starboard' : null;
    if (side === shown) return;
    shown = side;
    note.textContent = side
      ? `Tiller to ${side}: bow turns to ${side === 'port' ? 'starboard' : 'port'}`
      : 'Tiller: slide left or right';
  }

  return { update };
}
