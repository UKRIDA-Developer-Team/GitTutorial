import { describe, expect, it } from 'vitest';
import type { DeckDocument } from '../../shared/renderers/deck';
import { DECK_VERSION } from '../../shared/renderers/deck';
import {
  DesignConflictError,
  DesignStoreError,
  LocalDesignStore,
  type StorageLike,
} from '../../shared/designs/store';

class FakeStorage implements StorageLike {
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
  setItem(): void {
    throw new Error('Quota exceeded');
  }
}

function deck(id = 'demo-deck'): DeckDocument {
  return {
    version: DECK_VERSION,
    id,
    course: 'git-github',
    kind: 'deck',
    title: 'Demo deck',
    slides: [{ id: 'one', caption: 'One', stage: [] }],
    revision: 0,
    updatedAt: '2026-12-07T00:00:00.000Z',
  };
}

describe('LocalDesignStore', () => {
  it('saves, lists, and reads a deck', async () => {
    const store = new LocalDesignStore(new FakeStorage());

    const result = await store.save(deck());
    expect(result.revision).toBe(1);

    const saved = await store.get('demo-deck');
    expect(saved?.title).toBe('Demo deck');
    expect(saved?.revision).toBe(1);

    const list = await store.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: 'demo-deck',
      title: 'Demo deck',
      course: 'git-github',
      revision: 1,
      slideCount: 1,
    });
  });

  it('increments the revision on every save', async () => {
    const store = new LocalDesignStore(new FakeStorage());

    await store.save(deck());
    const second = await store.save(deck());

    expect(second.revision).toBe(2);
    expect((await store.get('demo-deck'))?.revision).toBe(2);
  });

  it('rejects a stale expected revision', async () => {
    const store = new LocalDesignStore(new FakeStorage());
    await store.save(deck());
    await store.save(deck());

    await expect(
      store.save(deck(), { expectedRevision: 1 }),
    ).rejects.toBeInstanceOf(DesignConflictError);
  });

  it('deletes a deck and its index entry', async () => {
    const store = new LocalDesignStore(new FakeStorage());
    await store.save(deck());

    await store.delete('demo-deck');

    expect(await store.get('demo-deck')).toBeNull();
    expect(await store.list()).toEqual([]);
  });

  it('ignores unreadable stored values', async () => {
    const storage = new FakeStorage();
    storage.setItem('gittutorial:decks:index', JSON.stringify(['broken']));
    storage.setItem('gittutorial:decks:broken', '{not json');

    const store = new LocalDesignStore(storage);

    expect(await store.get('broken')).toBeNull();
    expect(await store.list()).toEqual([]);
  });

  it('reports a full storage quota with a readable message', async () => {
    const store = new LocalDesignStore(new FullStorage());

    await expect(store.save(deck())).rejects.toBeInstanceOf(DesignStoreError);
  });

  it('works without browser storage', async () => {
    const store = new LocalDesignStore(null);

    expect(store.available).toBe(false);
    expect(await store.list()).toEqual([]);
    expect(await store.get('demo-deck')).toBeNull();
    await expect(store.save(deck())).rejects.toThrow(/unavailable/i);
  });
});
