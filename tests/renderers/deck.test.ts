import { describe, expect, it } from 'vitest';
import type { Visual } from '../../shared/renderers/types';
import { BUILTIN_VISUAL_ASSETS } from '../../shared/renderers/types';
import {
  DECK_VERSION,
  deckDocumentFromResolved,
  deckDocumentFromVisual,
  deckFromVisual,
  parseDeckDocument,
  resolveDeckDocument,
  slugifyDeckId,
  type DeckDocument,
} from '../../shared/renderers/deck';
import { resolveVisual } from '../../shared/renderers/visual';

const visual: Visual = {
  id: 'demo-story',
  course: 'git-github',
  kind: 'story',
  title: 'Demo story',
  metaphor: 'kitchen',
  objectives: ['git.branching.head'],
  lessons: ['00-intro'],
  states: [
    {
      id: 'one',
      commits: [{ id: 'c1', parents: [] }],
      branches: [{ name: 'main', at: 'c1' }],
      head: 'main',
    },
  ],
  chapters: [
    {
      id: 'chapter-one',
      title: 'Chapter one',
      lesson: '00-intro',
      scenes: [
        {
          id: 'first',
          caption: 'The first scene',
          aside: 'Monday',
          body: 'A **bold** start.',
          stage: [
            { type: 'image', asset: 'document', label: 'report.docx' },
            { type: 'graph', state: 'one' },
          ],
        },
        {
          id: 'second',
          caption: 'The second scene',
          command: 'git status',
          output: '',
          stage: [],
        },
      ],
    },
  ],
};

function resolvedVisual() {
  return resolveVisual(visual, { assets: BUILTIN_VISUAL_ASSETS, assetBase: '/visuals' });
}

function document(): DeckDocument {
  return {
    version: DECK_VERSION,
    id: 'demo-deck',
    course: 'git-github',
    kind: 'deck',
    title: 'Demo deck',
    states: visual.states,
    slides: [
      {
        id: 'one',
        chapter: 'Chapter one',
        caption: 'First slide',
        notes: 'Say hello.',
        body: 'A **bold** slide.',
        stage: [{ type: 'image', asset: 'document', label: 'Slide art' }],
      },
      {
        id: 'two',
        chapter: 'Chapter one',
        caption: 'Second slide',
        stage: [{ type: 'graph', state: 'one', focus: ['main'] }],
      },
    ],
    revision: 2,
    updatedAt: '2026-12-07T00:00:00.000Z',
  };
}

describe('deckFromVisual', () => {
  it('flattens chapters into one slide per scene', () => {
    const deck = deckFromVisual(resolvedVisual());

    expect(deck.id).toBe('demo-story');
    expect(deck.kind).toBe('deck');
    expect(deck.slides.map((slide) => slide.id)).toEqual(['first', 'second']);
    expect(deck.slides[0].chapter).toBe('Chapter one');
    expect(deck.slides[0].lesson).toBe('00-intro');
    expect(deck.slides[0].notes).toBe('');
    expect(deck.source).toEqual({
      type: 'visual',
      visualId: 'demo-story',
      visualKind: 'story',
    });
  });

  it('keeps resolved stage data and Markdown HTML', () => {
    const [first, second] = deckFromVisual(resolvedVisual()).slides;

    expect(first.stage[0].assetSvg).toBeTruthy();
    expect(first.stage[0].label).toBe('report.docx');
    expect(first.stage[1].graph?.nodes).toHaveLength(1);
    expect(first.bodyHtml).toContain('<strong>');
    expect(first.body).toBe('A **bold** start.');
    expect(second.command).toBe('git status');
  });

  it('keeps states so a copied deck can resolve graph slides', () => {
    expect(deckFromVisual(resolvedVisual()).states).toEqual(visual.states);
  });
});

describe('deckDocumentFromResolved', () => {
  it('strips resolved-only fields and keeps the editable document', () => {
    const doc = deckDocumentFromResolved(deckFromVisual(resolvedVisual()));

    expect(doc.version).toBe(DECK_VERSION);
    expect(doc.slides[0].stage[0]).toEqual({
      type: 'image',
      asset: 'document',
      label: 'report.docx',
      state: undefined,
      focus: undefined,
      text: undefined,
      title: undefined,
      tone: undefined,
    });
    expect(doc.slides[0].stage[0]).not.toHaveProperty('assetSvg');
    expect(doc.slides[0].stage[1]).not.toHaveProperty('graph');
    expect(doc.states).toEqual(visual.states);
    expect(doc.revision).toBe(0);
  });

  it('carries a custom draft id and update time', () => {
    const doc = deckDocumentFromResolved(deckFromVisual(resolvedVisual()), {
      id: 'git-github-demo-story',
      updatedAt: '2026-12-07T12:00:00.000Z',
    });

    expect(doc.id).toBe('git-github-demo-story');
    expect(doc.updatedAt).toBe('2026-12-07T12:00:00.000Z');
  });
});

describe('deckDocumentFromVisual', () => {
  it('copies raw visual stages and states without resolving them', () => {
    const doc = deckDocumentFromVisual(visual);

    expect(doc.states).toEqual(visual.states);
    expect(doc.slides[0].stage[0]).toEqual({
      type: 'image',
      asset: 'document',
      label: 'report.docx',
      state: undefined,
      focus: undefined,
      text: undefined,
      title: undefined,
      tone: undefined,
    });
    expect(doc.slides[1].command).toBe('git status');
  });
});

