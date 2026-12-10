import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { loadMedia } from './load-media';

const root = process.env.MEDIA_DIR ?? 'media';
const destination = 'site/public/episodes';

rmSync(destination, { recursive: true, force: true });

let copied = 0;
for (const episode of loadMedia(root).episodes) {
  const source = join(root, episode.course, episode.id);
  if (!existsSync(source)) {
    continue;
  }

  cpSync(source, join(destination, episode.course, episode.id), { recursive: true });
  copied += 1;
}

console.log(`[episodes] copied media for ${copied} episode(s)`);
