import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCourses } from '../content/load';
import {
  renderWikiHome,
  renderWikiPage,
  renderWikiSidebar,
  wikiPageName,
} from '../../shared/renderers/wiki';

const OUT_DIR = process.env.WIKI_OUT ?? 'wiki-export';
const REPO_URL =
  process.env.WIKI_REPO_URL ?? 'https://raw.githubusercontent.com/UKRIDA-Developer-Team/GitTutorial/main';
const BRANCH = process.env.WIKI_SOURCE_BRANCH ?? 'main';

const courses = loadCourses();
const sourceBase = `${REPO_URL.replace(/\/+$/, '')}/courses`;

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

writeFileSync(join(OUT_DIR, 'Home.md'), renderWikiHome(courses));
writeFileSync(join(OUT_DIR, '_Sidebar.md'), renderWikiSidebar(courses));

let pages = 0;
for (const course of courses) {
  for (const lesson of course.lessons) {
    const page = renderWikiPage(course, lesson, {
      mediaBaseUrl: `${sourceBase}/${course.id}/${lesson.folder}/media`,
    });

    writeFileSync(join(OUT_DIR, `${wikiPageName(course, lesson)}.md`), page);
    pages += 1;
  }
}

console.log(
  `[wiki] exported ${pages} page(s) from ${courses.length} course(s) on ${BRANCH} into ${OUT_DIR}/`,
);
