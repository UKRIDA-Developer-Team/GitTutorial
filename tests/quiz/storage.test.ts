import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEY,
  clearProgress,
  emptyStore,
  exportProgressJson,
  importProgressJson,
  loadStore,
  readDeck,
  readQuiz,
  writeDeck,
  writeQuiz,
} from '../../shared/quiz/storage';

function installStorage() {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    clear: () => data.clear(),
    key: (index: number) => [...data.keys()][index] ?? null,
    get length() {
      return data.size;
    },
  } as Storage;

  vi.stubGlobal('localStorage', storage);
  return data;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('progress storage', () => {
  it('returns an empty store when nothing is saved', () => {
    installStorage();

    expect(loadStore()).toEqual(emptyStore());
  });

  it('round-trips a quiz attempt', () => {
    installStorage();

    writeQuiz({
      course: 'sample-course',
      quizId: 'sample',
      lesson: '00-intro',
      answers: { q: { type: 'true-false', value: true } },
      awarded: 1,
      max: 1,
      pending: [],
      completedAt: '2026-01-01T00:00:00.000Z',
    });

    expect(readQuiz('sample-course', 'sample')?.awarded).toBe(1);
    expect(loadStore().quizzes['sample-course/sample'].lesson).toBe('00-intro');
  });

  it('ignores corrupt JSON', () => {
    const data = installStorage();
    data.set(STORAGE_KEY, '{not json');

    expect(loadStore()).toEqual(emptyStore());
  });

  it('ignores a store from an unknown version', () => {
    const data = installStorage();
    data.set(STORAGE_KEY, JSON.stringify({ version: 2, quizzes: {}, flashcards: {} }));

    expect(loadStore()).toEqual(emptyStore());
  });

  it('does nothing when localStorage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined);

    expect(loadStore()).toEqual(emptyStore());
    expect(() =>
      writeQuiz({
        course: 'sample-course',
        quizId: 'sample',
        answers: {},
        awarded: 0,
        max: 0,
        pending: [],
        completedAt: '2026-01-01T00:00:00.000Z',
      }),
    ).not.toThrow();
  });

  it('clears saved progress', () => {
    const data = installStorage();
    data.set(STORAGE_KEY, JSON.stringify(emptyStore()));

    clearProgress();

    expect(data.has(STORAGE_KEY)).toBe(false);
  });

  it('exports and restores a full store', () => {
    installStorage();

    writeQuiz(attempt());
    writeDeck({
      course: 'sample-course',
      deckId: 'sample-deck',
      lesson: '00-intro',
      known: ['card-1'],
      again: ['card-2'],
      updatedAt: '2026-01-02T00:00:00.000Z',
    });

    const exported = exportProgressJson();
    expect(exported.endsWith('\n')).toBe(true);

    clearProgress();
    expect(loadStore()).toEqual(emptyStore());

    const result = importProgressJson(exported, 'replace');

    expect(result.ok).toBe(true);
    expect(readQuiz('sample-course', 'sample')?.answers).toEqual({
      q: { type: 'true-false', value: true },
    });
    expect(readDeck('sample-course', 'sample-deck')?.known).toEqual(['card-1']);
  });

  it('rejects malformed JSON', () => {
    installStorage();

    const result = importProgressJson('{not json');

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not valid JSON/);
  });

  it('rejects a store from an unknown version', () => {
    installStorage();
    writeQuiz(attempt());

    const result = importProgressJson(
      JSON.stringify({ version: 2, quizzes: {}, flashcards: {} }),
      'replace',
    );

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Unsupported progress version: 2/);
    expect(readQuiz('sample-course', 'sample')).toBeDefined();
  });

  it('ignores unknown keys and fields when importing', () => {
    installStorage();

    const document = {
      version: 1,
      exportedAt: '2026-01-03T00:00:00.000Z',
      quizzes: {
        'sample-course/sample': {
          ...attempt(),
          extra: 'ignored',
        },
      },
      flashcards: {},
    };

    const result = importProgressJson(JSON.stringify(document), 'replace');

    expect(result.ok).toBe(true);
    expect(readQuiz('sample-course', 'sample')?.awarded).toBe(1);
    expect(
      (readQuiz('sample-course', 'sample') as unknown as Record<string, unknown>).extra,
    ).toBeUndefined();
  });

  it('merges imported progress over local entries', () => {
    installStorage();
    writeQuiz(attempt());
    writeDeck({
      course: 'sample-course',
      deckId: 'sample-deck',
      known: ['old'],
      again: [],
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    const imported = {
      version: 1,
      quizzes: {},
      flashcards: {
        'sample-course/sample-deck': {
          course: 'sample-course',
          deckId: 'sample-deck',
          known: ['new'],
          again: [],
          updatedAt: '2026-01-04T00:00:00.000Z',
        },
      },
    };

    const result = importProgressJson(JSON.stringify(imported));

    expect(result.ok).toBe(true);
    expect(readQuiz('sample-course', 'sample')).toBeDefined();
    expect(readDeck('sample-course', 'sample-deck')?.known).toEqual(['new']);
  });

  it('rejects an invalid entry', () => {
    installStorage();

    const result = importProgressJson(
      JSON.stringify({
        version: 1,
        quizzes: { 'sample-course/sample': { course: 'sample-course' } },
        flashcards: {},
      }),
      'replace',
    );

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/invalid quiz attempt/);
  });
});

function attempt() {
  return {
    course: 'sample-course',
    quizId: 'sample',
    lesson: '00-intro',
    answers: { q: { type: 'true-false' as const, value: true } },
    awarded: 1,
    max: 1,
    pending: [],
    completedAt: '2026-01-01T00:00:00.000Z',
  };
}
