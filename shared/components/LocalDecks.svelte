<script lang="ts">
  import { LocalDesignStore, type DesignSummary } from '@shared/designs/store';
  import { onMount } from 'svelte';

  let { base = '/' }: { base?: string } = $props();

  let ready = $state(false);
  let drafts = $state<DesignSummary[]>([]);
  let error = $state('');
  let message = $state('');

  const store = new LocalDesignStore();

  async function refresh() {
    try {
      drafts = await store.list();
      error = '';
    } catch (cause) {
      error =
        cause instanceof Error ? cause.message : 'Local drafts could not be read.';
    } finally {
      ready = true;
    }
  }

  async function remove(id: string) {
    try {
      await store.delete(id);
      message = 'Draft deleted.';
      await refresh();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'The draft could not be deleted.';
    }
  }

  onMount(refresh);
</script>

<section class="local-decks" aria-label="Local deck drafts">
  <h2>Your local drafts</h2>

  {#if !ready}
    <p class="local-note">Loading drafts from this browser…</p>
  {:else if !store.available}
    <p class="local-note">
      Local drafts are unavailable in this browser. You can still open a published deck and
      export it as JSON from the editor.
    </p>
  {:else if error}
    <p class="local-error" role="alert">{error}</p>
  {:else if drafts.length === 0}
    <p class="local-note">
      No local drafts yet. Open any deck and choose <strong>Edit a copy</strong>.
    </p>
  {:else}
    <ul class="local-list">
      {#each drafts as draft}
        <li>
          <a href={`${base}deck/editor/?id=${encodeURIComponent(draft.id)}`}>
            {draft.title}
          </a>
          <span class="local-meta">
            {draft.course} · {draft.slideCount} slides · revision {draft.revision}
            {#if draft.updatedAt}
              · {new Date(draft.updatedAt).toLocaleString()}
            {/if}
          </span>
          <button type="button" onclick={() => remove(draft.id)}>Delete</button>
        </li>
      {/each}
    </ul>
    {#if message}
      <p class="local-note" role="status">{message}</p>
    {/if}
  {/if}
</section>

<style>
  .local-decks {
    padding: 1rem 1.25rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .local-decks h2 {
    margin-top: 0;
  }

  .local-list {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .local-list li {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.75rem;
    align-items: baseline;
    justify-content: space-between;
    padding-bottom: 0.6rem;
    border-bottom: 1px solid var(--border);
  }

  .local-list li:last-child {
    padding-bottom: 0;
    border-bottom: 0;
  }

  .local-meta {
    flex: 1;
    color: var(--muted);
    font-size: 0.85rem;
  }

  .local-note {
    margin: 0;
    color: var(--muted);
  }

  .local-error {
    margin: 0;
    color: #b23b3b;
  }

  .local-decks button {
    padding: 0.3rem 0.65rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }

  .local-decks button:hover {
    border-color: var(--accent);
  }
</style>
