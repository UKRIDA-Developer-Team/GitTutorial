import { describe, expect, it } from 'vitest';
import { loadMedia } from '../../scripts/content/load-media';
import { validateContent } from '../../scripts/content/validate';

const validRoot = 'tests/fixtures/valid';
const validMedia = 'tests/fixtures/media-fixtures';
const brokenMedia = 'tests/fixtures/media-broken';

describe('loadMedia', () => {
  it('reads one episode with its renders and shared transcript', () => {
    const { episodes, issues } = loadMedia(validMedia);

    expect(issues).toEqual([]);
    expect(episodes).toHaveLength(3);

    const [audio, video, drift] = episodes;

    expect(audio).toMatchObject({
      id: 'sample-episode',
      render: 'audio',
      course: 'sample-course',
      lesson: '01-commands',
      title: 'Commits and Areas',
      kind: 'audio',
      source: 'audio/sample.mp3',
      duration: 95,
      captions: [],
      declaredId: 'sample-episode',
      declaredCourse: 'sample-course',
    });
    expect(audio.transcript).toHaveLength(2);
    expect(audio.transcript[1]).toEqual({
      start: 5,
      end: 12,
      text: 'The working tree becomes a tree object.',
    });
    expect(audio.transcriptFile).toBe('transcript.yaml');
    expect(audio.transcriptLabel).toBe('English');

    expect(video.render).toBe('video');
    expect(video.label).toBe('Video with captions');
    expect(video.captions).toEqual([
      {
        label: 'English',
        src: 'video/captions/en.vtt',
        lang: 'en',
        default: true,
        generated: true,
      },
    ]);
    expect(video.transcript).toEqual(audio.transcript);

    expect(drift.render).toBe('video-drift');
    expect(drift.duration).toBe(98);
    expect(drift.transcript[0]).toEqual({
      start: 3,
      end: 8,
      text: 'A commit records a snapshot.',
    });
    expect(drift.captions[0].src).toBe('video-drift/captions/en.vtt');
    expect(drift.transcriptFile).toBe('video-drift/transcript.yaml');
  });

  it('reports broken manifests and keeps reading the rest', () => {
    const { episodes, issues } = loadMedia(brokenMedia);

    expect(issues.some((issue) => issue.includes('not valid YAML'))).toBe(true);
    expect(issues.some((issue) => issue.includes('manifest.yaml'))).toBe(true);
    expect(issues.some((issue) => issue.includes('needs an episode.yaml'))).toBe(true);
    expect(issues.some((issue) => issue.includes('captions are generated'))).toBe(true);
    expect(issues.some((issue) => issue.includes('label must be non-empty'))).toBe(true);
    expect(new Set(episodes.map((episode) => episode.id))).toEqual(
      new Set(['Bad_Name', 'cues', 'defaults', 'empty-transcript', 'orphan']),
    );
    expect(episodes.filter((episode) => episode.id === 'cues').map((episode) => episode.render)).toEqual(
      expect.arrayContaining(['Bad Render', 'bad-url', 'poster', 'video']),
    );
  });

  it('returns no episodes when the folder is missing', () => {
    expect(loadMedia('tests/fixtures/no-media-here')).toEqual({ episodes: [], issues: [] });
  });
});

describe('validateContent media', () => {
  it('accepts valid renders that share or override the transcript', () => {
    const result = validateContent(validRoot, { media: validMedia });

    expect(result.media).toBe(3);
    expect(result.issues.filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('reports broken episode and render structure', () => {
    const codes = validateContent(validRoot, { media: brokenMedia }).issues.map(
      (issue) => issue.code,
    );

    expect(codes).toEqual(
      expect.arrayContaining([
        'media-parse',
        'media-id',
        'media-id-mismatch',
        'media-render-id',
        'media-course',
        'media-course-mismatch',
        'media-title',
        'media-lesson',
        'media-kind',
        'media-source-path',
        'media-source-file',
        'media-source-url',
        'media-poster-path',
        'media-poster-file',
        'media-poster-url',
        'media-duration',
        'media-transcript-empty',
        'media-cue-time',
        'media-cue-order',
        'media-cue-text',
        'media-cue-overrun',
        'media-caption-unexpected',
        'media-caption-label',
        'media-caption-src',
        'media-caption-file',
        'media-caption-path',
        'media-caption-url',
        'media-caption-lang',
        'media-caption-duplicate',
        'media-caption-default',
        'media-label-duplicate',
      ]),
    );
  });
});
