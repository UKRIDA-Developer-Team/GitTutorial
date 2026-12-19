import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { copyEpisodes } from '../../scripts/content/copy-episodes';

const validMedia = 'tests/fixtures/media-fixtures';
const temporaryDirectories: string[] = [];

function temporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'copy-episodes-'));
  temporaryDirectories.push(directory);
  return directory;
}

function outputFiles(destination: string): string[] {
  return readdirSync(destination, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(destination.length + 1))
    .sort();
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('copyEpisodes', () => {
  it('copies only referenced assets and writes captions for video renders only', () => {
    const destination = join(temporaryDirectory(), 'episodes');
    const result = copyEpisodes({ root: validMedia, destination });

    expect(result).toEqual({ episodes: 1, files: 5, captions: 2 });

    const files = outputFiles(destination);
    const base = 'sample-course/sample-episode';

    expect(files).toEqual([
      `${base}/audio/sample.mp3`,
      `${base}/video-drift/captions/en.vtt`,
      `${base}/video-drift/poster.jpg`,
      `${base}/video-drift/sample.mp4`,
      `${base}/video/captions/en.vtt`,
      `${base}/video/poster.jpg`,
      `${base}/video/sample.mp4`,
    ]);

    expect(files.some((file) => /(episode\.yaml|transcript\.yaml|manifest\.yaml)$/.test(file))).toBe(
      false,
    );
    expect(existsSync(join(destination, base, 'audio/captions'))).toBe(false);

    const sharedCaptions = readFileSync(join(destination, base, 'video/captions/en.vtt'), 'utf8');
    const driftCaptions = readFileSync(
      join(destination, base, 'video-drift/captions/en.vtt'),
      'utf8',
    );

    expect(sharedCaptions).toContain('00:00:00.000 --> 00:00:05.000');
    expect(driftCaptions).toContain('00:00:03.000 --> 00:00:08.000');
  });

  it('copies a shared asset once across renders of the same episode', () => {
    const root = join(temporaryDirectory(), 'media');
    const episodeDir = join(root, 'sample-course', 'shared-episode');
    const source = join(episodeDir, 'media', 'clip.mp4');

    mkdirSync(join(episodeDir, 'video-one'), { recursive: true });
    mkdirSync(join(episodeDir, 'video-two'), { recursive: true });
    mkdirSync(join(episodeDir, 'media'), { recursive: true });
    writeFileSync(join(episodeDir, 'episode.yaml'), 'title: Shared\n');
    writeFileSync(source, 'fake video');

    for (const [render, label] of [
      ['video-one', 'One'],
      ['video-two', 'Two'],
    ]) {
      writeFileSync(
        join(episodeDir, render, 'manifest.yaml'),
        [
          'kind: video',
          `label: ${label}`,
          'source: media/clip.mp4',
          'duration: 5',
          'transcript:',
          '  - start: 0',
          '    end: 5',
          '    text: Same clip.',
          '',
        ].join('\n'),
      );
    }

    const destination = join(temporaryDirectory(), 'episodes');
    const result = copyEpisodes({ root, destination });

    expect(result).toEqual({ episodes: 1, files: 1, captions: 2 });
    expect(outputFiles(destination)).toEqual([
      'sample-course/shared-episode/media/clip.mp4',
      'sample-course/shared-episode/video-one/captions/en.vtt',
      'sample-course/shared-episode/video-two/captions/en.vtt',
    ]);
  });
});
