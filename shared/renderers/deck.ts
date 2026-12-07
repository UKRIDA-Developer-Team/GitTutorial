import type {
  Visual,
  VisualAsset,
  VisualElement,
  VisualElementType,
  VisualState,
} from './types';
import { renderMarkdown, rewriteMediaPaths } from './text';
import {
  createStageResolver,
  type ResolvedVisual,
  type ResolvedVisualElement,
  type ResolveVisualOptions,
} from './visual';

/**
 * A deck is a flat sequence of slides built from visual scenes or authored as a
 * document. The document is storage-agnostic: a local draft, a repo file, or a
 * future database row all use the same shape.
 */
export const DECK_VERSION = 1;

export const DECK_KINDS = ['deck'] as const;

export type DeckKind = (typeof DECK_KINDS)[number];

export interface DeckSlide {
  id: string;
  /** Grouping label, usually the source chapter title. */
  chapter?: string;
  lesson?: string;
  caption: string;
  aside?: string;
  /** Speaker notes. Never shown on the printed slide. */
  notes?: string;
  body?: string;
  command?: string;
  output?: string;
  stage: VisualElement[];
}

export interface DeckDocument {
  version: number;
  id: string;
  course: string;
  kind: DeckKind;
  title: string;
  metaphor?: string;
  /** Graph states the slides may reference. Copied from a source visual. */
  states?: VisualState[];
  slides: DeckSlide[];
  revision?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export type DeckSourceType = 'visual' | 'document';

export interface DeckSource {
  type: DeckSourceType;
  visualId?: string;
  visualKind?: string;
  file?: string;
}

export interface ResolvedDeckSlide extends Omit<DeckSlide, 'stage'> {
  chapter: string;
  stage: ResolvedVisualElement[];
  /** Rendered Markdown body. */
  bodyHtml?: string;
}

export interface ResolvedDeck {
  id: string;
  course: string;
  kind: DeckKind;
  title: string;
  metaphor?: string;
  /** Graph states the slides may reference. */
  states?: VisualState[];
  slides: ResolvedDeckSlide[];
  revision?: number;
  updatedAt?: string;
  updatedBy?: string;
  source: DeckSource;
}

export interface ParseDeckResult {
  deck?: DeckDocument;
  issues: string[];
}

const ELEMENT_TYPES: VisualElementType[] = ['graph', 'text', 'image'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const strings = (value: unknown): string[] | undefined =>
  Array.isArray(value) ? value.map((entry) => String(entry)) : undefined;

const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/** Flattens a resolved visual into a deck. Every scene becomes one slide. */
export function deckFromVisual(visual: ResolvedVisual): ResolvedDeck {
  const used = new Set<string>();
  const uniqueId = (preferred: string): string => {
    const seed = preferred.trim() || 'slide';
    let id = seed;
    let suffix = 2;
    while (used.has(id)) {
      id = `${seed}-${suffix}`;
      suffix += 1;
    }
    used.add(id);
    return id;
  };

  const slides: ResolvedDeckSlide[] = visual.chapters.flatMap((chapter) =>
    chapter.scenes.map((scene) => ({
      id: uniqueId(scene.id),
      chapter: chapter.title,
      lesson: chapter.lesson,
      caption: scene.caption,
      aside: scene.aside,
      notes: '',
      body: scene.body,
      command: scene.command,
      output: scene.output,
      stage: scene.stage,
      bodyHtml: scene.bodyHtml,
    })),
  );

  return {
    id: visual.id,
    course: visual.course,
    kind: 'deck',
    title: visual.title,
    metaphor: visual.metaphor,
    states: visual.states,
    slides,
    source: {
      type: 'visual',
      visualId: visual.id,
      visualKind: visual.kind,
    },
  };
}

/** Turns a resolved deck into an editable, versioned document. */
export function deckDocumentFromResolved(
  deck: ResolvedDeck,
  options: { id?: string; updatedAt?: string } = {},
): DeckDocument {
  return {
    version: DECK_VERSION,
    id: options.id ?? deck.id,
    course: deck.course,
    kind: 'deck',
    title: deck.title,
    metaphor: deck.metaphor,
    states: deck.states,
    slides: deck.slides.map((slide, index) => ({
      id: slide.id || `slide-${index + 1}`,
      chapter: slide.chapter,
      lesson: slide.lesson,
      caption: slide.caption,
      aside: slide.aside,
      notes: slide.notes,
      body: slide.body,
      command: slide.command,
      output: slide.output,
      stage: slide.stage.map(rawElement),
    })),
    revision: deck.revision ?? 0,
    updatedAt: options.updatedAt ?? new Date().toISOString(),
  };
}

/** Copies a source visual, including graph states, into an editable document. */
export function deckDocumentFromVisual(
  visual: Visual,
  options: { id?: string; updatedAt?: string } = {},
): DeckDocument {
  const used = new Set<string>();
  const uniqueId = (preferred: string): string => {
    const seed = preferred.trim() || 'slide';
    let id = seed;
    let suffix = 2;
    while (used.has(id)) {
      id = `${seed}-${suffix}`;
      suffix += 1;
    }
    used.add(id);
    return id;
  };

  return {
    version: DECK_VERSION,
    id: options.id ?? visual.id,
    course: visual.course,
    kind: 'deck',
    title: visual.title,
    metaphor: visual.metaphor,
    states: visual.states,
    slides: visual.chapters.flatMap((chapter) =>
      chapter.scenes.map((scene) => ({
        id: uniqueId(scene.id),
        chapter: chapter.title,
        lesson: chapter.lesson,
        caption: scene.caption,
        aside: scene.aside,
        notes: '',
        body: scene.body,
        command: scene.command,
        output: scene.output,
        stage: scene.stage.map(rawElement),
      })),
    ),
    revision: 0,
    updatedAt: options.updatedAt ?? new Date().toISOString(),
  };
}

export interface ResolveDeckOptions extends ResolveVisualOptions {
  file?: string;
}

/** Resolves document slides into renderer-ready data. It never touches disk. */
export function resolveDeckDocument(
  document: DeckDocument,
  options: ResolveDeckOptions = {},
): ResolvedDeck {
  const resolveStage = createStageResolver(document.states, options);
  const mediaBase = options.mediaBase;

  return {
    id: document.id,
    course: document.course,
    kind: 'deck',
    title: document.title,
    metaphor: document.metaphor,
    states: document.states,
    revision: document.revision,
    updatedAt: document.updatedAt,
    updatedBy: document.updatedBy,
    slides: document.slides.map((slide, index) => {
      const body =
        slide.body && slide.body.trim()
          ? mediaBase
            ? rewriteMediaPaths(slide.body, mediaBase)
            : slide.body
          : undefined;

      return {
        ...slide,
        id: slide.id || `slide-${index + 1}`,
        chapter: slide.chapter ?? document.title,
        stage: resolveStage(slide.stage),
        bodyHtml: body ? renderMarkdown(body) : undefined,
      };
    }),
    source: { type: 'document', file: options.file },
  };
}

/**
 * Parses an unknown value into a deck document without throwing. Malformed
 * slides and elements are dropped and reported, so a bad file cannot break a
 * build or a page.
 */
export function parseDeckDocument(value: unknown): ParseDeckResult {
  const issues: string[] = [];

  if (!isRecord(value)) {
    return { issues: ['Deck must be a JSON object.'] };
  }

  const version = typeof value.version === 'number' ? value.version : DECK_VERSION;
  if (value.version !== undefined && value.version !== DECK_VERSION) {
    issues.push(`Unsupported deck version ${String(value.version)}; expected ${DECK_VERSION}.`);
  }

  if (value.kind !== undefined && value.kind !== 'deck') {
    issues.push(`Expected kind "deck", found "${String(value.kind)}".`);
  }

  const id = text(value.id);
  const course = text(value.course);
  const title = text(value.title);

  if (!id) {
    issues.push('Deck is missing an id.');
  }
  if (!course) {
    issues.push('Deck is missing a course.');
  }
  if (!title) {
    issues.push('Deck is missing a title.');
  }
  if (!Array.isArray(value.slides)) {
    issues.push('Deck is missing a slides array.');
  }

  if (!id || !course || !title || !Array.isArray(value.slides)) {
    return { issues };
  }

  const slides = parseSlides(value.slides, issues);
  if (slides.length === 0) {
    issues.push('Deck has no usable slides.');
  }

  return {
    deck: {
      version,
      id,
      course,
      kind: 'deck',
      title,
      metaphor: text(value.metaphor),
      states: parseStates(value.states, issues),
      slides,
      revision: typeof value.revision === 'number' ? value.revision : undefined,
      updatedAt: text(value.updatedAt),
      updatedBy: text(value.updatedBy),
    },
    issues,
  };
}

function parseSlides(value: unknown[], issues: string[]): DeckSlide[] {
  const used = new Set<string>();

  return value.flatMap((entry, index) => {
    if (!isRecord(entry)) {
      issues.push(`Slide ${index + 1} is not an object.`);
      return [];
    }

    const preferred = text(entry.id) ?? `slide-${index + 1}`;
    let id = preferred;
    let suffix = 2;
    while (used.has(id)) {
      id = `${preferred}-${suffix}`;
      suffix += 1;
    }
    used.add(id);

    const caption = text(entry.caption);
    if (!caption) {
      issues.push(`Slide ${id} is missing a caption.`);
    }

    const stage = parseStage(entry.stage, id, issues);

    return [
      {
        id,
        chapter: text(entry.chapter),
        lesson: text(entry.lesson),
        caption: caption ?? '',
        aside: text(entry.aside),
        notes: typeof entry.notes === 'string' ? entry.notes : undefined,
        body: typeof entry.body === 'string' ? entry.body : undefined,
        command: typeof entry.command === 'string' ? entry.command : undefined,
        output: typeof entry.output === 'string' ? entry.output : undefined,
        stage,
      },
    ];
  });
}

function parseStage(value: unknown, slideId: string, issues: string[]): VisualElement[] {
  return records(value).flatMap((entry, index) => {
    const type = String(entry.type ?? '') as VisualElementType;

    if (!ELEMENT_TYPES.includes(type)) {
      issues.push(`Slide ${slideId} element ${index + 1} has unknown type "${type}".`);
      return [];
    }

    const tone = text(entry.tone);

    return [
      {
        type,
        state: text(entry.state),
        focus: strings(entry.focus),
        text: typeof entry.text === 'string' ? entry.text : undefined,
        title: text(entry.title),
        tone: tone === 'note' || tone === 'warning' ? tone : undefined,
        asset: text(entry.asset),
        label: text(entry.label),
      },
    ];
  });
}

function parseStates(value: unknown, issues: string[]): VisualState[] {
  if (value === undefined) {
    return [];
  }
  if (!isRecord(value) && !Array.isArray(value)) {
    issues.push('Deck states must be an object or a list.');
    return [];
  }

  const entries: [string, Record<string, unknown>][] = Array.isArray(value)
    ? value.flatMap((entry, index) => {
        if (!isRecord(entry)) {
          issues.push(`State ${index + 1} is not an object.`);
          return [];
        }
        const id = text(entry.id);
        return id ? [[id, entry] as [string, Record<string, unknown>]] : [];
      })
    : Object.entries(value).filter((entry): entry is [string, Record<string, unknown>] =>
        isRecord(entry[1]),
      );

  return entries.map(([id, raw]) => ({
    id,
    extends: text(raw.extends),
    commits: Array.isArray(raw.commits)
      ? records(raw.commits).map((commit) => ({
          id: String(commit.id ?? ''),
          parents: strings(commit.parents) ?? [],
          message: text(commit.message),
        }))
      : undefined,
    branches: Array.isArray(raw.branches)
      ? records(raw.branches).map((ref) => ({
          name: String(ref.name ?? ''),
          at: String(ref.at ?? ''),
        }))
      : undefined,
    tags: Array.isArray(raw.tags)
      ? records(raw.tags).map((ref) => ({
          name: String(ref.name ?? ''),
          at: String(ref.at ?? ''),
        }))
      : undefined,
    head: text(raw.head),
  }));
}

/** Strips resolved-only fields so a deck document stays plain and portable. */
function rawElement(element: VisualElement | ResolvedVisualElement): VisualElement {
  return {
    type: element.type,
    state: element.state,
    focus: element.focus,
    text: element.text,
    title: element.title,
    tone: element.tone,
    asset: element.asset,
    label: element.label,
  };
}

/** A readable, file-safe id for a local draft. */
export function slugifyDeckId(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  return slug || 'untitled-deck';
}

/** Returns a copy of a resolved visual's assets list for the editor picker. */
export function deckAssetChoices(assets: VisualAsset[]): VisualAsset[] {
  return [...assets].sort((a, b) => a.id.localeCompare(b.id));
}
