import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { MediaCaptionTrack, MediaCue, MediaEpisode, MediaKind } from '../../shared/renderers/types';
import { isRemoteMedia, isSafeMediaPath } from '../../shared/renderers/media';

type Raw = Record<string, unknown>;

export interface MediaLoadResult {
  episodes: MediaEpisode[];
  issues: string[];
}

interface EpisodeMeta {
  title?: string;
  lesson?: string;
  description?: string;
  declaredId?: string;
  declaredCourse?: string;
}

interface Transcript {
  cues: MediaCue[];
  lang: string;
  label: string;
  file?: string;
}

const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const number = (value: unknown): number | undefined => {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return Number(value.trim());
  }
  return undefined;
};

const records = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const defaultLabel = (lang: string): string => (lang === 'en' ? 'English' : lang);

/**
 * Reads `media/<course>/<episode>/episode.yaml` plus one
 * `<render>/manifest.yaml` per rendered form. A missing folder yields no
 * episodes.
 */
export function loadMedia(root = process.env.MEDIA_DIR ?? 'media'): MediaLoadResult {
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return { episodes: [], issues: [] };
  }

  const episodes: MediaEpisode[] = [];
  const issues: string[] = [];

  for (const course of courseFolders(root)) {
    const courseDir = join(root, course);

    for (const entry of readdirSync(courseDir, { withFileTypes: true })) {
      if (entry.isFile() && /\.ya?ml$/i.test(entry.name) && !entry.name.startsWith('.')) {
        issues.push(
          `media/${course}/${entry.name}: media manifests live in <episode>/<render>/manifest.yaml.`,
        );
      }
    }

    for (const name of childFolders(courseDir)) {
      const episodeDir = join(courseDir, name);
      const metaFile = join(episodeDir, 'episode.yaml');
      const where = `media/${course}/${name}`;

      if (!existsSync(metaFile)) {
        const orphan = childFolders(episodeDir).some((child) =>
          existsSync(join(episodeDir, child, 'manifest.yaml')),
        );
        if (orphan) {
          issues.push(`${where}: episode folder needs an episode.yaml.`);
        }
        continue;
      }

      const metaRaw = readYaml(metaFile, `${where}/episode.yaml`, issues);
      if (!metaRaw) {
        continue;
      }
      const meta = episodeMeta(metaRaw);

      for (const render of childFolders(episodeDir)) {
        const manifestFile = join(episodeDir, render, 'manifest.yaml');
        if (!existsSync(manifestFile)) {
          continue;
        }

        const manifest = readYaml(manifestFile, `${where}/${render}/manifest.yaml`, issues);
        if (!manifest) {
          continue;
        }

        episodes.push(
          buildEpisode({
            course,
            name,
            render,
            meta,
            manifest,
            episodeDir,
            where,
            issues,
          }),
        );
      }
    }
  }

  return { episodes, issues };
}

interface BuildInput {
  course: string;
  name: string;
  render: string;
  meta: EpisodeMeta;
  manifest: Raw;
  episodeDir: string;
  where: string;
  issues: string[];
}

function buildEpisode(input: BuildInput): MediaEpisode {
  const { course, name, render, meta, manifest, episodeDir, where, issues } = input;

  const kind = String(manifest.kind ?? '') as MediaKind;
  const source = text(manifest.source) ?? '';
  const transcript = readTranscript(episodeDir, manifest, where, issues);
  const label = text(manifest.label);

  if (manifest.label !== undefined && !label) {
    issues.push(`${where}/${render}: label must be non-empty text.`);
  }

  if (!isRemoteMedia(source) && records(manifest.captions).length > 0) {
    issues.push(
      `${where}/${render}: captions are generated from the transcript; remove the captions list.`,
    );
  }

  return {
    id: name,
    render,
    course,
    lesson: meta.lesson,
    title: meta.title ?? '',
    description: meta.description,
    kind,
    ...(label ? { label } : {}),
    source,
    poster: text(manifest.poster),
    duration: number(manifest.duration),
    captions: captionsFor(kind, source, manifest, transcript, render),
    transcript: transcript?.cues ?? [],
    lang: transcript?.lang,
    ...(transcript?.file ? { transcriptFile: transcript.file } : {}),
    ...(transcript?.label ? { transcriptLabel: transcript.label } : {}),
    file: `${where}/${render}/manifest.yaml`,
    ...(meta.declaredId ? { declaredId: meta.declaredId } : {}),
    ...(meta.declaredCourse ? { declaredCourse: meta.declaredCourse } : {}),
  };
}

