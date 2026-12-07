import { DECK_VERSION, parseDeckDocument, type DeckDocument } from '../renderers/deck';

/**
 * A storage boundary for decks. Local drafts use localStorage today; a repo or
 * database adapter can implement the same interface later without changing the
 * editor.
 */
export interface DesignSummary {
  id: string;
  title: string;
  course: string;
  revision: number;
  slideCount: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SaveOptions {
  /** When set, saving fails if the stored revision no longer matches. */
  expectedRevision?: number;
}

export interface SaveResult {
  id: string;
  revision: number;
  updatedAt: string;
}

export interface DesignStore {
  list(): Promise<DesignSummary[]>;
  get(id: string): Promise<DeckDocument | null>;
  save(document: DeckDocument, options?: SaveOptions): Promise<SaveResult>;
  delete(id: string): Promise<void>;
}

export class DesignStoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DesignStoreError';
  }
}

export class DesignConflictError extends DesignStoreError {
  constructor() {
    super('This deck changed somewhere else. Reload it before saving again.');
    this.name = 'DesignConflictError';
  }
}

/** The subset of the Web Storage API the local store needs. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY_PREFIX = 'gittutorial:decks:';
const INDEX_KEY = `${KEY_PREFIX}index`;

interface StoredDeck {
  document: DeckDocument;
  revision: number;
  updatedAt: string;
}

/** Resolves browser storage without touching it during server rendering. */
function browserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export class LocalDesignStore implements DesignStore {
  private readonly storage: StorageLike | null;

  constructor(storage: StorageLike | null = browserStorage()) {
    this.storage = storage;
  }

  get available(): boolean {
    return this.storage !== null;
  }

  async list(): Promise<DesignSummary[]> {
    if (!this.storage) {
      return [];
    }

    const storage = this.storage;
    return this.readIndex(storage)
      .map((id) => this.read(storage, id))
      .filter((entry): entry is StoredDeck => entry !== null)
      .map((entry) => ({
        id: entry.document.id,
        title: entry.document.title,
        course: entry.document.course,
        revision: entry.revision,
        slideCount: entry.document.slides.length,
        updatedAt: entry.updatedAt,
        updatedBy: entry.document.updatedBy,
      }))
      .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  }

  async get(id: string): Promise<DeckDocument | null> {
    if (!this.storage) {
      return null;
    }

    const entry = this.read(this.storage, id);
    return entry ? entry.document : null;
  }

  async save(document: DeckDocument, options: SaveOptions = {}): Promise<SaveResult> {
    const storage = this.requireStorage();
    const existing = this.read(storage, document.id);
    const currentRevision = existing?.revision ?? 0;

    if (
      options.expectedRevision !== undefined &&
      options.expectedRevision !== currentRevision
    ) {
      throw new DesignConflictError();
    }

    const revision = currentRevision + 1;
    const updatedAt = new Date().toISOString();
    const next: DeckDocument = {
      ...document,
      version: DECK_VERSION,
      revision,
      updatedAt,
    };

    const entry: StoredDeck = { document: next, revision, updatedAt };

    try {
      storage.setItem(`${KEY_PREFIX}${document.id}`, JSON.stringify(entry));
      const index = this.readIndex(storage);
      if (!index.includes(document.id)) {
        storage.setItem(INDEX_KEY, JSON.stringify([...index, document.id]));
      }
    } catch {
      throw new DesignStoreError(
        'The deck could not be saved in this browser. Storage may be full or blocked.',
      );
    }

    return { id: document.id, revision, updatedAt };
  }

  async delete(id: string): Promise<void> {
    const storage = this.requireStorage();

    try {
      storage.removeItem(`${KEY_PREFIX}${id}`);
      storage.setItem(
        INDEX_KEY,
        JSON.stringify(this.readIndex(storage).filter((entry) => entry !== id)),
      );
    } catch {
      throw new DesignStoreError('The deck could not be deleted from this browser.');
    }
  }

  private requireStorage(): StorageLike {
    if (!this.storage) {
      throw new DesignStoreError(
        'Local deck storage is unavailable in this browser. You can still export a deck as JSON.',
      );
    }
    return this.storage;
  }

  private read(storage: StorageLike, id: string): StoredDeck | null {
    let raw: string | null;

    try {
      raw = storage.getItem(`${KEY_PREFIX}${id}`);
    } catch {
      return null;
    }

    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as unknown;
      const record = parsed as Partial<StoredDeck> | null;
      const result = parseDeckDocument(record?.document);

      if (!result.deck) {
        return null;
      }

      return {
        document: result.deck,
        revision:
          typeof record?.revision === 'number'
            ? record.revision
            : (result.deck.revision ?? 0),
        updatedAt:
          typeof record?.updatedAt === 'string'
            ? record.updatedAt
            : (result.deck.updatedAt ?? ''),
      };
    } catch {
      return null;
    }
  }

  private readIndex(storage: StorageLike): string[] {
    try {
      const raw = storage.getItem(INDEX_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }
}
