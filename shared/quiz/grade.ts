import type { Question, Quiz } from '../renderers/types';
import { matchesAny } from './normalize';
import type { Answer, QuestionResult, QuizResult } from './types';

/**
 * Grades one answer. The function is pure: the UI stores the response and this
 * returns what to show. `assessor` questions are always pending, which is the
 * seam a server-side grader fills later.
 */
export function gradeQuestion(question: Question, answer: Answer | undefined): QuestionResult {
  const max = question.points;
  const base = { id: question.id, max };

  if (question.grading === 'assessor') {
    return { ...base, status: 'pending', awarded: 0 };
  }

  if (!answer) {
    return { ...base, status: 'blank', awarded: 0 };
  }

  switch (answer.type) {
    case 'multiple-choice': {
      const expected = [...(question.answers ?? [])].sort((a, b) => a - b);
      const selected = [...answer.selected].sort((a, b) => a - b);
      const correct = expected.length === selected.length && expected.every((value, i) => value === selected[i]);
      return { ...base, status: correct ? 'correct' : 'incorrect', awarded: correct ? max : 0 };
    }

    case 'true-false': {
      if (answer.value === null) {
        return { ...base, status: 'blank', awarded: 0 };
      }
      const correct = answer.value === question.answer;
      return { ...base, status: correct ? 'correct' : 'incorrect', awarded: correct ? max : 0 };
    }

    case 'fill-blank': {
      const blanks = question.blanks ?? [];
      const parts = blanks.map((blank, index) =>
        matchesAny(answer.values[index] ?? '', blank.accept),
      );
      const correct = parts.filter(Boolean).length;

      if (blanks.every((_, index) => !(answer.values[index] ?? '').trim())) {
        return { ...base, status: 'blank', awarded: 0, parts };
      }

      return {
        ...base,
        status: correct === blanks.length ? 'correct' : correct === 0 ? 'incorrect' : 'partial',
        awarded: blanks.length === 0 ? 0 : (max * correct) / blanks.length,
        parts,
      };
    }

    case 'short-answer': {
      if (!answer.text.trim()) {
        return { ...base, status: 'blank', awarded: 0 };
      }
      const correct = matchesAny(answer.text, question.accept ?? []);
      return { ...base, status: correct ? 'correct' : 'incorrect', awarded: correct ? max : 0 };
    }

    case 'short-essay':
    case 'essay': {
      if (!answer.text.trim()) {
        return { ...base, status: 'blank', awarded: 0 };
      }

      if (question.grading !== 'self') {
        return { ...base, status: 'pending', awarded: 0 };
      }

      const rubric = question.rubric ?? [];
      const ticked = answer.rubric.filter(Boolean).length;
      return {
        ...base,
        status: 'self',
        awarded: rubric.length === 0 ? 0 : (max * ticked) / rubric.length,
      };
    }

    default:
      return { ...base, status: 'incorrect', awarded: 0 };
  }
}

export function gradeQuiz(quiz: Quiz, answers: Record<string, Answer>): QuizResult {
  const results = quiz.questions.map((question) => gradeQuestion(question, answers[question.id]));
  const awarded = results.reduce((total, result) => total + result.awarded, 0);
  const max = results.reduce((total, result) => total + result.max, 0);
  const pending = results.filter((result) => result.status === 'pending').map((result) => result.id);

  return {
    results,
    awarded,
    max,
    pending,
    completed: results.filter((result) => result.status !== 'blank').length,
    total: results.length,
  };
}

export function isCorrect(result: QuestionResult): boolean {
  return result.status === 'correct';
}
