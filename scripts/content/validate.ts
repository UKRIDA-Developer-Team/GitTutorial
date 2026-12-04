import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  Course,
  FlashcardDeck,
  Lesson,
  Question,
  Quiz,
} from '../../shared/renderers/types';
import { BLOCK_TYPES, GRADING_MODES, QUESTION_TYPES, QUIZ_MODES } from '../../shared/renderers/types';
import { loadFlashcards, loadQuizzes } from './load-assessments';
import { loadCourses } from './load';

export type IssueLevel = 'error' | 'warning';

export interface Issue {
  level: IssueLevel;
  code: string;
  message: string;
}

export interface ValidationResult {
  issues: Issue[];
  courses: number;
  lessons: number;
  blocks: number;
  quizzes: number;
  flashcards: number;
}

export interface ValidateOptions {
  /** Directory holding `quizzes/<course>/<id>.yaml`. Defaults to a sibling of the content root. */
  quizzes?: string;
  /** Directory holding `flashcards/<course>/<id>.yaml`. */
  flashcards?: string;
}

const COURSE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LESSON_FOLDER = /^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BLOCK_FILE = /^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const BLOCK_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const OBJECTIVE_ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/;
const IMAGE = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
const PLACEHOLDER = /\{\{(\d+)\}\}/g;
// A title may use a word that also appears in a block ID ("A sample diagram").
// The rule targets titles that are a type label or the ID itself, not any overlap.
const TYPE_PREFIX = new RegExp(`^(${BLOCK_TYPES.join('|')})\\s*[:–—-]\\s*`, 'i');

/**
 * Checks content structure. Missing content is valid input: zero courses
 * produces zero issues. Assessments live beside the content root, so a fixture
 * root with no sibling `quizzes/` or `flashcards/` simply has none.
 */
export function validateContent(
  root = process.env.CONTENT_DIR ?? 'courses',
  options: ValidateOptions = {},
): ValidationResult {
  const issues: Issue[] = [];
  const courses = loadCourses(root);
  const quizRoot = options.quizzes ?? process.env.QUIZ_DIR ?? join(dirname(root), 'quizzes');
  const flashcardRoot =
    options.flashcards ?? process.env.FLASHCARD_DIR ?? join(dirname(root), 'flashcards');
  const quizzes = loadQuizzes(quizRoot);
  const flashcards = loadFlashcards(flashcardRoot);

  let lessons = 0;
  let blocks = 0;

  for (const course of courses) {
    if (!COURSE_ID.test(course.id)) {
      issues.push(error('course-id', `course "${course.id}" is not lowercase kebab-case`));
    }

    for (const lesson of course.lessons) {
      lessons += 1;
      blocks += lesson.blocks.length;
      validateLesson(course, lesson, root, issues);
    }
  }

  const courseMap = new Map(courses.map((course) => [course.id, course]));

  for (const quiz of quizzes) {
    validateQuiz(quiz, courseMap, issues);
  }

  for (const deck of flashcards) {
    validateDeck(deck, courseMap, issues);
  }

  return {
    issues,
    courses: courses.length,
    lessons,
    blocks,
    quizzes: quizzes.length,
    flashcards: flashcards.length,
  };
}

