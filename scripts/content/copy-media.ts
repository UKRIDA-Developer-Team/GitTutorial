import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { loadCourses } from './load';

const root = process.env.CONTENT_DIR ?? 'courses';
const destination = 'site/public/media';

rmSync(destination, { recursive: true, force: true });

let copied = 0;
for (const course of loadCourses(root)) {
  for (const lesson of course.lessons) {
    const source = join(root, course.id, lesson.folder, 'media');
    if (!existsSync(source)) {
      continue;
    }

    cpSync(source, join(destination, course.id, lesson.folder), { recursive: true });
    copied += 1;
  }
}

console.log(`[media] copied media for ${copied} lesson(s)`);
