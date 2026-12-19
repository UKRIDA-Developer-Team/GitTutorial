import { describe, expect, it, vi } from 'vitest';
import {
  MEDIA_EDIT_VERSION,
  type MediaEditDocument,
} from '../../shared/media-editor/document';
import {
  LocalMediaDraftStore,
  type MediaStorageLike,
} from '../../shared/media-editor/drafts';

class FakeStorage implements MediaStorageLike {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

class FullStorage extends FakeStorage {
  override setItem(): void {
    throw new Error('Quota exceeded');
  }
}

function document(overrides: Partial<MediaEditDocument> = {}): MediaEditDocument {
  return {
    version: MEDIA_EDIT_VERSION,
    course: 'sample-course',
    id: 'sample-episode',
    title: 'Sample episode',
    renders: [
      {
        render: 'video',
        kind: 'video',
        source: 'video/sample.mp4',
        transcript: 'transcript.yaml',
      },
    ],
    transcripts: {
      'transcript.yaml': {
        lang: 'en',
        label: 'English',
        cues: [{ start: 0, end: 4, text: 'A commit is a snapshot.' }],
      },
    },
    ...overrides,
  };
}

describe('LocalMediaDraftStore', () => {
  it('saves, lists, and reads a document by course and id', () => {
    const store = new LocalMediaDraftStore(new FakeStorage());

    const summary = store.save(document());

    expect(summary).toMatchObject({
      key: 'sample-course/sample-episode',
      course: 'sample-course',
      id: 'sample-episode',
      title: 'Sample episode',
    });
    expect(store.list()).toEqual([summary]);
    expect(store.get('sample-course/sample-episode')).toEqual(document());
  });

  it('overwrites the same key instead of duplicating index entries', () => {
    const store = new LocalMediaDraftStore(new FakeStorage());

    store.save(document());
    store.save(document({ title: 'Updated episode' }));

    expect(store.list()).toHaveLength(1);
    expect(store.list()[0]?.title).toBe('Updated episode');
    expect(store.get('sample-course/sample-episode')?.title).toBe('Updated episode');
  });

  it('orders drafts by most recent update', () => {
    vi.useFakeTimers();
    try {
      const store = new LocalMediaDraftStore(new FakeStorage());
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      store.save(document({ id: 'older' }));
      vi.setSystemTime(new Date('2026-01-02T00:00:00.000Z'));
      store.save(document({ id: 'newer' }));

      expect(store.list().map((entry) => entry.id)).toEqual(['newer', 'older']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('deletes a draft and its index entry', () => {
    const storage = new FakeStorage();
    const store = new LocalMediaDraftStore(storage);
    store.save(document());

    store.delete('sample-course/sample-episode');

    expect(store.get('sample-course/sample-episode')).toBeNull();
    expect(store.list()).toEqual([]);
    expect(storage.getItem('gittutorial:media-drafts:index')).toBe('[]');
  });

  it('ignores unreadable stored documents', () => {
    const storage = new FakeStorage();
    storage.setItem('gittutorial:media-drafts:index', JSON.stringify(['broken', 'old']));
    storage.setItem('gittutorial:media-drafts:broken', '{not json');
    storage.setItem(
      'gittutorial:media-drafts:old',
      JSON.stringify({ document: { course: 'x' }, updatedAt: 'then' }),
    );
    const store = new LocalMediaDraftStore(storage);

    expect(store.get('broken')).toBeNull();
    expect(store.get('old')).toBeNull();
    expect(store.list()).toEqual([]);
  });

  it('reports a full storage quota with a readable message', () => {
    const store = new LocalMediaDraftStore(new FullStorage());

    expect(() => store.save(document())).toThrow(/could not be saved/i);
  });

  it('works without storage', () => {
    const store = new LocalMediaDraftStore(null);

    expect(store.available).toBe(false);
    expect(store.list()).toEqual([]);
    expect(store.get('sample-course/sample-episode')).toBeNull();
    expect(() => store.save(document())).toThrow(/unavailable/i);
    expect(() => store.delete('sample-course/sample-episode')).not.toThrow();
  });
});
