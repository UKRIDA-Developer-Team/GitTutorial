<script lang="ts">
  import type { FlashcardDeck } from '@shared/renderers/types';
  import { readDeck, writeDeck } from '@shared/quiz/storage';
  import { onMount } from 'svelte';

  let { deck }: { deck: FlashcardDeck } = $props();

  let order = $state<number[]>(deck.cards.map((_, index) => index));
  let position = $state(0);
  let flipped = $state(false);
  let hintShown = $state(false);
  let known = $state<string[]>([]);
  let again = $state<string[]>([]);

  const card = $derived(deck.cards[order[position]]);
  const total = $derived(deck.cards.length);
  const knownCount = $derived(known.filter((id) => deck.cards.some((entry) => entry.id === id)).length);
  const progress = $derived(total === 0 ? 0 : Math.round((knownCount / total) * 100));
  const isKnown = $derived(card ? known.includes(card.id) : false);

  onMount(() => {
    const stored = readDeck(deck.course, deck.id);
    if (stored) {
      known = stored.known;
      again = stored.again;
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        flip();
      } else if (event.key === 'ArrowRight') {
        next();
      } else if (event.key === 'ArrowLeft') {
        previous();
      } else if (event.key.toLowerCase() === 'k') {
        markKnown();
      } else if (event.key.toLowerCase() === 'a') {
        markAgain();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function persist() {
    writeDeck({
      course: deck.course,
      deckId: deck.id,
      lesson: deck.lesson,
      known,
      again,
      updatedAt: new Date().toISOString(),
    });
  }

  function goTo(nextPosition: number) {
    position = (nextPosition + total) % total;
    flipped = false;
    hintShown = false;
  }

  function next() {
    goTo(position + 1);
  }

  function previous() {
    goTo(position - 1);
  }

  function flip() {
    flipped = !flipped;
  }

  function markKnown() {
    if (!card) return;
    known = known.includes(card.id) ? known : [...known, card.id];
    again = again.filter((id) => id !== card.id);
    persist();
    next();
  }

  function markAgain() {
    if (!card) return;
    again = again.includes(card.id) ? again : [...again, card.id];
    known = known.filter((id) => id !== card.id);
    persist();
    next();
  }

  function shuffle() {
    const nextOrder = [...order];
    for (let i = nextOrder.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [nextOrder[i], nextOrder[j]] = [nextOrder[j], nextOrder[i]];
    }
    order = nextOrder;
    position = 0;
    flipped = false;
    hintShown = false;
  }

  function reset() {
    order = deck.cards.map((_, index) => index);
    position = 0;
    flipped = false;
    hintShown = false;
    known = [];
    again = [];
    persist();
  }
</script>

<section class="deck">
  <div class="deck-progress">
    <div class="deck-progress-fill" style={`width: ${progress}%`}></div>
  </div>
  <p class="deck-meta">
    Card {position + 1} of {total} · {knownCount} known · {progress}%
  </p>

  {#if card}
    <button class="card" class:flipped onclick={flip} aria-label="Flip card">
      <span class="card-side">{flipped ? 'Back' : 'Front'}</span>
      <span class="card-text">{flipped ? card.back : card.front}</span>
    </button>

    {#if !flipped && card.hint}
      <p class="card-hint-row">
        {#if hintShown}
          <span class="card-hint">{card.hint}</span>
        {:else}
          <button class="ghost hint-button" onclick={() => (hintShown = true)}>Show hint</button>
        {/if}
      </p>
    {/if}

    <div class="deck-actions">
      <button class="secondary" onclick={previous}>Previous</button>
      <button class="secondary" onclick={flip}>Flip</button>
      <button class="secondary" onclick={next}>Next</button>
    </div>

    <div class="deck-actions">
      <button class="again" onclick={markAgain}>Again</button>
      <button class="known" onclick={markKnown}>
        {isKnown ? 'Known ✓' : 'Known'}
      </button>
    </div>

    <div class="deck-actions deck-tools">
      <button class="ghost" onclick={shuffle}>Shuffle</button>
      <button class="ghost" onclick={reset}>Reset progress</button>
    </div>

    <p class="deck-keys">
      Space flips · ← → move · K known · A again
    </p>
  {:else}
    <p>This deck has no cards yet.</p>
  {/if}
</section>

<style>
  .deck {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .deck-progress {
    height: 6px;
    border-radius: 999px;
    background: var(--track, #e5e7eb);
    overflow: hidden;
  }

  .deck-progress-fill {
    height: 100%;
    background: var(--accent, #2563eb);
    transition: width 160ms ease;
  }

  .deck-meta {
    margin: 0;
    color: var(--muted, #6b7280);
    font-size: 0.9rem;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    align-items: center;
    justify-content: center;
    min-height: 14rem;
    padding: 1.5rem;
    border: 1px solid var(--border, #d1d5db);
    border-radius: 0.9rem;
    background: var(--card, #f9fafb);
    font: inherit;
    text-align: center;
    cursor: pointer;
  }

  .card.flipped {
    background: color-mix(in srgb, var(--accent, #2563eb) 7%, transparent);
    border-color: var(--accent, #2563eb);
  }

  .card-side {
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-size: 0.72rem;
    color: var(--muted, #6b7280);
  }

  .card-text {
    font-size: 1.2rem;
    line-height: 1.5;
  }

  .card-hint {
    font-size: 0.9rem;
    color: var(--muted, #6b7280);
    font-style: italic;
  }

  .card-hint-row {
    margin: 0;
  }

  .hint-button {
    padding: 0;
    background: none;
    border: none;
    font: inherit;
    font-size: 0.85rem;
    color: var(--accent, #2563eb);
    text-decoration: underline;
    cursor: pointer;
  }

  .deck-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .deck-actions button {
    padding: 0.6rem 1rem;
    border-radius: 0.6rem;
    border: 1px solid transparent;
    font: inherit;
    cursor: pointer;
  }

  .secondary {
    background: transparent;
    border-color: var(--border, #d1d5db);
  }

  .known {
    background: #16a34a;
    color: #fff;
  }

  .again {
    background: #d97706;
    color: #fff;
  }

  .ghost {
    background: transparent;
    color: var(--muted, #6b7280);
    border-color: transparent;
  }

  .deck-tools {
    margin-top: 0.25rem;
  }

  .deck-keys {
    margin: 0;
    font-size: 0.8rem;
    color: var(--muted, #6b7280);
  }
</style>
