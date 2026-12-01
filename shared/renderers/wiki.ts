import type { Course, Lesson } from './types';

export interface WikiContext {
  /** Absolute URL of the lesson's `media` directory, without a trailing slash. */
  mediaBaseUrl: string;
}

/**
 * Builds the wiki page name for a lesson. The course and lesson number keep
 * the name unique; the title keeps it readable in the wiki sidebar.
 */
export function wikiPageName(course: Course, lesson: Lesson): string {
  const number = lesson.folder.slice(0, 2);
  return slugify(`${courseTitle(course)} ${number} ${lesson.title}`);
}

/** Renders one lesson as a wiki page in Markdown. */
export function renderWikiPage(
  course: Course,
  lesson: Lesson,
  context: WikiContext,
): string {
  const parts = [`# ${lesson.title}`];

  if (lesson.intro && lesson.intro.trim().length > 0) {
    parts.push(lesson.intro.trim());
  }

  for (const block of lesson.blocks) {
    const body = rewriteWikiMedia(block.body, context.mediaBaseUrl).trim();
    parts.push(block.title ? `## ${block.title}\n\n${body}` : body);
  }

  return `${parts.join('\n\n')}\n`;
}

/** Renders the wiki index from the loaded courses. */
export function renderWikiIndex(courses: Course[]): string {
  const parts = [
    '# GitTutorial',
    'Lessons are written once in `courses/` and exported here. Edit the source, not this page.',
  ];

  for (const course of courses) {
    parts.push(`## ${courseTitle(course)}`);

    const links = course.lessons.map(
      (lesson) => `- [${lesson.title}](${wikiPageName(course, lesson)})`,
    );
    parts.push(links.length > 0 ? links.join('\n') : '_No lessons yet._');
  }

  return `${parts.join('\n\n')}\n`;
}

/**
 * Path of a lesson page inside the generated wiki folder, for example
 * `git-github/Git-Github-00-Version-Control-and-the-Git-Model.md`.
 */
export function wikiLessonPath(course: Course, lesson: Lesson): string {
  return `${course.id}/${wikiPageName(course, lesson)}.md`;
}

/** Renders the `_Sidebar.md` navigation page from the loaded courses. */
export function renderWikiSidebar(courses: Course[]): string {
  const lines = ['- [Index](Index)'];

  for (const course of courses) {
    lines.push(`- **${courseTitle(course)}**`);

    for (const lesson of course.lessons) {
      lines.push(`  - [${lesson.title}](${wikiPageName(course, lesson)})`);
    }
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Turns `../media/blocks/x/y.svg` into an absolute URL. Wiki pages are served
 * from a separate repository, so repo-relative paths do not resolve.
 */
export function rewriteWikiMedia(body: string, mediaBaseUrl: string): string {
  const base = mediaBaseUrl.replace(/\/+$/, '');
  return body.replace(/\]\((\.\.?\/media\/[^)\s]+)\)/g, (_match, path: string) => {
    const relative = path.replace(/^\.\.?\/media\//, '');
    return `](${base}/${relative})`;
  });
}

/** `git-github` becomes `Git Github`. */
function courseTitle(course: Course): string {
  return course.id
    .split('-')
    .filter(Boolean)
    .map((word) => `${word[0].toUpperCase()}${word.slice(1)}`)
    .join(' ');
}

function slugify(value: string): string {
  const ascii = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return ascii.replace(/-{2,}/g, '-');
}
