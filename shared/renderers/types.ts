import type { DeckDocument } from './deck';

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

/** One lesson entry in a brief manifest. */
export interface BriefLesson {
  lesson: string;
  /** Block types for this lesson only; overrides the brief-level filter. */
  blocks?: BlockType[];
}

/** One resolved section of a brief: a lesson and the blocks selected from it. */
export interface BriefSection {
  lesson: string;
  title: string;
  blocks: Block[];
}

/**
 * A brief is a composition of existing lesson blocks. It has no objectives,
 * quizzes, or scenarios of its own, and its sections are resolved at build time
 * so the site renders them without reading content again.
 */
export interface Brief {
  id: string;
  /** Folder name inside `courses/<course>/briefs/`. */
  folder: string;
  /** The course that owns the brief. */
  course: string;
  /** What `brief.yaml` declares, when it declares one; used for validation. */
  declaredCourse?: string;
  declaredId?: string;
  title: string;
  /** Block-type filter for lessons that do not declare their own. */
  blocks: BlockType[];
  lessons: BriefLesson[];
  sections: BriefSection[];
  intro?: string;
  introFile?: string;
  outro?: string;
  outroFile?: string;
  file: string;
}

export interface ContentManifest {
  courses: Course[];
  quizzes: Quiz[];
  flashcards: FlashcardDeck[];
  visuals: Visual[];
  visualAssets: VisualAsset[];
  /** Repo-authored decks from `designs/`. */
  decks: DeckDocument[];
  /** Image assets owned by `designs/assets/`. */
  designAssets: VisualAsset[];
  briefs: Brief[];
  /** Authored video and audio episodes from `media/`. */
  media: MediaEpisode[];
}

/**
 * A visual is an authored sequence of chapters and scenes, or a base visual
 * generated from a lesson's blocks. Authored visuals live in `visuals/`; base
 * visuals are produced by the renderer and never loaded from disk.
 */
export const VISUAL_KINDS = ['base', 'lesson', 'story'] as const;

export type VisualKind = (typeof VISUAL_KINDS)[number];

export const VISUAL_ASSET_KINDS = ['builtin', 'image'] as const;

export type VisualAssetKind = (typeof VISUAL_ASSET_KINDS)[number];

export const VISUAL_ORIGINS = ['authored', 'generated', 'uploaded', 'ai'] as const;

export type VisualOrigin = (typeof VISUAL_ORIGINS)[number];

export const VISUAL_STORAGES = ['repo', 'db'] as const;

export type VisualStorage = (typeof VISUAL_STORAGES)[number];

/** Where an image asset lives: the shared visual assets or design-owned assets. */
export const VISUAL_ASSET_SOURCES = ['visuals', 'designs'] as const;

export type VisualAssetSource = (typeof VISUAL_ASSET_SOURCES)[number];

export const VISUAL_ELEMENT_TYPES = ['graph', 'text', 'image'] as const;

export type VisualElementType = (typeof VISUAL_ELEMENT_TYPES)[number];

export interface VisualCommit {
  id: string;
  parents: string[];
  message?: string;
}

/** A branch or tag label pointing at a commit. */
export interface VisualRef {
  name: string;
  at: string;
}

/**
 * One graph state. A state may extend another state; the loader and validator
 * resolve inheritance. Fields are optional because a state inherits anything it
 * does not declare.
 */
export interface VisualState {
  id: string;
  extends?: string;
  commits?: VisualCommit[];
  branches?: VisualRef[];
  tags?: VisualRef[];
  /** A branch name (attached HEAD) or a commit ID (detached HEAD). */
  head?: string;
}

/**
 * One element on a scene stage. Fields are optional because the loader carries
 * malformed elements to the validator instead of throwing during the build.
 */
export interface VisualElement {
  type: VisualElementType;
  /** graph */
  state?: string;
  /** graph: commit IDs or ref names to emphasise. */
  focus?: string[];
  /** text */
  text?: string;
  title?: string;
  tone?: 'note' | 'warning';
  /** image */
  asset?: string;
  label?: string;
}

export interface VisualScene {
  id: string;
  caption: string;
  aside?: string;
  command?: string;
  output?: string;
  /** Markdown source. Base visuals set this from a lesson block; authored scenes use `stage`. */
  body?: string;
  stage: VisualElement[];
}