function validateLesson(course: Course, lesson: Lesson, root: string, issues: Issue[]): void {
  const where = `${course.id}/${lesson.folder}`;

  if (!LESSON_FOLDER.test(lesson.folder)) {
    issues.push(error('lesson-folder', `${where}: lesson folder must be "<two digits>-<kebab-case>"`));
  }

  if (!lesson.title.trim()) {
    issues.push(error('lesson-title', `${where}: lesson.yaml needs a title`));
  }

  const declared = lesson.declaredBlockIds;
  const onDisk = lesson.blockIdsOnDisk;
  const declaredSet = new Set(declared);
  const onDiskSet = new Set(onDisk);

  const seen = new Set<string>();
  for (const id of declared) {
    if (seen.has(id)) {
      issues.push(error('block-duplicate-declared', `${where}: "${id}" is listed twice in lesson.yaml`));
    }
    seen.add(id);
  }

  for (const id of onDiskSet) {
    if (!declaredSet.has(id)) {
      issues.push(error('block-undeclared', `${where}: block "${id}" exists on disk but is not in lesson.yaml`));
    }
  }

  for (const id of declaredSet) {
    if (!onDiskSet.has(id)) {
      issues.push(error('block-missing', `${where}: block "${id}" is listed in lesson.yaml but has no file`));
    }
  }

  const onDiskDeclared = onDisk.filter((id) => declaredSet.has(id));
  if (declared.join('|') !== onDiskDeclared.join('|')) {
    issues.push(warning('block-order', `${where}: lesson.yaml order differs from the filename order`));
  }

  const capstone = lesson.folder.includes('capstone');
  if (!capstone) {
    const ideas = lesson.blocks.filter((block) => block.type === 'Idea').length;
    const explains = lesson.blocks.filter((block) => block.type === 'Explain').length;

    if (ideas === 0) {
      issues.push(error('required-idea', `${where}: missing an Idea block`));
    } else if (ideas > 1) {
      issues.push(warning('extra-idea', `${where}: has ${ideas} Idea blocks`));
    }

    if (explains === 0) {
      issues.push(error('required-explain', `${where}: missing an Explain block`));
    }
  }

  if (lesson.objectives.length === 0) {
    issues.push(warning('no-objectives', `${where}: has no objectives`));
  }

  const objectiveIds = new Set<string>();
  for (const objective of lesson.objectives) {
    if (!OBJECTIVE_ID.test(objective.id)) {
      issues.push(error('objective-id', `${where}: objective "${objective.id}" is not lowercase dot notation`));
    }
    if (!objective.description) {
      issues.push(error('objective-description', `${where}: objective "${objective.id}" needs a description`));
    }
    if (objectiveIds.has(objective.id)) {
      issues.push(error('objective-duplicate', `${where}: objective "${objective.id}" is defined twice`));
    }
    objectiveIds.add(objective.id);
  }

  for (const block of lesson.blocks) {
    validateBlock(course, lesson, block, root, issues);
  }
}

function validateBlock(
  course: Course,
  lesson: Lesson,
  block: Lesson['blocks'][number],
  root: string,
  issues: Issue[],
): void {
  const label = `${course.id}/${lesson.folder}#${block.id}`;

  if (!BLOCK_ID.test(block.id)) {
    issues.push(error('block-id', `${label}: block ID must be lowercase kebab-case`));
  }

  if (!BLOCK_FILE.test(block.file)) {
    issues.push(error('block-filename', `${label}: file "${block.file}" must be "<two digits>-<block-id>.md"`));
  }

  if (!BLOCK_TYPES.includes(block.type)) {
    issues.push(error('block-type', `${label}: unknown block type "${block.type}"`));
  }

  if (block.title) {
    if (TYPE_PREFIX.test(block.title)) {
      issues.push(warning('block-title', `${label}: title should not repeat the type`));
    }
  } else if (block.type !== 'Idea' && block.type !== 'Recap') {
    issues.push(warning('block-title-missing', `${label}: ${block.type} has no title`));
  }

  const blockPath = join(root, course.id, lesson.folder, 'blocks', block.file);
  const image = new RegExp(IMAGE.source, 'g');
  let match: RegExpExecArray | null;

  while ((match = image.exec(block.body)) !== null) {
    const [, alt, source] = match;

    if (!alt.trim()) {
      issues.push(error('media-alt', `${label}: image "${source}" needs alt text`));
    }

    if (/^https?:\/\//.test(source) || source.startsWith('data:')) {
      continue;
    }

    if (/^(\.\.?\/)?media\//.test(source)) {
      const target = resolve(dirname(blockPath), source);
      if (!existsSync(target)) {
        issues.push(error('media-missing', `${label}: media file "${source}" does not exist`));
      }
    }
  }

  if (block.type === 'Diagram' && !block.body.includes('![')) {
    issues.push(error('diagram-image', `${label}: Diagram block has no image`));
  }
}

function validateQuiz(quiz: Quiz, courses: Map<string, Course>, issues: Issue[]): void {
  const where = `quiz ${quiz.course}/${quiz.id}`;
  const course = courses.get(quiz.course);

  if (!COURSE_ID.test(quiz.id)) {
    issues.push(error('quiz-id', `${where}: quiz file name must be lowercase kebab-case`));
  }

  if (!quiz.title.trim()) {
    issues.push(error('quiz-title', `${where}: needs a title`));
  }

  if (!QUIZ_MODES.includes(quiz.mode)) {
    issues.push(error('quiz-mode', `${where}: mode must be practice or exam`));
  }

  if (!course) {
    issues.push(error('quiz-course', `${where}: course "${quiz.course}" does not exist`));
    return;
  }

  const lesson = resolveLesson(quiz, course, where, issues);
  if (!lesson) {
    return;
  }

  if (quiz.questions.length === 0) {
    issues.push(error('quiz-empty', `${where}: has no questions`));
  }

  const questionIds = new Set<string>();
  const covered = new Set<string>();

  for (const question of quiz.questions) {
    validateQuestion(question, lesson, where, questionIds, covered, issues);
  }

  const objectives = new Set(lesson.objectives.map((objective) => objective.id));
  for (const objective of objectives) {
    if (!covered.has(objective)) {
      issues.push(
        warning('quiz-objective-uncovered', `${where}: objective "${objective}" has no question`),
      );
    }
  }
}

