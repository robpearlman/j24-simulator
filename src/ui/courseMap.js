const SIZE = 220;
const PAD = 26;
const BAND = 30; // strip above the chart for north and the wind arrow
const ARC = 13; // pixels from a mark to its rounding arrow

const xy = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;

/**
 * A small chart of the course, north up: the start and finish lines, the legs
 * in order with arrows, each mark with an arrow showing which way round it
 * goes, the boat and the wind.
 */
export function createCourseMap(root) {
  const el = document.createElement('div');
  el.className = 'panel coursemap';
  el.hidden = true;
  root.appendChild(el);

  let course = null;
  let project = null;
  let boatEl = null;
  let windEl = null;
  let windKey = null;
  let legEls = [];
  let buoyEls = [];
  let arcEls = [];
  let lineEls = [];
  let routeEl = null;
  let caption = null;

  /** An arrow curving anticlockwise round the outside of a mark's corner. */
  function roundingArc(target, scale) {
    const centre = Math.atan2(target.ray.y, target.ray.x);
    const radius = ARC / scale;
    const at = (angle, r = radius) => project({
      x: target.mark.x + Math.cos(angle) * r,
      y: target.mark.y + Math.sin(angle) * r,
    });
    const from = centre - 1.9;
    const to = centre + 1.9;
    const points = [];
    for (let i = 0; i <= 16; i += 1) points.push(at(from + ((to - from) * i) / 16));
    const head = [at(to, radius - 4 / scale), at(to, radius + 4 / scale), at(to + 0.55)];
    return `<g class="map-arc"><polyline points="${points.map(xy).join(' ')}" fill="none"/><polygon points="${head.map(xy).join(' ')}"/></g>`;
  }

  function lineMarkup(line, text) {
    const a = project(line.a);
    const b = project(line.b);
    // The letter sits beyond the committee boat end, clear of the line.
    const length = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    const lx = a[0] + ((a[0] - b[0]) / length) * 13;
    const ly = a[1] + ((a[1] - b[1]) / length) * 13 + 4;
    return `<g class="map-line">
      <line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"/>
      <rect x="${(a[0] - 3.5).toFixed(1)}" y="${(a[1] - 3.5).toFixed(1)}" width="7" height="7"/>
      <circle cx="${b[0].toFixed(1)}" cy="${b[1].toFixed(1)}" r="3"/>
      <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle">${text}</text>
    </g>`;
  }

  function set(newCourse) {
    course = newCourse;
    el.hidden = !course;
    if (!course) return;

    const { targets, buoys, startLine, finishLine, sharedLine } = course;
    const bounds = [course.start, startLine.a, startLine.b, finishLine.a, finishLine.b, ...buoys, ...targets];
    const xs = bounds.map((p) => p.x);
    const ys = bounds.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 120);
    const scale = (SIZE - 2 * PAD) / span;
    project = (p) => [SIZE / 2 + (p.x - cx) * scale, BAND + SIZE / 2 - (p.y - cy) * scale];

    // Leg k runs to target k: from the boat's starting place, then corner to corner.
    const corners = [course.start, ...targets].map(project);
    const legs = targets.map((_, k) => {
      const [ax, ay] = corners[k];
      const [bx, by] = corners[k + 1];
      const mx = ax + (bx - ax) * 0.42;
      const my = ay + (by - ay) * 0.42;
      const angle = (Math.atan2(bx - ax, -(by - ay)) * 180) / Math.PI;
      const arrow = Math.hypot(bx - ax, by - ay) > 24
        ? `<polygon points="0,-5 4,4 -4,4" transform="translate(${mx.toFixed(1)} ${my.toFixed(1)}) rotate(${angle.toFixed(0)})"/>`
        : '';
      return `<g class="map-leg"><line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}"/>${arrow}</g>`;
    });

    el.innerHTML = `
      <svg viewBox="0 0 ${SIZE} ${SIZE + BAND}" width="${SIZE}" height="${SIZE + BAND}" role="img" aria-label="Chart of the course, north up">
        <rect y="${BAND}" width="${SIZE}" height="${SIZE}" rx="8" fill="#102c3e"/>
        ${legs.join('')}
        ${sharedLine ? lineMarkup(startLine, 'S/F') : lineMarkup(startLine, 'S') + lineMarkup(finishLine, 'F')}
        <polyline class="map-route" fill="none" stroke="#bfeaff" stroke-width="2"/>
        ${targets.map((t) => (t.type === 'mark' ? roundingArc(t, scale) : '<g class="map-arc"></g>')).join('')}
        ${buoys.map((buoy, i) => {
          const [x, y] = project(buoy);
          return `<g class="map-mark"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8"/><text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle">${i + 1}</text></g>`;
        }).join('')}
        <g class="map-wind-key">
          <text x="${SIZE - 34}" y="19" text-anchor="end" class="svg-label">Wind</text>
          <g class="map-wind">
            <line x1="0" y1="-11" x2="0" y2="5" stroke="#ffffff" stroke-width="2.5"/>
            <polygon points="0,11 -5,3 5,3" fill="#ffffff"/>
          </g>
        </g>
        <text x="4" y="19" class="svg-label">North ↑</text>
        <polygon class="map-boat" points="0,-8 5,6 -5,6" fill="#ffffff" stroke="#0a2536"/>
      </svg>
      <div class="caption"></div>`;
    boatEl = el.querySelector('.map-boat');
    windEl = el.querySelector('.map-wind');
    windKey = el.querySelector('.map-wind-key');
    routeEl = el.querySelector('.map-route');
    legEls = [...el.querySelectorAll('.map-leg')];
    arcEls = [...el.querySelectorAll('.map-arc')];
    buoyEls = [...el.querySelectorAll('.map-mark')];
    lineEls = [...el.querySelectorAll('.map-line')];
    caption = el.querySelector('.caption');
  }

  const state = (k, index) => (k < index ? 'done' : k === index ? 'now' : '');

  function update(session) {
    if (!course) return;
    const { boat, wind, targetIndex } = session;
    const target = session.target();
    const [bx, by] = project(boat);
    boatEl.setAttribute('transform', `translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(${boat.heading.toFixed(0)})`);
    // The arrow is drawn pointing south, which is where a north wind blows to.
    windEl.setAttribute('transform', `translate(${SIZE - 16} 14) rotate(${wind.dir.toFixed(0)})`);
    // In a shifting wind it has to be read from the boat, not the chart.
    windKey.style.display = session.settings.variableWind ? 'none' : '';

    legEls.forEach((leg, k) => leg.setAttribute('class', `map-leg ${state(k, targetIndex)}`));
    arcEls.forEach((arc, k) => arc.setAttribute('class', `map-arc ${state(k, targetIndex)}`));
    buoyEls.forEach((buoy, i) => {
      const lastUse = course.targets.reduce((last, t, k) => (t.buoy === i ? k : last), -1);
      buoy.setAttribute('class', `map-mark ${target?.buoy === i ? 'next' : targetIndex > lastUse ? 'done' : ''}`);
    });
    const lineTargets = course.sharedLine
      ? [[course.targets[0], course.targets[course.targets.length - 1]]]
      : [[course.targets[0]], [course.targets[course.targets.length - 1]]];
    lineEls.forEach((line, i) => line.setAttribute('class', `map-line ${lineTargets[i].includes(target) ? 'now' : ''}`));

    const route = session.route();
    routeEl.setAttribute('points', route ? route.map((p) => xy(project(p))).join(' ') : '');

    if (!target) caption.textContent = 'Finished';
    else if (target.type === 'start') caption.textContent = 'Next: cross the start line';
    else if (target.type === 'finish') caption.textContent = 'Next: cross the finish line';
    else caption.textContent = `Next: ${target.buoy + 1}  ${target.name}, leave to port`;
  }

  return { set, update };
}
