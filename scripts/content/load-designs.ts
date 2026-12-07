import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { DeckDocument } from '../../shared/renderers/deck';
import { parseDeckDocument } from '../../shared/renderers/deck';
import type { VisualAsset } from '../../shared/renderers/types';
import { loadAssetsFrom } from './load-visuals';

export interface DesignDeck {
  document: DeckDocument;
  file: string;
}

export interface DesignLoadResult {
  decks: DesignDeck[];
  assets: VisualAsset[];
  issues: string[];
}

/**
 * Reads repo-authored decks from `designs/<course>/<id>.json` and image assets
 * from `designs/assets/`. Invalid files are reported, never thrown.
 */
export function loadDesigns(root = process.env.DESIGN_DIR ?? 'designs'): DesignLoadResult {
  const assets = loadAssetsFrom(join(root, 'assets'), 'designs');

  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return { decks: [], assets, issues: [] };
  }

  const decks: DesignDeck[] = [];
  const issues: string[] = [];

  for (const file of jsonFiles(root)) {
    if (file.startsWith(`assets/`)) {
      continue;
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(readFileSync(join(root, file), 'utf8'));
    } catch {
      issues.push(`designs/${file}: not valid JSON.`);
      continue;
    }

    const result = parseDeckDocument(parsed);

    for (const issue of result.issues) {
      issues.push(`designs/${file}: ${issue}`);
    }

    if (result.deck) {
      decks.push({ document: result.deck, file });
    }
  }

  return { decks, assets, issues };
}

/** Recursive JSON file list relative to the root, sorted for stable output. */
function jsonFiles(root: string, prefix = ''): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
    if (entry.name.startsWith('.')) {
      continue;
    }

    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      files.push(...jsonFiles(root, relative));
    } else if (entry.name.toLowerCase().endsWith('.json')) {
      files.push(relative);
    }
  }

  return files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