function resolveLesson(
  artifact: Quiz | FlashcardDeck,
  course: Course,
  where: string,
  issues: Issue[],
): Lesson | undefined {
  if (!artifact.lesson) {
    issues.push(
      error(
        'assessment-standalone',
        `${where}: standalone assessments are not supported yet; add "lesson:" pointing at a lesson folder`,
      ),
    );
    return undefined;
  }

  const lesson = course.lessons.find((entry) => entry.folder === artifact.lesson);

  if (!lesson) {
    issues.push(
      error('assessment-lesson', `${where}: lesson "${artifact.lesson}" does not exist in "${course.id}"`),
    );
    return undefined;
  }

  return lesson;
}

function validateQuestion(
  question: Question,
  lesson: Lesson,
  where: string,
  seen: Set<string>,
  covered: Set<string>,
  issues: Issue[],
): void {
  const label = `${where}#${question.id || '(no id)'}`;
  const objectives = new Set(lesson.objectives.map((objective) => objective.id));

  if (!BLOCK_ID.test(question.id)) {
    issues.push(error('question-id', `${label}: question ID must be lowercase kebab-case`));
  }

  if (seen.has(question.id)) {
    issues.push(error('question-duplicate', `${label}: question ID is used twice`));
  }
  seen.add(question.id);

  if (!QUESTION_TYPES.includes(question.type)) {
    issues.push(error('question-type', `${label}: unknown question type "${question.type}"`));
    return;
  }

  if (!question.prompt) {
    issues.push(error('question-prompt', `${label}: needs a prompt`));
  }

  if (!question.explanation) {
    issues.push(error('question-explanation', `${label}: needs an explanation`));
  }

  if (!Number.isFinite(question.points) || question.points <= 0) {
    issues.push(error('question-points', `${label}: points must be a positive number`));
  }

  if (!GRADING_MODES.includes(question.grading)) {
    issues.push(error('question-grading', `${label}: grading must be auto, self, or assessor`));
  }

  if (!question.objective) {
    issues.push(error('question-objective', `${label}: needs an objective`));
  } else if (!objectives.has(question.objective)) {
    issues.push(
      error(
        'question-objective-unknown',
        `${label}: objective "${question.objective}" is not defined in ${lesson.folder}/objectives.yaml`,
      ),
    );
  } else {
    covered.add(question.objective);
  }

  switch (question.type) {
    case 'multiple-choice':
      validateChoice(question, label, issues);
      break;
    case 'true-false':
      if (typeof question.answer !== 'boolean') {
        issues.push(error('question-answer', `${label}: true-false needs answer: true or false`));
      }
      break;
    case 'fill-blank':
      validateBlanks(question, label, issues);
      break;
    case 'short-answer':
      if (!question.accept || question.accept.length === 0 || question.accept.some((entry) => !entry.trim())) {
        issues.push(error('question-accept', `${label}: short-answer needs a non-empty accept list`));
      }
      break;
    case 'short-essay':
    case 'essay':
      validateEssay(question, label, issues);
      break;
  }
}

function validateChoice(question: Question, label: string, issues: Issue[]): void {
  const options = question.options ?? [];

  if (options.length < 2) {
    issues.push(error('question-options', `${label}: multiple-choice needs at least two options`));
  }

  if (options.some((option) => !option.trim())) {
    issues.push(error('question-option-empty', `${label}: options must not be empty`));
  }

  const normalized = options.map((option) => option.trim().toLowerCase());
  if (new Set(normalized).size !== normalized.length) {
    issues.push(error('question-option-duplicate', `${label}: options must be unique`));
  }

  const answers = question.answers ?? [];

  if (answers.length === 0) {
    issues.push(error('question-answers', `${label}: multiple-choice needs at least one answer index`));
  }

  if (new Set(answers).size !== answers.length) {
    issues.push(error('question-answers-duplicate', `${label}: answer indices must be unique`));
  }

  for (const answer of answers) {
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) {
      issues.push(error('question-answer-range', `${label}: answer index ${answer} is out of range`));
    }
  }
}

