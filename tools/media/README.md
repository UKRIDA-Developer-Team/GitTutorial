# Media tools

Offline tools that generated the committed audio and video assets in `media/`.
They are not part of the root package and are never run by `npm run build`.
A normal site build only reads `media/`, copies referenced assets, and writes
WebVTT captions from each video render's transcript.

## Requirements

- Node from `.nvmrc`
- `ffmpeg` on `PATH` (the audio encoder and video encoder call the system binary)
- Tool dependencies installed inside this folder:

```bash
npm install --prefix tools/media
```

The HTML frame pipeline uses Playwright Chromium. Install it once if you render
a profile whose pipeline is `html`:

```bash
npm --prefix tools/media exec playwright install chromium
```

## Commands

Run from the repository root. The checked-in example profile is
`tools/media/episodes/snapshots-not-deltas.yaml`.

```bash
# Audio: synthesize cues, encode media/.../audio/*.mp3, optionally sync cue timings
node tools/media/audio/build.mjs \
  --profile tools/media/episodes/snapshots-not-deltas.yaml \
  --update-timings

# Video: frames, then clips + crossfades + audio mix + poster
node tools/media/video/capture.mjs --profile tools/media/episodes/snapshots-not-deltas.yaml
node tools/media/video/build.mjs --profile tools/media/episodes/snapshots-not-deltas.yaml
```

Limit video work to one or more renders with `--render <name>`. `build.mjs`
reuses non-empty clips in the work folder; pass `--fresh` to rebuild them.
Audio writes measured cue timings back to `transcript.yaml` only when
`--update-timings` is passed; otherwise it reports any drift. Captions are not
written by these tools — the site build generates them from the transcript for
video renders and none for audio.

After regenerating, validate and build so the manifest, captions, and pages
pick up changes:

```bash
npm run validate
npm run build
```

The output media files are committed to `media/`; frames, clips, TTS cache, and
concat lists live under `tools/media/.work/` and are ignored.

## Episode profile

Each profile combines episode paths, beat copy, and render settings. The
transcript stays the single source of cue text and timing.

```yaml
episode: media/git-github/snapshots-not-deltas
audio: audio/snapshots-not-deltas.mp3
transcript: transcript.yaml
brand: "Git & GitHub · Snapshots, not deltas"

intro:
  kicker: "GIT & GITHUB · 00"
  heading: ["Snapshots,", "not deltas"]
  body: ["A report, three copies,", "and the history that isn't there."]
  motif: title

beats:
  - from: 0
    to: 0
    motif: report
    kicker: "SNAPSHOTS, NOT DELTAS"
    heading: ["report final"]
    body: ["One file. One version.", "No history yet."]

renders:
  video-intro:
    pipeline: html
    withIntro: true
    offset: 3
    duration: 188.44
    output: video-intro/snapshots-not-deltas-intro.mp4
    posterFrame: 8
    poster: video-intro/poster.jpg
  video:
    pipeline: svg
    withIntro: false
    offset: 0
    duration: 185.44
    output: video/snapshots-not-deltas.mp4
    posterFrame: 7
    poster: video/poster.jpg
```

- `episode`, `audio`, `transcript`, `output`, and `poster` resolve relative to
  the repository or episode folder as named.
- `from`/`to` are zero-based transcript cue indexes. A beat starts 0.25 s before
  its first cue and ends where the next beat starts (or 0.6 s after the last
  cue), then `offset` shifts the whole timeline.
- `motif` picks a built-in visual template. Available motifs: `title`, `report`,
  `versions`, `copies`, `deltaChain`, `tinyDelta`, `fragileChain`, `brokenLink`,
  `snapshot`, `complete`, `hash`, `jump`, `branch`, `tree`, `parents`,
  `equation`, `diffView`, `states`, `copiesVsCommits`, `endCard`.
- `pipeline` is `html` (Playwright screenshot via `html.mjs`) or `svg`
  (`resvg` via `svg.mjs`).
- `withIntro` prepends the profile's `intro` beat for the `offset` duration;
  `offset` also delays the audio track by the same amount.
- `posterFrame` is the zero-based frame index used for the poster image.

A new episode starts by copying the example profile, pointing `episode` at the
new folder, and writing its transcript, beats, and render names. Video writes
directly to the render folders used by `manifest.yaml`.
