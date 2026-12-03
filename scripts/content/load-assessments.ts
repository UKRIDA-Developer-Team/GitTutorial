import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { GRADING_MODES } from '../../shared/renderers/types';
import type {
  Flashcard,
  FlashcardDeck,
  GradingMode,
  Question,
  Quiz,
  QuizMode,
} from '../../shared/renderers/types';

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const strings = (value: unknown): string[] | undefined =>
  Array.isArray(value) ? value.map((entry) => String(entry)) : undefined;

/** Essays default to self-assessment; every other type is graded automatically. */
export function defaultGrading(type: string): GradingMode {
  return type === 'short-essay' || type === 'essay' ? 'self' : 'auto';
}

export function assessmentFileId(file: string): string {
  return file.replace(/\.ya?ml$/i, '');
}

/**
 * Reads `quizzes/<course>/<id>.yaml`. A missing or empty folder yields an empty
 * list: assessments are optional input, like courses.
 */
export function loadQuizzes(root = process.env.QUIZ_DIR ?? 'quizzes'): Quiz[] {
  return loadArtifacts(root, (course, id, file, raw) => ({
    id,
    course,
    lesson: text(raw.lesson),
    title: text(raw.title) ?? id,
    mode: normalizeMode(raw.mode),
    questions: Array.isArray(raw.questions) ? raw.questions.map(toQuestion) : [],
    file,
  }));
}

/** Reads `flashcards/<course>/<id>.yaml`. */
export function loadFlashcards(
  root = process.env.FLASHCARD_DIR ?? 'flashcards',
): FlashcardDeck[] {
  return loadArtifacts(root, (course, id, file, raw) => ({
    id,
    course,
    lesson: text(raw.lesson),
    title: text(raw.title) ?? id,
    cards: Array.isArray(raw.cards) ? raw.cards.map(toCard) : [],
    file,
  }));
}

function loadArtifacts<T>(
  root: string,
  build: (course: string, id: string, file: string, raw: Raw) => T,
): T[] {
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return [];
  }

  const artifacts: T[] = [];

  for (const course of courseFolders(root)) {
    const courseDir = join(root, course);

    for (const file of yamlFiles(courseDir)) {
      const parsed = (parseYaml(readFileSync(join(courseDir, file), 'utf8')) ?? {}) as unknown;
      artifacts.push(build(course, assessmentFileId(file), file, isRecord(parsed) ? parsed : {}));
    }
  }

  return artifacts;
}

function courseFolders(root: string): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

function yamlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.ya?ml$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

function normalizeMode(value: unknown): QuizMode {
  return (typeof value === 'string' && value.trim() ? value.trim() : 'practice') as QuizMode;
}

function toQuestion(raw: unknown): Question {
  const value: Raw = isRecord(raw) ? raw : {};
  const type = String(value.type ?? '');

  return {
    id: String(value.id ?? ''),
    type: type as Question['type'],
    prompt: String(value.prompt ?? '').trim(),
    objective: text(value.objective),
    explanation: text(value.explanation),
    points: typeof value.points === 'number' ? value.points : 1,
    grading: GRADING_MODES.includes(value.grading as GradingMode)
      ? (value.grading as GradingMode)
      : defaultGrading(type),
    options: strings(value.options),
    answers: Array.isArray(value.answers) ? value.answers.map(Number) : undefined,
    answer: typeof value.answer === 'boolean' ? value.answer : undefined,
    blanks: Array.isArray(value.blanks)
      ? value.blanks.map((blank) => ({
          accept: isRecord(blank) ? (strings(blank.accept) ?? []) : [],
        }))
      : undefined,
    accept: strings(value.accept),
    model: text(value.model),
    rubric: strings(value.rubric),
    minWords: typeof value.minWords === 'number' ? value.minWords : undefined,
  };
}

function toCard(raw: unknown): Flashcard {
  const value: Raw = isRecord(raw) ? raw : {};

  return {
    id: String(value.id ?? ''),
    front: String(value.front ?? '').trim(),
    back: String(value.back ?? '').trim(),
    hint: text(value.hint),
    objective: text(value.objective),
  };
}
