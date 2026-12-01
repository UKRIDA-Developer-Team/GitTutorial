import { describe, expect, it } from 'vitest';
import type { Course, Lesson } from '@shared/renderers/types';
import {
  renderWikiIndex,
  renderWikiPage,
  renderWikiSidebar,
  rewriteWikiMedia,
  wikiLessonPath,
  wikiPageName,
} from '@shared/renderers/wiki';

const lesson: Lesson = {
  folder: '00-version-control-basics',
  title: 'Version Control and the Git Model',
  declaredBlockIds: ['idea', 'explain'],
  blockIdsOnDisk: ['idea', 'explain'],
  blocks: [
    { id: 'idea', type: 'Idea', body: 'History is recorded, not remembered.', file: '01-idea.md' },
    {
      id: 'explain',
      type: 'Explain',
      title: 'Snapshots, not deltas',
      body: 'A commit records the whole project.',
      file: '02-explain.md',
    },
  ],
  objectives: [],
  intro: 'A short introduction.',
};

const course: Course = { id: 'git-github', lessons: [lesson] };

describe('wikiPageName', () => {
  it('combines the course, lesson number, and title', () => {
    expect(wikiPageName(course, lesson)).toBe(
      'Git-Github-00-Version-Control-and-the-Git-Model',
    );
  });

  it('produces an ASCII name without spaces or punctuation', () => {
    const name = wikiPageName(course, {
      ...lesson,
      title: 'Branches & HEAD: what changes?',
    });

    expect(name).toMatch(/^[A-Za-z0-9-]+$/);
    expect(name).toContain('Branches-HEAD');
  });
});

describe('wikiLessonPath', () => {
  it('places each lesson under its course folder', () => {
    expect(wikiLessonPath(course, lesson)).toBe(
      'git-github/Git-Github-00-Version-Control-and-the-Git-Model.md',
    );
  });
});

describe('renderWikiPage', () => {
  it('starts with the lesson title and includes the intro', () => {
    const page = renderWikiPage(course, lesson, { mediaBaseUrl: 'https://example.com/media' });

    expect(page.startsWith('# Version Control and the Git Model')).toBe(true);
    expect(page).toContain('A short introduction.');
  });

  it('renders blocks in lesson order and titles them', () => {
    const page = renderWikiPage(course, lesson, { mediaBaseUrl: 'https://example.com/media' });
    const idea = page.indexOf('History is recorded, not remembered.');
    const explain = page.indexOf('## Snapshots, not deltas');

    expect(idea).toBeGreaterThan(-1);
    expect(explain).toBeGreaterThan(idea);
  });

  it('omits a heading for a block with no title', () => {
    const page = renderWikiPage(course, lesson, { mediaBaseUrl: 'https://example.com/media' });

    expect(page).not.toContain('## Idea');
    expect(page).toContain('History is recorded, not remembered.');
  });

  it('rewrites relative media to absolute URLs', () => {
    const withMedia: Lesson = {
      ...lesson,
      blocks: [
        {
          id: 'diagram',
          type: 'Diagram',
          title: 'A diagram',
          body: '![Alt](../media/blocks/diagram/diagram.svg)',
          file: '03-diagram.md',
        },
      ],
    };

    const page = renderWikiPage(course, withMedia, {
      mediaBaseUrl: 'https://example.com/courses/git-github/00/media',
    });

    expect(page).toContain(
      '![Alt](https://example.com/courses/git-github/00/media/blocks/diagram/diagram.svg)',
    );
  });
});

describe('rewriteWikiMedia', () => {
  it('leaves absolute and external paths alone', () => {
    const body = '![A](https://example.com/a.svg) ![B](/media/x.svg)';

    expect(rewriteWikiMedia(body, 'https://example.com/media')).toBe(body);
  });
});

describe('renderWikiIndex', () => {
  it('lists lessons with links to their pages', () => {
    const index = renderWikiIndex([course]);

    expect(index).toContain('# GitTutorial');
    expect(index).toContain('## Git Github');
    expect(index).toContain(
      '- [Version Control and the Git Model](Git-Github-00-Version-Control-and-the-Git-Model)',
    );
  });

  it('handles a course with no lessons', () => {
    const index = renderWikiIndex([{ id: 'empty', lessons: [] }]);

    expect(index).toContain('_No lessons yet._');
  });
});

describe('renderWikiSidebar', () => {
  it('links the index page and every lesson', () => {
    const sidebar = renderWikiSidebar([course]);

    expect(sidebar).toContain('- [Index](Index)');
    expect(sidebar).toContain('- **Git Github**');
    expect(sidebar).toContain(
      '  - [Version Control and the Git Model](Git-Github-00-Version-Control-and-the-Git-Model)',
    );
  });
});
