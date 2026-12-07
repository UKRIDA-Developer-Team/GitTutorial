import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { loadVisualAssets } from './load-visuals';

const root = process.env.VISUAL_DIR ?? 'visuals';
const destination = 'site/public/visuals/assets';

rmSync(destination, { recursive: true, force: true });

let copied = 0;
for (const asset of loadVisualAssets(root)) {
  if (asset.storage !== 'repo' || !asset.file) {
    continue;
  }

  const source = join(root, 'assets', asset.id, asset.file);
  if (!existsSync(source)) {
    continue;
  }

  cpSync(source, join(destination, asset.id, asset.file));
  copied += 1;
}

console.log(`[visuals] copied ${copied} asset(s)`);
