import { mkdirSync, writeFileSync } from 'node:fs';
import { loadFlashcards, loadQuizzes } from './load-assessments';
import { loadBriefs } from './load-briefs';
import { loadCourses } from './load';
import { loadDesigns } from './load-designs';
import { loadMedia } from './load-media';
import { allVisualAssets, loadVisuals } from './load-visuals';

const courses = loadCourses();
const briefs = loadBriefs(courses);
const quizzes = loadQuizzes();
const flashcards = loadFlashcards();
const visuals = loadVisuals();
const visualAssets = allVisualAssets();
const designs = loadDesigns();
const media = loadMedia();

const lessons = courses.reduce((total, course) => total + course.lessons.length, 0);
const blocks = courses.reduce(
  (total, course) => total + course.lessons.reduce((sum, lesson) => sum + lesson.blocks.length, 0),
  0,
);
const questions = quizzes.reduce((total, quiz) => total + quiz.questions.length, 0);
const cards = flashcards.reduce((total, deck) => total + deck.cards.length, 0);
const decks = designs.decks.map((entry) => entry.document);
const designAssets = designs.assets;

mkdirSync('site/src/generated', { recursive: true });
writeFileSync(
  'site/src/generated/content.json',
  `${JSON.stringify(
    { courses, quizzes, flashcards, visuals, visualAssets, decks, designAssets, briefs, media: media.episodes },
    null,
    2,
  )}\n`,
);

if (designs.issues.length > 0) {
  console.warn(`[designs] ${designs.issues.length} issue(s):`);
  for (const issue of designs.issues) {
    console.warn(`  - ${issue}`);
  }
}

if (media.issues.length > 0) {
  console.warn(`[media] ${media.issues.length} issue(s):`);
  for (const issue of media.issues) {
    console.warn(`  - ${issue}`);
  }
}

console.log(
  `[content] ${courses.length} course(s), ${lessons} lesson(s), ${blocks} block(s), ` +
    `${quizzes.length} quiz(zes), ${questions} question(s), ${flashcards.length} deck(s), ` +
    `${cards} card(s), ${visuals.length} visual(s), ${visualAssets.length} visual asset(s), ` +
    `${decks.length} authored deck(s), ${designAssets.length} design asset(s), ` +
    `${briefs.length} brief(s), ${media.episodes.length} media episode(s)`,
);
