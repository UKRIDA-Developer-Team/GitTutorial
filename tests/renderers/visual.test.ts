import { describe, expect, it } from 'vitest';
import { loadCourses } from '../../scripts/content/load';
import type { Visual, VisualAsset, VisualState } from '../../shared/renderers/types';
import { BUILTIN_VISUAL_ASSETS } from '../../shared/renderers/types';
import {
  buildBaseVisual,
  buildBaseVisuals,
  layoutGraph,
  resolveVisual,
} from '../../shared/renderers/visual';
import { resolveVisualStates } from '../../shared/renderers/visual-state';

const courses = loadCourses('tests/fixtures/valid');
const [course] = courses;
const [intro, commands] = course.lessons;

describe('buildBaseVisual', () => {
  it('follows the lesson block order', () => {
    const visual = buildBaseVisual(course, intro);

    expect(visual.kind).toBe('base');
    expect(visual.id).toBe('00-intro');
    expect(visual.course).toBe('sample-course');
    expect(visual.title).toBe('Sample Introduction');
    expect(visual.lessons).toEqual(['00-intro']);
    expect(visual.objectives).toEqual(['sample.intro.purpose', 'sample.intro.model']);
    expect(visual.chapters).toHaveLength(1);
    expect(visual.chapters[0].lesson).toBe('00-intro');
    expect(visual.chapters[0].scenes.map((scene) => scene.id)).toEqual([
      'lesson-intro',
      'idea',
      'explain',
      'diagram',
      'warning',
      'recap',
    ]);
  });

  it('uses a block title when there is one and the block type otherwise', () => {
    const scenes = buildBaseVisual(course, intro).chapters[0].scenes;

    expect(scenes.find((scene) => scene.id === 'idea')?.caption).toBe('Idea');
    expect(scenes.find((scene) => scene.id === 'explain')?.caption).toBe('How the sample works');
    expect(scenes.find((scene) => scene.id === 'explain')?.aside).toBe('Explain');
  });

  it('builds one base visual for every lesson', () => {
    const visuals = buildBaseVisuals(courses);

    expect(visuals.map((visual) => visual.id)).toEqual(['00-intro', '01-commands']);
  });

  it('still gives a lesson with no blocks one scene', () => {
    const empty = {
      ...intro,
      intro: undefined,
      blocks: [],
      title: 'Empty lesson',
    };
    const visual = buildBaseVisual(course, empty);

    expect(visual.chapters[0].scenes).toEqual([
      {
        id: 'overview',
        caption: 'Empty lesson',
        aside: 'Lesson',
        stage: [],
      },
    ]);
  });
});

describe('resolveVisualStates', () => {
  it('appends commits and replaces declared refs', () => {
    const states: VisualState[] = [
      {
        id: 'base',
        commits: [{ id: 'c1', parents: [] }],
        branches: [{ name: 'main', at: 'c1' }],
        tags: [],
        head: 'main',
      },
      {
        id: 'next',
        extends: 'base',
        commits: [{ id: 'c2', parents: ['c1'] }],
        branches: [{ name: 'main', at: 'c2' }],
      },
    ];

    const resolved = resolveVisualStates(states);

    expect(resolved.get('next')).toEqual({
      commits: [
        { id: 'c1', parents: [] },
        { id: 'c2', parents: ['c1'] },
      ],
      branches: [{ name: 'main', at: 'c2' }],
      tags: [],
      head: 'main',
    });
  });

  it('returns an empty state for a missing parent and stops a cycle', () => {
    const resolved = resolveVisualStates([
      { id: 'missing', extends: 'nope', commits: [{ id: 'c1', parents: [] }] },
      { id: 'a', extends: 'b' },
      { id: 'b', extends: 'a' },
    ]);

    expect(resolved.get('missing')?.commits).toEqual([{ id: 'c1', parents: [] }]);
    expect(resolved.get('a')).toBeDefined();
    expect(resolved.get('b')).toBeDefined();
  });
});

