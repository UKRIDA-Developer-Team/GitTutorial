import type { Answer } from './types';

export const STORAGE_KEY = 'gittutorial:progress:v1';

export interface StoredQuizAttempt {
  course: string;
  quizId: string;
  lesson?: string;
  answers: Record<string, Answer>;
  awarded: number;
  max: number;
  pending: string[];
  completedAt: string;
}

export interface StoredDeckState {
  course: string;
  deckId: string;
  lesson?: string;
  known: string[];
  again: string[];
  updatedAt: string;
}

export interface ProgressStore {
  version: 1;
  quizzes: Record<string, StoredQuizAttempt>;
  flashcards: Record<string, StoredDeckState>;
}

export function emptyStore(): ProgressStore {
  return { version: 1, quizzes: {}, flashcards: {} };
}

export function progressKey(course: string, id: string): string {
  return `${course}/${id}`;
}

/** `localStorage` is absent during SSR and may throw in privacy mode. */
function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadStore(): ProgressStore {
  const target = storage();
  if (!target) {
    return emptyStore();
  }

  try {
    const raw = target.getItem(STORAGE_KEY);
    if (!raw) {
      return emptyStore();
    }
    return parseStore(JSON.parse(raw));
  } catch {
    return emptyStore();
  }
}

export function saveStore(store: ProgressStore): void {
  const target = storage();
  if (!target) {
    return;
  }

  try {
    target.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Quota or privacy mode: progress is a convenience, not a requirement.
  }
}

export function readQuiz(course: string, quizId: string): StoredQuizAttempt | undefined {
  return loadStore().quizzes[progressKey(course, quizId)];
}

export function writeQuiz(attempt: StoredQuizAttempt): void {
  const store = loadStore();
  store.quizzes[progressKey(attempt.course, attempt.quizId)] = attempt;
  saveStore(store);
}

export function readDeck(course: string, deckId: string): StoredDeckState | undefined {
  return loadStore().flashcards[progressKey(course, deckId)];
}

export function writeDeck(state: StoredDeckState): void {
  const store = loadStore();
  store.flashcards[progressKey(state.course, state.deckId)] = state;
  saveStore(store);
}

export function clearProgress(): void {
  const target = storage();
  if (!target) {
    return;
  }
  try {
    target.removeItem(STORAGE_KEY);
  } catch {
    // Ignore.
  }
}

function parseStore(value: unknown): ProgressStore {
  if (!isRecord(value) || value.version !== 1) {
    return emptyStore();
  }

  return {
    version: 1,
    quizzes: isRecord(value.quizzes) ? (value.quizzes as ProgressStore['quizzes']) : {},
    flashcards: isRecord(value.flashcards)
      ? (value.flashcards as ProgressStore['flashcards'])
      : {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
