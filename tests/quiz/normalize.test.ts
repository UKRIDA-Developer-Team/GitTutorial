import { describe, expect, it } from 'vitest';
import { matchesAny, normalizeAnswer, wordCount } from '../../shared/quiz/normalize';

describe('normalizeAnswer', () => {
  it('ignores case and extra whitespace', () => {
    expect(normalizeAnswer('  Git   SWITCH   -c  ')).toBe('git switch -c');
  });

  it('strips surrounding punctuation and backticks', () => {
    expect(normalizeAnswer('`git status`.')).toBe('git status');
  });

  it('normalizes typographic dashes and quotes', () => {
    expect(normalizeAnswer('git switch \u2013c')).toBe('git switch -c');
    expect(normalizeAnswer('\u201cdetached\u201d')).toBe('detached');
  });
});

describe('matchesAny', () => {
  it('matches any accepted form after normalization', () => {
    expect(matchesAny('The Staging Area', ['index', 'staging area'])).toBe(true);
    expect(matchesAny('git checkout -b', ['git switch -c', 'git checkout -b'])).toBe(true);
  });

  it('rejects a different answer', () => {
    expect(matchesAny('working tree', ['index', 'staging area'])).toBe(false);
  });
});

describe('wordCount', () => {
  it('counts words and treats blank text as zero', () => {
    expect(wordCount('one two three')).toBe(3);
    expect(wordCount('   ')).toBe(0);
  });
});
