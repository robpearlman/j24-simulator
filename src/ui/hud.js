import { withoutKeys } from './touch.js';
import { ironsAdvice } from '../rules/irons.js';
const ROPES = [
  { name: 'port', label: 'Port jib sheet', keys: { winch: 'Q', in: 'A', out: 'Z' } },
  { name: 'main', label: 'Mainsheet', keys: { in: 'W', out: 'S' } },
  { name: 'starboard', label: 'Starboard jib sheet', keys: { winch: 'E', in: 'D', out: 'C' } },
];

/** A one-line coaching hint for free sailing, worked out from the boat's state. */
export function trimTip(boat) {
  const irons = ironsAdvice(boat);
  if (irons) return irons;
  if (boat.absTwa < 40) return 'Pointing too close to the wind. Bear away until the sails fill.';
  if (boat.main.luff > 0.3) return 'The mainsail is luffing. Pull in the mainsheet (W) or bear away.';
  if (boat.jibSail.luff > 0.3) return `The jib is luffing. Pull in the ${boat.jibSail.side} jib sheet or bear away.`;
  if (boat.mainSheet > boat.main.optimalSheet + 0.12) return 'The mainsail is too tight. Ease the mainsheet (S).';
  const working = boat.jib[boat.jibSail.side];
  if (working.onWinch && working.value > boat.jibSail.optimalSheet + 0.12) {
    return `The jib is too tight. Ease the ${boat.jibSail.side} jib sheet.`;
  }
  if (boat.efficiency > 0.92) return 'Well trimmed.';
  return 'Close, but not quite. Adjust the sheets toward the markers.';
}

