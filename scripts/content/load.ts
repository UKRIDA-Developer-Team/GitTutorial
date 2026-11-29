import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { Block, BlockType, Course, Lesson, Objective } from '../../shared/renderers/types';
import { parseFrontmatter } from './frontmatter';

const BLOCK_FILE = /^(\d{2})-(.+)\.md$/;

/**
 * Reads every course under `root`. A missing or empty directory yields an empty
 * list: content is optional input, not a build requirement.
 */
export function loadCourses(root = process.env.CONTENT_DIR ?? 'courses'): Course[] {
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return [];
  }

  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'briefs')
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((id) => loadCourse(root, id))
    .filter((course) => course.lessons.length > 0);
}

function loadCourse(root: string, id: string): Course {
  const courseDir = join(root, id);
  const lessons = readdirSync(courseDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(courseDir, entry.name, 'lesson.yaml')))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((folder) => loadLesson(courseDir, folder));

  return { id, lessons };
}

function loadLesson(courseDir: string, folder: string): Lesson {
  const lessonDir = join(courseDir, folder);
  const lessonYaml = (parseYaml(readFileSync(join(lessonDir, 'lesson.yaml'), 'utf8')) ?? {}) as {
    title?: string;
    blocks?: string[];
  };

  const declaredBlockIds = Array.isArray(lessonYaml.blocks) ? lessonYaml.blocks.map(String) : [];
  const blockFiles = existsSync(join(lessonDir, 'blocks'))
    ? readdirSync(join(lessonDir, 'blocks'))
        .filter((file) => file.endsWith('.md'))
        .sort()
    : [];

  const byId = new Map<string, Block>();
  for (const file of blockFiles) {
    const raw = readFileSync(join(lessonDir, 'blocks', file), 'utf8');
    const { data, body } = parseFrontmatter(raw);
    const id = blockIdFromFile(file);
    byId.set(id, {
      id,
      type: String(data.type ?? '') as BlockType,
      title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : undefined,
      body,
      file,
    });
  }

  const blocks = declaredBlockIds
    .map((id) => byId.get(id))
    .filter((block): block is Block => block !== undefined);

  const introPath = join(lessonDir, 'intro.md');

  return {
    folder,
    title: typeof lessonYaml.title === 'string' && lessonYaml.title.trim() ? lessonYaml.title.trim() : folder,
    declaredBlockIds,
    blockIdsOnDisk: blockFiles.map(blockIdFromFile),
    blocks,
    objectives: loadObjectives(join(lessonDir, 'objectives.yaml')),
    intro: existsSync(introPath) ? readFileSync(introPath, 'utf8').trim() : undefined,
  };
}

export function blockIdFromFile(file: string): string {
  const match = BLOCK_FILE.exec(file);
  return match ? match[2] : file.replace(/\.md$/, '');
}

function loadObjectives(path: string): Objective[] {
  if (!existsSync(path)) {
    return [];
  }

  const parsed = (parseYaml(readFileSync(path, 'utf8')) ?? {}) as { objectives?: unknown };
  if (!Array.isArray(parsed.objectives)) {
    return [];
  }

  return parsed.objectives
    .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
    .map((entry) => ({
      id: String(entry.id ?? ''),
      description: String(entry.description ?? '').trim(),
    }));
}
