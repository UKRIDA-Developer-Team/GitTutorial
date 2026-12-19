import {
  cpSync,
  existsSync,
  mkdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isRemoteMedia, isSafeMediaPath } from '../../shared/renderers/media';
import { toWebVtt } from '../../shared/renderers/vtt';
import { loadMedia } from './load-media';

export interface CopyEpisodesOptions {
  root?: string;
  destination?: string;
}

export interface CopyEpisodesResult {
  episodes: number;
  files: number;
  captions: number;
}

/**
 * Copies only the files each render references into the public asset folder
 * and writes generated caption tracks. Authoring YAML stays out of the site
 * output, and a render with no repo files copies nothing.
 */
export function copyEpisodes(options: CopyEpisodesOptions = {}): CopyEpisodesResult {
  const root = options.root ?? process.env.MEDIA_DIR ?? 'media';
  const destination = options.destination ?? 'site/public/episodes';

  rmSync(destination, { recursive: true, force: true });

  const copiedEpisodes = new Set<string>();
  const copiedFiles = new Set<string>();
  let captions = 0;

  for (const episode of loadMedia(root).episodes) {
    const episodeKey = `${episode.course}/${episode.id}`;
    const sourceDir = join(root, episode.course, episode.id);
    const destinationDir = join(destination, episode.course, episode.id);

    copiedEpisodes.add(episodeKey);

    const assets = [
      episode.source,
      episode.poster,
      ...episode.captions.filter((track) => !track.generated).map((track) => track.src),
    ];

    for (const asset of assets) {
      if (!isLocalMediaPath(asset)) {
        continue;
      }

      const relative = trimRelative(asset);
      const output = join(destinationDir, relative);
      const fileKey = `${episodeKey}/${relative}`;

      if (copiedFiles.has(fileKey)) {
        continue;
      }

      const input = join(sourceDir, relative);
      if (!existsSync(input) || !statSync(input).isFile()) {
        continue;
      }

      mkdirSync(dirname(output), { recursive: true });
      cpSync(input, output);
      copiedFiles.add(fileKey);
    }

    for (const track of episode.captions) {
      if (!track.generated || !isSafeMediaPath(track.src)) {
        continue;
      }

      const output = join(destinationDir, trimRelative(track.src));
      mkdirSync(dirname(output), { recursive: true });
      writeFileSync(output, toWebVtt(episode.transcript));
      captions += 1;
    }
  }

  return { episodes: copiedEpisodes.size, files: copiedFiles.size, captions };
}

function isLocalMediaPath(value: string | undefined): value is string {
  return Boolean(value) && !isRemoteMedia(value as string) && isSafeMediaPath(value as string);
}

function trimRelative(source: string): string {
  return source.replace(/^\.\//, '');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = copyEpisodes();
  console.log(
    `[episodes] copied ${result.files} file(s) for ${result.episodes} episode(s), wrote ${result.captions} caption track(s)`,
  );
}
