import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { toWebVtt } from '../../shared/renderers/vtt';
import { loadMedia } from './load-media';

const root = process.env.MEDIA_DIR ?? 'media';
const destination = 'site/public/episodes';

rmSync(destination, { recursive: true, force: true });

const copied = new Set<string>();
let captions = 0;

for (const episode of loadMedia(root).episodes) {
  const episodeKey = `${episode.course}/${episode.id}`;

  if (!copied.has(episodeKey)) {
    const source = join(root, episode.course, episode.id);
    if (existsSync(source)) {
      cpSync(source, join(destination, episode.course, episode.id), { recursive: true });
    }
    copied.add(episodeKey);
  }

  for (const track of episode.captions) {
    if (!track.generated) {
      continue;
    }

    const file = join(destination, episode.course, episode.id, track.src);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, toWebVtt(episode.transcript));
    captions += 1;
  }
}

console.log(
  `[episodes] copied media for ${copied.size} episode(s), wrote ${captions} caption track(s)`,
);
