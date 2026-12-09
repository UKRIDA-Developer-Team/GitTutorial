import type { BlockType, BriefLesson, BriefSection, Course } from './types';

/**
 * Resolves a brief's lesson and block selections against a course.
 *
 * Output follows the course's lesson order, not the order the manifest lists
 * them in. A lesson entry may narrow the block types for that lesson; every
 * entry without its own `blocks` inherits the brief-level filter. Lessons with
 * no matching block are omitted.
 */
export function composeBrief(
  course: Course,
  lessons: readonly BriefLesson[],
  filter: readonly BlockType[],
): BriefSection[] {
  const selected = new Map<string, BriefLesson>();
  for (const entry of lessons) {
    if (!selected.has(entry.lesson)) {
      selected.set(entry.lesson, entry);
    }
  }

  const sections: BriefSection[] = [];
  for (const lesson of course.lessons) {
    const entry = selected.get(lesson.folder);
    if (!entry) {
      continue;
    }

    const types = new Set(
      (entry.blocks ?? filter).map((type) => type.toLowerCase()),
    );
    const blocks = lesson.blocks.filter((block) => types.has(block.type.toLowerCase()));

    if (blocks.length > 0) {
      sections.push({ lesson: lesson.folder, title: lesson.title, blocks });
    }
  }

  return sections;
}
