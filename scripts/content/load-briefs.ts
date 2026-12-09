import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { composeBrief } from '../../shared/renderers/brief';
import {
  BLOCK_TYPES,
  type BlockType,
  type Brief,
  type BriefLesson,
  type Course,
} from '../../shared/renderers/types';

/**
 * Reads every brief under `<root>/<course>/briefs/<name>/brief.yaml`.
 *
 * Briefs are compositions, so a missing or malformed manifest is carried to the
 * validator as an empty brief rather than throwing during the build.
 */
export function loadBriefs(
  courses: readonly Course[],
  root = process.env.CONTENT_DIR ?? 'courses',
): Brief[] {
  const briefs: Brief[] = [];

  for (const course of courses) {
    const briefsDir = join(root, course.id, 'briefs');
    if (!existsSync(briefsDir)) {
      continue;
    }

    const folders = readdirSync(briefsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    for (const folder of folders) {
      briefs.push(loadBrief(briefsDir, course, folder));
    }
  }

  return briefs;
}

function loadBrief(briefsDir: string, course: Course, folder: string): Brief {
  const dir = join(briefsDir, folder);
  const file = join(dir, 'brief.yaml');
  const base: Brief = {
    id: folder,
    folder,
    course: course.id,
    title: '',
    blocks: [],
    lessons: [],
    sections: [],
    file: `${course.id}/briefs/${folder}/brief.yaml`,
  };

  if (!existsSync(file)) {
    return base;
  }

  const parsed = (parseYaml(readFileSync(file, 'utf8')) ?? {}) as Record<string, unknown>;
  const include = isRecord(parsed.include) ? parsed.include : {};
  const blocks = toBlockTypes(include.blocks);
  const lessons = toLessons(include.lessons);
  const declaredId = text(parsed.id);
  const declaredCourse = text(parsed.course);
  const introFile = text(parsed.intro);
  const outroFile = text(parsed.outro);

  return {
    ...base,
    id: declaredId || folder,
    declaredId,
    declaredCourse,
    title: text(parsed.title) ?? '',
    blocks,
    lessons,
    sections: composeBrief(course, lessons, blocks),
    introFile,
    intro: introFile ? readOptional(join(dir, introFile)) : undefined,
    outroFile,
    outro: outroFile ? readOptional(join(dir, outroFile)) : undefined,
  };
}

function toLessons(value: unknown): BriefLesson[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((entry): BriefLesson => {
    if (typeof entry === 'string') {
      return { lesson: entry.trim() };
    }

    if (isRecord(entry)) {
      const lesson = text(entry.lesson) ?? '';
      return Array.isArray(entry.blocks)
        ? { lesson, blocks: toBlockTypes(entry.blocks) }
        : { lesson };
    }

    return { lesson: '' };
  });
}

/** Canonicalizes known block types and leaves unknown ones for the validator. */
function toBlockTypes(value: unknown): BlockType[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((entry) => {
    const raw = String(entry).trim();
    return (BLOCK_TYPES.find((type) => type.toLowerCase() === raw.toLowerCase()) ?? raw) as BlockType;
  });
}

function readOptional(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, 'utf8').trim() : undefined;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
