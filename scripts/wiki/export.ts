import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCourses } from '../content/load';
import {
  renderWikiIndex,
  renderWikiPage,
  renderWikiSidebar,
  wikiLessonPath,
} from '../../shared/renderers/wiki';

const OUT_DIR = process.env.WIKI_OUT ?? 'wiki-export';
const WIKI_FOLDER = process.env.WIKI_FOLDER ?? 'courses';
const REPO_URL =
  process.env.WIKI_REPO_URL ?? 'https://raw.githubusercontent.com/UKRIDA-Developer-Team/GitTutorial/main';
const BRANCH = process.env.WIKI_SOURCE_BRANCH ?? 'main';

const courses = loadCourses();
const sourceBase = `${REPO_URL.replace(/\/+$/, '')}/courses`;
const outputRoot = join(OUT_DIR, WIKI_FOLDER);

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(outputRoot, { recursive: true });

writeFileSync(join(outputRoot, 'Index.md'), renderWikiIndex(courses));
writeFileSync(join(outputRoot, '_Sidebar.md'), renderWikiSidebar(courses));

let pages = 0;
for (const course of courses) {
  mkdirSync(join(outputRoot, course.id), { recursive: true });

  for (const lesson of course.lessons) {
    const page = renderWikiPage(course, lesson, {
      mediaBaseUrl: `${sourceBase}/${course.id}/${lesson.folder}/media`,
    });

    writeFileSync(join(outputRoot, wikiLessonPath(course, lesson)), page);
    pages += 1;
  }
}

console.log(
  `[wiki] exported ${pages} page(s) from ${courses.length} course(s) on ${BRANCH} into ${outputRoot}/`,
);
