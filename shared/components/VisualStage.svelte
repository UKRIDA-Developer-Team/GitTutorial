<script lang="ts">
  import type {
    ResolvedVisualElement,
    ResolvedVisualGraphNode,
  } from '@shared/renderers/visual';

  let {
    stage,
    label = 'Slide stage',
    plain = false,
  }: { stage: ResolvedVisualElement[]; label?: string; plain?: boolean } = $props();

  const hasGraph = $derived(stage.some((element) => element.type === 'graph'));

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
</script>

{#if stage.length > 0}
  <div class="visual-stage" class:has-graph={hasGraph} class:plain>
    {#each stage as element}
      {#if element.type === 'graph' && element.graph}
        <figure class="visual-graph">
          <svg
            viewBox={`0 0 ${element.graph.width} ${element.graph.height}`}
            role="img"
            aria-label={label}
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
              <g class="graph-head" class:dim={!headFocused(element, element.graph.head.branch)}>
                <rect
                  x={element.graph.head.x - element.graph.head.width / 2}
                  y={element.graph.head.y - 12}
                  width={element.graph.head.width}
                  height={20}
                  rx={10}
                />
                <text x={element.graph.head.x} y={element.graph.head.y + 2} text-anchor="middle">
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

<style>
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

  .visual-stage.plain {
    padding: 0;
    border: 0;
    background: transparent;
  }

  .visual-stage.plain.has-graph {
    padding: 0;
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

  @media (min-width: 760px) {
    .visual-stage {
      flex: 3;
      min-width: 0;
    }
  }
</style>
