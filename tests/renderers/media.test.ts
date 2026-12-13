import { describe, expect, it } from 'vitest';
import type { MediaEpisode } from '../../shared/renderers/types';
import {
  activeCueIndex,
  formatTimestamp,
  isRemoteMedia,
  isSafeMediaPath,
  resolveMediaEpisode,
} from '../../shared/renderers/media';

const base = '/GitTutorial/episodes';

function episode(overrides: Partial<MediaEpisode> = {}): MediaEpisode {
  return {
    id: 'sample-episode',
    render: 'video',
    course: 'git-github',
    title: 'Sample episode',
    kind: 'video',
    source: 'video/sample.mp4',
    captions: [],
    transcript: [],
    file: 'media/git-github/sample-episode/video/manifest.yaml',
    ...overrides,
  };
}

describe('formatTimestamp', () => {
  it('formats minutes and hours', () => {
    expect(formatTimestamp(0)).toBe('0:00');
    expect(formatTimestamp(65)).toBe('1:05');
    expect(formatTimestamp(3661)).toBe('1:01:01');
  });

  it('falls back to zero for missing or invalid values', () => {
    expect(formatTimestamp(undefined)).toBe('0:00');
    expect(formatTimestamp(-4)).toBe('0:00');
    expect(formatTimestamp(Number.NaN)).toBe('0:00');
  });
});

describe('activeCueIndex', () => {
  const cues = [
    { start: 0, end: 5, text: 'One' },
    { start: 5, end: 10, text: 'Two' },
    { start: 20, text: 'Three' },
  ];

  it('returns -1 before the first cue', () => {
    expect(activeCueIndex(cues, -1)).toBe(-1);
  });

  it('returns the last cue whose start has passed', () => {
    expect(activeCueIndex(cues, 0)).toBe(0);
    expect(activeCueIndex(cues, 7)).toBe(1);
    expect(activeCueIndex(cues, 30)).toBe(2);
  });
});

describe('media source safety', () => {
  it('accepts HTTP(S) and relative paths', () => {
    expect(isRemoteMedia('https://example.com/video.mp4')).toBe(true);
    expect(isRemoteMedia('ftp://example.com/video.mp4')).toBe(false);
    expect(isSafeMediaPath('video.mp4')).toBe(true);
    expect(isSafeMediaPath('./captions/en.vtt')).toBe(true);
  });

  it('rejects paths that escape the episode folder', () => {
    expect(isSafeMediaPath('../secret.mp4')).toBe(false);
    expect(isSafeMediaPath('/etc/passwd')).toBe(false);
    expect(isSafeMediaPath('captions\\en.vtt')).toBe(false);
    expect(isSafeMediaPath('javascript:alert(1)')).toBe(false);
  });
});

describe('resolveMediaEpisode', () => {
  it('resolves repo files, posters, and captions against the episode folder', () => {
    const resolved = resolveMediaEpisode(
      episode({
        source: './video/sample.mp4',
        poster: 'video/poster.jpg',
        captions: [
          {
            label: 'English',
            src: 'video/captions/en.vtt',
            lang: 'en',
            default: true,
            generated: true,
          },
        ],
        transcript: [{ start: 0, end: 4, text: 'A commit is a snapshot.' }],
      }),
      { assetBase: `${base}/` },
    );

    expect(resolved.source).toEqual({
      kind: 'file',
      media: 'video',
      src: `${base}/git-github/sample-episode/video/sample.mp4`,
    });
    expect(resolved.poster).toBe(`${base}/git-github/sample-episode/video/poster.jpg`);
    expect(resolved.captions[0]).toMatchObject({
      src: `${base}/git-github/sample-episode/video/captions/en.vtt`,
      generated: true,
      lang: 'en',
    });
    expect(resolved.transcript).toHaveLength(1);
  });

  it('keeps renders of the same episode independent', () => {
    const audio = resolveMediaEpisode(
      episode({
        render: 'audio',
        kind: 'audio',
        source: 'audio/sample.mp3',
        captions: [],
      }),
      { assetBase: base },
    );

    expect(audio.source.src).toBe(`${base}/git-github/sample-episode/audio/sample.mp3`);
    expect(audio.captions).toEqual([]);
  });

  it('leaves remote files and captions untouched', () => {
    const resolved = resolveMediaEpisode(
      episode({
        kind: 'audio',
        source: 'https://example.com/audio.mp3',
        captions: [{ label: 'English', src: 'https://example.com/en.vtt', lang: 'en' }],
      }),
      { assetBase: base },
    );

    expect(resolved.source).toEqual({
      kind: 'file',
      media: 'audio',
      src: 'https://example.com/audio.mp3',
    });
    expect(resolved.captions[0].src).toBe('https://example.com/en.vtt');
    expect(resolved.poster).toBeUndefined();
  });

  it('turns YouTube links into privacy-friendly embeds', () => {
    const watch = resolveMediaEpisode(
      episode({ source: 'https://www.youtube.com/watch?v=abc123' }),
      { assetBase: base },
    );
    const short = resolveMediaEpisode(episode({ source: 'https://youtu.be/xyz789' }), {
      assetBase: base,
    });

    expect(watch.source).toEqual({
      kind: 'embed',
      media: 'video',
      provider: 'youtube',
      src: 'https://www.youtube-nocookie.com/embed/abc123',
    });
    expect(short.source.src).toBe('https://www.youtube-nocookie.com/embed/xyz789');
  });

  it('turns Vimeo links into player embeds', () => {
    const resolved = resolveMediaEpisode(
      episode({ source: 'https://vimeo.com/123456789' }),
      { assetBase: base },
    );

    expect(resolved.source).toEqual({
      kind: 'embed',
      media: 'video',
      provider: 'vimeo',
      src: 'https://player.vimeo.com/video/123456789',
    });
  });
});
