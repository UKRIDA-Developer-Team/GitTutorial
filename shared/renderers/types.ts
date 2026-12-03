export const BLOCK_TYPES = [
  'Idea',
  'Explain',
  'Diagram',
  'Commands',
  'Example',
  'Warning',
  'Question',
  'Recap',
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];

export interface Block {
  id: string;
  type: BlockType;
  title?: string;
  body: string;
  file: string;
}

export interface Objective {
  id: string;
  description: string;
}

export interface Lesson {
  folder: string;
  title: string;
  declaredBlockIds: string[];
  blockIdsOnDisk: string[];
  blocks: Block[];
  objectives: Objective[];
  intro?: string;
}

export interface Course {
  id: string;
  lessons: Lesson[];
}

export const QUESTION_TYPES = [
  'multiple-choice',
  'true-false',
  'fill-blank',
  'short-answer',
  'short-essay',
  'essay',
] as const;

export type QuestionType = (typeof QUESTION_TYPES)[number];

export const GRADING_MODES = ['auto', 'self', 'assessor'] as const;

/** How a response becomes a score. `assessor` is reserved for server-side review. */
export type GradingMode = (typeof GRADING_MODES)[number];

export const QUIZ_MODES = ['practice', 'exam'] as const;

export type QuizMode = (typeof QUIZ_MODES)[number];

/**
 * One question. Fields are optional because the loader must be able to carry a
 * malformed file to the validator instead of throwing during the build.
 */
export interface Question {
  id: string;
  type: QuestionType;
  prompt: string;
  objective?: string;
  explanation?: string;
  points: number;
  grading: GradingMode;

  /** multiple-choice */
  options?: string[];
  answers?: number[];

  /** true-false */
  answer?: boolean;

  /** fill-blank: one entry per `{{n}}` placeholder in the prompt */
  blanks?: Array<{ accept: string[] }>;

  /** short-answer */
  accept?: string[];

  /** short-essay and essay */
  model?: string;
  rubric?: string[];
  minWords?: number;
}

export interface Quiz {
  id: string;
  course: string;
  lesson?: string;
  title: string;
  mode: QuizMode;
  questions: Question[];
  file: string;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  hint?: string;
  objective?: string;
}

export interface FlashcardDeck {
  id: string;
  course: string;
  lesson?: string;
  title: string;
  cards: Flashcard[];
  file: string;
}

export interface ContentManifest {
  courses: Course[];
  quizzes: Quiz[];
  flashcards: FlashcardDeck[];
}
