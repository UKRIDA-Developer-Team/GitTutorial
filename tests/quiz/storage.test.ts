import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEY,
  clearProgress,
  emptyStore,
  loadStore,
  readQuiz,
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
});
