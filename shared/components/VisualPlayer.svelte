<script lang="ts">
  import type {
    ResolvedVisual,
    ResolvedVisualElement,
    ResolvedVisualGraphNode,
  } from '@shared/renderers/visual';
  import { onMount } from 'svelte';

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

  function focusSet(element: ResolvedVisualElement): string[] {
    return element.focus ?? [];
  }

  function nodeFocused(element: ResolvedVisualElement, id: string, names: string[]): boolean {
    const focus = focusSet(element);
    return focus.length === 0 || focus.includes(id) || names.some((name) => focus.includes(name));
  }

  function edgeFocused(
    element: ResolvedVisualElement,
    from: string,
    to: string,
    nodes: ResolvedVisualGraphNode[],
  ): boolean {
    const focus = focusSet(element);
    if (focus.length === 0) {
      return true;
    }

    return [from, to].some((id) => {
      const node = nodes.find((entry) => entry.id === id);
      return focus.includes(id) || (node?.refs.some((ref) => focus.includes(ref.name)) ?? false);
    });
  }

  function headFocused(element: ResolvedVisualElement, branch?: string): boolean {
    const focus = focusSet(element);
    return focus.length === 0 || focus.includes('head') || (branch ? focus.includes(branch) : false);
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
        <div
          class="visual-stage"
          class:has-graph={step.scene.stage.some((element) => element.type === 'graph')}
        >
          {#each step.scene.stage as element}
            {#if element.type === 'graph' && element.graph}
              <figure class="visual-graph">
                <svg
                  viewBox={`0 0 ${element.graph.width} ${element.graph.height}`}
                  role="img"
                  aria-label={`Commit graph for ${step.chapterTitle}`}
                >
                  {#each element.graph.edges as edge}
                    <path
                      class="graph-edge"
                      class:dim={!edgeFocused(element, edge.from, edge.to, element.graph.nodes)}
                      d={edge.path}
                    />
                  {/each}

                  {#each element.graph.nodes as node}
                    {@const names = node.refs.map((ref) => ref.name)}
                    {@const focused = nodeFocused(element, node.id, names)}
                    <g class="graph-node" class:dim={!focused}>
                      <title>{node.message ? `${node.id}: ${node.message}` : node.id}</title>
                      <circle cx={node.x} cy={node.y} r={18} />
                      <text class="graph-node-label" x={node.x} y={node.y + 4} text-anchor="middle">
                        {node.id}
                      </text>
                      {#each node.refs as ref}
                        <g class="graph-ref" class:tag={ref.kind === 'tag'}>
                          <rect
                            x={ref.x - ref.width / 2}
                            y={ref.y - 13}
                            width={ref.width}
                            height={18}
                            rx={9}
                          />
                          <text x={ref.x} y={ref.y} text-anchor="middle">{ref.name}</text>
                        </g>
                      {/each}
                    </g>
                  {/each}

                  {#if element.graph.head}
                    <g
                      class="graph-head"
                      class:dim={!headFocused(element, element.graph.head.branch)}
                    >
                      <rect
                        x={element.graph.head.x - element.graph.head.width / 2}
                        y={element.graph.head.y - 12}
                        width={element.graph.head.width}
                        height={20}
                        rx={10}
                      />
                      <text
                        x={element.graph.head.x}
                        y={element.graph.head.y + 2}
                        text-anchor="middle"
                      >
                        {element.graph.head.label}
                      </text>
                    </g>
                  {/if}
                </svg>
              </figure>
            {:else if element.type === 'image'}
              <figure class="visual-image" class:builtin={!!element.assetSvg}>
                {#if element.assetSvg}
                  {@html element.assetSvg}
                {:else if element.assetSrc}
                  <img src={element.assetSrc} alt={element.assetAlt ?? ''} loading="lazy" />
                {:else}
                  <span class="visual-missing">Missing asset</span>
                {/if}
                {#if element.label}
                  <figcaption>{element.label}</figcaption>
                {/if}
              </figure>
            {:else if element.type === 'text'}
              <div
                class="visual-text"
                class:note={element.tone === 'note'}
                class:warning={element.tone === 'warning'}
              >
                {#if element.title}
                  <h3>{element.title}</h3>
                {/if}
                {#if element.text}
                  <p>{element.text}</p>
                {/if}
              </div>
            {/if}
          {/each}
        </div>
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

  .visual-stage {
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    align-items: end;
    padding: 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
  }

  .visual-stage.has-graph {
    display: block;
    padding: 0.5rem;
  }

  .visual-image {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
    padding: 0.5rem;
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--accent);
  }

  .visual-image :global(svg) {
    display: block;
    width: 100%;
    max-width: 190px;
    height: auto;
  }

  .visual-image img {
    display: block;
    max-height: 220px;
    border-radius: var(--radius);
  }

  .visual-image figcaption {
    color: var(--text);
    font-size: 0.85rem;
    text-align: center;
  }

  .visual-missing {
    padding: 1rem;
    color: var(--muted);
    font-size: 0.85rem;
  }

  .visual-text {
    padding: 0.9rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .visual-text.note {
    border-left: 4px solid var(--accent);
  }

  .visual-text.warning {
    border-left: 4px solid #c47f17;
  }

  .visual-text h3 {
    margin: 0 0 0.3rem;
    font-size: 1rem;
  }

  .visual-text p {
    margin: 0;
    color: var(--muted);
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

  .visual-graph {
    margin: 0;
    width: 100%;
  }

  .visual-graph svg {
    display: block;
    width: 100%;
    height: auto;
    max-height: 32rem;
  }

  .graph-edge {
    fill: none;
    stroke: var(--muted);
    stroke-width: 2;
  }

  .graph-node circle {
    fill: var(--bg);
    stroke: var(--accent);
    stroke-width: 3;
  }

  .graph-node-label {
    fill: var(--accent);
    font-size: 11px;
    font-weight: 600;
  }

  .graph-ref rect {
    fill: var(--accent);
  }

  .graph-ref text {
    fill: var(--accent-contrast);
    font-size: 11px;
    font-weight: 600;
  }

  .graph-ref.tag rect {
    fill: var(--bg);
    stroke: var(--accent);
    stroke-width: 1.5;
  }

  .graph-ref.tag text {
    fill: var(--accent);
  }

  .graph-head rect {
    fill: var(--bg);
    stroke: var(--text);
    stroke-width: 2;
  }

  .graph-head text {
    fill: var(--text);
    font-size: 11px;
    font-weight: 700;
  }

  .graph-edge.dim,
  .graph-node.dim,
  .graph-head.dim {
    opacity: 0.25;
  }

  .graph-node.dim .graph-ref {
    opacity: 0.5;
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

    .visual-stage {
      flex: 3;
      min-width: 0;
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