describe('resolveDeckDocument', () => {
  it('resolves stages, graph states, and Markdown bodies', () => {
    const resolved = resolveDeckDocument(document(), {
      assets: BUILTIN_VISUAL_ASSETS,
      assetBase: '/visuals',
      file: 'designs/git-github/demo-deck.json',
    });

    expect(resolved.slides).toHaveLength(2);
    expect(resolved.slides[0].caption).toBe('First slide');
    expect(resolved.slides[0].bodyHtml).toContain('<strong>bold</strong>');
    expect(resolved.slides[0].stage[0].assetSvg).toBeTruthy();
    expect(resolved.slides[1].stage[0].graph?.nodes.map((node) => node.id)).toEqual(['c1']);
    expect(resolved.source).toEqual({
      type: 'document',
      file: 'designs/git-github/demo-deck.json',
    });
    expect(resolved.revision).toBe(2);
  });

  it('falls back to the deck title when a slide has no chapter', () => {
    const doc = document();
    doc.slides[0].chapter = undefined;

    expect(resolveDeckDocument(doc).slides[0].chapter).toBe('Demo deck');
  });

  it('uses the design asset base for design-owned images', () => {
    const doc = document();
    doc.slides[0].stage = [{ type: 'image', asset: 'mark' }];

    const resolved = resolveDeckDocument(doc, {
      assets: [
        {
          id: 'mark',
          kind: 'image',
          alt: 'A mark.',
          file: 'mark.svg',
          origin: 'authored',
          storage: 'repo',
          source: 'designs',
        },
      ],
      assetBase: '/visuals',
      designAssetBase: '/designs',
    });

    expect(resolved.slides[0].stage[0].assetSrc).toBe('/designs/assets/mark/mark.svg');
  });

  it('resolves a flat uploaded design image', () => {
    const doc = document();
    doc.slides[0].stage = [{ type: 'image', asset: 'upload' }];

    const resolved = resolveDeckDocument(doc, {
      assets: [
        {
          id: 'upload',
          kind: 'image',
          alt: 'An upload.',
          file: 'upload.svg',
          origin: 'uploaded',
          storage: 'repo',
          source: 'designs',
          flat: true,
        },
      ],
      designAssetBase: '/designs',
    });

    expect(resolved.slides[0].stage[0].assetSrc).toBe('/designs/assets/upload.svg');
  });
});

describe('parseDeckDocument', () => {
  it('parses a complete document', () => {
    const result = parseDeckDocument(document());

    expect(result.issues).toEqual([]);
    expect(result.deck?.id).toBe('demo-deck');
    expect(result.deck?.slides).toHaveLength(2);
    expect(result.deck?.slides[0].notes).toBe('Say hello.');
    expect(result.deck?.states).toEqual(visual.states);
  });

  it('accepts a deck without optional fields', () => {
    const result = parseDeckDocument({
      version: DECK_VERSION,
      id: 'minimal',
      course: 'git-github',
      title: 'Minimal',
      slides: [{ id: 'one', caption: 'One', stage: [] }],
    });

    expect(result.issues).toEqual([]);
    expect(result.deck?.metaphor).toBeUndefined();
    expect(result.deck?.slides[0].chapter).toBeUndefined();
  });

  it('reports a missing slides array without throwing', () => {
    const result = parseDeckDocument({ id: 'broken', course: 'git-github', title: 'Broken' });

    expect(result.deck).toBeUndefined();
    expect(result.issues).toContain('Deck is missing a slides array.');
  });

  it('drops unknown element types and reports them', () => {
    const result = parseDeckDocument({
      ...document(),
      slides: [
        {
          id: 'one',
          caption: 'One',
          stage: [{ type: 'video' }, { type: 'text', title: 'Kept' }],
        },
      ],
    });

    expect(result.deck?.slides[0].stage).toHaveLength(1);
    expect(result.deck?.slides[0].stage[0].title).toBe('Kept');
    expect(result.issues.some((issue) => issue.includes('unknown type "video"'))).toBe(true);
  });

  it('makes duplicate slide ids unique', () => {
    const result = parseDeckDocument({
      ...document(),
      slides: [
        { id: 'same', caption: 'One', stage: [] },
        { id: 'same', caption: 'Two', stage: [] },
      ],
    });

    expect(result.deck?.slides.map((slide) => slide.id)).toEqual(['same', 'same-2']);
  });

  it('warns about an unsupported version but still reads the deck', () => {
    const result = parseDeckDocument({ ...document(), version: 99 });

    expect(result.deck).toBeDefined();
    expect(result.issues.some((issue) => issue.includes('Unsupported deck version'))).toBe(true);
  });

  it('rejects values that are not objects', () => {
    expect(parseDeckDocument(null).deck).toBeUndefined();
    expect(parseDeckDocument('deck').issues).toEqual(['Deck must be a JSON object.']);
  });
});

describe('slugifyDeckId', () => {
  it('makes a file-safe id', () => {
    expect(slugifyDeckId('Git Hub: Branches & HEAD')).toBe('git-hub-branches-head');
    expect(slugifyDeckId('!!!')).toBe('untitled-deck');
  });
});
