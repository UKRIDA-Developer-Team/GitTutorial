<script lang="ts">
  import {
    clearProgress,
    exportProgressJson,
    importProgressJson,
    loadStore,
  } from '@shared/quiz/storage';
  import { onMount } from 'svelte';

  let ready = $state(false);
  let quizzes = $state(0);
  let flashcards = $state(0);
  let status = $state('');
  let error = $state('');
  let importInput = $state<HTMLInputElement>();

  const empty = $derived(quizzes === 0 && flashcards === 0);

  onMount(() => {
    refresh();
    ready = true;
  });

  function refresh() {
    const store = loadStore();
    quizzes = Object.keys(store.quizzes).length;
    flashcards = Object.keys(store.flashcards).length;
  }

  function exportJson() {
    const blob = new Blob([exportProgressJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gittutorial-progress-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    error = '';
    status = 'Progress exported as JSON.';
  }

  async function importJson(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    try {
      const result = importProgressJson(await file.text(), 'merge');

      if (!result.ok) {
        error = result.error ?? 'That file could not be imported.';
        status = '';
        return;
      }

      refresh();
      error = '';
      status = 'Progress imported. Imported entries replace matching saved entries.';
    } catch {
      error = 'That file could not be read.';
      status = '';
    } finally {
      input.value = '';
    }
  }

  function reset() {
    if (!confirm('Delete all saved quiz and flashcard progress on this device?')) {
      return;
    }

    clearProgress();
    refresh();
    error = '';
    status = 'Saved progress deleted from this device.';
  }
</script>

<section class="progress-manager" aria-label="Progress backup">
  {#if !ready}
    <p class="note">Reading saved progress…</p>
  {:else}
    <div class="summary">
      <div class="count">
        <span class="value">{quizzes}</span>
        <span class="label">quiz attempt{quizzes === 1 ? '' : 's'}</span>
      </div>
      <div class="count">
        <span class="value">{flashcards}</span>
        <span class="label">flashcard deck{flashcards === 1 ? '' : 's'}</span>
      </div>
    </div>

    {#if empty}
      <p class="note">
        Nothing is saved yet. Complete a quiz or review a flashcard deck, then come back to keep a
        backup.
      </p>
    {/if}

    <div class="actions">
      <button type="button" class="primary" onclick={exportJson} disabled={empty}>
        Export JSON
      </button>
      <button type="button" onclick={() => importInput?.click()}>Import JSON</button>
      <button type="button" onclick={reset} disabled={empty}>Delete progress</button>
      <input
        class="visually-hidden"
        type="file"
        accept="application/json,.json"
        bind:this={importInput}
        onchange={importJson}
      />
    </div>

    <p class="note">
      Progress stays in this browser. Export a file before switching devices, clearing browser
      data, or starting a new browser profile. Importing merges the file into what is already saved;
      imported entries win when both name the same quiz or deck.
    </p>

    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}
    {#if status}
      <p class="status" role="status">{status}</p>
    {/if}
  {/if}
</section>

<style>
  .progress-manager {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .summary {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
  }

  .count {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 1rem 1.25rem;
    border: 1px solid var(--border, #e5e7eb);
    border-radius: 0.75rem;
    min-width: 9rem;
  }

  .value {
    font-size: 1.75rem;
    font-weight: 600;
  }

  .label {
    color: var(--muted, #6b7280);
    font-size: 0.9rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  button {
    cursor: pointer;
    border-radius: 0.5rem;
    border: 1px solid var(--border, #d1d5db);
    background: var(--surface, #fff);
    padding: 0.55rem 0.9rem;
    font: inherit;
  }

  button.primary {
    background: var(--accent, #2563eb);
    border-color: var(--accent, #2563eb);
    color: #fff;
  }

  button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .note,
  .status {
    margin: 0;
    color: var(--muted, #6b7280);
    font-size: 0.9rem;
  }

  .status {
    color: var(--accent, #2563eb);
  }

  .error {
    margin: 0;
    color: #b91c1c;
  }
</style>
