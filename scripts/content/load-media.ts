import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type {
  MediaCaptionTrack,
  MediaCue,
  MediaEpisode,
  MediaKind,
} from '../../shared/renderers/types';

type Raw = Record<string, unknown>;

export interface MediaLoadResult {
  episodes: MediaEpisode[];
  issues: string[];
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

/** Reads `media/<course>/<id>.yaml`. A missing folder yields no episodes. */
export function loadMedia(root = process.env.MEDIA_DIR ?? 'media'): MediaLoadResult {
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return { episodes: [], issues: [] };
  }

  const episodes: MediaEpisode[] = [];
  const issues: string[] = [];

  for (const course of courseFolders(root)) {
    const courseDir = join(root, course);

    for (const file of yamlFiles(courseDir)) {
      const id = file.replace(/\.ya?ml$/i, '');
      let parsed: unknown;

      try {
        parsed = parseYaml(readFileSync(join(courseDir, file), 'utf8')) ?? {};
      } catch {
        issues.push(`media/${course}/${file}: not valid YAML.`);
        continue;
      }

      if (!isRecord(parsed)) {
        issues.push(`media/${course}/${file}: the manifest must be a YAML object.`);
        continue;
      }

      episodes.push({
        id,
        course,
        lesson: text(parsed.lesson),
        title: text(parsed.title) ?? '',
        kind: String(parsed.kind ?? '') as MediaKind,
        source: text(parsed.source) ?? '',
        poster: text(parsed.poster),
        duration: number(parsed.duration),
        description: text(parsed.description),
        captions: parseCaptions(parsed.captions),
        transcript: parseTranscript(parsed.transcript),
        file,
        ...(text(parsed.id) ? { declaredId: text(parsed.id) } : {}),
        ...(text(parsed.course) ? { declaredCourse: text(parsed.course) } : {}),
      });
    }
  }

  return { episodes, issues };
}

function parseCaptions(value: unknown): MediaCaptionTrack[] {
  return records(value).map((entry) => ({
    label: text(entry.label) ?? '',
    src: text(entry.src) ?? '',
    ...(text(entry.lang) ? { lang: text(entry.lang) } : {}),
    ...(entry.default === true ? { default: true } : {}),
  }));
}

function parseTranscript(value: unknown): MediaCue[] {
  return records(value).map((entry) => {
    const start = number(entry.start);
    const end = number(entry.end);

    return {
      start: start ?? Number.NaN,
      ...(end !== undefined ? { end } : {}),
      text: text(entry.text) ?? '',
    };
  });
}

function courseFolders(root: string): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** YAML files directly inside a course folder, sorted for stable output. */
function yamlFiles(root: string): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.ya?ml$/i.test(entry.name) && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