export function createHud(root, { onSheet, onLeave, onResume }) {
  root.innerHTML = `
    <div class="panel status">
      <div class="tack"></div>
      <div class="point"></div>
      <div class="tip"></div>
      <div class="toast" hidden></div>
    </div>
    <div class="panel numbers">
      <div><span class="big speed"></span> knots</div>
      <div>Wind <span class="wind"></span> knots<span class="from"> from <span class="windfrom"></span>°</span></div>
      <div class="heading-line">Heading <span class="heading"></span>°</div>
      <div class="markline"></div>
      <div class="marknote"></div>
    </div>
    <div class="panel ropes">
      ${ROPES.map((r) => `
        <div class="rope ${r.name}" data-rope="${r.name}">
          <div class="rope-head">
            <span class="rope-name">${r.label}</span>
            <span class="rope-state"></span>
          </div>
          <div class="bar"><div class="fill"></div><div class="marker"></div></div>
          <div class="rope-buttons">
            ${r.keys.winch ? `<button data-action="winch">Winch<span class="more"> on/off</span> <kbd>${r.keys.winch}</kbd></button>` : ''}
            <button data-action="in">Pull in <kbd>${r.keys.in}</kbd></button>
            <button data-action="out">Ease <kbd>${r.keys.out}</kbd></button>
          </div>
        </div>`).join('')}
    </div>
    <div class="panel help">
      <button class="help-toggle">Keys</button>
      <div class="help-body">
        <div><kbd>←</kbd> <kbd>→</kbd> Push the tiller to port, starboard. The bow turns the other way</div>
        <div><kbd>W</kbd> <kbd>S</kbd> Mainsheet in, out</div>
        <div><kbd>Q</kbd> <kbd>A</kbd> <kbd>Z</kbd> Port jib sheet: winch, in, ease</div>
        <div><kbd>E</kbd> <kbd>D</kbd> <kbd>C</kbd> Starboard jib sheet: winch, in, ease</div>
        <div><kbd>T</kbd> Call "Ready about" before a tack</div>
        <div><kbd>G</kbd> Call "Prepare to gybe" before a gybe</div>
        <div><kbd>M</kbd> Overhead diagram</div>
        <div><kbd>Esc</kbd> Pause</div>
        <div>Drag to look around, scroll to zoom</div>
      </div>
    </div>
    <div class="paused" hidden><div>Paused<br><span class="resume-hint">Press Esc or click here to carry on</span><br><button class="leave">Stop and go back to the start screen</button></div></div>
  `;

  const $ = (selector) => root.querySelector(selector);
  const tack = $('.tack');
  const point = $('.point');
  const tip = $('.tip');
  const speed = $('.speed');
  const windEl = $('.wind');
  const windFrom = $('.windfrom');
  const heading = $('.heading');
  const paused = $('.paused');
  const toastEl = $('.toast');
  const markLine = $('.markline');
  const markNote = $('.marknote');
  let toastLeft = 0;
  $('.leave').addEventListener('click', onLeave);
  const ropeEls = Object.fromEntries(ROPES.map((r) => {
    const el = $(`.rope.${r.name}`);
    return [r.name, {
      el,
      fill: el.querySelector('.fill'),
      marker: el.querySelector('.marker'),
      state: el.querySelector('.rope-state'),
    }];
  }));

  // Pull in and Ease act for as long as they are held; the winch button acts once.
  root.querySelectorAll('.rope button').forEach((button) => {
    const name = button.closest('.rope').dataset.rope;
    const { action } = button.dataset;
    const set = (on) => {
      button.classList.toggle('held', on && action !== 'winch');
      onSheet(name, action, on);
    };
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      try {
        button.setPointerCapture(event.pointerId);
      } catch {
        // No capture for this pointer; letting go over the button still ends the pull.
      }
      set(true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, () => set(false));
    }
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  });
  root.querySelector('.paused').addEventListener('click', (event) => {
    if (!event.target.closest('button')) onResume();
  });
  $('.help-toggle').addEventListener('click', (e) => {
    $('.help').classList.toggle('closed');
    e.currentTarget.blur();
  });

  function setRope(name, value, stateText, optimal, dimmed) {
    const r = ropeEls[name];
    r.fill.style.width = `${Math.round(value * 100)}%`;
    r.state.textContent = stateText;
    r.el.classList.toggle('off', dimmed);
    r.el.classList.toggle('on-winch', stateText === 'On winch');
    if (optimal === null) {
      r.marker.hidden = true;
    } else {
      r.marker.hidden = false;
      r.marker.style.left = `${Math.round(optimal * 100)}%`;
    }
  }

  /**
   * view: { labels (show the tack and point of sail), trimMarkers, windDirection
   * (show where the wind is from), tip, target (what is being sailed for),
   * targetNote (how to pass it), distance }.
   */
  function update(boat, wind, view, dt) {
    const noGo = boat.absTwa < 40;
    tack.hidden = !view.labels;
    point.hidden = !view.labels;
    tack.textContent = boat.tack === 'starboard' ? 'Starboard tack' : 'Port tack';
    tack.className = `tack ${boat.tack}`;
    point.textContent = boat.pointOfSail;
    point.classList.toggle('nogo', noGo);
    tip.textContent = withoutKeys(view.tip ?? trimTip(boat));
    tip.classList.toggle('step', Boolean(view.tip));

    if (toastLeft > 0) {
      toastLeft -= dt;
      if (toastLeft <= 0) toastEl.hidden = true;
    }

    speed.textContent = Math.abs(boat.speed).toFixed(1);
    windEl.textContent = wind.speed.toFixed(0);
    windFrom.parentElement.hidden = !view.windDirection;
    windFrom.textContent = String(Math.round(wind.dir) % 360).padStart(3, '0');
    heading.textContent = String(Math.round(boat.heading) % 360).padStart(3, '0');
    markLine.textContent = view.target ? `${view.target.name}: ${Math.round(view.distance)} m` : '';
    markNote.textContent = view.target ? view.targetNote : '';

    setRope('main', boat.mainSheet, '', view.trimMarkers ? boat.main.optimalSheet : null, false);
    // The best-trim marker belongs on whichever jib sheet is to leeward.
    const leeward = boat.twa >= 0 ? 'port' : 'starboard';
    for (const side of ['port', 'starboard']) {
      const sheet = boat.jib[side];
      setRope(
        side,
        sheet.value,
        sheet.onWinch ? 'On winch' : 'Off winch (free)',
        view.trimMarkers && side === leeward ? boat.jibSail.optimalSheet : null,
        !sheet.onWinch,
      );
    }
  }

  function setPaused(value) {
    paused.hidden = !value;
  }

  /** A short message under the status, for a few seconds. kind: 'good' | 'bad' | 'info'. */
  function toast(text, kind = 'info') {
    toastEl.textContent = text;
    toastEl.className = `toast ${kind}`;
    toastEl.hidden = false;
    toastLeft = kind === 'bad' ? 9 : kind === 'advice' ? 12 : 6;
  }

  function clearToast() {
    toastEl.hidden = true;
    toastLeft = 0;
  }

  /** The key list is folded away on a course, where the chart needs the room. */
  function setHelpOpen(open) {
    $('.help').classList.toggle('closed', !open);
  }

  return { update, setPaused, toast, clearToast, setHelpOpen };
}
