import { describe, expect, it } from 'vitest';
import { loadFlashcards, loadQuizzes } from '../../scripts/content/load-assessments';

const QUIZ_ROOT = 'tests/fixtures/assessments/quizzes';
const DECK_ROOT = 'tests/fixtures/assessments/flashcards';

describe('loadQuizzes', () => {
  it('returns an empty list when the quiz directory is missing', () => {
    expect(loadQuizzes('tests/fixtures/does-not-exist')).toEqual([]);
  });

  it('reads a dependent quiz and its questions', () => {
    const quiz = loadQuizzes(QUIZ_ROOT).find((entry) => entry.id === 'valid');

    expect(quiz).toBeDefined();
    expect(quiz?.course).toBe('sample-course');
    expect(quiz?.lesson).toBe('00-intro');
    expect(quiz?.mode).toBe('practice');
    expect(quiz?.questions).toHaveLength(6);
  });

  it('defaults grading by question type and points to one', () => {
    const quiz = loadQuizzes(QUIZ_ROOT).find((entry) => entry.id === 'valid');
    const byId = new Map(quiz?.questions.map((question) => [question.id, question]));

    expect(byId.get('choice')?.grading).toBe('auto');
    expect(byId.get('mini')?.grading).toBe('self');
    expect(byId.get('long')?.grading).toBe('self');
    expect(byId.get('mini')?.points).toBe(1);
    expect(byId.get('mini')?.minWords).toBe(5);
    expect(byId.get('blank')?.blanks).toEqual([{ accept: ['a'] }, { accept: ['b'] }]);
  });

  it('keeps a quiz without a lesson so the validator can report it', () => {
    const quiz = loadQuizzes(QUIZ_ROOT).find((entry) => entry.id === 'standalone');

    expect(quiz?.lesson).toBeUndefined();
  });
});

describe('loadFlashcards', () => {
  it('returns an empty list when the deck directory is missing', () => {
    expect(loadFlashcards('tests/fixtures/does-not-exist')).toEqual([]);
  });

  it('reads a deck and its cards', () => {
    const deck = loadFlashcards(DECK_ROOT).find((entry) => entry.id === 'valid');

    expect(deck).toBeDefined();
    expect(deck?.lesson).toBe('00-intro');
    expect(deck?.cards).toEqual([
      {
        id: 'one',
        front: 'Front one',
        back: 'Back one',
        hint: undefined,
        objective: 'sample.intro.purpose',
      },
      {
        id: 'two',
        front: 'Front two',
        back: 'Back two',
        hint: 'A hint',
        objective: 'sample.intro.model',
      },
    ]);
  });
});
