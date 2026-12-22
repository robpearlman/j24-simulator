import { describe, it, expect } from 'vitest';
import { COURSES } from '../../src/data/courses.js';
import { DIFFICULTY } from '../../src/data/difficulty.js';
import { bearingTo, distanceTo } from '../../src/rules/navigation.js';
import { absTwa, wrap360 } from '../../src/rules/angles.js';
import { pointOfSail } from '../../src/rules/pointsOfSail.js';
import { lineSide, lineCrossing, roundingStep } from '../../src/rules/rounding.js';

const middle = (line) => ({ x: (line.a.x + line.b.x) / 2, y: (line.a.y + line.b.y) / 2 });

/** The corners of the course in order: start line, each mark, finish line. */
const corners = (course) => [middle(course.startLine), ...course.marks, middle(course.finishLine)];

describe('courses', () => {
  it('has two courses at each difficulty', () => {
    for (const level of Object.keys(DIFFICULTY)) {
      expect(COURSES.filter((c) => c.level === level)).toHaveLength(2);
    }
  });
  it('has unique ids', () => {
    expect(new Set(COURSES.map((c) => c.id)).size).toBe(COURSES.length);
  });

  for (const course of COURSES) {
    describe(course.name, () => {
      const path = corners(course);

      it('each leg is the point of sail it claims', () => {
        const claims = [...course.marks.map((m) => m.leg), course.finishLeg];
        for (let i = 1; i < path.length; i += 1) {
          const twa = absTwa(bearingTo(path[i - 1], path[i]), course.wind.dir);
          expect(pointOfSail(twa), `leg ${i} at ${twa.toFixed(0)} degrees`).toBe(claims[i - 1]);
          expect(distanceTo(path[i - 1], path[i])).toBeGreaterThan(80);
        }
      });

      it('starts outside the no-go zone, behind the line, and crosses it between its ends', () => {
        expect(absTwa(course.start.heading, course.wind.dir)).toBeGreaterThanOrEqual(40);
        const first = course.targets[0];
        expect(first.type).toBe('start');
        expect(lineSide(first.line, course.start)).toBe(-first.toSide);
        const h = course.start.heading * (Math.PI / 180);
        const ahead = { x: course.start.x + Math.sin(h) * 120, y: course.start.y + Math.cos(h) * 120 };
        const crossing = lineCrossing(course.start, ahead, first.line);
        expect(crossing.toSide).toBe(first.toSide);
        expect(crossing.along).toBeGreaterThan(0.15);
        expect(crossing.along).toBeLessThan(0.85);
      });

      it('turns left at every mark, so each can be left to port', () => {
        for (let i = 1; i < path.length - 1; i += 1) {
          const turnLeft = wrap360(bearingTo(path[i - 1], path[i]) - bearingTo(path[i], path[i + 1]));
          expect(turnLeft, `${course.marks[i - 1].name}`).toBeGreaterThan(5);
          // A little over half a circle is fine: the boat doubles back past the mark.
          expect(turnLeft).toBeLessThan(200);
        }
      });

      it('counts a boat that sails wide round each mark from one leg to the next', () => {
        const marks = course.targets.filter((t) => t.type === 'mark');
        marks.forEach((target, i) => {
          // In from the last corner, wide round the outside of the mark from
          // 60 degrees before the corner's outside to 60 degrees after, then on.
          const swing = (degrees) => {
            const r = degrees * (Math.PI / 180);
            const { x, y } = target.ray;
            return {
              x: target.mark.x + (x * Math.cos(r) - y * Math.sin(r)) * 20,
              y: target.mark.y + (x * Math.sin(r) + y * Math.cos(r)) * 20,
            };
          };
          const track = [path[i], swing(-60), swing(60), path[i + 2]];
          const results = [];
          for (let leg = 0; leg < 3; leg += 1) {
            for (let k = 0; k < 200; k += 1) {
              const at = (t) => ({
                x: track[leg].x + (track[leg + 1].x - track[leg].x) * t,
                y: track[leg].y + (track[leg + 1].y - track[leg].y) * t,
              });
              const result = roundingStep(at(k / 200), at((k + 1) / 200), target.mark, target.ray);
              if (result) results.push(result);
            }
          }
          expect(results, target.name).toEqual(['rounded']);
        });
      });

      it('finishes by crossing the line away from the last mark', () => {
        const last = course.targets[course.targets.length - 1];
        expect(last.type).toBe('finish');
        expect(lineSide(last.line, course.marks[course.marks.length - 1])).toBe(-last.toSide);
      });

      it('lists each buoy once and plans a turn for every rounding', () => {
        const marks = course.targets.filter((t) => t.type === 'mark');
        expect(marks).toHaveLength(course.marks.length);
        for (const target of marks) {
          expect(course.buoys[target.buoy].name).toBe(target.name);
          expect(['tack', 'gybe', 'neither']).toContain(target.turn.action);
        }
        expect(course.buoys.length).toBeLessThanOrEqual(course.marks.length);
      });
    });
  }

  it('plans the turns each course is meant to practise', () => {
    const plan = (id) => COURSES.find((c) => c.id === id).targets.filter((t) => t.type === 'mark').map((t) => t.turn.summary);
    expect(plan('out-and-back')).toEqual(['tack round it']);
    expect(plan('reaching-triangle')).toEqual(['bear away round it', 'gybe round it']);
    expect(plan('windward-leeward')).toEqual(['bear away round it', 'gybe round it']);
    expect(plan('upwind-triangle')).toEqual(['bear away round it', 'gybe round it', 'head up round it']);
    expect(plan('short-laps')).toEqual(['bear away round it', 'gybe round it', 'bear away round it']);
    expect(plan('triangle-sausage')).toEqual(['bear away round it', 'gybe round it', 'head up round it', 'bear away round it']);
  });
});