function episodeMeta(raw: Raw): EpisodeMeta {
  return {
    title: text(raw.title),
    lesson: text(raw.lesson),
    description: text(raw.description),
    declaredId: text(raw.id),
    declaredCourse: text(raw.course),
  };
}

/**
 * Cues come from a shared transcript file or, for remote episodes with no
 * repo transcript, from an inline list.
 */
function readTranscript(
  episodeDir: string,
  manifest: Raw,
  where: string,
  issues: string[],
): Transcript | undefined {
  const ref = manifest.transcript;
  const manifestLang = text(manifest.lang) ?? 'en';

  if (Array.isArray(ref)) {
    return {
      cues: parseCues(ref),
      lang: manifestLang,
      label: defaultLabel(manifestLang),
    };
  }

  if (typeof ref !== 'string' || !ref.trim()) {
    return undefined;
  }

  const relative = ref.replace(/^\.\//, '');
  if (!isSafeMediaPath(relative)) {
    issues.push(`${where}: transcript must stay inside the episode folder.`);
    return undefined;
  }

  const file = join(episodeDir, relative);
  if (!existsSync(file) || !statSync(file).isFile()) {
    issues.push(`${where}: transcript file "${relative}" does not exist.`);
    return undefined;
  }

  const parsed = readYaml(file, `${where}/${relative}`, issues);
  if (!parsed) {
    return undefined;
  }

  const lang = (isRecord(parsed) && text(parsed.lang)) || manifestLang;
  const label = (isRecord(parsed) && text(parsed.label)) || defaultLabel(lang);

  return { cues: parseCues(parsed.cues), lang, label, file: relative };
}

function captionsFor(
  kind: MediaKind,
  source: string,
  manifest: Raw,
  transcript: Transcript | undefined,
  render: string,
): MediaCaptionTrack[] {
  if (isRemoteMedia(source)) {
    return records(manifest.captions).map((entry) => ({
      label: text(entry.label) ?? '',
      src: text(entry.src) ?? '',
      ...(text(entry.lang) ? { lang: text(entry.lang) } : {}),
      ...(entry.default === true ? { default: true } : {}),
    }));
  }

  if (kind !== 'video' || !transcript) {
    return [];
  }

  return [
    {
      label: transcript.label,
      src: `${render}/captions/${transcript.lang}.vtt`,
      lang: transcript.lang,
      default: true,
      generated: true,
    },
  ];
}

function parseCues(value: unknown): MediaCue[] {
  return records(value).map((entry) => {
    const end = number(entry.end);
    return {
      start: number(entry.start) ?? Number.NaN,
      ...(end !== undefined ? { end } : {}),
      text: text(entry.text) ?? '',
    };
  });
}

function readYaml(file: string, label: string, issues: string[]): Raw | undefined {
  let parsed: unknown;

  try {
    parsed = parseYaml(readFileSync(file, 'utf8')) ?? {};
  } catch {
    issues.push(`${label}: not valid YAML.`);
    return undefined;
  }

  if (!isRecord(parsed)) {
    issues.push(`${label}: the file must be a YAML object.`);
    return undefined;
  }

  return parsed;
}

function courseFolders(root: string): string[] {
  return childFolders(root);
}

function childFolders(root: string): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
