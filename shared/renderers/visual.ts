import type {
  Course,
  Lesson,
  Visual,
  VisualAsset,
  VisualChapter,
  VisualCommit,
  VisualElement,
  VisualRef,
  VisualScene,
  VisualState,
} from './types';
import { rewriteMediaPaths, renderMarkdown } from './text';
import { builtinAssetSvg } from './visual-assets';
import { resolveVisualStates, type ResolvedVisualState } from './visual-state';

const LANE_GAP = 96;
const ROW_GAP = 84;
const MARGIN_X = 76;
const MARGIN_TOP = 96;

export interface ResolvedVisualGraphRef {
  name: string;
  kind: 'branch' | 'tag';
  x: number;
  y: number;
  width: number;
}

export interface ResolvedVisualGraphNode {
  id: string;
  x: number;
  y: number;
  lane: number;
  generation: number;
  message?: string;
  refs: ResolvedVisualGraphRef[];
}

export interface ResolvedVisualGraphEdge {
  from: string;
  to: string;
  path: string;
}

export interface ResolvedVisualGraphHead {
  label: string;
  commitId: string;
  /** Branch name when HEAD is attached; undefined when detached. */
  branch?: string;
  x: number;
  y: number;
  width: number;
}

export interface ResolvedVisualGraph {
  width: number;
  height: number;
  nodes: ResolvedVisualGraphNode[];
  edges: ResolvedVisualGraphEdge[];
  head?: ResolvedVisualGraphHead;
}

export interface ResolvedVisualElement extends VisualElement {
  /** Built-in primitive markup. */
  assetSvg?: string;
  /** Image asset URL. */
  assetSrc?: string;
  assetAlt?: string;
  graph?: ResolvedVisualGraph;
}

export interface ResolvedVisualScene extends Omit<VisualScene, 'stage'> {
  stage: ResolvedVisualElement[];
  /** Rendered Markdown for base visuals. */
  bodyHtml?: string;
}

export interface ResolvedVisualChapter extends Omit<VisualChapter, 'scenes'> {
  scenes: ResolvedVisualScene[];
}

export interface ResolvedVisual extends Omit<Visual, 'chapters'> {
  chapters: ResolvedVisualChapter[];
}

export interface ResolveVisualOptions {
  assets?: VisualAsset[];
  /** URL prefix for image assets, without a trailing slash. */
  assetBase?: string;
  /** URL prefix for design-owned assets; defaults to `assetBase`. */
  designAssetBase?: string;
  /** URL prefix for a base visual's lesson media, without a trailing slash. */
  mediaBase?: string;
}

/**
 * Builds the base visual for a lesson from its blocks in reading order. It is
 * generated on demand and never written to `visuals/`.
 */
export function buildBaseVisual(course: Course, lesson: Lesson): Visual {
  const scenes: VisualScene[] = [];
  const used = new Set<string>();

  const sceneId = (preferred: string): string => {
    let id = preferred;
    let suffix = 2;
    while (used.has(id)) {
      id = `${preferred}-${suffix}`;
      suffix += 1;
    }
    used.add(id);
    return id;
  };

  if (lesson.intro?.trim()) {
    scenes.push({
      id: sceneId('lesson-intro'),
      caption: lesson.title,
      aside: 'Introduction',
      body: lesson.intro,
      stage: [],
    });
  }

  for (const block of lesson.blocks) {
    scenes.push({
      id: sceneId(block.id),
      caption: block.title ?? block.type,
      aside: block.type,
      body: block.body,
      stage: [],
    });
  }

  if (scenes.length === 0) {
    scenes.push({
      id: sceneId('overview'),
      caption: lesson.title,
      aside: 'Lesson',
      stage: [],
    });
  }

  return {
    id: lesson.folder,
    course: course.id,
    kind: 'base',
    title: lesson.title,
    objectives: lesson.objectives.map((objective) => objective.id),
    lessons: [lesson.folder],
    states: [],
    chapters: [
      {
        id: lesson.folder,
        title: lesson.title,
        lesson: lesson.folder,
        scenes,
      },
    ],
  };
}

