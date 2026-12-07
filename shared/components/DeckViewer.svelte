<script lang="ts">
  import type { ResolvedDeck } from '@shared/renderers/deck';
  import {
    deckDocumentFromResolved,
    slugifyDeckId,
  } from '@shared/renderers/deck';
  import { LocalDesignStore } from '@shared/designs/store';
  import { onMount } from 'svelte';
  import DeckSlide from './DeckSlide.svelte';

  let {
    deck,
    base = '/',
    allowDraft = true,
  }: { deck: ResolvedDeck; base?: string; allowDraft?: boolean } = $props();

  let index = $state(0);
  let overview = $state(false);
  let notes = $state(false);
  let message = $state('');

  const total = $derived(deck.slides.length);
  const slide = $derived(deck.slides[index]);
  const progress = $derived(total <= 1 ? 100 : ((index + 1) / total) * 100);

  function go(next: number) {
    if (total === 0) {
      return;
    }
    index = Math.max(0, Math.min(total - 1, next));
  }

  function jump(next: number) {
    go(next);
    overview = false;
  }

  async function keepDraft() {
    if (!allowDraft) {
      return;
    }

    try {
      const store = new LocalDesignStore();
      const result = await store.save(
        deckDocumentFromResolved(deck, {
          id: slugifyDeckId(`${deck.course}-${deck.id}`),
        }),
      );
      message = 'Draft saved. Opening the editor…';
      window.location.assign(`${base}deck/editor/?id=${encodeURIComponent(result.id)}`);
    } catch (error) {
      message =
        error instanceof Error
          ? error.message
          : 'The draft could not be saved in this browser.';
    }
  }

  function printDeck() {
    window.print();
  }

  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;

      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault();
        go(index + 1);
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        go(index - 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        go(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        go(total - 1);
      } else if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        notes = !notes;
      } else if (event.key === 'o' || event.key === 'O') {
        event.preventDefault();
        overview = !overview;
      } else if (event.key === 'Escape') {
        overview = false;
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
</script>

<section class="deck-viewer" aria-label={`${deck.title} deck`}>
  <header class="deck-head">
    <p class="deck-eyebrow">
      {deck.source.type === 'visual' ? 'Generated deck' : 'Deck'}
      {' · '}{deck.course}
      {#if slide}
        {' · '}{slide.chapter}
      {/if}
    </p>
    <h1>{deck.title}</h1>
    {#if deck.metaphor}
      <p class="deck-lede">{deck.metaphor}</p>
    {/if}
  </header>

  {#if total === 0 || !slide}
    <div class="deck-fallback" role="alert">
      <h2>This deck has no readable slides</h2>
      <p>
        The deck <code>{deck.id}</code> did not contain any slides. The source file may be
        malformed or incomplete.
      </p>
      <p><a href={`${base}deck/`}>Back to decks</a></p>
    </div>
  {:else}
    <div class="deck-toolbar">
      <div class="deck-nav">
        <button type="button" onclick={() => go(index - 1)} disabled={index === 0}>
          Previous
        </button>
        <span class="deck-count" aria-live="polite">{index + 1} / {total}</span>
        <button type="button" onclick={() => go(index + 1)} disabled={index === total - 1}>
          Next
        </button>
      </div>

      <div class="deck-tools">
        <button type="button" class:active={overview} onclick={() => (overview = !overview)}>
          Overview
        </button>
        <button type="button" class:active={notes} onclick={() => (notes = !notes)}>
          Notes
        </button>
        <button type="button" onclick={printDeck}>Print / PDF</button>
        {#if allowDraft}
          <button type="button" class="primary" onclick={keepDraft}>Edit a copy</button>
        {/if}
      </div>
    </div>

    {#if overview}
      <nav class="deck-overview" aria-label="Slide overview">
        {#each deck.slides as entry, slideIndex}
          <button
            type="button"
            class:active={slideIndex === index}
            aria-current={slideIndex === index ? 'step' : undefined}
            onclick={() => jump(slideIndex)}
          >
            <span class="deck-overview-number">{slideIndex + 1}</span>
            <span class="deck-overview-caption">{entry.caption || entry.id}</span>
          </button>
        {/each}
      </nav>
    {/if}

    {#if message}
      <p class="deck-message" role="status">{message}</p>
    {/if}

    <div class="deck-pages">
      {#each deck.slides as entry, slideIndex}
        <article
          class="deck-page"
          class:active={slideIndex === index}
          hidden={slideIndex !== index}
          aria-hidden={slideIndex !== index}
        >
          <DeckSlide slide={entry} showNotes={notes && slideIndex === index} />
        </article>
      {/each}
    </div>

    <div class="deck-progress" aria-hidden="true">
      <span style={`width: ${progress}%`}></span>
    </div>

    <p class="deck-hint">
      Arrow keys move between slides. Press <kbd>N</kbd> for notes and <kbd>O</kbd> for the
      overview. Printing saves one slide per page.
    </p>
  {/if}
</section>

<style>
  .deck-viewer {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .deck-head h1 {
    margin-bottom: 0.2rem;
  }

  .deck-eyebrow {
    margin: 0 0 0.3rem;
    color: var(--accent);
    font-size: 0.82rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .deck-lede {
    margin: 0;
    color: var(--muted);
  }

  .deck-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: center;
    justify-content: space-between;
  }

  .deck-nav,
  .deck-tools {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }

  .deck-viewer button {
    padding: 0.42rem 0.8rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }

  .deck-viewer button:hover:not(:disabled) {
    border-color: var(--accent);
  }

  .deck-viewer button:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .deck-viewer button.active {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--accent-contrast);
  }

  .deck-viewer button.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-contrast);
  }

  .deck-count {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    min-width: 4rem;
    text-align: center;
  }

  .deck-message {
    margin: 0;
    padding: 0.6rem 0.8rem;
    border: 1px solid var(--border);
    border-left: 4px solid var(--accent);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .deck-overview {
    display: grid;
    gap: 0.6rem;
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    padding: 0.75rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .deck-overview button {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    text-align: left;
  }

  .deck-overview-number {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .deck-overview button.active .deck-overview-number {
    color: inherit;
  }

  .deck-overview-caption {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .deck-pages {
    min-width: 0;
  }

  .deck-page[hidden] {
    display: none;
  }

  .deck-progress {
    height: 4px;
    overflow: hidden;
    border-radius: 999px;
    background: var(--border);
  }

  .deck-progress span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 160ms ease;
  }

  .deck-hint {
    margin: 0;
    color: var(--muted);
    font-size: 0.85rem;
  }

  .deck-hint kbd {
    padding: 0.05rem 0.3rem;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--surface);
    font-size: 0.8em;
  }

  .deck-fallback {
    padding: 1rem 1.25rem;
    border: 1px solid var(--border);
    border-left: 4px solid #c47f17;
    border-radius: var(--radius);
    background: var(--surface);
  }

  .deck-fallback h2 {
    margin-top: 0;
  }

  @media print {
    .deck-head,
    .deck-toolbar,
    .deck-overview,
    .deck-message,
    .deck-progress,
    .deck-hint {
      display: none;
    }

    .deck-page[hidden] {
      display: block;
    }

    .deck-page {
      break-after: page;
    }

    .deck-page:last-child {
      break-after: auto;
    }
  }
</style>
