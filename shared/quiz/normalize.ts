/**
 * Text comparison for automatically graded answers. Git answers tolerate
 * spacing, case, surrounding punctuation, and typographic dashes, because a
 * learner should not lose a point for writing `git  switch -c` instead of
 * `git switch -c`.
 */

const DASHES = /[\u2010-\u2015\u2212]/g;
const SMART_QUOTES = /[\u2018\u2019\u201c\u201d]/g;

export function normalizeAnswer(value: string): string {
  return value
    .replace(DASHES, '-')
    .replace(SMART_QUOTES, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[`"'([{]+/, '')
    .replace(/[`"')\]}.,;:!?]+$/, '')
    .toLowerCase()
    .replace(/^(?:the|a|an)\s+/, '');
}

/** True when `value` matches any accepted form. */
export function matchesAny(value: string, accepted: readonly string[]): boolean {
  const normalized = normalizeAnswer(value);
  return accepted.some((candidate) => normalizeAnswer(candidate) === normalized);
}

export function wordCount(value: string): number {
  return value.trim() ? value.trim().split(/\s+/).length : 0;
}
