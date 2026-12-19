import type { MediaCaptionTrack, MediaCue, MediaEpisode, MediaKind } from '../renderers/types';
import { isRemoteMedia, isSafeMediaPath } from '../renderers/media';

export const MEDIA_EDIT_VERSION = 1 as const;

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LANGUAGE_TAG = /^[a-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/;

/** A transcript file in the episode folder, keyed by its relative path. */
export interface MediaEditTranscript {
  lang: string;
  label: string;
  cues: MediaCue[];
}

/** An explicit caption track on a remote video manifest. */
export interface MediaEditCaption {
  label: string;
  src: string;
  lang?: string;
  default?: boolean;
}

/** One render folder and its manifest fields. */
export interface MediaEditRender {
  render: string;
  kind: MediaKind;
  label?: string;
  source: string;
  poster?: string;
  duration?: number;
  /** Relative path of the transcript file this render plays against. */
  transcript: string;
  /** Explicit captions for a remote video; local captions are generated. */
  captions?: MediaEditCaption[];
}

/**
 * Editable episode source. It maps directly onto the authored files in
 * `media/<course>/<id>/`: `episode.yaml`, transcript files, and one
 * `<render>/manifest.yaml` per render.
 */
export interface MediaEditDocument {
  version: typeof MEDIA_EDIT_VERSION;
  course: string;
  id: string;
  title: string;
  lesson?: string;
  description?: string;
  renders: MediaEditRender[];
  transcripts: Record<string, MediaEditTranscript>;
}

export interface MediaEditIssue {
  path: string;
  message: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const defaultLabel = (lang: string): string => (lang === 'en' ? 'English' : lang);

/** Rebuilds editable documents from the resolved media manifest. */
export function documentsFromMedia(media: MediaEpisode[]): MediaEditDocument[] {
  const documents = new Map<string, MediaEditDocument>();

  for (const episode of media) {
    const key = `${episode.course}/${episode.id}`;
    let document = documents.get(key);

    if (!document) {
      document = {
        version: MEDIA_EDIT_VERSION,
        course: episode.course,
        id: episode.id,
        title: episode.title,
        ...(episode.lesson ? { lesson: episode.lesson } : {}),
        ...(episode.description ? { description: episode.description } : {}),
        renders: [],
        transcripts: {},
      };
      documents.set(key, document);
    }

    const transcriptPath = episode.transcriptFile ?? `${episode.render}/transcript.yaml`;
    if (!document.transcripts[transcriptPath]) {
      const lang = episode.lang ?? 'en';
      document.transcripts[transcriptPath] = {
        lang,
        label: episode.transcriptLabel ?? defaultLabel(lang),
        cues: episode.transcript.map((cue) => ({ ...cue })),
      };
    }

    const captions = episode.captions
      .filter((track) => !track.generated)
      .map((track) => ({
        label: track.label,
        src: track.src,
        ...(track.lang ? { lang: track.lang } : {}),
        ...(track.default ? { default: true } : {}),
      }));

    document.renders.push({
      render: episode.render,
      kind: episode.kind,
      ...(episode.label ? { label: episode.label } : {}),
      source: episode.source,
      ...(episode.poster ? { poster: episode.poster } : {}),
      ...(episode.duration !== undefined ? { duration: episode.duration } : {}),
      transcript: transcriptPath,
      ...(captions.length > 0 ? { captions } : {}),
    });
  }

  return [...documents.values()];
}

/** A blank episode to start a new local draft. */
export function createBlankDocument(course = 'git-github'): MediaEditDocument {
  return {
    version: MEDIA_EDIT_VERSION,
    course,
    id: 'new-episode',
    title: 'Untitled episode',
    renders: [],
    transcripts: {
      'transcript.yaml': {
        lang: 'en',
        label: 'English',
        cues: [{ start: 0, end: 4, text: '' }],
      },
    },
  };
}

/** Reads imported or locally stored JSON into a document shape. */
export function parseMediaEditDocument(value: unknown): {
  document?: MediaEditDocument;
  issues: string[];
} {
  const issues: string[] = [];

  if (!isRecord(value)) {
    return { issues: ['The document must be a JSON object.'] };
  }

  if (value.version !== undefined && value.version !== MEDIA_EDIT_VERSION) {
    issues.push(`Unsupported document version "${String(value.version)}".`);
  }

  const text = (field: string, required = false): string => {
    const raw = value[field];
    if (raw === undefined || raw === null) {
      if (required) {
        issues.push(`${field} must be a string.`);
      }
      return '';
    }
    if (typeof raw !== 'string') {
      issues.push(`${field} must be a string.`);
      return '';
    }
    return raw;
  };

  const course = text('course', true);
  const id = text('id', true);
  const title = text('title', true);
  const lesson = text('lesson');
  const description = text('description');

  const transcripts: Record<string, MediaEditTranscript> = {};
  const rawTranscripts = value.transcripts;

  if (!isRecord(rawTranscripts)) {
    issues.push('transcripts must be an object of transcript files.');
  } else {
    for (const [path, raw] of Object.entries(rawTranscripts)) {
      if (!isRecord(raw)) {
        issues.push(`transcripts.${path} must be an object.`);
        continue;
      }
      if (typeof raw.lang !== 'string' || typeof raw.label !== 'string') {
        issues.push(`transcripts.${path} needs string lang and label fields.`);
        continue;
      }
      if (!Array.isArray(raw.cues)) {
        issues.push(`transcripts.${path}.cues must be a list.`);
        continue;
      }
      const cues: MediaCue[] = [];
      let validCues = true;
      for (const [index, rawCue] of raw.cues.entries()) {
        if (!isRecord(rawCue) || typeof rawCue.start !== 'number' || typeof rawCue.text !== 'string') {
          issues.push(`transcripts.${path}.cues[${index}] needs a numeric start and text.`);
          validCues = false;
          continue;
        }
        if (rawCue.end !== undefined && typeof rawCue.end !== 'number') {
          issues.push(`transcripts.${path}.cues[${index}].end must be a number.`);
          validCues = false;
          continue;
        }
        cues.push({
          start: rawCue.start,
          ...(typeof rawCue.end === 'number' ? { end: rawCue.end } : {}),
          text: rawCue.text,
        });
      }
      if (validCues) {
        transcripts[path] = { lang: raw.lang, label: raw.label, cues };
      }
    }
  }

  const renders: MediaEditRender[] = [];
  if (!Array.isArray(value.renders)) {
    issues.push('renders must be a list.');
  } else {
    for (const [index, raw] of value.renders.entries()) {
      if (!isRecord(raw)) {
        issues.push(`renders[${index}] must be an object.`);
        continue;
      }
      if (
        typeof raw.render !== 'string' ||
        typeof raw.kind !== 'string' ||
        typeof raw.source !== 'string' ||
        typeof raw.transcript !== 'string'
      ) {
        issues.push(
          `renders[${index}] needs string render, kind, source, and transcript fields.`,
        );
        continue;
      }
      const label = raw.label;
      const poster = raw.poster;
      const duration = raw.duration;
      if (label !== undefined && typeof label !== 'string') {
        issues.push(`renders[${index}].label must be a string.`);
        continue;
      }
      if (poster !== undefined && typeof poster !== 'string') {
        issues.push(`renders[${index}].poster must be a string.`);
        continue;
      }
      if (duration !== undefined && typeof duration !== 'number') {
        issues.push(`renders[${index}].duration must be a number.`);
        continue;
      }
      if (duration !== undefined && !Number.isFinite(duration)) {
        issues.push(`renders[${index}].duration must be a finite number.`);
        continue;
      }

      let captions: MediaEditCaption[] | undefined;
      if (raw.captions !== undefined) {
        if (!Array.isArray(raw.captions)) {
          issues.push(`renders[${index}].captions must be a list.`);
          continue;
        }
        const parsedCaptions: MediaEditCaption[] = [];
        let validCaptions = true;
        for (const [captionIndex, entry] of raw.captions.entries()) {
          if (
            !isRecord(entry) ||
            typeof entry.label !== 'string' ||
            typeof entry.src !== 'string'
          ) {
            issues.push(
              `renders[${index}].captions[${captionIndex}] needs string label and src fields.`,
            );
            validCaptions = false;
            continue;
          }
          if (entry.lang !== undefined && typeof entry.lang !== 'string') {
            issues.push(`renders[${index}].captions[${captionIndex}].lang must be a string.`);
            validCaptions = false;
            continue;
          }
          if (entry.default !== undefined && typeof entry.default !== 'boolean') {
            issues.push(`renders[${index}].captions[${captionIndex}].default must be a boolean.`);
            validCaptions = false;
            continue;
          }
          parsedCaptions.push({
            label: entry.label,
            src: entry.src,
            ...(typeof entry.lang === 'string' ? { lang: entry.lang } : {}),
            ...(entry.default === true ? { default: true } : {}),
          });
        }
        if (!validCaptions) {
          continue;
        }
        if (parsedCaptions.length > 0) {
          captions = parsedCaptions;
        }
      }

      renders.push({
        render: raw.render,
        kind: raw.kind as MediaKind,
        ...(typeof label === 'string' && label.trim() ? { label } : {}),
        source: raw.source,
        ...(typeof poster === 'string' && poster.trim() ? { poster } : {}),
        ...(typeof duration === 'number' ? { duration } : {}),
        transcript: raw.transcript,
        ...(captions ? { captions } : {}),
      });
    }
  }

  if (issues.length > 0) {
    return { issues };
  }

  return {
    document: {
      version: MEDIA_EDIT_VERSION,
      course,
      id,
      title,
      ...(lesson.trim() ? { lesson } : {}),
      ...(description.trim() ? { description } : {}),
      renders,
      transcripts,
    },
    issues: [],
  };
}

/** Structural and timing checks shared by the editor and the save endpoint. */
export function validateMediaDocument(document: MediaEditDocument): MediaEditIssue[] {
  const issues: MediaEditIssue[] = [];
  const add = (path: string, message: string): void => {
    issues.push({ path, message });
  };

  if (!ID.test(document.course)) {
    add('course', 'course must be lowercase kebab-case');
  }
  if (!ID.test(document.id)) {
    add('id', 'episode id must be lowercase kebab-case');
  }
  if (!document.title.trim()) {
    add('title', 'needs a title');
  }

  const transcriptKeys = Object.keys(document.transcripts);
  for (const key of transcriptKeys) {
    const transcript = document.transcripts[key];
    if (!transcript) {
      continue;
    }
    const path = `transcripts.${key}`;
    if (
      !isSafeMediaPath(key) ||
      key.startsWith('./') ||
      !/\.ya?ml$/i.test(key) ||
      /^episode\.ya?ml$/i.test(key) ||
      /(^|\/)manifest\.ya?ml$/i.test(key)
    ) {
      add(
        path,
        'transcript path must be a plain episode-relative .yaml path like transcript.yaml',
      );
    }
    if (!LANGUAGE_TAG.test(transcript.lang)) {
      add(`${path}.lang`, 'language tag is not valid');
    }
    if (!transcript.label.trim()) {
      add(`${path}.label`, 'needs a label');
    }
    if (transcript.cues.length === 0) {
      add(path, 'needs at least one cue');
    }

    let previous = -1;
    for (const [index, cue] of transcript.cues.entries()) {
      const cuePath = `${path}.cues[${index}]`;
      if (!Number.isFinite(cue.start) || cue.start < 0) {
        add(`${cuePath}.start`, 'start must be zero or more');
      } else {
        if (cue.start < previous) {
          add(`${cuePath}.start`, 'cues must be in time order');
        }
        previous = cue.start;
      }
      if (cue.end !== undefined && (!Number.isFinite(cue.end) || cue.end <= cue.start)) {
        add(`${cuePath}.end`, 'end must come after start');
      }
      if (!cue.text.trim()) {
        add(`${cuePath}.text`, 'every cue needs text');
      }
    }
  }

  if (document.renders.length === 0) {
    add('renders', 'an episode needs at least one render');
  }

  const renderIds = new Set<string>();
  const labelOwners = new Map<string, string>();

  for (const [index, render] of document.renders.entries()) {
    const path = `renders[${index}]`;
    if (!ID.test(render.render)) {
      add(`${path}.render`, 'render folder must be lowercase kebab-case');
    } else if (renderIds.has(render.render)) {
      add(`${path}.render`, `render folder "${render.render}" is used twice`);
    }
    renderIds.add(render.render);

    if (render.kind !== 'video' && render.kind !== 'audio') {
      add(`${path}.kind`, 'kind must be video or audio');
    }
    if (render.label !== undefined && !render.label.trim()) {
      add(`${path}.label`, 'label must be non-empty when set');
    }

    const effectiveLabel = render.label ?? (render.kind === 'video' ? 'Video' : 'Audio');
    const normalized = effectiveLabel.replace(/\s+/g, ' ').trim().toLowerCase();
    const owner = labelOwners.get(normalized);
    if (owner) {
      add(`${path}.label`, `label "${effectiveLabel}" is already used by render "${owner}"`);
    } else {
      labelOwners.set(normalized, render.render);
    }

    checkAsset(render.source, `${path}.source`, 'source', add);
    if (render.poster !== undefined) {
      checkAsset(render.poster, `${path}.poster`, 'poster', add);
    }
    if (render.duration !== undefined && (!Number.isFinite(render.duration) || render.duration <= 0)) {
      add(`${path}.duration`, 'duration must be a positive number of seconds');
    }

    if (
      !isSafeMediaPath(render.transcript) ||
      render.transcript.startsWith('./') ||
      !/\.ya?ml$/i.test(render.transcript) ||
      /^episode\.ya?ml$/i.test(render.transcript) ||
      /(^|\/)manifest\.ya?ml$/i.test(render.transcript)
    ) {
      add(
        `${path}.transcript`,
        'transcript must be a plain episode-relative .yaml path',
      );
    } else {
      const transcript = document.transcripts[render.transcript];
      if (!transcript) {
        add(
          `${path}.transcript`,
          `transcript "${render.transcript}" does not exist in this episode`,
        );
      } else if (render.duration !== undefined && Number.isFinite(render.duration)) {
        for (const [cueIndex, cue] of transcript.cues.entries()) {
          if (cue.end !== undefined && Number.isFinite(cue.end) && cue.end > render.duration + 0.25) {
            add(
              `${path}.duration`,
              `cue ${cueIndex + 1} ends at ${cue.end}s, after the ${render.duration}s duration`,
            );
          }
        }
      }
    }

    if (ID.test(render.render) && transcriptKeys.includes(`${render.render}/manifest.yaml`)) {
      add(`${path}.render`, 'render folder collides with a manifest path');
    }

    validateRenderCaptions(render, path, add);
  }

  for (const key of transcriptKeys) {
    if (document.renders.some((render) => `${render.render}/manifest.yaml` === key)) {
      add(`transcripts.${key}`, 'transcript path collides with a render manifest');
    }
  }

  return issues;
}

function validateRenderCaptions(
  render: MediaEditRender,
  path: string,
  add: (path: string, message: string) => void,
): void {
  const captions = render.captions ?? [];
  if (captions.length === 0) {
    return;
  }

  if (render.kind === 'audio') {
    add(
      `${path}.captions`,
      'audio renders have no caption track; the transcript is the readable text',
    );
  } else if (!isRemoteMedia(render.source)) {
    add(
      `${path}.captions`,
      'local video captions are generated from the transcript; remove the captions list',
    );
  }

  const labels = new Set<string>();
  let defaults = 0;

  for (const [captionIndex, caption] of captions.entries()) {
    const captionPath = `${path}.captions[${captionIndex}]`;
    if (!caption.label.trim()) {
      add(`${captionPath}.label`, 'needs a label');
    } else if (labels.has(caption.label)) {
      add(`${captionPath}.label`, `caption label "${caption.label}" is used twice`);
    }
    labels.add(caption.label);

    checkAsset(caption.src, `${captionPath}.src`, 'caption src', add);
    if (!caption.lang) {
      add(`${captionPath}.lang`, 'needs a language tag');
    } else if (!LANGUAGE_TAG.test(caption.lang)) {
      add(`${captionPath}.lang`, `language tag "${caption.lang}" is not valid`);
    }
    if (caption.default) {
      defaults += 1;
    }
  }

  if (defaults > 1) {
    add(`${path}.captions`, 'only one caption track may be default');
  }
}

function checkAsset(
  value: string,
  path: string,
  field: string,
  add: (path: string, message: string) => void,
): void {
  if (!value.trim()) {
    add(path, `needs a ${field}`);
    return;
  }
  if (isRemoteMedia(value)) {
    if (!isHttpUrl(value)) {
      add(path, `${field} is not a valid HTTP(S) URL`);
    }
    return;
  }
  if (!isSafeMediaPath(value)) {
    add(path, `${field} must stay inside the episode folder`);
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

/** Preview episode for the same player components used on the published page. */
export function previewEpisode(
  document: MediaEditDocument,
  renderName: string,
): MediaEpisode | undefined {
  const render = document.renders.find((entry) => entry.render === renderName);
  if (!render) {
    return undefined;
  }
  const transcript = document.transcripts[render.transcript];
  const cues = transcript?.cues ?? [];
  const captions: MediaCaptionTrack[] = (render.captions ?? []).map((caption) => ({
    label: caption.label,
    src: caption.src,
    ...(caption.lang ? { lang: caption.lang } : {}),
    ...(caption.default ? { default: true } : {}),
  }));

  return {
    id: document.id || 'new-episode',
    render: render.render,
    course: document.course || 'git-github',
    ...(document.lesson ? { lesson: document.lesson } : {}),
    title: document.title || 'Untitled episode',
    ...(document.description ? { description: document.description } : {}),
    kind: render.kind,
    ...(render.label ? { label: render.label } : {}),
    source: render.source,
    ...(render.poster ? { poster: render.poster } : {}),
    ...(render.duration !== undefined ? { duration: render.duration } : {}),
    captions,
    transcript: cues,
    ...(transcript?.lang ? { lang: transcript.lang } : {}),
    ...(render.transcript ? { transcriptFile: render.transcript } : {}),
    ...(transcript?.label ? { transcriptLabel: transcript.label } : {}),
    file: `media/${document.course}/${document.id}/${render.render}/manifest.yaml`,
  };
}
