import type { Question, QuestionType } from '../renderers/types';

/**
 * A learner's response to one question. The `type` discriminator mirrors the
 * question, so a stored attempt can be rendered again without the quiz file.
 */
export type Answer =
  | { type: 'multiple-choice'; selected: number[] }
  | { type: 'true-false'; value: boolean | null }
  | { type: 'fill-blank'; values: string[] }
  | { type: 'short-answer'; text: string }
  | { type: 'short-essay'; text: string; rubric: boolean[] }
  | { type: 'essay'; text: string; rubric: boolean[] };

export type QuestionStatus = 'correct' | 'partial' | 'incorrect' | 'self' | 'pending' | 'blank';

export interface QuestionResult {
  id: string;
  status: QuestionStatus;
  awarded: number;
  max: number;
  /** Per-blank or per-option correctness, when the type has parts. */
  parts?: boolean[];
}

export interface QuizResult {
  results: QuestionResult[];
  awarded: number;
  max: number;
  pending: string[];
  completed: number;
  total: number;
}

export function emptyAnswer(question: Question): Answer {
  switch (question.type) {
    case 'multiple-choice':
      return { type: 'multiple-choice', selected: [] };
    case 'true-false':
      return { type: 'true-false', value: null };
    case 'fill-blank':
      return { type: 'fill-blank', values: (question.blanks ?? []).map(() => '') };
    case 'short-answer':
      return { type: 'short-answer', text: '' };
    case 'short-essay':
      return { type: 'short-essay', text: '', rubric: (question.rubric ?? []).map(() => false) };
    case 'essay':
      return { type: 'essay', text: '', rubric: (question.rubric ?? []).map(() => false) };
    default:
      return { type: question.type as QuestionType, text: '' } as Answer;
  }
}
