import { mkdirSync, writeFileSync } from 'node:fs';
import { loadFlashcards, loadQuizzes } from './load-assessments';
import { loadCourses } from './load';
import { allVisualAssets, loadVisuals } from './load-visuals';

const courses = loadCourses();
const quizzes = loadQuizzes();
const flashcards = loadFlashcards();
const visuals = loadVisuals();
const visualAssets = allVisualAssets();

const lessons = courses.reduce((total, course) => total + course.lessons.length, 0);
const blocks = courses.reduce(
  (total, course) => total + course.lessons.reduce((sum, lesson) => sum + lesson.blocks.length, 0),
  0,
);
const questions = quizzes.reduce((total, quiz) => total + quiz.questions.length, 0);
const cards = flashcards.reduce((total, deck) => total + deck.cards.length, 0);

mkdirSync('site/src/generated', { recursive: true });
writeFileSync(
  'site/src/generated/content.json',
  `${JSON.stringify({ courses, quizzes, flashcards, visuals, visualAssets }, null, 2)}\n`,
);

console.log(
  `[content] ${courses.length} course(s), ${lessons} lesson(s), ${blocks} block(s), ` +
    `${quizzes.length} quiz(zes), ${questions} question(s), ${flashcards.length} deck(s), ` +
    `${cards} card(s), ${visuals.length} visual(s), ${visualAssets.length} visual asset(s)`,
);
