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

export interface ProgressImportResult {
  ok: boolean;
  error?: string;
  store?: ProgressStore;
}

export type ProgressImportMode = 'merge' | 'replace';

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

/** Serializes saved progress as a JSON document the learner can keep or move. */
export function exportProgressJson(): string {
  return `${JSON.stringify(loadStore(), null, 2)}\n`;
}

/**
 * Restores progress from an exported document. Merge keeps existing entries
 * and lets the imported ones win; replace discards local progress first.
 */
export function importProgressJson(
  raw: string,
  mode: ProgressImportMode = 'merge',
): ProgressImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }

  const validated = validateStore(parsed);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  const current = mode === 'merge' ? loadStore() : emptyStore();
  const store: ProgressStore = {
    version: 1,
    quizzes: { ...current.quizzes, ...validated.store.quizzes },
    flashcards: { ...current.flashcards, ...validated.store.flashcards },
  };

  saveStore(store);
  return { ok: true, store };
}

type StoreCheck = { ok: true; store: ProgressStore } | { ok: false; error: string };

function validateStore(value: unknown): StoreCheck {
  if (!isRecord(value)) {
    return { ok: false, error: 'That file does not contain a progress object.' };
  }

  if (value.version !== 1) {
    return {
      ok: false,
      error: `Unsupported progress version: ${describeVersion(value.version)}.`,
    };
  }

  const quizzes = value.quizzes ?? {};
  if (!isRecord(quizzes)) {
    return { ok: false, error: 'The quizzes section is not valid.' };
  }

  const flashcards = value.flashcards ?? {};
  if (!isRecord(flashcards)) {
    return { ok: false, error: 'The flashcards section is not valid.' };
  }

  const store = emptyStore();

  for (const entry of Object.values(quizzes)) {
    const attempt = parseQuizAttempt(entry);
    if (!attempt) {
      return { ok: false, error: 'That file contains an invalid quiz attempt.' };
    }
    store.quizzes[progressKey(attempt.course, attempt.quizId)] = attempt;
  }

  for (const entry of Object.values(flashcards)) {
    const state = parseDeckState(entry);
    if (!state) {
      return { ok: false, error: 'That file contains an invalid flashcard record.' };
    }
    store.flashcards[progressKey(state.course, state.deckId)] = state;
  }

  return { ok: true, store };
}

function parseQuizAttempt(value: unknown): StoredQuizAttempt | null {
  if (!isRecord(value)) {
    return null;
  }

  const { course, quizId, lesson, answers, awarded, max, pending, completedAt } = value;
  if (
    typeof course !== 'string' ||
    typeof quizId !== 'string' ||
    !isRecord(answers) ||
    typeof awarded !== 'number' ||
    !Number.isFinite(awarded) ||
    typeof max !== 'number' ||
    !Number.isFinite(max) ||
    !isStringArray(pending) ||
    typeof completedAt !== 'string'
  ) {
    return null;
  }

  return {
    course,
    quizId,
    ...(typeof lesson === 'string' ? { lesson } : {}),
    answers: answers as Record<string, Answer>,
    awarded,
    max,
    pending: [...pending],
    completedAt,
  };
}

function parseDeckState(value: unknown): StoredDeckState | null {
  if (!isRecord(value)) {
    return null;
  }

  const { course, deckId, lesson, known, again, updatedAt } = value;
  if (
    typeof course !== 'string' ||
    typeof deckId !== 'string' ||
    !isStringArray(known) ||
    !isStringArray(again) ||
    typeof updatedAt !== 'string'
  ) {
    return null;
  }

  return {
    course,
    deckId,
    ...(typeof lesson === 'string' ? { lesson } : {}),
    known: [...known],
    again: [...again],
    updatedAt,
  };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function describeVersion(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : 'missing';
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
