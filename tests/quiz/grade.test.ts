import { describe, expect, it } from 'vitest';
import type { Question, Quiz } from '../../shared/renderers/types';
import { gradeQuestion, gradeQuiz } from '../../shared/quiz/grade';
import type { Answer } from '../../shared/quiz/types';

function question(overrides: Partial<Question> & Pick<Question, 'id' | 'type'>): Question {
  const essay = overrides.type === 'short-essay' || overrides.type === 'essay';
  return {
    prompt: 'Prompt',
    points: 1,
    grading: essay ? 'self' : 'auto',
    explanation: 'Because.',
    ...overrides,
  };
}

function quiz(questions: Question[]): Quiz {
  return {
    id: 'sample',
    course: 'sample-course',
    lesson: '00-intro',
    title: 'Sample',
    mode: 'practice',
    questions,
    file: 'sample.yaml',
  };
}

describe('gradeQuestion', () => {
  it('awards full points for an exact multiple-choice set', () => {
    const q = question({
      id: 'q',
      type: 'multiple-choice',
      options: ['A', 'B', 'C'],
      answers: [0, 2],
    });

    expect(gradeQuestion(q, { type: 'multiple-choice', selected: [2, 0] })).toMatchObject({
      status: 'correct',
      awarded: 1,
    });
  });

  it('rejects a partial multiple-choice selection', () => {
    const q = question({
      id: 'q',
      type: 'multiple-choice',
      options: ['A', 'B', 'C'],
      answers: [0, 2],
    });

    expect(gradeQuestion(q, { type: 'multiple-choice', selected: [0] })).toMatchObject({
      status: 'incorrect',
      awarded: 0,
    });
  });

  it('grades true-false and treats an untouched answer as blank', () => {
    const q = question({ id: 'q', type: 'true-false', answer: false });

    expect(gradeQuestion(q, { type: 'true-false', value: false }).status).toBe('correct');
    expect(gradeQuestion(q, { type: 'true-false', value: true }).status).toBe('incorrect');
    expect(gradeQuestion(q, { type: 'true-false', value: null }).status).toBe('blank');
  });

  it('scores fill-blank per blank and reports partial credit', () => {
    const q = question({
      id: 'q',
      type: 'fill-blank',
      points: 2,
      prompt: '{{1}} and {{2}}',
      blanks: [{ accept: ['index'] }, { accept: ['commit'] }],
    });

    const result = gradeQuestion(q, { type: 'fill-blank', values: ['Index', 'tree'] });

    expect(result.status).toBe('partial');
    expect(result.awarded).toBe(1);
    expect(result.parts).toEqual([true, false]);
  });

  it('treats an empty fill-blank answer as blank', () => {
    const q = question({
      id: 'q',
      type: 'fill-blank',
      prompt: '{{1}}',
      blanks: [{ accept: ['index'] }],
    });

    expect(gradeQuestion(q, { type: 'fill-blank', values: ['  '] }).status).toBe('blank');
  });

  it('normalizes short answers', () => {
    const q = question({ id: 'q', type: 'short-answer', accept: ['git switch -c'] });

    expect(gradeQuestion(q, { type: 'short-answer', text: '  GIT  switch -c ' }).status).toBe(
      'correct',
    );
    expect(gradeQuestion(q, { type: 'short-answer', text: 'git branch' }).status).toBe(
      'incorrect',
    );
  });

  it('scores a self-assessed essay by the rubric ticks', () => {
    const q = question({
      id: 'q',
      type: 'essay',
      points: 2,
      grading: 'self',
      model: 'A model.',
      rubric: ['One', 'Two'],
    });

    const result = gradeQuestion(q, { type: 'essay', text: 'An answer.', rubric: [true, false] });

    expect(result.status).toBe('self');
    expect(result.awarded).toBe(1);
  });

  it('keeps an assessor-graded answer pending', () => {
    const q = question({
      id: 'q',
      type: 'essay',
      grading: 'assessor',
      model: 'A model.',
      rubric: ['One'],
    });

    expect(gradeQuestion(q, { type: 'essay', text: 'An answer.', rubric: [] })).toMatchObject({
      status: 'pending',
      awarded: 0,
    });
  });

  it('returns blank when there is no answer at all', () => {
    const q = question({ id: 'q', type: 'short-answer', accept: ['yes'] });

    expect(gradeQuestion(q, undefined).status).toBe('blank');
  });
});

describe('gradeQuiz', () => {
  it('totals points, counts completed answers, and lists pending questions', () => {
    const sample = quiz([
      question({ id: 'a', type: 'true-false', answer: true }),
      question({
        id: 'b',
        type: 'essay',
        points: 2,
        grading: 'assessor',
        model: 'Model',
        rubric: ['One'],
      }),
      question({ id: 'c', type: 'short-answer', accept: ['yes'] }),
    ]);

    const answers: Record<string, Answer> = {
      a: { type: 'true-false', value: true },
      b: { type: 'essay', text: 'Long answer', rubric: [] },
      c: { type: 'short-answer', text: '' },
    };

    const result = gradeQuiz(sample, answers);

    expect(result.max).toBe(4);
    expect(result.awarded).toBe(1);
    expect(result.completed).toBe(2);
    expect(result.pending).toEqual(['b']);
    expect(result.results.map((entry) => entry.status)).toEqual(['correct', 'pending', 'blank']);
  });
});
