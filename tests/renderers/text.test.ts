import { describe, expect, it } from 'vitest';
import type { Block } from '@shared/renderers/types';
import { renderBlock, renderMarkdown, rewriteMediaPaths } from '@shared/renderers/text';

const block = (overrides: Partial<Block>): Block => ({
  id: 'sample',
  type: 'Explain',
  body: 'Body.',
  file: '01-sample.md',
  ...overrides,
});

describe('renderBlock', () => {
  it('omits the heading when a block has no title', () => {
    const html = renderBlock(block({ type: 'Idea', title: undefined }), { mediaBase: '/media/x/y' });

    expect(html).not.toContain('<h2>');
    expect(html).toContain('<p>Body.</p>');
  });

  it('renders a title as a heading', () => {
    const html = renderBlock(block({ title: 'A title' }), { mediaBase: '/media/x/y' });

    expect(html).toContain('<h2>A title</h2>');
  });

  it('renders a lower heading level for nested output', () => {
    const html = renderBlock(block({ title: 'A title' }), {
      mediaBase: '/media/x/y',
      headingLevel: 3,
    });

    expect(html).toContain('<h3>A title</h3>');
  });

  it('renders Markdown tables', () => {
    const html = renderBlock(
      block({ type: 'Commands', title: 'Commands', body: '| A | B |\n| --- | --- |\n| 1 | 2 |' }),
      { mediaBase: '/media/x/y' },
    );

    expect(html).toContain('<table>');
    expect(html).toContain('<td>1</td>');
  });

  it('does not render raw HTML from content', () => {
    const html = renderBlock(block({ body: '<script>alert(1)</script>' }), { mediaBase: '/media/x/y' });

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('escapes the title', () => {
    const html = renderBlock(block({ title: '<b>Unsafe</b>' }), { mediaBase: '/media/x/y' });

    expect(html).toContain('&lt;b&gt;Unsafe&lt;/b&gt;');
  });
});

describe('rewriteMediaPaths', () => {
  it('rewrites relative media paths to the media base', () => {
    const body = '![Alt](../media/blocks/diagram/diagram.svg)';
    const result = rewriteMediaPaths(body, '/media/git-github/00-intro');

    expect(result).toBe('![Alt](/media/git-github/00-intro/blocks/diagram/diagram.svg)');
  });

  it('leaves absolute and external paths alone', () => {
    const body = '![A](/media/x.svg) ![B](https://example.com/b.png)';

    expect(rewriteMediaPaths(body, '/media/base')).toBe(body);
  });
});

describe('renderMarkdown', () => {
  it('renders intro prose', () => {
    expect(renderMarkdown('Hello *world*.')).toContain('<em>world</em>');
  });
});