export interface VisualChapter {
  id: string;
  title: string;
  lesson: string;
  scenes: VisualScene[];
}

export interface Visual {
  id: string;
  course: string;
  kind: VisualKind;
  title: string;
  metaphor?: string;
  /** Existing objective IDs this visual explains. Visuals never define new ones. */
  objectives: string[];
  /** Derived from the chapters' lessons. */
  lessons: string[];
  states: VisualState[];
  chapters: VisualChapter[];
  file?: string;
}

export interface VisualAsset {
  id: string;
  kind: VisualAssetKind;
  alt: string;
  /** Image file name inside `<source>/assets/<id>/`, or inside `<source>/assets/` when `flat` is set. */
  file?: string;
  origin: VisualOrigin;
  storage: VisualStorage;
  /** Defaults to `visuals` when omitted. */
  source?: VisualAssetSource;
  /** A media-library upload stored directly in `assets/` rather than an asset folder. */
  flat?: boolean;
  credit?: string;
}

export const MEDIA_KINDS = ['video', 'audio'] as const;

export type MediaKind = (typeof MEDIA_KINDS)[number];

/** One line of the transcript, tied to a playback position in seconds. */
export interface MediaCue {
  start: number;
  end?: number;
  text: string;
}

/** A WebVTT caption track, either authored or written from a transcript. */
export interface MediaCaptionTrack {
  label: string;
  src: string;
  lang?: string;
  default?: boolean;
  /** True when the build writes this track from the render's transcript. */
  generated?: boolean;
}

/**
 * One rendered form of an episode. An episode is a folder with `episode.yaml`,
 * a shared `transcript.yaml`, and one subfolder per render, each holding a
 * `manifest.yaml`. Audio and video renders are independent: they share the
 * episode metadata and, when their timing matches, the transcript.
 */
export interface MediaEpisode {
  /** Episode folder name, for example `snapshots-not-deltas`. */
  id: string;
  /** Render folder name, for example `audio`, `video`, or `video-intro`. */
  render: string;
  course: string;
  lesson?: string;
  title: string;
  description?: string;
  kind: MediaKind;
  /** Optional name for this render when an episode has more than one of a kind. */
  label?: string;
  source: string;
  poster?: string;
  duration?: number;
  /** Caption tracks; generated for repo-hosted video, authored for embeds. */
  captions: MediaCaptionTrack[];
  transcript: MediaCue[];
  /** Language of the generated caption track. */
  lang?: string;
  /** Episode-relative transcript file the render points at, when it is a file. */
  transcriptFile?: string;
  /** Label captured from the transcript file. */
  transcriptLabel?: string;
  file: string;
  /** The episode `id` declared in `episode.yaml`, when present. */
  declaredId?: string;
  /** The `course` declared in `episode.yaml`, when present. */
  declaredCourse?: string;
}

/**
 * Assets drawn by the renderer rather than loaded from an image file. The ID is
 * the renderer's stable name, so scenes can share primitives across lessons.
 */
export const BUILTIN_VISUAL_ASSETS: VisualAsset[] = [
  { id: 'document', kind: 'builtin', alt: 'A blank document page.', origin: 'authored', storage: 'repo' },
  { id: 'person', kind: 'builtin', alt: 'A person.', origin: 'authored', storage: 'repo' },
  { id: 'counter', kind: 'builtin', alt: 'A work counter.', origin: 'authored', storage: 'repo' },
  { id: 'tray', kind: 'builtin', alt: 'A shallow tray.', origin: 'authored', storage: 'repo' },
  { id: 'box', kind: 'builtin', alt: 'A storage box.', origin: 'authored', storage: 'repo' },
  { id: 'tab', kind: 'builtin', alt: 'A small tab label.', origin: 'authored', storage: 'repo' },
  { id: 'marker', kind: 'builtin', alt: 'A marker showing the current position.', origin: 'authored', storage: 'repo' },
  { id: 'sticker', kind: 'builtin', alt: 'A round sticker.', origin: 'authored', storage: 'repo' },
  { id: 'arrow', kind: 'builtin', alt: 'An arrow.', origin: 'authored', storage: 'repo' },
];
