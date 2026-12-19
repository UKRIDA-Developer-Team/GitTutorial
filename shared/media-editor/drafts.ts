import { parseMediaEditDocument, type MediaEditDocument } from './document';

export interface MediaDraftSummary {
  key: string;
  course: string;
  id: string;
  title: string;
  updatedAt: string;
}

export interface MediaStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY_PREFIX = 'gittutorial:media-drafts:';
const INDEX_KEY = `${KEY_PREFIX}index`;

const browserStorage = (): MediaStorageLike | null => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
};

interface StoredDraft {
  document: MediaEditDocument;
  updatedAt: string;
}

/** Browser-local fallback drafts for the media editor. */
export class LocalMediaDraftStore {
  private readonly storage: MediaStorageLike | null;

  constructor(storage: MediaStorageLike | null = browserStorage()) {
    this.storage = storage;
  }

  get available(): boolean {
    return this.storage !== null;
  }

  list(): MediaDraftSummary[] {
    if (!this.storage) {
      return [];
    }
    return this.readIndex(this.storage)
      .map((key) => ({ key, entry: this.read(this.storage!, key) }))
      .filter((item): item is { key: string; entry: StoredDraft } => item.entry !== null)
      .map(({ key, entry }) => ({
        key,
        course: entry.document.course,
        id: entry.document.id,
        title: entry.document.title,
        updatedAt: entry.updatedAt,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  get(key: string): MediaEditDocument | null {
    if (!this.storage) {
      return null;
    }
    return this.read(this.storage, key)?.document ?? null;
  }

  save(document: MediaEditDocument): MediaDraftSummary {
    if (!this.storage) {
      throw new Error('Browser storage is unavailable. Use Export JSON to keep a copy.');
    }
    const key = `${document.course}/${document.id}`;
    const updatedAt = new Date().toISOString();
    const entry: StoredDraft = { document, updatedAt };

    try {
      this.storage.setItem(`${KEY_PREFIX}${key}`, JSON.stringify(entry));
      const index = this.readIndex(this.storage);
      if (!index.includes(key)) {
        this.storage.setItem(INDEX_KEY, JSON.stringify([...index, key]));
      }
    } catch {
      throw new Error('The local draft could not be saved in this browser. Storage may be full.');
    }

    return {
      key,
      course: document.course,
      id: document.id,
      title: document.title,
      updatedAt,
    };
  }

  delete(key: string): void {
    if (!this.storage) {
      return;
    }
    try {
      this.storage.removeItem(`${KEY_PREFIX}${key}`);
      this.storage.setItem(
        INDEX_KEY,
        JSON.stringify(this.readIndex(this.storage).filter((entry) => entry !== key)),
      );
    } catch {
      throw new Error('The local draft could not be deleted from this browser.');
    }
  }

  private read(storage: MediaStorageLike, key: string): StoredDraft | null {
    let raw: string | null;
    try {
      raw = storage.getItem(`${KEY_PREFIX}${key}`);
    } catch {
      return null;
    }
    if (!raw) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as { document?: unknown; updatedAt?: unknown };
      const result = parseMediaEditDocument(parsed?.document);
      if (!result.document) {
        return null;
      }
      return {
        document: result.document,
        updatedAt:
          typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    } catch {
      return null;
    }
  }

  private readIndex(storage: MediaStorageLike): string[] {
    try {
      const raw = storage.getItem(INDEX_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed)
        ? parsed.filter((key): key is string => typeof key === 'string')
        : [];
    } catch {
      return [];
    }
  }
}