function validateBlanks(question: Question, label: string, issues: Issue[]): void {
  const blanks = question.blanks ?? [];
  const placeholders = [...question.prompt.matchAll(PLACEHOLDER)].map((match) => Number(match[1]));

  if (blanks.length === 0) {
    issues.push(error('question-blanks', `${label}: fill-blank needs at least one blank`));
  }

  if (placeholders.length !== blanks.length) {
    issues.push(
      error(
        'question-blank-count',
        `${label}: prompt has ${placeholders.length} placeholder(s) but ${blanks.length} blank(s) are defined`,
      ),
    );
  }

  const expected = new Set(blanks.map((_, index) => index + 1));
  for (const number of placeholders) {
    if (!expected.has(number)) {
      issues.push(error('question-blank-number', `${label}: placeholder {{${number}}} has no matching blank`));
    }
  }

  blanks.forEach((blank, index) => {
    if (blank.accept.length === 0 || blank.accept.some((entry) => !entry.trim())) {
      issues.push(error('question-blank-accept', `${label}: blank ${index + 1} needs accepted answers`));
    }
  });
}

function validateEssay(question: Question, label: string, issues: Issue[]): void {
  if (!question.model) {
    issues.push(error('question-model', `${label}: essay needs a model answer`));
  }

  if (!question.rubric || question.rubric.length === 0) {
    issues.push(error('question-rubric', `${label}: essay needs at least one rubric point`));
  }

  if (question.minWords !== undefined && (!Number.isInteger(question.minWords) || question.minWords < 1)) {
    issues.push(error('question-min-words', `${label}: minWords must be a positive integer`));
  }
}

function validateDeck(deck: FlashcardDeck, courses: Map<string, Course>, issues: Issue[]): void {
  const where = `flashcards ${deck.course}/${deck.id}`;
  const course = courses.get(deck.course);

  if (!COURSE_ID.test(deck.id)) {
    issues.push(error('deck-id', `${where}: deck file name must be lowercase kebab-case`));
  }

  if (!deck.title.trim()) {
    issues.push(error('deck-title', `${where}: needs a title`));
  }

  if (!course) {
    issues.push(error('deck-course', `${where}: course "${deck.course}" does not exist`));
    return;
  }

  const lesson = resolveLesson(deck, course, where, issues);
  if (!lesson) {
    return;
  }

  if (deck.cards.length === 0) {
    issues.push(error('deck-empty', `${where}: has no cards`));
  }

  const objectives = new Set(lesson.objectives.map((objective) => objective.id));
  const ids = new Set<string>();
  const fronts = new Set<string>();

  for (const card of deck.cards) {
    const label = `${where}#${card.id || '(no id)'}`;

    if (!BLOCK_ID.test(card.id)) {
      issues.push(error('card-id', `${label}: card ID must be lowercase kebab-case`));
    }

    if (ids.has(card.id)) {
      issues.push(error('card-duplicate', `${label}: card ID is used twice`));
    }
    ids.add(card.id);

    if (!card.front || !card.back) {
      issues.push(error('card-text', `${label}: needs a front and a back`));
    } else if (card.front.toLowerCase() === card.back.toLowerCase()) {
      issues.push(error('card-same', `${label}: front and back must differ`));
    }

    const front = card.front.toLowerCase();
    if (front && fronts.has(front)) {
      issues.push(error('card-front-duplicate', `${label}: another card already uses this front`));
    }
    fronts.add(front);

    if (card.objective && !objectives.has(card.objective)) {
      issues.push(
        error(
          'card-objective-unknown',
          `${label}: objective "${card.objective}" is not defined in ${lesson.folder}/objectives.yaml`,
        ),
      );
    }
  }
}

function error(code: string, message: string): Issue {
  return { level: 'error', code, message };
}

function warning(code: string, message: string): Issue {
  return { level: 'warning', code, message };
}

const isCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const result = validateContent();

  for (const issue of result.issues) {
    console.log(`${issue.level}: [${issue.code}] ${issue.message}`);
  }

  const errors = result.issues.filter((issue) => issue.level === 'error');

  if (errors.length > 0) {
    console.error(`\n${errors.length} error(s) in ${result.courses} course(s)`);
    process.exit(1);
  }

  console.log(
    `content valid: ${result.courses} course(s), ${result.lessons} lesson(s), ${result.blocks} block(s), ` +
      `${result.quizzes} quiz(zes), ${result.flashcards} deck(s)`,
  );
}
