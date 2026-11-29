import { parse as parseYaml } from 'yaml';

export interface Frontmatter {
  data: Record<string, unknown>;
  body: string;
}

/**
 * Splits a Markdown file into YAML frontmatter and body.
 * A file without frontmatter returns an empty data object and the whole body.
 */
export function parseFrontmatter(raw: string): Frontmatter {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

  if (!text.startsWith('---\n')) {
    return { data: {}, body: text };
  }

  const end = text.indexOf('\n---', 4);
  if (end === -1) {
    return { data: {}, body: text };
  }

  const yamlText = text.slice(4, end);
  const bodyStart = text.indexOf('\n', end + 1);
  const body = bodyStart === -1 ? '' : text.slice(bodyStart + 1);
  const data = (parseYaml(yamlText) ?? {}) as Record<string, unknown>;

  return { data, body: body.replace(/^\n+/, '') };
}
