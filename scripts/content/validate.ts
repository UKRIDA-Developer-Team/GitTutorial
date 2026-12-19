import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  DeckDocument,
  DeckSlide,
} from '../../shared/renderers/deck';
import type {
  Brief,
  Course,
  FlashcardDeck,
  Lesson,
  MediaEpisode,
  Question,
  Quiz,
  Visual,
  VisualAsset,
  VisualChapter,
  VisualCommit,
  VisualElement,
  VisualRef,
  VisualScene,
  VisualState,
} from '../../shared/renderers/types';
import {
  BLOCK_TYPES,
  GRADING_MODES,
  MEDIA_KINDS,
  QUESTION_TYPES,
  QUIZ_MODES,
  VISUAL_ASSET_KINDS,
  VISUAL_ELEMENT_TYPES,
  VISUAL_KINDS,
  VISUAL_ORIGINS,
  VISUAL_STORAGES,
} from '../../shared/renderers/types';
import { isRemoteMedia, isSafeMediaPath } from '../../shared/renderers/media';
import { resolveVisualStates as resolveDeckStates } from '../../shared/renderers/visual-state';
import { loadFlashcards, loadQuizzes } from './load-assessments';
import { loadBriefs } from './load-briefs';
import { loadCourses } from './load';
import { loadDesigns, type DesignDeck } from './load-designs';
import { loadMedia } from './load-media';
import { allVisualAssets, loadVisuals } from './load-visuals';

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
  visuals: number;
  visualAssets: number;
  decks: number;
  designAssets: number;
  briefs: number;
  media: number;
}

export interface ValidateOptions {
  /** Directory holding `quizzes/<course>/<id>.yaml`. Defaults to a sibling of the content root. */
  quizzes?: string;
  /** Directory holding `flashcards/<course>/<id>.yaml`. */
  flashcards?: string;
  /** Directory holding `visuals/<course>/<id>.yaml` and `visuals/assets/`. */
  visuals?: string;
  /** Directory holding `designs/<course>/<id>.json` and `designs/assets/`. */
  designs?: string;
  /** Directory holding `media/<course>/<id>.yaml` and its episode folders. */
  media?: string;
}

const COURSE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LESSON_FOLDER = /^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BLOCK_FILE = /^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const BLOCK_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const OBJECTIVE_ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/;
const IMAGE = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
const PLACEHOLDER = /\{\{(\d+)\}\}/g;
const LANGUAGE_TAG = /^[a-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/;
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
  const briefs = loadBriefs(courses, root);
  const quizRoot = options.quizzes ?? process.env.QUIZ_DIR ?? join(dirname(root), 'quizzes');
  const flashcardRoot =
    options.flashcards ?? process.env.FLASHCARD_DIR ?? join(dirname(root), 'flashcards');
  const visualRoot = options.visuals ?? process.env.VISUAL_DIR ?? join(dirname(root), 'visuals');
  const designRoot = options.designs ?? process.env.DESIGN_DIR ?? join(dirname(root), 'designs');
  const mediaRoot = options.media ?? process.env.MEDIA_DIR ?? join(dirname(root), 'media');
  const quizzes = loadQuizzes(quizRoot);
  const flashcards = loadFlashcards(flashcardRoot);
  const visuals = loadVisuals(visualRoot);
  const visualAssets = allVisualAssets(visualRoot);
  const designs = loadDesigns(designRoot);
  const media = loadMedia(mediaRoot);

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

  const briefKeys = new Set<string>();
  for (const brief of briefs) {
    const key = `${brief.course}/${brief.id}`;
    if (briefKeys.has(key)) {
      issues.push(error('brief-duplicate', `brief ${key}: the same brief ID is used twice`));
    }
    briefKeys.add(key);
    validateBrief(brief, courseMap, root, issues);
  }

  for (const quiz of quizzes) {
    validateQuiz(quiz, courseMap, issues);
  }

  for (const deck of flashcards) {
    validateDeck(deck, courseMap, issues);
  }

  const assetIds = validateVisualAssets(visualAssets, visualRoot, issues);
  for (const visual of visuals) {
    validateVisual(visual, courseMap, assetIds, issues);
  }

  for (const issue of designs.issues) {
    issues.push(error('design-parse', issue));
  }

  const designAssetIds = validateVisualAssets(designs.assets, designRoot, issues, 'design asset');
  const allAssetIds = new Set([...assetIds, ...designAssetIds]);

  for (const id of designAssetIds) {
    if (assetIds.has(id)) {
      issues.push(
        error(
          'design-asset-duplicate',
          `design asset "${id}" also exists in visuals/assets; asset IDs must be unique`,
        ),
      );
    }
  }

  for (const deck of designs.decks) {
    validateDesignDeck(deck, courseMap, allAssetIds, issues);
  }

  for (const issue of media.issues) {
    issues.push(error('media-parse', issue));
  }

  const seenLabels = new Map<string, Map<string, string>>();

  for (const episode of media.episodes) {
    validateMedia(episode, courseMap, mediaRoot, issues);

    const episodeKey = `${episode.course}/${episode.id}`;
    const labels = seenLabels.get(episodeKey) ?? new Map<string, string>();
    seenLabels.set(episodeKey, labels);

    const effectiveLabel = episode.label ?? (episode.kind === 'video' ? 'Video' : 'Audio');
    const normalized = effectiveLabel.replace(/\s+/g, ' ').trim().toLowerCase();
    const previous = labels.get(normalized);
    if (previous !== undefined) {
      issues.push(
        error(
          'media-label-duplicate',
          `media ${episodeKey}: renders "${previous}" and "${episode.render}" both use the label "${effectiveLabel}"`,
        ),
      );
    } else {
      labels.set(normalized, episode.render);
    }
  }

  return {
    issues,
    courses: courses.length,
    lessons,
    blocks,
    quizzes: quizzes.length,
    flashcards: flashcards.length,
    visuals: visuals.length,
    visualAssets: visualAssets.length,
    decks: designs.decks.length,
    designAssets: designs.assets.length,
    briefs: briefs.length,
    media: media.episodes.length,
  };
}

