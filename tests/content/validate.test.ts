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
