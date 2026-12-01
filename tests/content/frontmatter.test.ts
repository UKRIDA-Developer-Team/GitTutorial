import { describe, expect, it } from 'vitest';
import { parseFrontmatter } from '../../scripts/content/frontmatter';

describe('parseFrontmatter', () => {
  it('splits YAML frontmatter from the body', () => {
    const { data, body } = parseFrontmatter('---\ntype: Idea\ntitle: A title\n---\n\nBody text.\n');

    expect(data).toEqual({ type: 'Idea', title: 'A title' });
    expect(body).toBe('Body text.\n');
  });

  it('returns the whole file when there is no frontmatter', () => {
    const { data, body } = parseFrontmatter('Just text.\n');

    expect(data).toEqual({});
    expect(body).toBe('Just text.\n');
  });

  it('normalizes CRLF line endings', () => {
    const { data, body } = parseFrontmatter('---\r\ntype: Recap\r\n---\r\n\r\nDone.\r\n');

    expect(data).toEqual({ type: 'Recap' });
    expect(body).toBe('Done.\n');
  });

  it('handles frontmatter with no body', () => {
    const { data, body } = parseFrontmatter('---\ntype: Idea\n---');

    expect(data).toEqual({ type: 'Idea' });
    expect(body).toBe('');
  });
});
