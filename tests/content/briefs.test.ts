import { describe, expect, it } from 'vitest';
import { composeBrief } from '../../shared/renderers/brief';
import { loadCourses } from '../../scripts/content/load';
import { loadBriefs } from '../../scripts/content/load-briefs';
import { validateContent } from '../../scripts/content/validate';

const validRoot = 'tests/fixtures/valid';
const brokenRoot = 'tests/fixtures/brief-broken';

describe('loadBriefs', () => {
  const courses = loadCourses(validRoot);
  const briefs = loadBriefs(courses, validRoot);

  it('loads the manifest, its filter, and its resolved sections', () => {
    expect(briefs).toHaveLength(1);

    const [brief] = briefs;
    expect(brief.id).toBe('sample');
    expect(brief.folder).toBe('sample');
    expect(brief.course).toBe('sample-course');
    expect(brief.title).toBe('Sample Brief');
    expect(brief.blocks).toEqual(['Idea', 'Explain', 'Diagram']);
    expect(brief.lessons).toEqual([
      { lesson: '00-intro' },
      { lesson: '01-commands', blocks: ['Idea', 'Explain'] },
    ]);
    expect(brief.sections.map((section) => section.lesson)).toEqual(['00-intro', '01-commands']);
    expect(brief.sections.map((section) => section.blocks.map((block) => block.id))).toEqual([
      ['idea', 'explain', 'diagram'],
      ['idea', 'explain'],
    ]);
  });

  it('reads the intro and outro prose', () => {
    const [brief] = briefs;

    expect(brief.intro).toContain('shortest path');
    expect(brief.outro).toContain('full lessons');
  });

  it('returns no briefs when a course has no briefs directory', () => {
    const broken = loadCourses('tests/fixtures/broken');

    expect(loadBriefs(broken, 'tests/fixtures/broken')).toEqual([]);
  });
});

describe('composeBrief', () => {
  const [course] = loadCourses(validRoot);

  it('follows course order rather than manifest order', () => {
    const sections = composeBrief(course, [{ lesson: '01-commands' }, { lesson: '00-intro' }], [
      'Idea',
    ]);

    expect(sections.map((section) => section.lesson)).toEqual(['00-intro', '01-commands']);
  });

  it('applies the brief filter to entries without an override', () => {
    const sections = composeBrief(course, [{ lesson: '00-intro' }], ['Explain', 'Warning']);

    expect(sections[0].blocks.map((block) => block.id)).toEqual(['explain', 'warning']);
  });

  it('narrows the filter for an entry with its own block list', () => {
    const sections = composeBrief(
      course,
      [{ lesson: '00-intro', blocks: ['Idea'] }, { lesson: '01-commands' }],
      ['Idea', 'Explain'],
    );

    expect(sections[0].blocks.map((block) => block.id)).toEqual(['idea']);
    expect(sections[1].blocks.map((block) => block.id)).toEqual(['idea', 'explain']);
  });

  it('omits lessons with no matching block', () => {
    const sections = composeBrief(course, [{ lesson: '00-intro' }], ['Commands']);

    expect(sections).toEqual([]);
  });

  it('ignores lesson folders that are not in the course', () => {
    const sections = composeBrief(course, [{ lesson: '99-missing' }], ['Idea']);

    expect(sections).toEqual([]);
  });
});

describe('validateContent briefs', () => {
  it('accepts a valid brief', () => {
    const result = validateContent(validRoot);

    expect(result.briefs).toBe(1);
    expect(result.issues.filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('reports broken brief structure', () => {
    const codes = validateContent(brokenRoot).issues.map((issue) => issue.code);

    expect(codes).toEqual(
      expect.arrayContaining([
        'brief-folder',
        'brief-id',
        'brief-title',
        'brief-lessons',
        'brief-blocks',
        'brief-block',
        'brief-lesson-unknown',
        'brief-lesson-duplicate',
        'brief-lesson-blocks',
        'brief-lesson-block',
        'brief-empty',
        'brief-course-mismatch',
        'brief-assessment',
        'brief-intro',
        'brief-outro',
        'brief-id-mismatch',
        'brief-duplicate',
      ]),
    );
  });
});