export function buildBaseVisuals(courses: Course[]): Visual[] {
  return courses.flatMap((course) => course.lessons.map((lesson) => buildBaseVisual(course, lesson)));
}

/**
 * Resolves graph states, image assets, and Markdown into data a player, deck, or
 * video renderer can consume. The result contains no file-system access.
 */
export function resolveVisual(visual: Visual, options: ResolveVisualOptions = {}): ResolvedVisual {
  const resolveStage = createStageResolver(visual.states, options);
  const mediaBase = options.mediaBase;

  return {
    ...visual,
    chapters: visual.chapters.map((chapter) => ({
      ...chapter,
      scenes: chapter.scenes.map((scene) => {
        const body =
          scene.body && scene.body.trim()
            ? mediaBase
              ? rewriteMediaPaths(scene.body, mediaBase)
              : scene.body
            : undefined;

        return {
          ...scene,
          stage: resolveStage(scene.stage),
          bodyHtml: body ? renderMarkdown(body) : undefined,
        };
      }),
    })),
  };
}

/**
 * Builds a reusable stage resolver so a deck can resolve many slides without
 * rebuilding the state and asset maps. Renderers call it with data, never files.
 */
export function createStageResolver(
  stateList: VisualState[] = [],
  options: ResolveVisualOptions = {},
): (stage: VisualElement[]) => ResolvedVisualElement[] {
  const states = resolveVisualStates(stateList);
  const assets = new Map((options.assets ?? []).map((asset) => [asset.id, asset]));
  const assetBase = trimSlash(options.assetBase ?? '');
  const designAssetBase = trimSlash(options.designAssetBase ?? options.assetBase ?? '');

  return (stage) =>
    stage.map((element) => resolveElement(element, states, assets, assetBase, designAssetBase));
}

function resolveElement(
  element: VisualElement,
  states: Map<string, ResolvedVisualState>,
  assets: Map<string, VisualAsset>,
  assetBase: string,
  designAssetBase: string,
): ResolvedVisualElement {
  if (element.type === 'graph') {
    const state = element.state ? states.get(element.state) : undefined;
    return { ...element, graph: state ? layoutGraph(state) : undefined };
  }

  if (element.type === 'image') {
    const asset = element.asset ? assets.get(element.asset) : undefined;
    if (!asset) {
      return { ...element };
    }

    if (asset.kind === 'builtin') {
      return { ...element, assetSvg: builtinAssetSvg(asset.id), assetAlt: asset.alt };
    }

    if (!asset.file) {
      return { ...element, assetAlt: asset.alt };
    }

    const root = asset.source === 'designs' ? designAssetBase : assetBase;
    const src = asset.flat
      ? `${root}/assets/${asset.file}`
      : `${root}/assets/${asset.id}/${asset.file}`;

    return {
      ...element,
      assetSrc: src,
      assetAlt: asset.alt,
    };
  }

  return { ...element };
}

