import type { MediaCaptionTrack, MediaCue, MediaEpisode, MediaKind } from './types';

export interface ResolvedMediaSource {
  /** `file` plays in a native media element; `embed` needs an iframe. */
  kind: 'file' | 'embed';
  media: MediaKind;
  src: string;
  provider?: 'youtube' | 'vimeo';
}

export interface ResolvedMediaCaptionTrack extends Omit<MediaCaptionTrack, 'src'> {
  src: string;
}

export interface ResolvedMediaEpisode extends Omit<MediaEpisode, 'source' | 'poster' | 'captions'> {
  source: ResolvedMediaSource;
  poster?: string;
  captions: ResolvedMediaCaptionTrack[];
}

export interface MediaResolveOptions {
  /** URL prefix for repo media, without a trailing slash. */
  assetBase: string;
}

/** True when a source points at an absolute HTTP(S) URL. */
export function isRemoteMedia(source: string): boolean {
  return /^https?:\/\//i.test(source);
}

/**
 * A repo-relative media path may not escape the episode folder or switch
 * schemes. Remote sources are checked separately.
 */
export function isSafeMediaPath(source: string): boolean {
  const value = source.replace(/^\.\//, '');

  if (
    !value ||
    isRemoteMedia(value) ||
    value.startsWith('/') ||
    value.includes('\\') ||
    value.includes(':')
  ) {
    return false;
  }

  return value.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

/**
 * Resolves provider URLs and repo paths into a source the player can use. It
 * never reads files; the build copies repo media into `assetBase` first.
 */
export function resolveMediaEpisode(
  episode: MediaEpisode,
  options: MediaResolveOptions,
): ResolvedMediaEpisode {
  const base = options.assetBase.replace(/\/+$/, '');
  const folder = `${base}/${episode.course}/${episode.id}`;
  const embed = embedSource(episode.source);

  const source: ResolvedMediaSource = embed
    ? { kind: 'embed', media: episode.kind, src: embed.src, provider: embed.provider }
    : {
        kind: 'file',
        media: episode.kind,
        src: isRemoteMedia(episode.source)
          ? episode.source
          : `${folder}/${trimRelative(episode.source)}`,
      };

  return {
    ...episode,
    source,
    poster: episode.poster
      ? isRemoteMedia(episode.poster)
        ? episode.poster
        : `${folder}/${trimRelative(episode.poster)}`
      : undefined,
    captions: episode.captions.map((track) => ({
      ...track,
      src: isRemoteMedia(track.src) ? track.src : `${folder}/${trimRelative(track.src)}`,
    })),
  };
}

/** Formats a cue time as `m:ss`, or `h:mm:ss` once the episode passes an hour. */
export function formatTimestamp(seconds: number | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }

  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  }

  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

/** Index of the cue covering `time`, or -1 before the first cue. */
export function activeCueIndex(cues: MediaCue[], time: number): number {
  let active = -1;

  for (let index = 0; index < cues.length; index += 1) {
    if (cues[index].start <= time) {
      active = index;
    } else {
      break;
    }
  }

  return active;
}

function trimRelative(source: string): string {
  return source.replace(/^\.\//, '');
}

function embedSource(source: string): { provider: 'youtube' | 'vimeo'; src: string } | undefined {
  let url: URL;

  try {
    url = new URL(source);
  } catch {
    return undefined;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return undefined;
  }

  const host = url.hostname.replace(/^www\./i, '').toLowerCase();

  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0];
    return id ? youtubeEmbed(id) : undefined;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const id =
      url.searchParams.get('v') ??
      matchPath(url.pathname, /\/(?:embed|shorts|live)\/([^/]+)/) ??
      undefined;
    return id ? youtubeEmbed(id) : undefined;
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = matchPath(url.pathname, /\/(\d+)(?:\/|$)/);
    return id ? { provider: 'vimeo', src: `https://player.vimeo.com/video/${id}` } : undefined;
  }

  return undefined;
}

function youtubeEmbed(id: string): { provider: 'youtube'; src: string } {
  return { provider: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}` };
}

function matchPath(path: string, pattern: RegExp): string | undefined {
  return pattern.exec(path)?.[1];
}
