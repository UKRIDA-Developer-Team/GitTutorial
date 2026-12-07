import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type {
  Visual,
  VisualAsset,
  VisualAssetKind,
  VisualAssetSource,
  VisualChapter,
  VisualCommit,
  VisualElement,
  VisualElementType,
  VisualKind,
  VisualOrigin,
  VisualRef,
  VisualScene,
  VisualState,
  VisualStorage,
} from '../../shared/renderers/types';
import { BUILTIN_VISUAL_ASSETS } from '../../shared/renderers/types';

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw =>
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

const records = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/** Reads `visuals/<course>/<id>.yaml`. A missing folder yields an empty list. */
export function loadVisuals(root = process.env.VISUAL_DIR ?? 'visuals'): Visual[] {
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return [];
  }

  const visuals: Visual[] = [];

  for (const course of courseFolders(root)) {
    const courseDir = join(root, course);

    for (const file of yamlFiles(courseDir)) {
      const parsed = (parseYaml(readFileSync(join(courseDir, file), 'utf8')) ?? {}) as unknown;
      const raw = isRecord(parsed) ? parsed : {};
      const chapters = parseChapters(raw.chapters);
      const lessons = [
        ...new Set(
          chapters
            .map((chapter) => chapter.lesson)
            .filter((lesson): lesson is string => lesson.length > 0),
        ),
      ];

      visuals.push({
        id: file.replace(/\.ya?ml$/i, ''),
        course,
        kind: String(raw.kind ?? '') as VisualKind,
        title: text(raw.title) ?? file.replace(/\.ya?ml$/i, ''),
        metaphor: text(raw.metaphor),
        objectives: strings(raw.objectives) ?? [],
        lessons,
        states: parseStates(raw.states),
        chapters,
        file,
      });
    }
  }

  return visuals;
}

/**
 * Reads image assets from `visuals/assets/<id>/asset.yaml`. Built-in assets are
 * code-defined; use `allVisualAssets()` when the renderer needs both.
 */
export function loadVisualAssets(root = process.env.VISUAL_DIR ?? 'visuals'): VisualAsset[] {
  return loadAssetsFrom(join(root, 'assets'), 'visuals');
}

/** Reads image assets from any `<root>/assets/<id>/asset.yaml` folder. */
export function loadAssetsFrom(assetsRoot: string, source: VisualAssetSource): VisualAsset[] {
  if (!existsSync(assetsRoot) || !statSync(assetsRoot).isDirectory()) {
    return [];
  }

  const assets: VisualAsset[] = [];

  for (const folder of readdirSync(assetsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
    const manifestPath = join(assetsRoot, folder, 'asset.yaml');

    if (!existsSync(manifestPath)) {
      continue;
    }

    const parsed = (parseYaml(readFileSync(manifestPath, 'utf8')) ?? {}) as unknown;
    const raw = isRecord(parsed) ? parsed : {};
    const kind = String(raw.kind ?? 'image') as VisualAssetKind;
    const origin = String(raw.origin ?? 'authored') as VisualOrigin;
    const storage = String(raw.storage ?? 'repo') as VisualStorage;

    assets.push({
      id: text(raw.id) ?? folder,
      kind,
      alt: text(raw.alt) ?? '',
      file: text(raw.file),
      origin,
      storage,
      source,
      credit: text(raw.credit),
    });
  }

  const used = new Set(assets.map((asset) => asset.id));

  if (source === 'designs') {
    for (const file of readdirSync(assetsRoot, { withFileTypes: true })
      .filter((entry) => entry.isFile() && isImageFile(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
      const id = file.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

      if (!id || used.has(id)) {
        continue;
      }

      used.add(id);
      assets.push({
        id,
        kind: 'image',
        alt: file,
        file,
        origin: 'uploaded',
        storage: 'repo',
        source,
        flat: true,
      });
    }
  }

  return assets;
}

function isImageFile(name: string): boolean {
  return /\.(svg|png|jpe?g|webp|gif|avif)$/i.test(name);
}

/** Built-in primitives followed by repo image assets. */
export function allVisualAssets(root = process.env.VISUAL_DIR ?? 'visuals'): VisualAsset[] {
  return [...BUILTIN_VISUAL_ASSETS, ...loadVisualAssets(root)];
}

function parseChapters(value: unknown): VisualChapter[] {
  return records(value).map((raw) => ({
    id: text(raw.id) ?? '',
    title: text(raw.title) ?? '',
    lesson: text(raw.lesson) ?? '',
    scenes: parseScenes(raw.scenes),
  }));
}

function parseScenes(value: unknown): VisualScene[] {
  return records(value).map((raw) => ({
    id: text(raw.id) ?? '',
    caption: text(raw.caption) ?? '',
    aside: text(raw.aside),
    command: text(raw.command),
    output: text(raw.output),
    stage: parseStage(raw.stage),
  }));
}

function parseStage(value: unknown): VisualElement[] {
  return records(value).map((raw) => {
    const tone = text(raw.tone);

    return {
      type: String(raw.type ?? '') as VisualElementType,
      state: text(raw.state),
      focus: strings(raw.focus),
      text: typeof raw.text === 'string' ? raw.text : undefined,
      title: text(raw.title),
      tone: tone === 'note' || tone === 'warning' ? tone : undefined,
      asset: text(raw.asset),
      label: text(raw.label),
    };
  });
}

function parseStates(value: unknown): VisualState[] {
  if (!isRecord(value)) {
    return [];
  }

  return Object.entries(value).map(([id, entry]) => {
    const raw = isRecord(entry) ? entry : {};

    return {
      id,
      extends: text(raw.extends),
      commits: Array.isArray(raw.commits) ? records(raw.commits).map(parseCommit) : undefined,
      branches: Array.isArray(raw.branches) ? records(raw.branches).map(parseRef) : undefined,
      tags: Array.isArray(raw.tags) ? records(raw.tags).map(parseRef) : undefined,
      head: text(raw.head),
    };
  });
}

function parseCommit(raw: Raw): VisualCommit {
  return {
    id: String(raw.id ?? ''),
    parents: strings(raw.parents) ?? [],
    message: text(raw.message),
  };
}

function parseRef(raw: Raw): VisualRef {
  return {
    name: String(raw.name ?? ''),
    at: String(raw.at ?? ''),
  };
}

function courseFolders(root: string): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'assets')
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

function yamlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.ya?ml$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