/** Turns a resolved graph state into fixed coordinates for an SVG stage. */
export function layoutGraph(state: ResolvedVisualState): ResolvedVisualGraph {
  const commits: VisualCommit[] = [];
  const byId = new Map<string, VisualCommit>();

  for (const commit of state.commits) {
    if (!byId.has(commit.id)) {
      byId.set(commit.id, commit);
      commits.push(commit);
    }
  }

  const generations = new Map<string, number>();

  const generation = (id: string, visiting = new Set<string>()): number => {
    const cached = generations.get(id);
    if (cached !== undefined) {
      return cached;
    }

    const commit = byId.get(id);
    if (!commit || visiting.has(id)) {
      return 0;
    }

    if (commit.parents.length === 0) {
      generations.set(id, 0);
      return 0;
    }

    visiting.add(id);
    const value =
      1 +
      Math.max(
        ...commit.parents.map((parent) => generation(parent, visiting)),
        0,
      );
    visiting.delete(id);
    generations.set(id, value);
    return value;
  };

  const ordered = commits
    .map((commit, index) => ({ commit, index }))
    .sort(
      (a, b) =>
        generation(a.commit.id) - generation(b.commit.id) || a.index - b.index,
    )
    .map((entry) => entry.commit);

  const laneOf = new Map<string, number>();
  const usedAtGeneration = new Map<number, Set<number>>();

  for (const commit of ordered) {
    const level = generation(commit.id);
    const used = usedAtGeneration.get(level) ?? new Set<number>();
    let lane: number | undefined;

    for (const parent of commit.parents) {
      const parentLane = laneOf.get(parent);
      if (parentLane !== undefined && !used.has(parentLane)) {
        lane = parentLane;
        break;
      }
    }

    if (lane === undefined) {
      lane = 0;
      while (used.has(lane)) {
        lane += 1;
      }
    }

    used.add(lane);
    usedAtGeneration.set(level, used);
    laneOf.set(commit.id, lane);
  }

  const maxGeneration = Math.max(0, ...ordered.map((commit) => generation(commit.id)));
  const maxLane = Math.max(0, ...[...laneOf.values()]);
  const width = Math.max(360, MARGIN_X * 2 + maxLane * LANE_GAP + 80);
  const height = Math.max(220, MARGIN_TOP + maxGeneration * ROW_GAP + 96);

  const refsByCommit = new Map<string, ResolvedVisualGraphRef[]>();
  const addRef = (ref: VisualRef, kind: 'branch' | 'tag') => {
    const list = refsByCommit.get(ref.at) ?? [];
    list.push({ name: ref.name, kind, x: 0, y: 0, width: refWidth(ref.name) });
    refsByCommit.set(ref.at, list);
  };

  for (const branch of state.branches) {
    addRef(branch, 'branch');
  }
  for (const tag of state.tags) {
    addRef(tag, 'tag');
  }

  const nodes: ResolvedVisualGraphNode[] = ordered.map((commit) => {
    const lane = laneOf.get(commit.id) ?? 0;
    const level = generation(commit.id);
    const x = MARGIN_X + lane * LANE_GAP;
    const y = MARGIN_TOP + level * ROW_GAP;
    const refs = (refsByCommit.get(commit.id) ?? []).map((ref, index) => ({
      ...ref,
      x: clampLabel(x, ref.width, width),
      y: y - 34 - index * 20,
    }));

    return {
      id: commit.id,
      x,
      y,
      lane,
      generation: level,
      message: commit.message,
      refs,
    };
  });

  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  const edges: ResolvedVisualGraphEdge[] = [];
  for (const commit of ordered) {
    const child = nodeById.get(commit.id);
    if (!child) {
      continue;
    }

    for (const parentId of commit.parents) {
      const parent = nodeById.get(parentId);
      if (!parent) {
        continue;
      }

      const midY = (parent.y + child.y) / 2;
      const path =
        parent.x === child.x
          ? `M ${parent.x} ${parent.y} L ${child.x} ${child.y}`
          : `M ${parent.x} ${parent.y} C ${parent.x} ${midY}, ${child.x} ${midY}, ${child.x} ${child.y}`;

      edges.push({ from: parent.id, to: child.id, path });
    }
  }

  const head = resolveHead(state, nodeById, width);

  return { width, height, nodes, edges, head };
}

function resolveHead(
  state: ResolvedVisualState,
  nodes: Map<string, ResolvedVisualGraphNode>,
  graphWidth: number,
): ResolvedVisualGraphHead | undefined {
  if (!state.head) {
    return undefined;
  }

  const branch = state.branches.find((entry) => entry.name === state.head);
  const commitId = branch?.at ?? state.head;
  const node = nodes.get(commitId);

  if (!node) {
    return undefined;
  }

  const label = branch ? `HEAD -> ${branch.name}` : 'HEAD (detached)';
  const labelWidth = refWidth(label);

  return {
    label,
    commitId,
    branch: branch?.name,
    x: clampLabel(node.x, labelWidth, graphWidth),
    y: node.y + 38,
    width: labelWidth,
  };
}

function refWidth(name: string): number {
  return Math.max(44, name.length * 7 + 18);
}

function clampLabel(x: number, labelWidth: number, graphWidth: number): number {
  const half = labelWidth / 2 + 6;
  return Math.min(Math.max(x, half), graphWidth - half);
}

function trimSlash(value: string): string {
  return value.replace(/\/+$/, '');
}
