const SIZE = 220;
const PAD = 26;
const BAND = 30; // strip above the chart for north and the wind arrow

/** A small chart of the course, north up: marks in order, the boat and the wind. */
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
  let markEls = [];
  let routeEl = null;
  let caption = null;

  function set(newCourse) {
    course = newCourse;
    el.hidden = !course;
    if (!course) return;

    const points = [course.start, ...course.marks];
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 120);
    const scale = (SIZE - 2 * PAD) / span;
    project = (p) => [SIZE / 2 + (p.x - cx) * scale, BAND + SIZE / 2 - (p.y - cy) * scale];

    const line = points.map((p) => project(p).map((v) => v.toFixed(1)).join(',')).join(' ');
    el.innerHTML = `
      <svg viewBox="0 0 ${SIZE} ${SIZE + BAND}" width="${SIZE}" height="${SIZE + BAND}" role="img" aria-label="Chart of the course, north up">
        <rect y="${BAND}" width="${SIZE}" height="${SIZE}" rx="8" fill="#102c3e"/>
        <polyline points="${line}" fill="none" stroke="#5f8aa3" stroke-width="1.5" stroke-dasharray="4 4"/>
        <polyline class="map-route" fill="none" stroke="#bfeaff" stroke-width="2"/>
        ${course.marks.map((mark, i) => {
          const [x, y] = project(mark);
          return `<g class="map-mark"><circle cx="${x}" cy="${y}" r="9"/><text x="${x}" y="${y + 4}" text-anchor="middle">${i + 1}</text></g>`;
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
    markEls = [...el.querySelectorAll('.map-mark')];
    caption = el.querySelector('.caption');
  }

  function update(session) {
    if (!course) return;
    const { boat, wind } = session;
    const [bx, by] = project(boat);
    boatEl.setAttribute('transform', `translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(${boat.heading.toFixed(0)})`);
    // The arrow is drawn pointing south, which is where a north wind blows to.
    windEl.setAttribute('transform', `translate(${SIZE - 16} 14) rotate(${wind.dir.toFixed(0)})`);
    // In a shifting wind it has to be read from the boat, not the chart.
    windKey.style.display = session.settings.variableWind ? 'none' : '';
    markEls.forEach((mark, i) => {
      mark.setAttribute('class', `map-mark ${i < session.markIndex ? 'done' : i === session.markIndex ? 'next' : ''}`);
    });
    const route = session.route();
    routeEl.setAttribute('points', route ? route.map((p) => project(p).map((v) => v.toFixed(1)).join(',')).join(' ') : '');
    const mark = session.nextMark();
    caption.textContent = mark ? `Next: ${session.markIndex + 1}  ${mark.name}` : 'Finished';
  }

  return { set, update };
}