function validateBrief(
  brief: Brief,
  courses: Map<string, Course>,
  root: string,
  issues: Issue[],
): void {
  const where = `brief ${brief.course}/${brief.folder}`;

  if (!BLOCK_ID.test(brief.folder)) {
    issues.push(error('brief-folder', `${where}: brief folder must be lowercase kebab-case`));
  }

  if (!BLOCK_ID.test(brief.id)) {
    issues.push(error('brief-id', `${where}: id "${brief.id}" must be lowercase kebab-case`));
  }

  if (brief.declaredId && brief.declaredId !== brief.folder) {
    issues.push(
      error('brief-id-mismatch', `${where}: id "${brief.declaredId}" must match the folder name`),
    );
  }

  if (!brief.title.trim()) {
    issues.push(error('brief-title', `${where}: needs a title`));
  }

  const course = courses.get(brief.course);
  if (!course) {
    issues.push(error('brief-course', `${where}: course "${brief.course}" does not exist`));
    return;
  }

  if (brief.declaredCourse && brief.declaredCourse !== brief.course) {
    issues.push(
      error(
        'brief-course-mismatch',
        `${where}: course "${brief.declaredCourse}" must match the folder it lives in, "${brief.course}"`,
      ),
    );
  }

  if (brief.lessons.length === 0) {
    issues.push(error('brief-lessons', `${where}: include.lessons must list at least one lesson`));
  }

  if (brief.blocks.length === 0) {
    issues.push(error('brief-blocks', `${where}: include.blocks must list at least one block type`));
  }

  for (const type of brief.blocks) {
    if (!BLOCK_TYPES.includes(type)) {
      issues.push(error('brief-block', `${where}: unknown block type "${type}"`));
    }
  }

  const folders = new Set(course.lessons.map((lesson) => lesson.folder));
  const seen = new Set<string>();

  for (const entry of brief.lessons) {
    if (!entry.lesson) {
      issues.push(error('brief-lesson', `${where}: every lesson entry needs a lesson folder`));
      continue;
    }

    if (!folders.has(entry.lesson)) {
      issues.push(
        error('brief-lesson-unknown', `${where}: lesson "${entry.lesson}" is not in ${course.id}`),
      );
    }

    if (seen.has(entry.lesson)) {
      issues.push(error('brief-lesson-duplicate', `${where}: lesson "${entry.lesson}" is listed twice`));
    }
    seen.add(entry.lesson);

    if (entry.blocks) {
      if (entry.blocks.length === 0) {
        issues.push(
          error('brief-lesson-blocks', `${where}: lesson "${entry.lesson}" has an empty block filter`),
        );
      }
      for (const type of entry.blocks) {
        if (!BLOCK_TYPES.includes(type)) {
          issues.push(
            error(
              'brief-lesson-block',
              `${where}: lesson "${entry.lesson}" uses unknown block type "${type}"`,
            ),
          );
        }
      }
    }
  }

  if (brief.sections.length === 0) {
    issues.push(error('brief-empty', `${where}: composes no blocks`));
  }

  const dir = join(root, brief.course, 'briefs', brief.folder);
  for (const file of ['objectives.yaml', 'quiz.yaml', 'scenario.yaml']) {
    if (existsSync(join(dir, file))) {
      issues.push(
        error(
          'brief-assessment',
          `${where}: briefs contain no teaching content of their own, so "${file}" is not allowed`,
        ),
      );
    }
  }

  if (brief.introFile && brief.intro === undefined) {
    issues.push(error('brief-intro', `${where}: intro file "${brief.introFile}" does not exist`));
  }

  if (brief.outroFile && brief.outro === undefined) {
    issues.push(error('brief-outro', `${where}: outro file "${brief.outroFile}" does not exist`));
  }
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

interface ResolvedState {
  commits: VisualCommit[];
  branches: VisualRef[];
  tags: VisualRef[];
  head?: string;
}

function validateMedia(
  episode: MediaEpisode,
  courses: Map<string, Course>,
  mediaRoot: string,
  issues: Issue[],
): void {
  const where = `media ${episode.course}/${episode.id}/${episode.render}`;
  const episodeDir = join(mediaRoot, episode.course, episode.id);

  if (!BLOCK_ID.test(episode.id)) {
    issues.push(error('media-id', `${where}: episode folder must be lowercase kebab-case`));
  }

  if (!BLOCK_ID.test(episode.render)) {
    issues.push(error('media-render-id', `${where}: render folder must be lowercase kebab-case`));
  }

  if (episode.declaredId && episode.declaredId !== episode.id) {
    issues.push(
      error(
        'media-id-mismatch',
        `${where}: id "${episode.declaredId}" must match the episode folder`,
      ),
    );
  }

  const course = courses.get(episode.course);
  if (!course) {
    issues.push(error('media-course', `${where}: course "${episode.course}" does not exist`));
    return;
  }

  if (episode.declaredCourse && episode.declaredCourse !== episode.course) {
    issues.push(
      error(
        'media-course-mismatch',
        `${where}: course "${episode.declaredCourse}" must match the folder it lives in, "${episode.course}"`,
      ),
    );
  }

  if (!episode.title.trim()) {
    issues.push(error('media-title', `${where}: needs a title`));
  }

  if (!MEDIA_KINDS.includes(episode.kind)) {
    issues.push(error('media-kind', `${where}: kind must be video or audio`));
  }

  if (episode.lesson) {
    const folders = new Set(course.lessons.map((lesson) => lesson.folder));
    if (!folders.has(episode.lesson)) {
      issues.push(
        error('media-lesson', `${where}: lesson "${episode.lesson}" is not in ${course.id}`),
      );
    }
  }

  if (episode.duration !== undefined && (!Number.isFinite(episode.duration) || episode.duration <= 0)) {
    issues.push(error('media-duration', `${where}: duration must be a positive number of seconds`));
  }

  if (!episode.source) {
    issues.push(error('media-source', `${where}: needs a source`));
  } else if (isRemoteMedia(episode.source)) {
    if (!isHttpUrl(episode.source)) {
      issues.push(error('media-source-url', `${where}: source is not a valid HTTP(S) URL`));
    }
  } else if (!isSafeMediaPath(episode.source)) {
    issues.push(
      error(
        'media-source-path',
        `${where}: source must stay inside media/${course.id}/${episode.id}/`,
      ),
    );
  } else if (!existsSync(join(episodeDir, episode.source))) {
    issues.push(error('media-source-file', `${where}: source file "${episode.source}" does not exist`));
  }

  if (episode.poster) {
    if (isRemoteMedia(episode.poster)) {
      if (!isHttpUrl(episode.poster)) {
        issues.push(error('media-poster-url', `${where}: poster is not a valid HTTP(S) URL`));
      }
    } else if (!isSafeMediaPath(episode.poster)) {
      issues.push(error('media-poster-path', `${where}: poster must stay inside the episode folder`));
    } else if (!existsSync(join(episodeDir, episode.poster))) {
      issues.push(error('media-poster-file', `${where}: poster file "${episode.poster}" does not exist`));
    }
  }

  if (episode.kind === 'audio' && episode.captions.length > 0) {
    issues.push(
      error(
        'media-caption-unexpected',
        `${where}: audio renders have no caption track; the transcript is the readable text`,
      ),
    );
  }

  const labels = new Set<string>();
  let defaults = 0;

  for (const track of episode.captions) {
    if (!track.label.trim()) {
      issues.push(error('media-caption-label', `${where}: every caption track needs a label`));
    } else if (labels.has(track.label)) {
      issues.push(
        error('media-caption-duplicate', `${where}: caption label "${track.label}" is used twice`),
      );
    }
    labels.add(track.label);

    if (!track.src) {
      issues.push(error('media-caption-src', `${where}: every caption track needs a source`));
    } else if (isRemoteMedia(track.src)) {
      if (!isHttpUrl(track.src)) {
        issues.push(error('media-caption-url', `${where}: caption source is not a valid HTTP(S) URL`));
      }
    } else if (!isSafeMediaPath(track.src)) {
      issues.push(
        error('media-caption-path', `${where}: caption source must stay inside the episode folder`),
      );
    } else if (!track.generated && !existsSync(join(episodeDir, track.src))) {
      issues.push(
        error('media-caption-file', `${where}: caption file "${track.src}" does not exist`),
      );
    }

    if (!track.lang) {
      issues.push(error('media-caption-lang', `${where}: every caption track needs a language tag`));
    } else if (!LANGUAGE_TAG.test(track.lang)) {
      issues.push(
        error('media-caption-lang', `${where}: language tag "${track.lang}" is not valid`),
      );
    }

    if (track.default) {
      defaults += 1;
    }
  }

  if (defaults > 1) {
    issues.push(error('media-caption-default', `${where}: only one caption track may be default`));
  }

  if (episode.transcript.length === 0) {
    issues.push(error('media-transcript-empty', `${where}: needs at least one transcript cue`));
  }

  let previous = -1;
  for (const cue of episode.transcript) {
    if (!Number.isFinite(cue.start) || cue.start < 0) {
      issues.push(error('media-cue-time', `${where}: every cue needs a start time of zero or more`));
    } else {
      if (cue.start < previous) {
        issues.push(error('media-cue-order', `${where}: transcript cues must be in time order`));
      }
      previous = cue.start;
    }

    if (
      cue.end !== undefined &&
      (!Number.isFinite(cue.end) || cue.end <= cue.start)
    ) {
      issues.push(error('media-cue-time', `${where}: a cue end must come after its start`));
    }

    if (
      cue.end !== undefined &&
      episode.duration !== undefined &&
      Number.isFinite(episode.duration) &&
      cue.end > episode.duration + 0.25
    ) {
      issues.push(
        error(
          'media-cue-overrun',
          `${where}: cue at ${cue.start}s ends after the render's ${episode.duration}s duration`,
        ),
      );
    }

    if (!cue.text.trim()) {
      issues.push(error('media-cue-text', `${where}: every transcript cue needs text`));
    }
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function validateVisualAssets(
  assets: VisualAsset[],
  root: string,
  issues: Issue[],
  label = 'visual asset',
): Set<string> {
  const ids = new Set<string>();

  for (const asset of assets) {
    const where = `${label} ${asset.id || '(no id)'}`;

    if (!BLOCK_ID.test(asset.id)) {
      issues.push(error('visual-asset-id', `${where}: asset ID must be lowercase kebab-case`));
    }

    if (ids.has(asset.id)) {
      issues.push(error('visual-asset-duplicate', `${where}: asset ID is used twice`));
    }
    ids.add(asset.id);

    if (!VISUAL_ASSET_KINDS.includes(asset.kind)) {
      issues.push(error('visual-asset-kind', `${where}: kind must be builtin or image`));
    }

    if (!asset.alt.trim()) {
      issues.push(error('visual-asset-alt', `${where}: needs alt text`));
    }

    if (!VISUAL_ORIGINS.includes(asset.origin)) {
      issues.push(error('visual-asset-origin', `${where}: origin must be authored, generated, uploaded, or ai`));
    }

    if (!VISUAL_STORAGES.includes(asset.storage)) {
      issues.push(error('visual-asset-storage', `${where}: storage must be repo or db`));
    } else if (asset.storage === 'db') {
      issues.push(
        error(
          'visual-asset-storage-db',
          `${where}: db storage is not supported by the static build yet`,
        ),
      );
    }

    if (asset.kind === 'image') {
      if (!asset.file) {
        issues.push(error('visual-asset-file', `${where}: image assets need a file`));
      } else {
        const filePath = asset.flat
          ? join(root, 'assets', asset.file)
          : join(root, 'assets', asset.id, asset.file);

        if (!existsSync(filePath)) {
          issues.push(
            error(
              'visual-asset-missing',
              `${where}: file "assets/${asset.flat ? '' : `${asset.id}/`}${asset.file}" does not exist`,
            ),
          );
        }
      }
    }
  }

  return ids;
}

function validateVisual(
  visual: Visual,
  courses: Map<string, Course>,
  assetIds: Set<string>,
  issues: Issue[],
): void {
  const where = `visual ${visual.course}/${visual.id || '(no id)'}`;

  if (!BLOCK_ID.test(visual.id)) {
    issues.push(error('visual-id', `${where}: visual file name must be lowercase kebab-case`));
  }

  if (!VISUAL_KINDS.includes(visual.kind)) {
    issues.push(error('visual-kind', `${where}: kind must be lesson or story`));
  } else if (visual.kind === 'base') {
    issues.push(
      error('visual-kind-base', `${where}: base visuals are generated from lessons, not authored`),
    );
  }

  if (!visual.title.trim()) {
    issues.push(error('visual-title', `${where}: needs a title`));
  }

  if (visual.kind === 'story' && !visual.metaphor) {
    issues.push(error('visual-metaphor', `${where}: story visuals need a metaphor`));
  }

  const course = courses.get(visual.course);
  if (!course) {
    issues.push(error('visual-course', `${where}: course "${visual.course}" does not exist`));
    return;
  }

  if (visual.chapters.length === 0) {
    issues.push(error('visual-empty', `${where}: has no chapters`));
  }

  if (visual.kind === 'lesson' && visual.chapters.length !== 1) {
    issues.push(error('visual-lesson-chapters', `${where}: a lesson visual must have exactly one chapter`));
  }

  const objectives = new Set<string>();
  const chapterIds = new Set<string>();
  const sceneIds = new Set<string>();

  for (const chapter of visual.chapters) {
    validateVisualChapter(visual, chapter, course, objectives, chapterIds, sceneIds, issues);
  }

  for (const objective of visual.objectives) {
    if (!objectives.has(objective)) {
      issues.push(
        error(
          'visual-objective-unknown',
          `${where}: objective "${objective}" is not defined in any chapter lesson`,
        ),
      );
    }
  }

  const states = resolveVisualStates(visual, issues);

  for (const [id, state] of states) {
    validateResolvedState(visual, id, state, issues);
  }

  for (const chapter of visual.chapters) {
    for (const scene of chapter.scenes) {
      for (const element of scene.stage) {
        validateVisualElement(visual, chapter, scene, element, states, assetIds, issues);
      }
    }
  }
}

function validateVisualChapter(
  visual: Visual,
  chapter: VisualChapter,
  course: Course,
  objectives: Set<string>,
  chapterIds: Set<string>,
  sceneIds: Set<string>,
  issues: Issue[],
): void {
  const where = `visual ${visual.course}/${visual.id}#${chapter.id || '(no id)'}`;

  if (!BLOCK_ID.test(chapter.id)) {
    issues.push(error('visual-chapter-id', `${where}: chapter ID must be lowercase kebab-case`));
  }

  if (chapterIds.has(chapter.id)) {
    issues.push(error('visual-chapter-duplicate', `${where}: chapter ID is used twice`));
  }
  chapterIds.add(chapter.id);

  if (!chapter.title.trim()) {
    issues.push(error('visual-chapter-title', `${where}: needs a title`));
  }

  if (!chapter.lesson) {
    issues.push(error('visual-chapter-lesson', `${where}: needs a lesson folder`));
  } else {
    const lesson = course.lessons.find((entry) => entry.folder === chapter.lesson);

    if (!lesson) {
      issues.push(
        error('visual-chapter-lesson-unknown', `${where}: lesson "${chapter.lesson}" does not exist`),
      );
    } else {
      for (const objective of lesson.objectives) {
        objectives.add(objective.id);
      }
    }
  }

  if (chapter.scenes.length === 0) {
    issues.push(error('visual-chapter-empty', `${where}: has no scenes`));
  }

  for (const scene of chapter.scenes) {
    validateVisualScene(visual, chapter, scene, sceneIds, issues);
  }
}

function validateVisualScene(
  visual: Visual,
  chapter: VisualChapter,
  scene: VisualScene,
  sceneIds: Set<string>,
  issues: Issue[],
): void {
  const where = `visual ${visual.course}/${visual.id}#${chapter.id}/${scene.id || '(no id)'}`;

  if (!BLOCK_ID.test(scene.id)) {
    issues.push(error('visual-scene-id', `${where}: scene ID must be lowercase kebab-case`));
  }

  if (sceneIds.has(scene.id)) {
    issues.push(error('visual-scene-duplicate', `${where}: scene ID is used twice`));
  }
  sceneIds.add(scene.id);

  if (!scene.caption.trim()) {
    issues.push(error('visual-scene-caption', `${where}: needs a caption`));
  }
}

function validateVisualElement(
  visual: Visual,
  chapter: VisualChapter,
  scene: VisualScene,
  element: VisualElement,
  states: Map<string, ResolvedState>,
  assetIds: Set<string>,
  issues: Issue[],
): void {
  const where = `visual ${visual.course}/${visual.id}#${chapter.id}/${scene.id}`;

  if (!VISUAL_ELEMENT_TYPES.includes(element.type)) {
    issues.push(error('visual-element-type', `${where}: unknown element type "${element.type}"`));
    return;
  }

  if (element.type === 'text') {
    if (!element.text || !element.text.trim()) {
      issues.push(error('visual-element-text', `${where}: text element needs text`));
    }
    return;
  }

  if (element.type === 'image') {
    if (!element.asset) {
      issues.push(error('visual-element-asset', `${where}: image element needs an asset`));
    } else if (!assetIds.has(element.asset)) {
      issues.push(error('visual-element-asset-unknown', `${where}: asset "${element.asset}" does not exist`));
    }
    return;
  }

  if (!element.state) {
    issues.push(error('visual-element-state', `${where}: graph element needs a state`));
    return;
  }

  const state = states.get(element.state);
  if (!state) {
    issues.push(error('visual-element-state-unknown', `${where}: state "${element.state}" does not exist`));
    return;
  }

  const refs = new Set([
    'head',
    ...state.commits.map((commit) => commit.id),
    ...state.branches.map((branch) => branch.name),
    ...state.tags.map((tag) => tag.name),
  ]);

  for (const focus of element.focus ?? []) {
    if (!refs.has(focus)) {
      issues.push(
        error('visual-element-focus-unknown', `${where}: focus "${focus}" is not in state "${element.state}"`),
      );
    }
  }
}

function resolveVisualStates(visual: Visual, issues: Issue[]): Map<string, ResolvedState> {
  const where = `visual ${visual.course}/${visual.id}`;
  const byId = new Map<string, VisualState>();

  for (const state of visual.states) {
    if (!BLOCK_ID.test(state.id)) {
      issues.push(error('visual-state-id', `${where}: state ID "${state.id}" must be lowercase kebab-case`));
    }

    if (byId.has(state.id)) {
      issues.push(error('visual-state-duplicate', `${where}: state "${state.id}" is defined twice`));
    }
    byId.set(state.id, state);
  }

  const resolved = new Map<string, ResolvedState>();
  const failed = new Set<string>();
  const visiting = new Set<string>();
  const reported = new Set<string>();

  const report = (code: string, message: string) => {
    if (!reported.has(message)) {
      reported.add(message);
      issues.push(error(code, message));
    }
  };

  const resolve = (id: string): ResolvedState | undefined => {
    if (resolved.has(id)) {
      return resolved.get(id);
    }
    if (failed.has(id)) {
      return undefined;
    }

    const state = byId.get(id);
    if (!state) {
      report('visual-state-missing', `${where}: state "${id}" does not exist`);
      failed.add(id);
      return undefined;
    }

    if (visiting.has(id)) {
      report('visual-state-cycle', `${where}: state inheritance contains a cycle at "${id}"`);
      failed.add(id);
      return undefined;
    }

    visiting.add(id);
    let parent: ResolvedState | undefined;

    if (state.extends) {
      parent = resolve(state.extends);
      if (!parent) {
        visiting.delete(id);
        failed.add(id);
        return undefined;
      }
    }

    visiting.delete(id);

    const result: ResolvedState = {
      commits: [...(parent?.commits ?? []), ...(state.commits ?? [])],
      branches: state.branches ?? parent?.branches ?? [],
      tags: state.tags ?? parent?.tags ?? [],
      head: state.head ?? parent?.head,
    };

    resolved.set(id, result);
    return result;
  };

  for (const state of visual.states) {
    resolve(state.id);
  }

  return resolved;
}

function validateResolvedState(
  visual: Visual,
  id: string,
  state: ResolvedState,
  issues: Issue[],
): void {
  const where = `visual ${visual.course}/${visual.id} state ${id}`;
  const commits = new Map<string, VisualCommit>();

  for (const commit of state.commits) {
    if (!BLOCK_ID.test(commit.id)) {
      issues.push(error('visual-commit-id', `${where}: commit "${commit.id}" must be lowercase kebab-case`));
    }

    if (commits.has(commit.id)) {
      issues.push(error('visual-commit-duplicate', `${where}: commit "${commit.id}" is defined twice`));
    }
    commits.set(commit.id, commit);
  }

  for (const commit of state.commits) {
    for (const parent of commit.parents) {
      if (!commits.has(parent)) {
        issues.push(
          error('visual-commit-parent', `${where}: commit "${commit.id}" parents "${parent}", which does not exist`),
        );
      }
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();

  const visit = (commitId: string): void => {
    if (visited.has(commitId)) {
      return;
    }

    if (visiting.has(commitId)) {
      issues.push(error('visual-commit-cycle', `${where}: commit parent chain contains a cycle at "${commitId}"`));
      return;
    }

    visiting.add(commitId);
    for (const parent of commits.get(commitId)?.parents ?? []) {
      visit(parent);
    }
    visiting.delete(commitId);
    visited.add(commitId);
  };

  for (const commit of state.commits) {
    visit(commit.id);
  }

  const branchNames = new Set<string>();
  const tagNames = new Set<string>();

  for (const branch of state.branches) {
    if (!branch.name.trim() || !branch.at.trim()) {
      issues.push(error('visual-ref-empty', `${where}: branch refs need a name and a commit`));
    }

    if (branchNames.has(branch.name) || tagNames.has(branch.name)) {
      issues.push(error('visual-ref-duplicate', `${where}: ref "${branch.name}" is defined twice`));
    }
    branchNames.add(branch.name);

    if (!commits.has(branch.at)) {
      issues.push(
        error('visual-ref-target', `${where}: branch "${branch.name}" points at unknown commit "${branch.at}"`),
      );
    }
  }

  for (const tag of state.tags) {
    if (!tag.name.trim() || !tag.at.trim()) {
      issues.push(error('visual-ref-empty', `${where}: tag refs need a name and a commit`));
    }

    if (tagNames.has(tag.name) || branchNames.has(tag.name)) {
      issues.push(error('visual-ref-duplicate', `${where}: ref "${tag.name}" is defined twice`));
    }
    tagNames.add(tag.name);

    if (!commits.has(tag.at)) {
      issues.push(
        error('visual-ref-target', `${where}: tag "${tag.name}" points at unknown commit "${tag.at}"`),
      );
    }
  }

  if (!state.head) {
    issues.push(error('visual-head-missing', `${where}: needs a head`));
  } else if (!branchNames.has(state.head) && !commits.has(state.head)) {
    issues.push(
      error(
        'visual-head-unknown',
        `${where}: head "${state.head}" is neither a branch name nor a commit ID`,
      ),
    );
  }
}

function validateDesignDeck(
  entry: DesignDeck,
  courses: Map<string, Course>,
  assetIds: Set<string>,
  issues: Issue[],
): void {
  const doc = entry.document;
  const where = `deck ${doc.course}/${doc.id || '(no id)'}`;

  if (!BLOCK_ID.test(doc.id)) {
    issues.push(error('deck-id', `${where}: deck ID must be lowercase kebab-case`));
  }

  if (!doc.title.trim()) {
    issues.push(error('deck-title', `${where}: needs a title`));
  }

  const course = courses.get(doc.course);

  if (!course) {
    issues.push(error('deck-course', `${where}: course "${doc.course}" does not exist`));
    return;
  }

  if (course.lessons.some((lesson) => lesson.folder === doc.id)) {
    issues.push(
      error(
        'deck-route-collision',
        `${where}: the ID matches a lesson folder; decks and lesson decks share a route`,
      ),
    );
  }

  const fileName = entry.file.split('/').pop()?.replace(/\.json$/i, '');

  if (fileName !== doc.id) {
    issues.push(
      warning(
        'deck-file-name',
        `designs/${entry.file}: file name "${fileName}" does not match deck ID "${doc.id}"`,
      ),
    );
  }

  if (doc.slides.length === 0) {
    issues.push(error('deck-empty', `${where}: has no slides`));
  }

  const states = validateDeckStates(entry, issues);
  const slideIds = new Set<string>();

  for (const slide of doc.slides) {
    validateDesignSlide(entry, course, slide, slideIds, states, assetIds, issues);
  }
}

function validateDeckStates(entry: DesignDeck, issues: Issue[]): Map<string, ResolvedState> {
  const doc = entry.document;
  const where = `deck ${doc.course}/${doc.id}`;
  const states = doc.states ?? [];
  const byId = new Map<string, VisualState>();

  for (const state of states) {
    if (!BLOCK_ID.test(state.id)) {
      issues.push(error('deck-state-id', `${where}: state ID "${state.id}" must be lowercase kebab-case`));
    }

    if (byId.has(state.id)) {
      issues.push(error('deck-state-duplicate', `${where}: state "${state.id}" is defined twice`));
    }
    byId.set(state.id, state);
  }

  for (const state of states) {
    if (state.extends && !byId.has(state.extends)) {
      issues.push(
        error(
          'deck-state-missing',
          `${where}: state "${state.id}" extends unknown state "${state.extends}"`,
        ),
      );
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();

  const visit = (id: string): void => {
    if (visited.has(id)) {
      return;
    }

    if (visiting.has(id)) {
      issues.push(error('deck-state-cycle', `${where}: state inheritance contains a cycle at "${id}"`));
      return;
    }

    visiting.add(id);
    const parent = byId.get(id)?.extends;
    if (parent) {
      visit(parent);
    }
    visiting.delete(id);
    visited.add(id);
  };

  for (const state of states) {
    visit(state.id);
  }

  const resolved = resolveDeckStates(states);
  for (const [id, state] of resolved) {
    validateDeckStateRefs(where, id, state, issues);
  }

  return resolved;
}

function validateDeckStateRefs(
  where: string,
  id: string,
  state: ResolvedState,
  issues: Issue[],
): void {
  const label = `${where} state ${id}`;
  const commits = new Map<string, VisualCommit>();

  for (const commit of state.commits) {
    if (!BLOCK_ID.test(commit.id)) {
      issues.push(error('deck-commit-id', `${label}: commit "${commit.id}" must be lowercase kebab-case`));
    }

    if (commits.has(commit.id)) {
      issues.push(error('deck-commit-duplicate', `${label}: commit "${commit.id}" is defined twice`));
    }
    commits.set(commit.id, commit);
  }

  for (const commit of state.commits) {
    for (const parent of commit.parents) {
      if (!commits.has(parent)) {
        issues.push(
          error('deck-commit-parent', `${label}: commit "${commit.id}" parents unknown commit "${parent}"`),
        );
      }
    }
  }

  const branchNames = new Set<string>();
  const tagNames = new Set<string>();

  for (const branch of state.branches) {
    if (!branch.name.trim() || !branch.at.trim()) {
      issues.push(error('deck-ref-empty', `${label}: branch refs need a name and a commit`));
    }
    if (branchNames.has(branch.name) || tagNames.has(branch.name)) {
      issues.push(error('deck-ref-duplicate', `${label}: ref "${branch.name}" is defined twice`));
    }
    branchNames.add(branch.name);
    if (!commits.has(branch.at)) {
      issues.push(
        error('deck-ref-target', `${label}: branch "${branch.name}" points at unknown commit "${branch.at}"`),
      );
    }
  }

  for (const tag of state.tags) {
    if (!tag.name.trim() || !tag.at.trim()) {
      issues.push(error('deck-ref-empty', `${label}: tag refs need a name and a commit`));
    }
    if (tagNames.has(tag.name) || branchNames.has(tag.name)) {
      issues.push(error('deck-ref-duplicate', `${label}: ref "${tag.name}" is defined twice`));
    }
    tagNames.add(tag.name);
    if (!commits.has(tag.at)) {
      issues.push(
        error('deck-ref-target', `${label}: tag "${tag.name}" points at unknown commit "${tag.at}"`),
      );
    }
  }

  if (!state.head) {
    issues.push(warning('deck-head-missing', `${label}: has no head label`));
  } else if (!branchNames.has(state.head) && !commits.has(state.head)) {
    issues.push(
      error('deck-head-unknown', `${label}: head "${state.head}" is neither a branch name nor a commit ID`),
    );
  }
}

function validateDesignSlide(
  entry: DesignDeck,
  course: Course,
  slide: DeckSlide,
  slideIds: Set<string>,
  states: Map<string, ResolvedState>,
  assetIds: Set<string>,
  issues: Issue[],
): void {
  const doc = entry.document;
  const where = `deck ${doc.course}/${doc.id} slide ${slide.id || '(no id)'}`;

  if (!BLOCK_ID.test(slide.id)) {
    issues.push(error('deck-slide-id', `${where}: slide ID must be lowercase kebab-case`));
  }

  if (slideIds.has(slide.id)) {
    issues.push(error('deck-slide-duplicate', `${where}: slide ID is used twice`));
  }
  slideIds.add(slide.id);

  if (!slide.caption.trim()) {
    issues.push(error('deck-slide-caption', `${where}: needs a caption`));
  }

  if (slide.lesson && !course.lessons.some((lesson) => lesson.folder === slide.lesson)) {
    issues.push(
      error('deck-slide-lesson', `${where}: lesson "${slide.lesson}" does not exist`),
    );
  }

  for (const [index, element] of slide.stage.entries()) {
    validateDesignElement(element, states, assetIds, `${where} element ${index + 1}`, issues);
  }
}

function validateDesignElement(
  element: VisualElement,
  states: Map<string, ResolvedState>,
  assetIds: Set<string>,
  where: string,
  issues: Issue[],
): void {
  if (!VISUAL_ELEMENT_TYPES.includes(element.type)) {
    issues.push(error('deck-element-type', `${where}: unknown element type "${element.type}"`));
    return;
  }

  if (element.type === 'text') {
    if (!element.text || !element.text.trim()) {
      issues.push(error('deck-element-text', `${where}: text element needs text`));
    }
    return;
  }

  if (element.type === 'image') {
    if (!element.asset) {
      issues.push(error('deck-element-asset', `${where}: image element needs an asset`));
    } else if (!assetIds.has(element.asset)) {
      issues.push(error('deck-element-asset-unknown', `${where}: asset "${element.asset}" does not exist`));
    }
    return;
  }

  if (!element.state) {
    issues.push(error('deck-element-state', `${where}: graph element needs a state`));
    return;
  }

  const state = states.get(element.state);

  if (!state) {
    issues.push(error('deck-element-state-unknown', `${where}: state "${element.state}" does not exist`));
    return;
  }

  const refs = new Set([
    'head',
    ...state.commits.map((commit) => commit.id),
    ...state.branches.map((branch) => branch.name),
    ...state.tags.map((tag) => tag.name),
  ]);

  for (const focus of element.focus ?? []) {
    if (!refs.has(focus)) {
      issues.push(
        error('deck-element-focus-unknown', `${where}: focus "${focus}" is not in state "${element.state}"`),
      );
    }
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
      `${result.quizzes} quiz(zes), ${result.flashcards} deck(s), ` +
      `${result.visuals} visual(s), ${result.visualAssets} visual asset(s), ` +
      `${result.decks} authored deck(s), ${result.designAssets} design asset(s), ` +
      `${result.briefs} brief(s), ${result.media} media episode(s)`,
  );
}
