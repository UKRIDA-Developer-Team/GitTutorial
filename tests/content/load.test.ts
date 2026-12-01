import { describe, expect, it } from 'vitest';
import { loadCourses } from '../../scripts/content/load';

describe('loadCourses', () => {
  it('returns an empty list when the content directory is missing', () => {
    expect(loadCourses('tests/fixtures/does-not-exist')).toEqual([]);
  });

  it('returns an empty list when the directory has no courses', () => {
    expect(loadCourses('tests/fixtures')).toEqual([]);
  });

  it('loads a course and its lessons', () => {
    const courses = loadCourses('tests/fixtures/valid');

    expect(courses).toHaveLength(1);
    expect(courses[0].id).toBe('sample-course');
    expect(courses[0].lessons.map((lesson) => lesson.folder)).toEqual(['00-intro', '01-commands']);
  });

  it('resolves blocks in lesson.yaml order', () => {
    const [course] = loadCourses('tests/fixtures/valid');
    const [lesson] = course.lessons;

    expect(lesson.title).toBe('Sample Introduction');
    expect(lesson.blocks.map((block) => block.id)).toEqual([
      'idea',
      'explain',
      'diagram',
      'warning',
      'recap',
    ]);
    expect(lesson.blocks.map((block) => block.type)).toEqual([
      'Idea',
      'Explain',
      'Diagram',
      'Warning',
      'Recap',
    ]);
  });

  it('reads objectives and intro prose', () => {
    const [course] = loadCourses('tests/fixtures/valid');
    const [lesson] = course.lessons;

    expect(lesson.objectives).toEqual([
      { id: 'sample.intro.purpose', description: 'Explain why the sample exists.' },
      { id: 'sample.intro.model', description: 'Describe the sample model.' },
    ]);
    expect(lesson.intro).toContain('A short introduction');
  });

  it('keeps an undeclared file out of the rendered blocks but visible on disk', () => {
    const [course] = loadCourses('tests/fixtures/broken');
    const [lesson] = course.lessons;

    expect(lesson.blockIdsOnDisk).toContain('undeclared');
    expect(lesson.blocks.map((block) => block.id)).not.toContain('undeclared');
  });
});
