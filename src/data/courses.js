import { DEG, wrap360 } from '../rules/angles.js';
import { lineSide, roundingRay, bestTurn } from '../rules/rounding.js';

const AIM = 14; // metres outside a mark to steer for, so it passes to port

// Each course is laid out as if the wind blew from the north, then turned to
// its real wind direction. x = metres east, y = metres north.
// Like a race: cross the start line between the committee boat and the pin,
// leave every mark to port, and cross the finish line. So every corner is a
// left turn and the course runs anticlockwise.
// line and finish are [committee boat end, pin end]; with no finish, the start
// line is also the finish. mark.leg is the point of sail of the straight line
// to that mark; 'No-go zone' means it is upwind and has to be reached by tacking.
const LAYOUTS = [
  {
    id: 'out-and-back',
    name: 'Beam reach out and back',
    level: 'easy',
    practises: 'Steering, trim, and a tack round the mark',
    wind: { dir: 0, speed: 11 },
    start: { x: -35, y: 0, heading: 90 },
    line: [{ x: 0, y: -30 }, { x: 0, y: 30 }],
    marks: [
      { name: 'Turning mark', x: 320, y: 0, leg: 'Beam reach' },
    ],
    finishLeg: 'Beam reach',
  },
  {
    id: 'reaching-triangle',
    name: 'Triangle, all reaching',
    level: 'easy',
    practises: 'Three points of sail, bearing away, and a gybe',
    wind: { dir: 30, speed: 11 },
    start: { x: 30, y: -17, heading: 300 },
    line: [{ x: 0, y: 30 }, { x: 0, y: -30 }],
    marks: [
      { name: 'Mark 1', x: -288, y: 166, leg: 'Close reach' },
      { name: 'Mark 2', x: -399, y: 34, leg: 'Broad reach' },
    ],
    finishLeg: 'Beam reach',
  },
  {
    id: 'windward-leeward',
    name: 'Windward and leeward',
    level: 'medium',
    practises: 'Beating upwind in tacks, bearing away, and a gybe',
    wind: { dir: 0, speed: 12 },
    start: { x: -25, y: -35, heading: 45 },
    line: [{ x: 30, y: 0 }, { x: -30, y: 0 }],
    marks: [
      { name: 'Windward mark', x: 0, y: 350, leg: 'No-go zone' },
      { name: 'Gybe mark', x: -60, y: 175, leg: 'Run' },
    ],
    finishLeg: 'Run',
  },
  {
    id: 'upwind-triangle',
    name: 'Triangle with an upwind leg',
    level: 'medium',
    practises: 'Tacks, bearing away, a gybe, and heading up',
    wind: { dir: 300, speed: 12 },
    start: { x: -25, y: -35, heading: 45 },
    line: [{ x: 30, y: 0 }, { x: -30, y: 0 }],
    finish: [{ x: 188, y: 16 }, { x: 152, y: 64 }],
    marks: [
      { name: 'Windward mark', x: 0, y: 320, leg: 'No-go zone' },
      { name: 'Wing mark', x: -220, y: 130, leg: 'Broad reach' },
      { name: 'Leeward mark', x: 0, y: -90, leg: 'Broad reach' },
    ],
    finishLeg: 'Close reach',
  },
  {
    id: 'short-laps',
    name: 'Short laps in a shifting wind',
    level: 'hard',
    practises: 'Frequent tacks, a leeward mark, and re-reading the wind',
    wind: { dir: 340, speed: 13 },
    start: { x: -25, y: -35, heading: 45 },
    line: [{ x: 35, y: 0 }, { x: -35, y: 0 }],
    marks: [
      { name: 'Windward mark', x: 0, y: 200, leg: 'No-go zone' },
      { name: 'Leeward mark', x: -25, y: 35, leg: 'Run' },
      { name: 'Windward mark', x: 0, y: 200, leg: 'No-go zone' },
    ],
    finishLeg: 'Run',
  },
  {
    id: 'triangle-sausage',
    name: 'Triangle and sausage in gusts and shifts',
    level: 'hard',
    practises: 'Every turn there is, one after another',
    wind: { dir: 20, speed: 13 },
    start: { x: -25, y: -35, heading: 45 },
    line: [{ x: 35, y: 0 }, { x: -35, y: 0 }],
    marks: [
      { name: 'Windward mark', x: 0, y: 240, leg: 'No-go zone' },
      { name: 'Wing mark', x: -140, y: 130, leg: 'Broad reach' },
      { name: 'Leeward mark', x: -20, y: 35, leg: 'Broad reach' },
      { name: 'Windward mark', x: 0, y: 240, leg: 'No-go zone' },
    ],
    finishLeg: 'Run',
  },
];

/** Turn a point clockwise about the origin. */
function turned(point, degrees) {
  const c = Math.cos(degrees * DEG);
  const s = Math.sin(degrees * DEG);
  return { ...point, x: point.x * c + point.y * s, y: -point.x * s + point.y * c };
}

const middle = (line) => ({ x: (line.a.x + line.b.x) / 2, y: (line.a.y + line.b.y) / 2 });
const samePlace = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 1;

/**
 * Work out everything the simulator needs from a layout:
 * - startLine, finishLine: { a (committee boat end), b (pin end) }; sharedLine
 *   is true when they are the same line.
 * - buoys: each buoy once, even when the course rounds it twice.
 * - targets: what to do, in order. { type: 'start' | 'finish', line, toSide (the
 *   side of the line to cross onto), x, y (its middle) } and { type: 'mark',
 *   mark, buoy (index), ray (the outside of the corner), turn (see bestTurn),
 *   x, y (a point to steer for, just outside the mark) }.
 */
export function buildCourse(layout) {
  const dir = layout.wind.dir;
  const toLine = ([a, b]) => ({ a: turned(a, dir), b: turned(b, dir) });
  const startLine = toLine(layout.line);
  const finishLine = layout.finish ? toLine(layout.finish) : startLine;
  const marks = layout.marks.map((mark) => turned(mark, dir));
  const path = [middle(startLine), ...marks, middle(finishLine)];

  const buoys = [];
  const targets = [{
    type: 'start',
    name: 'Start line',
    line: startLine,
    toSide: lineSide(startLine, marks[0]),
    ...middle(startLine),
  }];
  marks.forEach((mark, i) => {
    let buoy = buoys.findIndex((b) => samePlace(b, mark));
    if (buoy < 0) buoy = buoys.push({ name: mark.name, x: mark.x, y: mark.y }) - 1;
    const ray = roundingRay(path[i], mark, path[i + 2]);
    targets.push({
      type: 'mark',
      name: mark.name,
      mark,
      buoy,
      ray,
      turn: bestTurn({ from: path[i], mark, to: path[i + 2], windDir: dir }),
      x: mark.x + ray.x * AIM,
      y: mark.y + ray.y * AIM,
    });
  });
  targets.push({
    type: 'finish',
    name: 'Finish line',
    line: finishLine,
    toSide: -lineSide(finishLine, marks[marks.length - 1]),
    ...middle(finishLine),
  });

  return {
    ...layout,
    start: { ...turned(layout.start, dir), heading: wrap360(layout.start.heading + dir) },
    marks,
    startLine,
    finishLine,
    sharedLine: !layout.finish,
    buoys,
    targets,
  };
}

export const COURSES = LAYOUTS.map(buildCourse);
