<script lang="ts">
  import type { ResolvedMediaEpisode } from '@shared/renderers/media';
  import { activeCueIndex, formatTimestamp } from '@shared/renderers/media';

  let { episode }: { episode: ResolvedMediaEpisode } = $props();

  let player = $state<HTMLMediaElement>();
  let activeCue = $state(-1);

  const seekable = $derived(episode.source.kind === 'file');

  function onTimeUpdate() {
    activeCue = activeCueIndex(episode.transcript, player?.currentTime ?? 0);
  }

  function seek(cueIndex: number) {
    const cue = episode.transcript[cueIndex];
    if (!seekable || !player || !cue) {
      return;
    }

    player.currentTime = cue.start;
    player.play().catch(() => {
      // Autoplay may be blocked; the learner can press play in the controls.
    });
  }
</script>

<section class="media-player" aria-label={`${episode.title} player`}>
  {#if episode.source.kind === 'embed'}
    <div class="embed-frame">
      <iframe
        src={episode.source.src}
        title={episode.title}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowfullscreen></iframe>
    </div>
  {:else if episode.source.media === 'audio'}
    <audio
      class="audio"
      bind:this={player}
      src={episode.source.src}
      controls
      preload="metadata"
      ontimeupdate={onTimeUpdate}
    >
      {#each episode.captions as track}
        <track
          kind="captions"
          src={track.src}
          label={track.label}
          srclang={track.lang}
          default={track.default}
        />
      {/each}
    </audio>
  {:else}
    <video
      class="video"
      bind:this={player}
      poster={episode.poster}
      controls
      preload="metadata"
      ontimeupdate={onTimeUpdate}
    >
      <source src={episode.source.src} />
      {#each episode.captions as track}
        <track
          kind="captions"
          src={track.src}
          label={track.label}
          srclang={track.lang}
          default={track.default}
        />
      {/each}
      Your browser does not support embedded video.
    </video>
  {/if}

  <section class="transcript" aria-label="Transcript">
    <div class="transcript-head">
      <h2>Transcript</h2>
      {#if !seekable}
        <p>Seeking from the transcript works with downloaded media.</p>
      {/if}
    </div>

    <ol>
      {#each episode.transcript as cue, cueIndex}
        <li class:active={cueIndex === activeCue} aria-current={cueIndex === activeCue ? 'true' : undefined}>
          {#if seekable}
            <button
              type="button"
              onclick={() => seek(cueIndex)}
              aria-label={`Play from ${formatTimestamp(cue.start)}`}
            >
              <time>{formatTimestamp(cue.start)}</time>
              <span>{cue.text}</span>
            </button>
          {:else}
            <p>
              <time>{formatTimestamp(cue.start)}</time>
              <span>{cue.text}</span>
            </p>
          {/if}
        </li>
      {/each}
    </ol>
  </section>
</section>

<style>
  .media-player {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  .video,
  .audio {
    width: 100%;
    border-radius: var(--radius);
    background: #000;
  }

  .audio {
    background: var(--surface);
    border: 1px solid var(--border);
  }

  .embed-frame {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: var(--radius);
    overflow: hidden;
    background: #000;
  }

  .embed-frame iframe {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
  }

  .transcript {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .transcript-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.5rem;
    align-items: baseline;
  }

  .transcript h2 {
    margin: 0;
    font-size: 1.1rem;
  }

  .transcript-head p {
    margin: 0;
    color: var(--muted);
    font-size: 0.85rem;
  }

  .transcript ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .transcript li {
    border-radius: 0.5rem;
  }

  .transcript li.active {
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }

  .transcript button,
  .transcript li p {
    display: grid;
    grid-template-columns: 4.5rem 1fr;
    gap: 0.75rem;
    width: 100%;
    margin: 0;
    padding: 0.5rem 0.65rem;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .transcript button {
    cursor: pointer;
  }

  .transcript button:hover {
    background: var(--surface);
  }

  .transcript time {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    font-size: 0.85rem;
  }
</style>
