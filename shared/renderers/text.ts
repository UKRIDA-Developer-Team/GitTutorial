import MarkdownIt from 'markdown-it';
import type { Block } from './types';

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: false,
});

export interface RenderContext {
  /** URL prefix for the lesson's media, without a trailing slash. */
  mediaBase: string;
}

export function renderMarkdown(source: string): string {
  return md.render(source);
}

/**
 * Renders one block to HTML. A block without a title renders no heading, which
 * is how one-line `Idea` and `Recap` blocks appear.
 */
export function renderBlock(block: Block, context: RenderContext): string {
  const body = rewriteMediaPaths(block.body, context.mediaBase);
  const html = md.render(body);

  if (!block.title) {
    return html;
  }

  return `<h2>${escapeHtml(block.title)}</h2>\n${html}`;
}

/**
 * Turns `../media/blocks/x/y.svg` into `<mediaBase>/blocks/x/y.svg`.
 */
export function rewriteMediaPaths(body: string, mediaBase: string): string {
  const base = mediaBase.replace(/\/+$/, '');
  return body.replace(/\]\((\.\.?\/media\/[^)\s]+)\)/g, (_match, path: string) => {
    const relative = path.replace(/^\.\.?\/media\//, '');
    return `](${base}/${relative})`;
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
