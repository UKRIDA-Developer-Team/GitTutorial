import { describe, expect, it } from 'vitest';
import {
  allVisualAssets,
  loadVisualAssets,
  loadVisuals,
} from '../../scripts/content/load-visuals';

const ROOT = 'tests/fixtures/visual-fixtures';

describe('loadVisuals', () => {
  it('returns an empty list when the visuals directory is missing', () => {
    expect(loadVisuals('tests/fixtures/does-not-exist')).toEqual([]);
  });

  it('reads a lesson visual and its chapter', () => {
    const visual = loadVisuals(ROOT).find((entry) => entry.id === 'sample-visual');

    expect(visual).toBeDefined();
    expect(visual?.course).toBe('sample-course');
    expect(visual?.kind).toBe('lesson');
    expect(visual?.chapters).toHaveLength(1);
    expect(visual?.chapters[0]?.lesson).toBe('00-intro');
    expect(visual?.lessons).toEqual(['00-intro']);
    expect(visual?.chapters[0]?.scenes[0]?.stage).toEqual([
      { type: 'image', asset: 'document', state: undefined, focus: undefined, text: undefined, title: undefined, tone: undefined, label: undefined },
      { type: 'image', asset: 'kitchen', state: undefined, focus: undefined, text: undefined, title: undefined, tone: undefined, label: undefined },
    ]);
  });

  it('reads a story across lessons and derives its lesson list', () => {
    const story = loadVisuals(ROOT).find((entry) => entry.id === 'sample-story');

    expect(story?.kind).toBe('story');
    expect(story?.metaphor).toBe('cooking');
    expect(story?.chapters).toHaveLength(2);
    expect(story?.lessons).toEqual(['00-intro', '01-commands']);
  });

  it('keeps graph states for the validator and renderer to resolve', () => {
    const visual = loadVisuals(ROOT).find((entry) => entry.id === 'graph-visual');
    const state = visual?.states.find((entry) => entry.id === 'base');

    expect(state?.commits).toEqual([
      { id: 'c1', parents: [], message: 'First commit' },
      { id: 'c2', parents: ['c1'], message: 'Second commit' },
    ]);
    expect(state?.branches).toEqual([{ name: 'main', at: 'c2' }]);
    expect(state?.tags).toEqual([{ name: 'v1.0', at: 'c1' }]);
    expect(state?.head).toBe('main');
  });
});

describe('loadVisualAssets', () => {
  it('returns image assets from disk', () => {
    expect(loadVisualAssets(ROOT)).toEqual([
      {
        id: 'kitchen',
        kind: 'image',
        alt: 'A simple kitchen counter.',
        file: 'kitchen.svg',
        origin: 'authored',
        storage: 'repo',
        source: 'visuals',
        credit: 'Test fixture',
      },
    ]);
  });

  it('combines built-in primitives with image assets', () => {
    const assets = allVisualAssets(ROOT);

    expect(assets.some((asset) => asset.id === 'document' && asset.kind === 'builtin')).toBe(true);
    expect(assets.some((asset) => asset.id === 'kitchen' && asset.kind === 'image')).toBe(true);
  });
});
