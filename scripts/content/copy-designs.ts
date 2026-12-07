import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { loadDesigns } from './load-designs';

const root = process.env.DESIGN_DIR ?? 'designs';
const destination = 'site/public/designs/assets';

rmSync(destination, { recursive: true, force: true });

let copied = 0;
for (const asset of loadDesigns(root).assets) {
  if (asset.storage !== 'repo' || !asset.file) {
    continue;
  }

  const source = asset.flat
    ? join(root, 'assets', asset.file)
    : join(root, 'assets', asset.id, asset.file);
  if (!existsSync(source)) {
    continue;
  }

  cpSync(
    source,
    asset.flat
      ? join(destination, asset.file)
      : join(destination, asset.id, asset.file),
  );
  copied += 1;
}

console.log(`[designs] copied ${copied} asset(s)`);
