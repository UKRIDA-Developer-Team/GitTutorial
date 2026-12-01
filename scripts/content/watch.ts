import { watch } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(process.env.CONTENT_DIR ?? 'courses');

console.log(`[watch] watching ${root} for content changes`);

let timer: NodeJS.Timeout | undefined;

watch(root, { recursive: true }, (_event, file) => {
  if (file && !file.endsWith('.md') && !file.endsWith('.yaml') && !file.endsWith('.svg')) {
    return;
  }

  clearTimeout(timer);
  timer = setTimeout(() => {
    const result = spawnSync('npm', ['run', 'content:build'], { stdio: 'inherit' });
    if (result.status !== 0) {
      console.error('[watch] content build failed');
    }
  }, 150);
});
