<script lang="ts">
  import type { VisualAsset } from '@shared/renderers/types';
  import type {
    DeckDocument,
    DeckSlide,
    ResolvedDeckSlide,
  } from '@shared/renderers/deck';
  import {
    DECK_VERSION,
    parseDeckDocument,
    resolveDeckDocument,
    slugifyDeckId,
  } from '@shared/renderers/deck';
  import { LocalDesignStore } from '@shared/designs/store';
  import { onMount } from 'svelte';
  import SlideView from './DeckSlide.svelte';

  let {
    base = '/',
    designBase,
    assets = [],
    courses = [],
  }: { base?: string; designBase?: string; assets?: VisualAsset[]; courses?: string[] } = $props();

  const store = new LocalDesignStore();
  const designAssetBase = designBase ?? `${base}designs`;

  let doc = $state<DeckDocument | null>(null);
  let selected = $state(0);
  let status = $state('');
  let error = $state('');
  let ready = $state(false);
  let showPreview = $state(true);
  let importInput = $state<HTMLInputElement>();

  const preview = $derived(
    doc && showPreview
      ? resolveDeckDocument(doc, {
          assets,
          assetBase: `${base}visuals`,
          designAssetBase,
        })
      : null,
  );

  function newSlide(index: number): DeckSlide {
    return {
      id: `slide-${index}`,
      caption: 'New slide',
      notes: '',
      stage: [],
    };
  }

  function blankDeck(course = courses[0] ?? 'git-github'): DeckDocument {
    return {
      version: DECK_VERSION,
      id: `draft-${Date.now().toString(36)}`,
      course,
      kind: 'deck',
      title: 'Untitled deck',
      slides: [newSlide(1)],
      revision: 0,
      updatedAt: new Date().toISOString(),
    };
  }

  function setDocument(next: DeckDocument) {
    doc = next;
    selected = 0;
  }

  function normalizeTone(value: string): 'note' | 'warning' | undefined {
    return value === 'note' || value === 'warning' ? value : undefined;
  }

  function splitFocus(value: string): string[] | undefined {
    const list = value
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
    return list.length > 0 ? list : undefined;
  }

  async function save() {
    if (!doc) {
      return;
    }

    error = '';
    status = 'Saving…';

    try {
      doc.id = slugifyDeckId(doc.id || doc.title);
      doc.title = doc.title.trim() || 'Untitled deck';
      const result = await store.save(doc, { expectedRevision: doc.revision ?? 0 });
      doc.revision = result.revision;
      doc.updatedAt = result.updatedAt;
      status = `Saved revision ${result.revision} in this browser.`;
    } catch (cause) {
      status = '';
      error = cause instanceof Error ? cause.message : 'The draft could not be saved.';
    }
  }

  async function removeDraft() {
    if (!doc || !confirm(`Delete the local draft "${doc.title}"?`)) {
      return;
    }

    try {
      await store.delete(doc.id);
      setDocument(blankDeck(doc.course));
      status = 'Draft deleted.';
      error = '';
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'The draft could not be deleted.';
    }
  }

  function exportJson() {
    if (!doc) {
      return;
    }

    const blob = new Blob([`${JSON.stringify(doc, null, 2)}\n`], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = `${slugifyDeckId(doc.id || doc.title)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    status = 'Deck exported as JSON.';
  }

  async function importJson(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    try {
      const raw = JSON.parse(await file.text()) as unknown;
      const result = parseDeckDocument(raw);

      if (!result.deck) {
        error = `That file is not a readable deck. ${result.issues[0] ?? ''}`.trim();
        status = '';
        return;
      }

      setDocument({
        ...result.deck,
        revision: result.deck.revision ?? 0,
        updatedAt: result.deck.updatedAt ?? new Date().toISOString(),
      });
      error = '';
      status =
        result.issues.length === 0
          ? `Imported "${result.deck.title}".`
          : `Imported with ${result.issues.length} warning(s): ${result.issues[0]}`;
    } catch {
      error = 'That file could not be read as JSON.';
      status = '';
    } finally {
      input.value = '';
    }
  }

  function addSlide() {
    if (!doc) {
      return;
    }
    doc.slides.splice(selected + 1, 0, newSlide(doc.slides.length + 1));
    selected += 1;
  }

  function duplicateSlide() {
    if (!doc) {
      return;
    }
    const source = doc.slides[selected];
    if (!source) {
      return;
    }
    doc.slides.splice(selected + 1, 0, structuredClone(source));
    selected += 1;
  }

  function removeSlide() {
    if (!doc || doc.slides.length <= 1) {
      error = 'A deck needs at least one slide.';
      return;
    }
    doc.slides.splice(selected, 1);
    selected = Math.max(0, Math.min(selected, doc.slides.length - 1));
  }

  function moveSlide(direction: -1 | 1) {
    if (!doc) {
      return;
    }
    const target = selected + direction;
    if (target < 0 || target >= doc.slides.length) {
      return;
    }
    const [entry] = doc.slides.splice(selected, 1);
    if (!entry) {
      return;
    }
    doc.slides.splice(target, 0, entry);
    selected = target;
  }

  function addElement(type: 'text' | 'image' | 'graph') {
    if (!doc) {
      return;
    }
    const slide = doc.slides[selected];
    if (!slide) {
      return;
    }

    slide.stage.push(
      type === 'text'
        ? { type, title: 'New text', text: '' }
        : type === 'image'
          ? { type, asset: assets[0]?.id, label: '' }
          : { type, state: doc.states?.[0]?.id ?? '' },
    );
  }

  function removeElement(index: number) {
    doc?.slides[selected]?.stage.splice(index, 1);
  }

  function moveElement(index: number, direction: -1 | 1) {
    const slide = doc?.slides[selected];
    if (!slide) {
      return;
    }
    const target = index + direction;
    if (target < 0 || target >= slide.stage.length) {
      return;
    }
    const [entry] = slide.stage.splice(index, 1);
    if (!entry) {
      return;
    }
    slide.stage.splice(target, 0, entry);
  }

  function currentResolved(): ResolvedDeckSlide | null {
    return preview?.slides[selected] ?? null;
  }

  onMount(async () => {
    const id = new URLSearchParams(window.location.search).get('id');

    if (!id) {
      setDocument(blankDeck());
      ready = true;
      return;
    }

    try {
      const loaded = await store.get(id);
      if (loaded) {
        setDocument(loaded);
      } else {
        setDocument(blankDeck());
        error = `Draft "${id}" was not found in this browser. A new draft is open.`;
      }
    } catch (cause) {
      setDocument(blankDeck());
      error = cause instanceof Error ? cause.message : 'The draft could not be opened.';
    } finally {
      ready = true;
    }
  });
</script>

<section class="deck-editor" aria-label="Deck editor">
  <header class="editor-head">
    <div>
      <p class="editor-eyebrow">Local deck editor</p>
      <h1>Deck editor</h1>
      <p class="editor-lede">
        Drafts stay in this browser until you export them. Published decks are saved to the
        repository through the admin workflow.
      </p>
    </div>
    <div class="editor-actions">
      <button type="button" class="primary" onclick={save} disabled={!doc}>Save draft</button>
      <button type="button" onclick={exportJson} disabled={!doc}>Export JSON</button>
      <button type="button" onclick={() => importInput?.click()}>Import JSON</button>
      <button type="button" onclick={removeDraft} disabled={!doc}>Delete draft</button>
      <input
        class="visually-hidden"
        type="file"
        accept="application/json,.json"
        bind:this={importInput}
        onchange={importJson}
      />
    </div>
  </header>

  {#if !ready}
    <p class="editor-note">Opening the editor…</p>
  {:else if !doc}
    <p class="editor-error" role="alert">The editor could not open a deck.</p>
  {:else}
    {#if error}
      <p class="editor-error" role="alert">{error}</p>
    {/if}
    {#if status}
      <p class="editor-status" role="status">{status}</p>
    {/if}

    <div class="editor-meta">
      <label>
        <span>Title</span>
        <input bind:value={doc.title} />
      </label>
      <label>
        <span>Course</span>
        <input bind:value={doc.course} list="editor-courses" />
        <datalist id="editor-courses">
          {#each courses as course}
            <option value={course}></option>
          {/each}
        </datalist>
      </label>
      <p class="editor-id">
        Draft id: <code>{doc.id}</code>
        {#if doc.revision} · revision {doc.revision}{/if}
      </p>
    </div>

    <div class="editor-layout">
      <nav class="slide-list" aria-label="Slides">
        <div class="slide-list-head">
          <span>{doc.slides.length} slides</span>
          <button type="button" onclick={addSlide}>Add</button>
        </div>
        <ol>
          {#each doc.slides as slide, slideIndex}
            <li>
              <button
                type="button"
                class:active={slideIndex === selected}
                onclick={() => (selected = slideIndex)}
              >
                <span class="slide-number">{slideIndex + 1}</span>
                <span class="slide-title">{slide.caption || slide.id}</span>
              </button>
            </li>
          {/each}
        </ol>
      </nav>

      <div class="editor-main">
        {#if doc.slides[selected]}
          {@const slide = doc.slides[selected]}
          <div class="slide-tools">
            <button type="button" onclick={duplicateSlide}>Duplicate</button>
            <button type="button" onclick={removeSlide}>Delete slide</button>
            <button type="button" onclick={() => moveSlide(-1)}>Move up</button>
            <button type="button" onclick={() => moveSlide(1)}>Move down</button>
            <button type="button" onclick={() => (showPreview = !showPreview)}>
              {showPreview ? 'Hide preview' : 'Show preview'}
            </button>
          </div>

          <div class="editor-columns" class:with-preview={showPreview}>
            <div class="slide-form">
              <label>
                <span>Chapter</span>
                <input bind:value={slide.chapter} placeholder="Chapter title" />
              </label>
              <label>
                <span>Slide id</span>
                <input bind:value={slide.id} />
              </label>
              <label>
                <span>Caption</span>
                <input bind:value={slide.caption} />
              </label>
              <label>
                <span>Aside</span>
                <input bind:value={slide.aside} placeholder="Small label above the caption" />
              </label>
              <label>
                <span>Speaker notes</span>
                <textarea rows="3" bind:value={slide.notes}></textarea>
              </label>
              <label>
                <span>Body (Markdown)</span>
                <textarea rows="4" bind:value={slide.body}></textarea>
              </label>
              <label>
                <span>Command</span>
                <input bind:value={slide.command} />
              </label>
              <label>
                <span>Output</span>
                <textarea rows="2" bind:value={slide.output}></textarea>
              </label>

              <div class="stage-editor">
                <div class="stage-head">
                  <h2>Stage</h2>
                  <div class="stage-add">
                    <button type="button" onclick={() => addElement('text')}>Text</button>
                    <button type="button" onclick={() => addElement('image')}>Image</button>
                    <button type="button" onclick={() => addElement('graph')}>Graph</button>
                  </div>
                </div>

                {#if slide.stage.length === 0}
                  <p class="editor-note">This slide has no stage elements.</p>
                {/if}

                {#each slide.stage as element, elementIndex}
                  <fieldset class="element-card">
                    <legend>{element.type}</legend>

                    {#if element.type === 'text'}
                      <label>
                        <span>Title</span>
                        <input bind:value={element.title} />
                      </label>
                      <label>
                        <span>Text</span>
                        <textarea rows="2" bind:value={element.text}></textarea>
                      </label>
                      <label>
                        <span>Tone</span>
                        <select
                          value={element.tone ?? ''}
                          onchange={(event) =>
                            (element.tone = normalizeTone(
                              (event.currentTarget as HTMLSelectElement).value,
                            ))}
                        >
                          <option value="">Plain</option>
                          <option value="note">Note</option>
                          <option value="warning">Warning</option>
                        </select>
                      </label>
                    {:else if element.type === 'image'}
                      <label>
                        <span>Asset</span>
                        <select bind:value={element.asset}>
                          <option value="">Choose an asset</option>
                          {#each assets as asset}
                            <option value={asset.id}>{asset.id}</option>
                          {/each}
                        </select>
                      </label>
                      <label>
                        <span>Label</span>
                        <input bind:value={element.label} />
                      </label>
                    {:else}
                      <label>
                        <span>Graph state</span>
                        <input bind:value={element.state} list="editor-states" />
                        <datalist id="editor-states">
                          {#each doc.states ?? [] as state}
                            <option value={state.id}></option>
                          {/each}
                        </datalist>
                      </label>
                      <label>
                        <span>Focus (comma separated)</span>
                        <input
                          value={element.focus?.join(', ') ?? ''}
                          oninput={(event) =>
                            (element.focus = splitFocus(
                              (event.currentTarget as HTMLInputElement).value,
                            ))}
                        />
                      </label>
                      {#if (doc.states ?? []).length === 0}
                        <p class="editor-note">
                          This draft has no graph states. Copy a visual deck to edit a graph.
                        </p>
                      {/if}
                    {/if}

                    <div class="element-tools">
                      <button
                        type="button"
                        onclick={() => moveElement(elementIndex, -1)}
                        disabled={elementIndex === 0}
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        onclick={() => moveElement(elementIndex, 1)}
                        disabled={elementIndex === slide.stage.length - 1}
                      >
                        Down
                      </button>
                      <button type="button" onclick={() => removeElement(elementIndex)}>
                        Remove
                      </button>
                    </div>
                  </fieldset>
                {/each}
              </div>
            </div>

            {#if showPreview}
              {@const resolved = currentResolved()}
              <aside class="slide-preview" aria-label="Slide preview">
                <h2>Preview</h2>
                {#if resolved}
                  <SlideView slide={resolved} showNotes plainStage />
                  <p class="editor-note">
                    Markdown, graph layout, and assets render as they will in the viewer.
                  </p>
                {:else}
                  <p class="editor-note">Nothing to preview on this slide yet.</p>
                {/if}
              </aside>
            {/if}
          </div>
        {:else}
          <p class="editor-note">Select a slide to edit it.</p>
        {/if}
      </div>
    </div>
  {/if}
</section>

<style>
  .deck-editor {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .editor-head {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    align-items: flex-start;
    justify-content: space-between;
  }

  .editor-head h1 {
    margin-bottom: 0.3rem;
  }

  .editor-eyebrow {
    margin: 0 0 0.2rem;
    color: var(--accent);
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .editor-lede {
    margin: 0;
    color: var(--muted);
    max-width: 60ch;
  }

  .editor-actions,
  .slide-tools,
  .stage-add,
  .element-tools {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .deck-editor button {
    padding: 0.38rem 0.7rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }

  .deck-editor button:hover:not(:disabled) {
    border-color: var(--accent);
  }

  .deck-editor button:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .deck-editor button.primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--accent-contrast);
  }

  .editor-note,
  .editor-status,
  .editor-error {
    margin: 0;
    padding: 0.55rem 0.8rem;
    border-radius: var(--radius);
    font-size: 0.9rem;
  }

  .editor-note {
    padding: 0;
    color: var(--muted);
  }

  .editor-status {
    border: 1px solid var(--border);
    border-left: 4px solid var(--accent);
    background: var(--surface);
  }

  .editor-error {
    border: 1px solid var(--border);
    border-left: 4px solid #b23b3b;
    background: var(--surface);
  }

  .editor-meta {
    display: grid;
    gap: 0.75rem;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    align-items: end;
    padding: 0.9rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .editor-meta label,
  .slide-form label,
  .element-card label {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--muted);
  }

  .editor-meta input,
  .slide-form input,
  .slide-form textarea,
  .slide-form select,
  .element-card input,
  .element-card textarea,
  .element-card select {
    width: 100%;
    padding: 0.4rem 0.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
    color: var(--text);
    font: inherit;
    font-weight: 400;
  }

  .editor-id {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--muted);
    font-size: 0.82rem;
  }

  .editor-layout {
    display: grid;
    gap: 1rem;
    grid-template-columns: minmax(150px, 220px) minmax(0, 1fr);
    align-items: start;
  }

  .slide-list {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    overflow: hidden;
  }

  .slide-list-head {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    justify-content: space-between;
    padding: 0.5rem 0.6rem;
    border-bottom: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.85rem;
  }

  .slide-list ol {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0.35rem;
    list-style: none;
    max-height: 32rem;
    overflow-y: auto;
  }

  .slide-list li button {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    width: 100%;
    border: 0;
    text-align: left;
  }

  .slide-list li button.active {
    background: var(--accent);
    color: var(--accent-contrast);
  }

  .slide-number {
    font-variant-numeric: tabular-nums;
    opacity: 0.65;
  }

  .slide-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .editor-main {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
  }

  .editor-columns {
    display: grid;
    gap: 1rem;
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
  }

  .editor-columns.with-preview {
    grid-template-columns: minmax(0, 1fr);
  }

  .slide-form {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    padding: 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .stage-editor {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    margin-top: 0.4rem;
    padding-top: 0.8rem;
    border-top: 1px solid var(--border);
  }

  .stage-head {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    justify-content: space-between;
  }

  .stage-head h2 {
    margin: 0;
    font-size: 1rem;
  }

  .element-card {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    margin: 0;
    padding: 0.7rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
  }

  .element-card legend {
    padding: 0 0.3rem;
    color: var(--accent);
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .slide-preview {
    padding: 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .slide-preview h2 {
    margin: 0 0 0.6rem;
    font-size: 1rem;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  @media (min-width: 900px) {
    .editor-columns.with-preview {
      grid-template-columns: minmax(0, 3fr) minmax(260px, 2fr);
    }

    .slide-preview {
      position: sticky;
      top: 1rem;
    }
  }

  @media (max-width: 720px) {
    .editor-layout {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
