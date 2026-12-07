import { describe, expect, it } from 'vitest';
import { loadDesigns } from '../../scripts/content/load-designs';

describe('loadDesigns', () => {
  it('reads repo decks and design assets, and reports broken JSON', () => {
    const result = loadDesigns('tests/fixtures/design-fixtures');

    expect(result.decks).toHaveLength(1);
    expect(result.decks[0].file).toBe('git-github/sample-deck.json');
    expect(result.decks[0].document.id).toBe('sample-deck');
    expect(result.decks[0].document.slides).toHaveLength(1);

    expect(result.assets).toEqual([
      {
        id: 'mark',
        kind: 'image',
        alt: 'A mark used in a fixture deck.',
        file: 'mark.svg',
        origin: 'authored',
        storage: 'repo',
        source: 'designs',
        credit: undefined,
      },
      {
        id: 'upload',
        kind: 'image',
        alt: 'upload.svg',
        file: 'upload.svg',
        origin: 'uploaded',
        storage: 'repo',
        source: 'designs',
        flat: true,
      },
    ]);

    expect(result.issues).toEqual(['designs/git-github/broken.json: not valid JSON.']);
  });

  it('treats a missing designs folder as empty content', () => {
    expect(loadDesigns('tests/fixtures/does-not-exist')).toEqual({
      decks: [],
      assets: [],
      issues: [],
    });
  });
});
