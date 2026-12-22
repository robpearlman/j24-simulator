import { DEG } from '../rules/angles.js';
import { NO_GO_HALF } from '../rules/pointsOfSail.js';

const TAB_ANGLE = 30;

/** A point at `radius` from (cx, cy) in the direction `angle` degrees clockwise from the bow (up). */
function polar(cx, cy, radius, angle) {
  return [cx + Math.sin(angle * DEG) * radius, cy - Math.cos(angle * DEG) * radius];
}

function wedge(cx, cy, radius, from, to) {
  const [x1, y1] = polar(cx, cy, radius, from);
  const [x2, y2] = polar(cx, cy, radius, to);
  return `M${cx} ${cy} L${x1} ${y1} A${radius} ${radius} 0 0 1 ${x2} ${y2} Z`;
}

function tabs(cx, cy, length) {
  return [-1, 1].map((side) => {
    const [x, y] = polar(cx, cy, length, 180 + side * TAB_ANGLE);
    return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#d7dde2" stroke-width="2"/>
      <rect x="${x - 5}" y="${y - 5}" width="10" height="10" fill="#ff8a1f"/>`;
  }).join('');
}

const hullPath = (cx, top, bottom, half) =>
  `M${cx} ${top} Q${cx + half * 1.5} ${(top + bottom) / 2} ${cx + half * 0.8} ${bottom}
   L${cx - half * 0.8} ${bottom} Q${cx - half * 1.5} ${(top + bottom) / 2} ${cx} ${top} Z`;

/**
 * The wind panel: the masthead indicator (Windex) seen from above, bow up.
 * The M key enlarges it into an overhead diagram with true and felt wind.
 */
export function createWindPanel(root) {
  const small = document.createElement('div');
  small.className = 'panel windpanel';
  small.innerHTML = `
    <svg viewBox="0 0 160 160" width="150" height="150" role="img" aria-label="Masthead wind indicator seen from above">
      <path d="${hullPath(80, 20, 142, 20)}" fill="#1d4259" stroke="#5f8aa3"/>
      <text x="80" y="14" text-anchor="middle" class="svg-label">Bow</text>
      ${tabs(80, 80, 48)}
      <g class="arrow">
        <line x1="80" y1="36" x2="80" y2="124" stroke="#ff4d40" stroke-width="4"/>
        <polygon points="80,24 71,42 89,42" fill="#ff4d40"/>
        <polygon points="80,104 70,130 90,130" fill="#ff4d40"/>
      </g>
      <circle cx="80" cy="80" r="3.5" fill="#fff"/>
    </svg>
    <div class="caption">Masthead indicator<br>(felt wind)<span class="more">. Press M for more</span></div>
  `;
  root.appendChild(small);
  const smallArrow = small.querySelector('.arrow');

  const big = document.createElement('div');
  big.className = 'diagram';
  big.hidden = true;
  big.innerHTML = `
    <div class="panel diagram-inner">
      <svg viewBox="0 0 520 520" width="520" height="520" role="img" aria-label="Overhead diagram of boat, sails and wind">
        <circle cx="260" cy="260" r="215" fill="#102c3e" stroke="#33586e"/>
        <path class="nogo" fill="#e0524a" opacity="0.45"/>
        <text class="nogo-label svg-label" text-anchor="middle">No-go zone</text>
        <path d="${hullPath(260, 150, 370, 34)}" fill="#f1f1ec" stroke="#44515a"/>
        <line class="mainsail" x1="260" y1="236" stroke="#ffd34d" stroke-width="5" stroke-linecap="round"/>
        <line class="jibsail" x1="260" y1="154" stroke="#ffd34d" stroke-width="4" stroke-linecap="round"/>
        <g class="true-wind">
          <line x1="260" y1="20" x2="260" y2="84" stroke="#ffffff" stroke-width="5"/>
          <polygon points="260,100 249,80 271,80" fill="#ffffff"/>
        </g>
        <g class="felt-wind">
          <line x1="260" y1="20" x2="260" y2="84" stroke="#ff4d40" stroke-width="4" stroke-dasharray="8 5"/>
          <polygon points="260,100 250,82 270,82" fill="#ff4d40"/>
        </g>
        <polygon class="mark-pointer" points="260,48 249,70 271,70" fill="#ff9a3d" stroke="#102c3e"/>
        <text class="mark-label svg-label" text-anchor="middle">Next mark</text>
        <text x="260" y="205" text-anchor="middle" class="svg-label on-hull">Bow</text>
      </svg>
      <div class="diagram-side">
        <h2 class="d-point"></h2>
        <p class="d-tack"></p>
        <p><span class="key white"></span>True wind: the wind over the water. Points of sail and the no-go zone come from this.</p>
        <p><span class="key red"></span>Felt wind: the wind on the moving boat. This is what the masthead indicator and telltales show.</p>
        <p><span class="key yellow"></span>Mainsail and jib at their current angles.</p>
        <p class="d-angle"></p>
        <p class="muted close-hint">Press M to close</p>
      </div>
    </div>
  `;
  root.appendChild(big);
  const noGo = big.querySelector('.nogo');
  const noGoLabel = big.querySelector('.nogo-label');
  const mainLine = big.querySelector('.mainsail');
  const jibLine = big.querySelector('.jibsail');
  const trueWind = big.querySelector('.true-wind');
  const feltWind = big.querySelector('.felt-wind');
  const dPoint = big.querySelector('.d-point');
  const dTack = big.querySelector('.d-tack');
  const dAngle = big.querySelector('.d-angle');
  const markPointer = big.querySelector('.mark-pointer');
  const markLabel = big.querySelector('.mark-label');
  const more = small.querySelector('.more');
  let allowed = true;

  /** markBearing: degrees clockwise from the bow to the next mark, or null. */
  function update(boat, markBearing = null) {
    smallArrow.setAttribute('transform', `rotate(${boat.apparent.angle.toFixed(1)} 80 80)`);
    if (big.hidden) return;

    noGo.setAttribute('d', wedge(260, 260, 215, boat.twa - NO_GO_HALF, boat.twa + NO_GO_HALF));
    const [lx, ly] = polar(260, 260, 120, boat.twa);
    noGoLabel.setAttribute('x', lx);
    noGoLabel.setAttribute('y', ly);
    trueWind.setAttribute('transform', `rotate(${boat.twa.toFixed(1)} 260 260)`);
    feltWind.setAttribute('transform', `rotate(${boat.apparent.angle.toFixed(1)} 260 260)`);

    // Sails are drawn from their pivots toward the stern, swung out to their side.
    const mainSigned = boat.main.angle * (boat.boomSide === 'starboard' ? 1 : -1);
    const jibSigned = boat.jibSail.angle * (boat.jibSail.side === 'starboard' ? 1 : -1);
    mainLine.setAttribute('x2', 260 + Math.sin(mainSigned * DEG) * 105);
    mainLine.setAttribute('y2', 236 + Math.cos(mainSigned * DEG) * 105);
    jibLine.setAttribute('x2', 260 + Math.sin(jibSigned * DEG) * 85);
    jibLine.setAttribute('y2', 154 + Math.cos(jibSigned * DEG) * 85);

    markPointer.style.display = markBearing === null ? 'none' : '';
    markLabel.style.display = markBearing === null ? 'none' : '';
    if (markBearing !== null) {
      markPointer.setAttribute('transform', `rotate(${markBearing.toFixed(1)} 260 260)`);
      const [mx, my] = polar(260, 260, 176, markBearing);
      markLabel.setAttribute('x', mx);
      markLabel.setAttribute('y', my + 4);
    }

    dPoint.textContent = boat.pointOfSail;
    dTack.textContent = `${boat.tack === 'starboard' ? 'Starboard' : 'Port'} tack: the wind is over the ${boat.tack} side and the boom is out to ${boat.boomSide}.`;
    dAngle.textContent = `True wind is ${Math.round(boat.absTwa)}° off the bow. Felt wind is ${Math.round(Math.abs(boat.apparent.angle))}° off the bow.`;
  }

  function toggleDiagram() {
    big.hidden = !allowed || !big.hidden;
  }

  /** Hard courses do without the big diagram. */
  function setDiagramAllowed(value) {
    allowed = value;
    more.hidden = !value;
    if (!value) big.hidden = true;
  }

  return { update, toggleDiagram, setDiagramAllowed, close: () => { big.hidden = true; } };
}
