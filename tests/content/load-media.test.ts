import { describe, expect, it } from 'vitest';
import { loadMedia } from '../../scripts/content/load-media';
import { validateContent } from '../../scripts/content/validate';

const validRoot = 'tests/fixtures/valid';
const validMedia = 'tests/fixtures/media-fixtures';
const brokenMedia = 'tests/fixtures/media-broken';

describe('loadMedia', () => {
  it('reads an episode manifest and its transcript', () => {
    const { episodes, issues } = loadMedia(validMedia);

    expect(issues).toEqual([]);
    expect(episodes).toHaveLength(1);

    const [episode] = episodes;
    expect(episode.id).toBe('sample-episode');
    expect(episode.course).toBe('sample-course');
    expect(episode.lesson).toBe('01-commands');
    expect(episode.title).toBe('Commits and Areas');
    expect(episode.kind).toBe('video');
    expect(episode.source).toBe('sample.mp4');
    expect(episode.poster).toBe('poster.jpg');
    expect(episode.duration).toBe(95);
    expect(episode.captions).toEqual([
      { label: 'English', src: 'captions/en.vtt', lang: 'en', default: true },
    ]);
    expect(episode.transcript).toHaveLength(2);
    expect(episode.transcript[1]).toEqual({
      start: 5,
      end: 12,
      text: 'The working tree becomes a tree object.',
    });
  });

  it('reports a file that is not valid YAML and keeps reading the rest', () => {
    const { episodes, issues } = loadMedia(brokenMedia);

    expect(issues.some((issue) => issue.includes('not valid YAML'))).toBe(true);
    expect(episodes.map((episode) => episode.id).sort()).toEqual(
      ['Bad_Name', 'bad-url', 'broken', 'empty-transcript', 'orphan'].sort(),
    );
  });

  it('returns no episodes when the folder is missing', () => {
    expect(loadMedia('tests/fixtures/no-media-here')).toEqual({ episodes: [], issues: [] });
  });
});

describe('validateContent media', () => {
  it('accepts a valid episode', () => {
    const result = validateContent(validRoot, { media: validMedia });

    expect(result.media).toBe(1);
    expect(result.issues.filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('reports broken episode structure', () => {
    const codes = validateContent(validRoot, { media: brokenMedia }).issues.map(
      (issue) => issue.code,
    );

    expect(codes).toEqual(
      expect.arrayContaining([
        'media-parse',
        'media-id',
        'media-id-mismatch',
        'media-course',
        'media-course-mismatch',
        'media-title',
        'media-kind',
        'media-source-path',
        'media-source-file',
        'media-source-url',
        'media-poster-path',
        'media-poster-url',
        'media-duration',
        'media-caption-label',
        'media-caption-src',
        'media-caption-file',
        'media-caption-path',
        'media-caption-url',
        'media-caption-lang',
        'media-caption-duplicate',
        'media-caption-default',
        'media-transcript-empty',
        'media-cue-time',
        'media-cue-order',
        'media-cue-text',
      ]),
    );
  });
});
