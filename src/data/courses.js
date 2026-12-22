import { DEG, wrap360 } from '../rules/angles.js';

export const MARK_RADIUS = 18; // metres: pass this close to round a mark

// Each course is laid out as if the wind blew from the north, then turned to
// its real wind direction. x = metres east, y = metres north.
// mark.leg is the point of sail of the straight line to that mark; 'No-go zone'
// means the mark is upwind and has to be reached by tacking.
const LAYOUTS = [
  {
    id: 'out-and-back',
    name: 'Beam reach out and back',
    level: 'easy',
    practises: 'Steering, trim, and one tack or gybe to turn around',
    wind: { dir: 0, speed: 11 },
    start: { x: 30, y: 0, heading: 90 },
    marks: [
      { name: 'Turning mark', x: 320, y: 0, leg: 'Beam reach' },
      { name: 'Finish', x: 0, y: 0, leg: 'Beam reach' },
    ],
  },
  {
    id: 'reaching-triangle',
    name: 'Triangle, all reaching',
    level: 'easy',
    practises: 'Three points of sail and one gybe',
    wind: { dir: 30, speed: 11 },
    start: { x: 20, y: 12, heading: 60 },
    marks: [
      { name: 'Mark 1', x: 288, y: 166, leg: 'Close reach' },
      { name: 'Mark 2', x: 399, y: 34, leg: 'Broad reach' },
      { name: 'Finish', x: 0, y: 0, leg: 'Beam reach' },
    ],
  },
  {
    id: 'windward-leeward',
    name: 'Windward and leeward',
    level: 'medium',
    practises: 'Beating upwind in tacks, running back, and a gybe',
    wind: { dir: 0, speed: 12 },
    start: { x: 0, y: 0, heading: 45 },
    marks: [
      { name: 'Windward mark', x: 0, y: 350, leg: 'No-go zone' },
      { name: 'Gybe mark', x: -50, y: 150, leg: 'Run' },
      { name: 'Finish', x: 0, y: -30, leg: 'Run' },
    ],
  },
  {
    id: 'upwind-triangle',
    name: 'Triangle with an upwind leg',
    level: 'medium',
    practises: 'Tacks, bearing away, a gybe, and heading up',
    wind: { dir: 300, speed: 12 },
    start: { x: 0, y: 0, heading: 45 },
    marks: [
      { name: 'Windward mark', x: 0, y: 320, leg: 'No-go zone' },
      { name: 'Wing mark', x: -220, y: 130, leg: 'Broad reach' },
      { name: 'Leeward mark', x: 0, y: -60, leg: 'Broad reach' },
      { name: 'Finish', x: 170, y: 40, leg: 'Close reach' },
    ],
  },
  {
    id: 'short-laps',
    name: 'Short laps in a shifting wind',
    level: 'hard',
    practises: 'Frequent tacks and re-reading the wind',
    wind: { dir: 340, speed: 13 },
    start: { x: 0, y: 0, heading: 45 },
    marks: [
      { name: 'Windward mark 1', x: 0, y: 200, leg: 'No-go zone' },
      { name: 'Leeward mark', x: 40, y: 20, leg: 'Run' },
      { name: 'Windward mark 2', x: 60, y: 220, leg: 'No-go zone' },
      { name: 'Finish', x: 0, y: 20, leg: 'Run' },
    ],
  },
  {
    id: 'zig-zag',
    name: 'Zig-zag in gusts and shifts',
    level: 'hard',
    practises: 'Tacks and gybes close together',
    wind: { dir: 20, speed: 13 },
    start: { x: 0, y: 0, heading: 45 },
    marks: [
      { name: 'Gate 1', x: 92, y: 92, leg: 'Close-hauled' },
      { name: 'Gate 2', x: 0, y: 184, leg: 'Close-hauled' },
      { name: 'Gate 3', x: 92, y: 276, leg: 'Close-hauled' },
      { name: 'Gate 4', x: 6, y: 153, leg: 'Broad reach' },
      { name: 'Gate 5', x: 92, y: 30, leg: 'Broad reach' },
      { name: 'Finish', x: 6, y: -93, leg: 'Broad reach' },
    ],
  },
];

/** Turn a point clockwise about the origin. */
function turned(point, degrees) {
  const c = Math.cos(degrees * DEG);
  const s = Math.sin(degrees * DEG);
  return { ...point, x: point.x * c + point.y * s, y: -point.x * s + point.y * c };
}

export const COURSES = LAYOUTS.map((layout) => ({
  ...layout,
  radius: MARK_RADIUS,
  start: {
    ...turned(layout.start, layout.wind.dir),
    heading: wrap360(layout.start.heading + layout.wind.dir),
  },
  marks: layout.marks.map((mark) => turned(mark, layout.wind.dir)),
}));
