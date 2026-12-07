<script lang="ts">
  import type { ResolvedVisual } from '@shared/renderers/visual';
  import { onMount } from 'svelte';
  import VisualStage from './VisualStage.svelte';

  let { visual }: { visual: ResolvedVisual } = $props();

  interface Step {
    chapterIndex: number;
    sceneIndex: number;
    chapterTitle: string;
    lesson: string;
    scene: ResolvedVisual['chapters'][number]['scenes'][number];
  }

  const steps: Step[] = $derived(
    visual.chapters.flatMap((chapter, chapterIndex) =>
      chapter.scenes.map((scene, sceneIndex) => ({
        chapterIndex,
        sceneIndex,
        chapterTitle: chapter.title,
        lesson: chapter.lesson,
        scene,
      })),
    ),
  );

  let index = $state(0);

  const step = $derived(steps[index] ?? steps[0]);
  const progress = $derived(steps.length <= 1 ? 100 : ((index + 1) / steps.length) * 100);
  const kindLabel = $derived(
    visual.kind === 'story'
      ? 'Story'
      : visual.kind === 'lesson'
        ? 'Authored visual'
        : 'Base visual',
  );

  function go(next: number) {
    if (steps.length === 0) {
      return;
    }
    index = Math.max(0, Math.min(steps.length - 1, next));
  }

  function chapterStart(chapterIndex: number): number {
    return visual.chapters
      .slice(0, chapterIndex)
      .reduce((total, chapter) => total + chapter.scenes.length, 0);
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
        go(steps.length - 1);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
</script>

{#if step}
  <section class="visual-player" aria-label={`${visual.title} visual`}>
    <header class="visual-player-head">
      <p class="visual-eyebrow">
        {kindLabel}
        {#if visual.metaphor}
          {' · '}{visual.metaphor}
        {/if}
        {' · '}{step.chapterTitle}
      </p>
    </header>

    {#if visual.chapters.length > 1}
      <nav class="visual-chapters" aria-label="Chapters">
        {#each visual.chapters as chapter, chapterIndex}
          <button
            type="button"
            class:active={chapterIndex === step.chapterIndex}
            aria-current={chapterIndex === step.chapterIndex ? 'step' : undefined}
            onclick={() => go(chapterStart(chapterIndex))}
          >
            {chapter.title}
          </button>
        {/each}
      </nav>
    {/if}

    <div class="visual-frame" class:no-stage={step.scene.stage.length === 0}>
      {#if step.scene.stage.length > 0}
        <VisualStage stage={step.scene.stage} label={`Commit graph for ${step.chapterTitle}`} />
      {/if}

      <div class="visual-caption" aria-live="polite">
        {#if step.scene.aside}
          <p class="visual-aside">{step.scene.aside}</p>
        {/if}
        {#if step.scene.caption}
          <p class="visual-caption-title">{step.scene.caption}</p>
        {/if}
        {#if step.scene.bodyHtml}
          <div class="visual-body">{@html step.scene.bodyHtml}</div>
        {/if}
        {#if step.scene.command}
          <pre class="visual-command"><code>{step.scene.command}</code></pre>
        {/if}
        {#if step.scene.output}
          <pre class="visual-output"><code>{step.scene.output}</code></pre>
        {/if}
      </div>
    </div>

    <div class="visual-progress" aria-hidden="true">
      <span style={`width: ${progress}%`}></span>
    </div>

    <div class="visual-controls">
      <button type="button" onclick={() => go(index - 1)} disabled={index === 0}>
        Back
      </button>
      <p class="visual-count">
        Scene {index + 1} of {steps.length}
        {#if step.lesson}
          <span class="visual-lesson">{step.lesson}</span>
        {/if}
      </p>
      <button type="button" onclick={() => go(index + 1)} disabled={index === steps.length - 1}>
        Next
      </button>
    </div>
  </section>
{/if}

<style>
  .visual-player {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    padding: 1.25rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .visual-player-head {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    align-items: baseline;
  }

  .visual-eyebrow {
    margin: 0;
    color: var(--muted);
    font-size: 0.8rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .visual-chapters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .visual-chapters button {
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--bg);
    color: var(--text);
    padding: 0.35rem 0.85rem;
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }

  .visual-chapters button.active {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--accent-contrast);
  }

  .visual-frame {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-height: 18rem;
  }

  .visual-frame.no-stage {
    min-height: 0;
  }

  .visual-caption {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0.5rem 0.25rem;
  }

  .visual-aside {
    margin: 0;
    color: var(--muted);
    font-size: 0.8rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .visual-caption-title {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
  }

  .visual-command,
  .visual-output {
    margin: 0;
    max-width: 100%;
  }

  .visual-output {
    color: var(--muted);
  }

  .visual-progress {
    height: 4px;
    border-radius: 999px;
    background: var(--border);
    overflow: hidden;
  }

  .visual-progress span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 160ms ease;
  }

  .visual-controls {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .visual-controls button {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    padding: 0.45rem 1rem;
    font: inherit;
    cursor: pointer;
  }

  .visual-controls button:hover:not(:disabled) {
    border-color: var(--accent);
  }

  .visual-controls button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .visual-count {
    margin: 0;
    color: var(--muted);
    font-size: 0.85rem;
    text-align: center;
  }

  .visual-lesson {
    display: block;
    font-size: 0.75rem;
  }

  .visual-body :global(p),
  .visual-body :global(ul),
  .visual-body :global(ol),
  .visual-body :global(blockquote),
  .visual-body :global(pre),
  .visual-body :global(table) {
    max-width: 100%;
  }

  .visual-body :global(img) {
    max-height: 18rem;
  }

  @media (min-width: 760px) {
    .visual-frame {
      flex-direction: row;
      align-items: flex-start;
    }

    .visual-caption {
      flex: 2;
      min-width: 0;
    }

    .visual-frame.no-stage .visual-caption {
      flex: 1;
    }
  }
</style>
