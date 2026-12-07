import { describe, expect, it } from 'vitest';
import { validateContent } from '../../scripts/content/validate';

const codes = (root: string) => validateContent(root).issues.map((issue) => issue.code);

describe('validateContent', () => {
  it('accepts a valid course', () => {
    const result = validateContent('tests/fixtures/valid');

    expect(result.courses).toBe(1);
    expect(result.lessons).toBe(2);
    expect(result.issues.filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('treats missing content as valid', () => {
    const result = validateContent('tests/fixtures/does-not-exist');

    expect(result.courses).toBe(0);
    expect(result.issues).toEqual([]);
  });

  it('reports undeclared and missing blocks', () => {
    expect(codes('tests/fixtures/broken')).toEqual(
      expect.arrayContaining(['block-undeclared', 'block-missing']),
    );
  });

  it('reports invalid block types and titles', () => {
    expect(codes('tests/fixtures/broken')).toEqual(
      expect.arrayContaining(['block-type', 'block-title']),
    );
  });

  it('does not flag a title that merely contains a word from the block ID', () => {
    const result = validateContent('tests/fixtures/valid');
    const titles = result.issues.filter((issue) => issue.code === 'block-title');

    expect(titles).toEqual([]);
  });

  it('reports diagrams without images and images without alt text', () => {
    expect(codes('tests/fixtures/broken')).toEqual(
      expect.arrayContaining(['diagram-image', 'media-alt']),
    );
  });

  it('reports invalid and duplicate objectives', () => {
    expect(codes('tests/fixtures/broken')).toEqual(
      expect.arrayContaining(['objective-id', 'objective-duplicate']),
    );
  });

  it('reports a missing required Explain block', () => {
    expect(codes('tests/fixtures/missing-explain')).toContain('required-explain');
  });

  it('reports a missing required Idea block', () => {
    expect(codes('tests/fixtures/missing-idea')).toContain('required-idea');
  });
});

describe('validateContent visuals', () => {
  const root = 'tests/fixtures/valid';
  const visuals = 'tests/fixtures/visual-fixtures';
  const broken = 'tests/fixtures/visual-broken';

  it('accepts valid lesson, graph, and story visuals', () => {
    const result = validateContent(root, { visuals });

    expect(result.visuals).toBe(3);
    expect(result.visualAssets).toBe(10);
    expect(result.issues.filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('reports broken visual structure, states, and assets', () => {
    const codes = validateContent(root, { visuals: broken }).issues.map((issue) => issue.code);

    expect(codes).toEqual(
      expect.arrayContaining([
        'visual-kind-base',
        'visual-objective-unknown',
        'visual-chapter-id',
        'visual-chapter-title',
        'visual-chapter-lesson-unknown',
        'visual-scene-caption',
        'visual-scene-duplicate',
        'visual-element-type',
        'visual-element-text',
        'visual-element-asset-unknown',
        'visual-element-state-unknown',
        'visual-state-cycle',
        'visual-commit-duplicate',
        'visual-commit-parent',
        'visual-ref-target',
        'visual-ref-duplicate',
        'visual-head-unknown',
        'visual-asset-alt',
        'visual-asset-missing',
        'visual-asset-origin',
        'visual-asset-storage-db',
      ]),
    );
  });
});

describe('validateContent designs', () => {
  const root = 'tests/fixtures/valid';

  it('accepts a valid repo-authored deck', () => {
    const result = validateContent(root, { designs: 'tests/fixtures/design-valid' });

    expect(result.decks).toBe(1);
    expect(result.issues.filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('reports broken deck structure, refs, and assets', () => {
    const codes = validateContent(root, { designs: 'tests/fixtures/design-broken' }).issues.map(
      (issue) => issue.code,
    );

    expect(codes).toEqual(
      expect.arrayContaining([
        'deck-id',
        'deck-route-collision',
        'deck-slide-id',
        'deck-slide-caption',
        'deck-slide-lesson',
        'deck-element-text',
        'deck-element-asset',
        'deck-element-asset-unknown',
        'deck-element-state',
        'deck-element-state-unknown',
        'deck-state-duplicate',
        'deck-state-missing',
        'deck-state-cycle',
        'deck-commit-duplicate',
        'deck-commit-parent',
        'deck-ref-duplicate',
        'deck-ref-target',
        'deck-head-unknown',
        'design-parse',
      ]),
    );
  });

  it('reports a design asset that collides with a visual asset ID', () => {
    const result = validateContent(root, {
      visuals: 'tests/fixtures/visual-fixtures',
      designs: 'tests/fixtures/design-valid',
    });

    expect(result.issues.map((issue) => issue.code)).toContain('design-asset-duplicate');
  });
});

describe('validateContent assessments', () => {  const root = 'tests/fixtures/assessments/courses';
  const codesFor = () => validateContent(root).issues.map((issue) => issue.code);

  it('counts quizzes and decks and accepts a valid artifact', () => {
    const result = validateContent(root);

    expect(result.quizzes).toBe(4);
    expect(result.flashcards).toBe(2);

    const validIssues = result.issues.filter((issue) =>
      issue.message.includes('sample-course/valid'),
    );
    expect(validIssues).toEqual([]);
  });

  it('reports standalone and missing-lesson quizzes', () => {
    expect(codesFor()).toEqual(
      expect.arrayContaining(['assessment-standalone', 'assessment-lesson']),
    );
  });

  it('reports broken quiz questions', () => {
    expect(codesFor()).toEqual(
      expect.arrayContaining([
        'question-duplicate',
        'question-type',
        'question-objective-unknown',
        'question-answer-range',
        'question-explanation',
        'question-blank-count',
        'question-blank-accept',
        'question-accept',
        'question-model',
        'question-rubric',
        'quiz-mode',
      ]),
    );
  });

  it('warns about an objective with no question', () => {
    const result = validateContent(root);
    const uncovered = result.issues.filter(
      (issue) => issue.code === 'quiz-objective-uncovered',
    );

    expect(uncovered.length).toBeGreaterThan(0);
  });

  it('reports broken flashcards', () => {
    expect(codesFor()).toEqual(
      expect.arrayContaining([
        'card-duplicate',
        'card-same',
        'card-objective-unknown',
        'card-front-duplicate',
      ]),
    );
  });
});
