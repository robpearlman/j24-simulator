import { describe, it, expect } from 'vitest';
import { COURSES } from '../../src/data/courses.js';
import { DIFFICULTY } from '../../src/data/difficulty.js';
import { bearingTo, distanceTo } from '../../src/rules/navigation.js';
import { absTwa } from '../../src/rules/angles.js';
import { pointOfSail } from '../../src/rules/pointsOfSail.js';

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
    it(`${course.name}: each leg is the point of sail it claims`, () => {
      let from = course.start;
      for (const mark of course.marks) {
        const twa = absTwa(bearingTo(from, mark), course.wind.dir);
        expect(pointOfSail(twa), `${mark.name} at ${twa.toFixed(0)} degrees`).toBe(mark.leg);
        expect(distanceTo(from, mark)).toBeGreaterThan(80);
        from = mark;
      }
    });
    it(`${course.name}: starts outside the no-go zone`, () => {
      expect(absTwa(course.start.heading, course.wind.dir)).toBeGreaterThanOrEqual(40);
    });
  }
});