describe('layoutGraph', () => {
  const state = {
    commits: [
      { id: 'c1', parents: [] },
      { id: 'c2', parents: ['c1'] },
      { id: 'c3', parents: ['c2'] },
      { id: 'c4', parents: ['c2'] },
    ],
    branches: [
      { name: 'main', at: 'c3' },
      { name: 'feature', at: 'c4' },
    ],
    tags: [{ name: 'v1.0', at: 'c2' }],
    head: 'feature',
  };

  it('places generations and branches on separate lanes', () => {
    const graph = layoutGraph(state);
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));

    expect(graph.nodes).toHaveLength(4);
    expect(graph.edges).toHaveLength(3);
    expect(byId.get('c1')?.generation).toBe(0);
    expect(byId.get('c2')?.generation).toBe(1);
    expect(byId.get('c3')?.generation).toBe(2);
    expect(byId.get('c4')?.generation).toBe(2);
    expect(byId.get('c3')?.lane).not.toBe(byId.get('c4')?.lane);
    expect(byId.get('c2')?.refs.map((ref) => ref.name)).toEqual(['v1.0']);
  });

  it('labels an attached HEAD with its branch', () => {
    const graph = layoutGraph(state);

    expect(graph.head).toMatchObject({
      label: 'HEAD -> feature',
      commitId: 'c4',
      branch: 'feature',
    });
  });

  it('labels a detached HEAD without a branch', () => {
    const graph = layoutGraph({ ...state, head: 'c2' });

    expect(graph.head).toMatchObject({
      label: 'HEAD (detached)',
      commitId: 'c2',
    });
    expect(graph.head?.branch).toBeUndefined();
  });

  it('keeps a single commit inside the view box', () => {
    const graph = layoutGraph({
      commits: [{ id: 'c1', parents: [] }],
      branches: [{ name: 'main', at: 'c1' }],
      tags: [],
      head: 'main',
    });

    expect(graph.nodes[0]?.x).toBeGreaterThan(0);
    expect(graph.nodes[0]?.y).toBeGreaterThan(0);
    expect(graph.width).toBeGreaterThan(graph.nodes[0]?.x ?? 0);
    expect(graph.height).toBeGreaterThan(graph.nodes[0]?.y ?? 0);
  });
});

describe('resolveVisual', () => {
  const assets: VisualAsset[] = [
    ...BUILTIN_VISUAL_ASSETS,
    {
      id: 'kitchen',
      kind: 'image',
      alt: 'A kitchen counter.',
      file: 'kitchen.svg',
      origin: 'authored',
      storage: 'repo',
    },
  ];

  const visual: Visual = {
    id: 'sample',
    course: 'sample-course',
    kind: 'lesson',
    title: 'Sample',
    objectives: ['sample.intro.purpose'],
    lessons: ['00-intro'],
    states: [
      {
        id: 'base',
        commits: [
          { id: 'c1', parents: [] },
          { id: 'c2', parents: ['c1'] },
        ],
        branches: [{ name: 'main', at: 'c2' }],
        tags: [],
        head: 'main',
      },
    ],
    chapters: [
      {
        id: 'chapter',
        title: 'Chapter',
        lesson: '00-intro',
        scenes: [
          {
            id: 'scene',
            caption: 'A scene.',
            stage: [
              { type: 'image', asset: 'document' },
              { type: 'image', asset: 'kitchen' },
              { type: 'image', asset: 'missing' },
              { type: 'graph', state: 'base', focus: ['main'] },
              { type: 'text', text: 'A line.' },
            ],
          },
        ],
      },
    ],
  };

  it('resolves built-in, image, missing, graph, and text elements', () => {
    const resolved = resolveVisual(visual, { assets, assetBase: '/visuals/' });
    const stage = resolved.chapters[0].scenes[0].stage;

    expect(stage[0]?.assetSvg).toContain('<svg');
    expect(stage[1]?.assetSrc).toBe('/visuals/assets/kitchen/kitchen.svg');
    expect(stage[2]?.assetSvg).toBeUndefined();
    expect(stage[2]?.assetSrc).toBeUndefined();
    expect(stage[3]?.graph?.nodes).toHaveLength(2);
    expect(stage[4]?.text).toBe('A line.');
  });

  it('renders base visual Markdown and rewrites lesson media paths', () => {
    const base = buildBaseVisual(course, intro);
    const resolved = resolveVisual(base, {
      mediaBase: '/media/sample-course/00-intro',
    });
    const scenes = resolved.chapters[0].scenes;

    expect(scenes[0]?.bodyHtml).toContain('<p>A short introduction');
    expect(scenes.find((scene) => scene.id === 'diagram')?.bodyHtml).toContain(
      '/media/sample-course/00-intro/blocks/diagram/diagram.svg',
    );
  });

  it('leaves an unknown graph state without a layout', () => {
    const resolved = resolveVisual(
      {
        ...visual,
        chapters: [
          {
            ...visual.chapters[0],
            scenes: [
              {
                id: 'scene',
                caption: 'A scene.',
                stage: [{ type: 'graph', state: 'nope' }],
              },
            ],
          },
        ],
      },
      { assets },
    );

    expect(resolved.chapters[0].scenes[0].stage[0]?.graph).toBeUndefined();
  });
});
