import { stringify as toYaml } from 'yaml';
import type { MediaEditDocument } from './document';

export interface SerializedMediaFile {
  /** Repository-relative path, for example `media/git-github/id/episode.yaml`. */
  path: string;
  content: string;
}

export interface SerializedMediaEpisode {
  directory: string;
  files: SerializedMediaFile[];
}

/** Turns an edited document back into the authored YAML files it came from. */
export function serializeMediaDocument(document: MediaEditDocument): SerializedMediaEpisode {
  const directory = `media/${document.course}/${document.id}`;
  const files: SerializedMediaFile[] = [];

  const episode: Record<string, unknown> = {
    title: document.title.trim(),
  };
  if (document.lesson?.trim()) {
    episode.lesson = document.lesson.trim();
  }
  if (document.description?.trim()) {
    episode.description = document.description.trim();
  }
  files.push({
    path: `${directory}/episode.yaml`,
    content: yaml(episode),
  });

  const transcriptPaths = [...new Set(document.renders.map((render) => render.transcript))].sort();
  for (const path of transcriptPaths) {
    const transcript = document.transcripts[path];
    if (!transcript) {
      continue;
    }
    files.push({
      path: `${directory}/${path}`,
      content: yaml({
        lang: transcript.lang,
        label: transcript.label,
        cues: transcript.cues.map((cue) => ({
          start: cue.start,
          ...(cue.end !== undefined ? { end: cue.end } : {}),
          text: cue.text,
        })),
      }),
    });
  }

  for (const render of document.renders) {
    const manifest: Record<string, unknown> = {
      kind: render.kind,
    };
    if (render.label?.trim()) {
      manifest.label = render.label.trim();
    }
    manifest.source = render.source;
    if (render.poster?.trim()) {
      manifest.poster = render.poster.trim();
    }
    if (render.duration !== undefined) {
      manifest.duration = render.duration;
    }
    manifest.transcript = render.transcript;
    if (render.captions && render.captions.length > 0) {
      manifest.captions = render.captions.map((caption) => ({
        label: caption.label.trim(),
        src: caption.src,
        ...(caption.lang !== undefined ? { lang: caption.lang } : {}),
        ...(caption.default ? { default: true } : {}),
      }));
    }

    files.push({
      path: `${directory}/${render.render}/manifest.yaml`,
      content: yaml(manifest),
    });
  }

  return { directory, files };
}

function yaml(value: unknown): string {
  return toYaml(value, { lineWidth: 0 });
}
