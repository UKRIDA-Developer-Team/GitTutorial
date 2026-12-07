<script lang="ts">
  import type { ResolvedDeckSlide } from '@shared/renderers/deck';
  import VisualStage from './VisualStage.svelte';

  let {
    slide,
    showNotes = false,
    plainStage = false,
  }: { slide: ResolvedDeckSlide; showNotes?: boolean; plainStage?: boolean } = $props();
</script>

<div class="deck-slide" class:has-stage={slide.stage.length > 0}>
  {#if slide.stage.length > 0}
    <div class="deck-stage">
      <VisualStage stage={slide.stage} label={`Stage for ${slide.caption}`} plain={plainStage} />
    </div>
  {/if}

  <div class="deck-copy">
    {#if slide.aside}
      <p class="deck-aside">{slide.aside}</p>
    {/if}
    {#if slide.caption}
      <h2 class="deck-caption">{slide.caption}</h2>
    {/if}
    {#if slide.bodyHtml}
      <div class="deck-body">{@html slide.bodyHtml}</div>
    {/if}
    {#if slide.command}
      <pre class="deck-command"><code>{slide.command}</code></pre>
    {/if}
    {#if slide.output}
      <pre class="deck-output"><code>{slide.output}</code></pre>
    {/if}
    {#if showNotes}
      <div class="deck-notes" aria-label="Speaker notes">
        <h3>Speaker notes</h3>
        {#if slide.notes?.trim()}
          <p>{slide.notes}</p>
        {:else}
          <p class="deck-notes-empty">No notes for this slide.</p>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .deck-slide {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-height: 18rem;
    padding: clamp(1rem, 3vw, 2rem);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .deck-stage {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
  }

  .deck-copy {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
    color: var(--text);
  }

  .deck-aside {
    margin: 0;
    color: var(--accent);
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .deck-caption {
    margin: 0;
    font-size: clamp(1.15rem, 2.4vw, 1.6rem);
  }

  .deck-body {
    color: var(--muted);
  }

  .deck-body :global(p) {
    margin: 0 0 0.6rem;
  }

  .deck-command,
  .deck-output {
    margin: 0;
    padding: 0.6rem 0.8rem;
    overflow-x: auto;
    border-radius: var(--radius);
    background: var(--code-bg);
    font-size: 0.86rem;
  }

  .deck-output {
    color: var(--muted);
  }

  .deck-notes {
    margin-top: 0.6rem;
    padding-top: 0.6rem;
    border-top: 1px dashed var(--border);
  }

  .deck-notes h3 {
    margin: 0 0 0.3rem;
    color: var(--muted);
    font-size: 0.8rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .deck-notes p {
    margin: 0;
    white-space: pre-wrap;
  }

  .deck-notes-empty {
    color: var(--muted);
    font-style: italic;
  }

  @media (min-width: 760px) {
    .deck-slide.has-stage {
      flex-direction: row;
      align-items: center;
    }

    .deck-stage {
      flex: 3;
    }

    .deck-copy {
      flex: 2;
    }
  }

  @media print {
    .deck-slide {
      border: 0;
      background: transparent;
      min-height: 80vh;
      break-inside: avoid;
    }
  }
</style>
