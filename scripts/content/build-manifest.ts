import { mkdirSync, writeFileSync } from 'node:fs';
import { loadCourses } from './load';

const courses = loadCourses();
const lessons = courses.reduce((total, course) => total + course.lessons.length, 0);
const blocks = courses.reduce(
  (total, course) => total + course.lessons.reduce((sum, lesson) => sum + lesson.blocks.length, 0),
  0,
);

mkdirSync('site/src/generated', { recursive: true });
writeFileSync(
  'site/src/generated/content.json',
  `${JSON.stringify({ courses }, null, 2)}\n`,
);

console.log(`[content] ${courses.length} course(s), ${lessons} lesson(s), ${blocks} block(s)`);
