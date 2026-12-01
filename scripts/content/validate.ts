import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Course, Lesson } from '../../shared/renderers/types';
import { BLOCK_TYPES } from '../../shared/renderers/types';
import { loadCourses } from './load';

export type IssueLevel = 'error' | 'warning';

export interface Issue {
  level: IssueLevel;
  code: string;
  message: string;
}

export interface ValidationResult {
  issues: Issue[];
  courses: number;
  lessons: number;
  blocks: number;
}

const COURSE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LESSON_FOLDER = /^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BLOCK_FILE = /^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const BLOCK_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const OBJECTIVE_ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/;
const IMAGE = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
// A title may use a word that also appears in a block ID ("A sample diagram").
// The rule targets titles that are a type label or the ID itself, not any overlap.
const TYPE_PREFIX = new RegExp(`^(${BLOCK_TYPES.join('|')})\\s*[:–—-]\\s*`, 'i');

/**
 * Checks content structure. Missing content is valid input: zero courses
 * produces zero issues.
 */
export function validateContent(root = process.env.CONTENT_DIR ?? 'courses'): ValidationResult {
  const issues: Issue[] = [];
  const courses = loadCourses(root);
  let lessons = 0;
  let blocks = 0;

  for (const course of courses) {
    if (!COURSE_ID.test(course.id)) {
      issues.push(error('course-id', `course "${course.id}" is not lowercase kebab-case`));
    }

    for (const lesson of course.lessons) {
      lessons += 1;
      blocks += lesson.blocks.length;
      validateLesson(course, lesson, root, issues);
    }
  }

  return { issues, courses: courses.length, lessons, blocks };
}

function validateLesson(course: Course, lesson: Lesson, root: string, issues: Issue[]): void {
  const where = `${course.id}/${lesson.folder}`;

  if (!LESSON_FOLDER.test(lesson.folder)) {
    issues.push(error('lesson-folder', `${where}: lesson folder must be "<two digits>-<kebab-case>"`));
  }

  if (!lesson.title.trim()) {
    issues.push(error('lesson-title', `${where}: lesson.yaml needs a title`));
  }

  const declared = lesson.declaredBlockIds;
  const onDisk = lesson.blockIdsOnDisk;
  const declaredSet = new Set(declared);
  const onDiskSet = new Set(onDisk);

  const seen = new Set<string>();
  for (const id of declared) {
    if (seen.has(id)) {
      issues.push(error('block-duplicate-declared', `${where}: "${id}" is listed twice in lesson.yaml`));
    }
    seen.add(id);
  }

  for (const id of onDiskSet) {
    if (!declaredSet.has(id)) {
      issues.push(error('block-undeclared', `${where}: block "${id}" exists on disk but is not in lesson.yaml`));
    }
  }

  for (const id of declaredSet) {
    if (!onDiskSet.has(id)) {
      issues.push(error('block-missing', `${where}: block "${id}" is listed in lesson.yaml but has no file`));
    }
  }

  const onDiskDeclared = onDisk.filter((id) => declaredSet.has(id));
  if (declared.join('|') !== onDiskDeclared.join('|')) {
    issues.push(warning('block-order', `${where}: lesson.yaml order differs from the filename order`));
  }

  const capstone = lesson.folder.includes('capstone');
  if (!capstone) {
    const ideas = lesson.blocks.filter((block) => block.type === 'Idea').length;
    const explains = lesson.blocks.filter((block) => block.type === 'Explain').length;

    if (ideas === 0) {
      issues.push(error('required-idea', `${where}: missing an Idea block`));
    } else if (ideas > 1) {
      issues.push(warning('extra-idea', `${where}: has ${ideas} Idea blocks`));
    }

    if (explains === 0) {
      issues.push(error('required-explain', `${where}: missing an Explain block`));
    }
  }

  if (lesson.objectives.length === 0) {
    issues.push(warning('no-objectives', `${where}: has no objectives`));
  }

  const objectiveIds = new Set<string>();
  for (const objective of lesson.objectives) {
    if (!OBJECTIVE_ID.test(objective.id)) {
      issues.push(error('objective-id', `${where}: objective "${objective.id}" is not lowercase dot notation`));
    }
    if (!objective.description) {
      issues.push(error('objective-description', `${where}: objective "${objective.id}" needs a description`));
    }
    if (objectiveIds.has(objective.id)) {
      issues.push(error('objective-duplicate', `${where}: objective "${objective.id}" is defined twice`));
    }
    objectiveIds.add(objective.id);
  }

  for (const block of lesson.blocks) {
    validateBlock(course, lesson, block, root, issues);
  }
}

function validateBlock(
  course: Course,
  lesson: Lesson,
  block: Lesson['blocks'][number],
  root: string,
  issues: Issue[],
): void {
  const label = `${course.id}/${lesson.folder}#${block.id}`;

  if (!BLOCK_ID.test(block.id)) {
    issues.push(error('block-id', `${label}: block ID must be lowercase kebab-case`));
  }

  if (!BLOCK_FILE.test(block.file)) {
    issues.push(error('block-filename', `${label}: file "${block.file}" must be "<two digits>-<block-id>.md"`));
  }

  if (!BLOCK_TYPES.includes(block.type)) {
    issues.push(error('block-type', `${label}: unknown block type "${block.type}"`));
  }

  if (block.title) {
    if (TYPE_PREFIX.test(block.title)) {
      issues.push(warning('block-title', `${label}: title should not repeat the type`));
    }
  } else if (block.type !== 'Idea' && block.type !== 'Recap') {
    issues.push(warning('block-title-missing', `${label}: ${block.type} has no title`));
  }

  const blockPath = join(root, course.id, lesson.folder, 'blocks', block.file);
  const image = new RegExp(IMAGE.source, 'g');
  let match: RegExpExecArray | null;

  while ((match = image.exec(block.body)) !== null) {
    const [, alt, source] = match;

    if (!alt.trim()) {
      issues.push(error('media-alt', `${label}: image "${source}" needs alt text`));
    }

    if (/^https?:\/\//.test(source) || source.startsWith('data:')) {
      continue;
    }

    if (/^(\.\.?\/)?media\//.test(source)) {
      const target = resolve(dirname(blockPath), source);
      if (!existsSync(target)) {
        issues.push(error('media-missing', `${label}: media file "${source}" does not exist`));
      }
    }
  }

  if (block.type === 'Diagram' && !block.body.includes('![')) {
    issues.push(error('diagram-image', `${label}: Diagram block has no image`));
  }
}

function error(code: string, message: string): Issue {
  return { level: 'error', code, message };
}

function warning(code: string, message: string): Issue {
  return { level: 'warning', code, message };
}

const isCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const result = validateContent();

  for (const issue of result.issues) {
    console.log(`${issue.level}: [${issue.code}] ${issue.message}`);
  }

  const errors = result.issues.filter((issue) => issue.level === 'error');

  if (errors.length > 0) {
    console.error(`\n${errors.length} error(s) in ${result.courses} course(s)`);
    process.exit(1);
  }

  console.log(
    `content valid: ${result.courses} course(s), ${result.lessons} lesson(s), ${result.blocks} block(s)`,
  );
}
