import { readFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

/** Repository root, independent of the directory the command is run from. */
export const REPO_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

/** Scratch space for frames, clips, and TTS cache. Never committed. */
export const WORK_ROOT = resolve(REPO_ROOT, 'tools', 'media', '.work');

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Loads an episode profile: repo-relative episode paths, beat/motif copy, and
 * render settings. The transcript stays the source of truth for cue text and
 * timing.
 */
export function loadProfile(profilePath) {
  if (!profilePath || profilePath === true) {
    throw new Error('missing --profile <path>');
  }

  const file = resolve(process.cwd(), String(profilePath));
  const raw = parse(readFileSync(file, 'utf8'));

  if (!isObject(raw)) {
    throw new Error(`${profilePath}: profile must be a YAML object`);
  }
  if (typeof raw.episode !== 'string' || !raw.episode.trim()) {
    throw new Error(`${profilePath}: profile needs an episode path`);
  }

  const episodeDir = resolve(REPO_ROOT, raw.episode);
  const transcriptFile = resolve(episodeDir, raw.transcript ?? 'transcript.yaml');
  const transcript = parse(readFileSync(transcriptFile, 'utf8'));

  if (!isObject(transcript) || !Array.isArray(transcript.cues)) {
    throw new Error(`${profilePath}: transcript needs a cues list`);
  }

  return {
    ...raw,
    slug: basename(file, extname(file)),
    file,
    episodeDir,
    transcriptFile,
    transcript,
    cues: transcript.cues,
    audioPath: raw.audio ? resolve(episodeDir, raw.audio) : undefined,
  };
}

/** Returns the requested render names, or all of them in profile order. */
export function selectRenders(profile, requested = []) {
  const renders = isObject(profile.renders) ? profile.renders : {};
  const names = requested.length > 0 ? requested : Object.keys(renders);

  if (names.length === 0) {
    throw new Error(`${profile.slug}: profile has no renders`);
  }

  return names.map((name) => {
    const render = renders[name];
    if (!isObject(render)) {
      throw new Error(`${profile.slug}: unknown render "${name}"`);
    }
    return { name, ...render };
  });
}

/**
 * Resolves beat windows in seconds from transcript cue indexes. An offset
 * shifts the whole timeline (and the audio) so a render can carry an intro.
 */
export function timelineFor(profile, render) {
  const beats = Array.isArray(profile.beats) ? profile.beats : [];
  const cues = profile.cues;

  if (beats.length === 0) {
    throw new Error(`${profile.slug}: profile has no beats`);
  }

  const offset = Number(render.offset ?? 0);
  const resolved = beats.map((beat, index) => {
    const first = cues[beat.from];
    if (!first) {
      throw new Error(`${profile.slug}: beat ${index + 1} refers to cue ${beat.from}, which does not exist`);
    }

    const next = beats[index + 1];
    const start = Math.max(0, first.start - 0.25) + offset;
    let end;

    if (next) {
      const nextCue = cues[next.from];
      if (!nextCue) {
        throw new Error(`${profile.slug}: beat ${index + 2} refers to cue ${next.from}, which does not exist`);
      }
      end = Math.max(0, nextCue.start - 0.25) + offset;
    } else {
      end = cues[cues.length - 1].end + 0.6 + offset;
    }

    return { ...beat, start, end };
  });

  if (!render.withIntro) {
    return resolved;
  }

  if (!isObject(profile.intro)) {
    throw new Error(`${profile.slug}: render "${render.name}" uses withIntro but the profile has no intro`);
  }

  const introEnd = offset > 0 ? offset : resolved[0].start;
  return [{ ...profile.intro, start: 0, end: introEnd }, ...resolved];
}
