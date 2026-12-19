# Git Tutorial 

An interactive, multi-format learning platform for Git, GitHub, and shell usage. Each concept is written once and presented in several ways: text, visual diagrams, quizzes, flashcards, video or audio, and a browser-based Git sandbox where learners practice commands and reach goal states.

Lessons are built from reusable content blocks, so the same teaching material can become a full lesson, a brief, or another format without being rewritten.

## Purpose

Most tutorials teach through one medium, usually text with a code block. Learners remember things differently, though, so this project aims to:

- Teach the same concept through multiple output types (text, visual, quiz, game, audio/video), all generated from one source.
- Make learning active. The Git sandbox, target-graph challenges, broken-repo repairs, and merge conflict puzzles require hands-on practice.
- Keep content maintainable. Concepts are defined once, so a fix to a lesson propagates to every format.

## Courses

| Course | Status | Description |
| --- | --- | --- |
| `git-github` | Core complete | Git fundamentals and GitHub workflows, taught through the sandbox |
| `unix-shell` | Planned | Using the Unix shell (Bash, Zsh) |
| `windows-shell` | Planned | Using PowerShell and Windows command line |

Shell courses are separate from the Git course. Cross-course links point to each other where concepts overlap, such as `git add` working the same way in Bash and PowerShell.

### Git course sequence

| # | Lesson |
| --- | --- |
| 00 | Version Control and the Git Model |
| 01 | Git Basics: Commits and Areas |
| 02 | Git Basics: The Wider Map |
| 03 | Your First Commit |
| 04 | Branches and HEAD |
| 05 | Merging and Conflicts |
| 06 | Undo and Recovery |
| 07 | Remotes are Copies |
| 08 | Pull Requests |
| 09 | Rebase for Clean History |
| 10 | Git Objects and Content Addressing |
| 11 | References and HEAD on Disk |
| 12 | The Index on Disk |
| 13 | Packfiles, Deltas, and Compression |
| 14 | Reachability, the Reflog, and Garbage Collection |
| 15 | Authentication and Identity |
| 16 | Forks and Upstream |
| 17 | Issues and Planning |
| 18 | Review and Merge at Scale |
| 19 | Actions and CI |
| 20 | Releases, Tags, and Security |
| 21 | Capstone |

The capstone is a guided end-to-end project. It applies the earlier chapters to one small feature, from issue to release, and uses the existing block types. The under-the-hood chapters 10–14 look inside `.git` at objects, refs, the index, packfiles, and reachability; they use the same block types and assume the earlier chapters.

### Briefs

A brief is a composition of typed content blocks, not a separate course. It contains no new lessons, objectives, quizzes, or scenarios. Assessments are separate artifacts; a quiz or scenario may point to a lesson, and a lesson never depends on one.

A course may have any number of briefs. A brief may cover the whole course, a subset of it, or a split part such as essentials and team workflows. Briefs are independent: the site decides whether to present one, several, or a chooser. The content does not encode that choice.

| Brief | Course | Status | Description |
| --- | --- | --- | --- |
| `nutshell` | `git-github` | Available | The practical path: lessons 00–09 and 15–20 in one brief |

The Nutshell is the first brief. It is built from the same source as the full course, so a fix to a lesson propagates to the brief. Splitting it later into parts such as `nutshell-essentials` and `nutshell-team` is a composition change, not a schema change, and the combined brief can coexist with those parts.

## Output types (renderers)

| Renderer | Purpose |
| --- | --- |
| `text` | Written lessons and reference pages |
| `visual` | Base lesson sequences, authored chapter visuals, and story visualizations |
| `deck` | Slide decks built from visuals, with a viewer, print layout, and a local draft editor |
| `quiz` | Multiple choice and short-answer questions with feedback |
| `flashcards` | Command and concept recall |
| `game` | Git sandbox challenges: target graphs, broken repo repairs, conflict puzzles, PR simulations |
| `video-audio` | Native or embedded video and audio with synced transcripts |
| `wiki` | Exports text content to the repository's GitHub Wiki |
| `brief` | Presents a composition of content blocks as a short path through a course |

Briefs are content compositions, not renderers. The build resolves each brief's selected lessons and block types into sections, and the site renders those sections without reading content again.

## Content blocks

Lessons are composed of typed, self-contained blocks. A block is the smallest reusable teaching unit: one idea, one diagram, one command table, or one warning. Lessons render all of their blocks; briefs compose a subset.

Each lesson keeps its blocks in separate files:

```text
00-version-control-basics/
├── lesson.yaml
├── objectives.yaml
├── intro.md
├── blocks/
│   ├── 01-version-control-is-recorded-history.md
│   ├── 02-a-project-without-history.md
│   └── 03-history-of-version-control.md
└── media/
    └── blocks/
        └── history-timeline/
```

`lesson.yaml` owns the lesson title and block order:

```yaml
title: Version Control and the Git Model
blocks:
  - version-control-is-recorded-history
  - a-project-without-history
  - history-of-version-control
```

A block file contains YAML frontmatter and Markdown content:

```md
---
type: Explain
title: Snapshots, not deltas
---

Older version control systems often stored a file's first version and then a
chain of changes, called deltas. A Git commit records a snapshot of the whole
project.
```

- The filename has a two-digit ordering prefix and the block ID: `07-snapshots-not-deltas.md`.
- The block ID is the filename without the prefix: `snapshots-not-deltas`.
- `lesson.yaml` is the authoritative order. The prefix keeps the directory readable at a glance.
- `type` must be one of the approved block types.
- `title` is the readable heading. It must not contain a type prefix or block ID. It may be omitted when the body is a single statement, as with `Idea` and `Recap`; the renderer then shows the body without a heading.
- The block body is ordinary Markdown. Do not repeat the title as a heading.
- `intro.md` holds lesson-level prose, such as setup notes, that is not a reusable block.

A block ID is lowercase kebab-case, descriptive, and unique within its lesson (for example, `branch-is-a-label`, not `b1`). Reference a block as `<lesson-folder>#<block-id>`, for example `04-branches-and-head#branch-is-a-label`. Block IDs are stable: changing the numeric prefix is not an ID change; renaming the descriptive part is.

Approved block types:

| Type | Purpose | Required in core lessons |
| --- | --- | --- |
| `Idea` | One-sentence takeaway | Yes |
| `Explain` | Short explanation | Yes |
| `Diagram` | Visual model with alt text | When a visual helps |
| `Commands` | Command table | When the lesson teaches commands |
| `Example` | Concrete walkthrough | Optional |
| `Warning` | Common mistake | Optional |
| `Question` | Pose a teaching question and answer it inline; not an assessment | Optional |
| `Recap` | One-line checklist item | Optional |

A `Question` block is teaching content. It poses a concrete situation and answers it in the same block. It is not a quiz: it has no hidden answer, scoring, or objective.

Blocks are content, not lessons. They have no completion state, prerequisites, objectives, quizzes, or scenarios. A block must make sense on its own, without "as we saw above" or other context from the surrounding lesson.

A lesson may assume earlier lessons in the same course. The full explanation of a concept belongs to the lesson that introduces it. Later lessons may restate it in a one-line `Recap`, then apply it with commands or examples. They do not copy the full block or create a second definition.

Assessments are separate artifacts. A lesson exists without a quiz. A quiz may point to a lesson and use that lesson's objectives, or stand alone and define its own. A lesson never links to a quiz.

### Brief composition

A brief is a composition of blocks. It is not a course and does not define objectives, quizzes, scenarios, or progress. Its intro and outro may orient and summarize, but they must not introduce new concepts.

Brief files live under `courses/<course>/briefs/<name>/`:

```
briefs/
  nutshell/
    brief.yaml
    intro.md
    outro.md
```

`brief.yaml` lists the source lessons and the block types to include. Block order follows lesson order; the type list is a filter.

```yaml
id: nutshell
title: Git & GitHub in a Nutshell
course: git-github

include:
  lessons:
    - 00-version-control-basics
    - 01-git-basics-commits
    - 02-git-basics-map
    - 03-first-commit
    - 04-branches-and-head
    - 05-merging-and-conflicts
    - 06-undo-and-recovery
    - 07-remotes-are-copies
    - 08-pull-requests
    - 09-rebase-for-clean-history
    # 10-14 are under-the-hood; add here when needed.
    - 15-auth-and-identity
    - 16-forks-and-upstream
    - 17-issues-and-planning
    - 18-review-and-merge-at-scale
    - 19-actions-and-ci
    - 20-releases-tags-and-security
  blocks: [idea, explain, diagram, commands, warning, question]

intro: intro.md
outro: outro.md
```

`lessons` may list any subset of the course's lessons. The `blocks` list is a filter. A lesson entry may be a folder name or an object that narrows the block types for that lesson:

```yaml
include:
  lessons:
    - 01-git-basics-commits
    - lesson: 16-forks-and-upstream
      blocks: [idea, explain, warning]
  blocks: [idea, explain, diagram, commands, warning, question]
```

A lesson entry without its own `blocks` inherits the brief-level filter. This keeps a brief short without changing the block schema.

A course may have one brief, several focused briefs, or a combined brief plus split parts. Splitting or combining briefs changes only the manifests; the blocks stay canonical. `include.briefs` (a brief composed from other briefs), `exclude`, and ordering metadata are possible later extensions, not part of the schema yet.

Content comes first. Brief rendering is a separate workstream and must not block content authoring. Future layouts may include a page, slide deck, script or storyboard, and illustration; those are rendering decisions, not content requirements.

### Block guardrails

- Compose, don't copy. One canonical block; lessons and briefs reference it.
- Keep blocks self-contained and focused on one idea.
- Use stable IDs, approved types, and the block-file layout.
- Core lessons stand alone from the brief, not from the course sequence. A learner must never need the brief to understand a lesson; a lesson may assume earlier lessons.
- Teach a concept once, in the lesson that introduces it. Later lessons may recap it in one line, then apply it.
- Briefs add no new teaching content or assessments.
- Quizzes, flashcards, and scenarios are separate from lessons and blocks. A lesson never depends on an assessment.
- Briefs may be split or combined; composition lives in `brief.yaml`, never in lesson text.
- Don't put layout language in content.
- Put per-block media in `media/blocks/<block-id>/`; link it from the block file with a path relative to that file.
- Don't block-ify prose that only works in one lesson.
- If two lessons need the same block, promote it to a shared block instead of copying it.
- Validate block files, IDs, prefix order, required blocks, and media before merging.

See `AGENTS.md` for the full rules.

## Visuals

Visuals are a separate output, not a lesson and not a block. They never change
the lesson they explain.

There are three forms:

- **Base visual.** Generated from a lesson's blocks in reading order. Every
  lesson gets one without any authored YAML.
- **Authored chapter visual.** A hand-authored scene sequence in `visuals/` for
  one lesson. It adds pacing, commands, and graph states.
- **Story visual.** A metaphor-driven sequence that may span several lessons.
  It points at existing lessons and objectives and adds no new concepts.

```text
visuals/
├── assets/
│   └── kitchen/
│       ├── asset.yaml
│       └── kitchen.svg
└── git-github/
    ├── 00-a-project-without-history.yaml
    ├── 01-commits-and-three-areas.yaml
    ├── 02-branches-and-head.yaml
    └── the-recipe-box.yaml
```

A visual is a list of chapters. Each chapter names the lesson it explains and
contains scenes:

```yaml
kind: lesson
title: A Project Without History
objectives: [git.vcs.purpose, git.snapshot.model]
chapters:
  - id: report-versions
    title: A project without history
    lesson: 00-version-control-basics
    scenes:
      - id: monday
        caption: Monday. You save report.docx with the first draft.
        stage:
          - { type: image, asset: document, label: report.docx }
```

`kind: lesson` visuals have exactly one chapter. `kind: story` visuals may have
several and must declare a `metaphor`. A story can reference objectives from any
of its chapter lessons, but it cannot define new objectives.

Assets are shared across visuals. Built-in primitives such as a commit graph,
document, tab, marker, and sticker are drawn by the renderer. Image assets live
in `visuals/assets/<id>/` with an `asset.yaml` that records alt text, origin, and
storage. The current static build supports `storage: repo`; database-backed
assets are a later extension.

Generated output is never edited:

| Path | Owner |
| --- | --- |
| `visuals/**` | author |
| `site/src/generated/content.json` | build |
| `site/public/visuals/**` | build |
| `dist/` | build |

The first story, `The Recipe Box`, covers lessons 00, 01, and 02 with one
cooking metaphor. The base visual is still generated for every lesson.

The player reads resolved scene data and adds only presentation. Routes are:

| Route | Content |
| --- | --- |
| `/visual/` | Index of base visuals, authored visuals, and stories |
| `/visual/<course>/<lesson>/` | Base visual generated from a lesson |
| `/visual/<course>/<lesson>/<visual-id>/` | Authored visual for one lesson |
| `/visual/<course>/story/<story-id>/` | Story across lessons |

Arrow keys, Page Up, Page Down, Home, and End move between scenes.

## Video and audio

A video or audio episode is an authored artifact in `media/`. An episode is a
folder: `episode.yaml` holds the metadata both renders share, `transcript.yaml`
holds the spoken text and timing, and each rendered form lives in its own
subfolder with a `manifest.yaml`. Audio and video are independent renders, so a
video can use the audio track as its base without the manifests depending on
each other.

```text
media/
└── git-github/
    └── snapshots-not-deltas/
        ├── episode.yaml
        ├── transcript.yaml
        ├── audio/
        │   ├── manifest.yaml
        │   └── snapshots-not-deltas.mp3
        ├── video/
        │   ├── manifest.yaml
        │   ├── snapshots-not-deltas.mp4
        │   └── poster.jpg
        └── video-intro/
            ├── manifest.yaml
            ├── transcript.yaml
            ├── snapshots-not-deltas-intro.mp4
            └── poster.jpg
```

An episode may have several renders of the same kind. They share `episode.yaml`
and may share `transcript.yaml` or point at their own copy when a cut has
different timing.

`episode.yaml` names the course through its folder and the lesson it supports:

```yaml
title: Snapshots, not deltas
lesson: 00-version-control-basics
description: Why a commit records the whole project, not a diff.
```

Each render manifest declares its own `kind`, `source`, `duration`, and optional
`poster`, plus the transcript it plays against:

```yaml
kind: video
label: With intro
source: video-intro/snapshots-not-deltas-intro.mp4
poster: video-intro/poster.jpg
duration: 188.4
transcript: video-intro/transcript.yaml
```

`label` names the render in the episode index and on its page when an episode
has more than one render of the same kind. Without it, the kind is shown. Labels
must be distinct within an episode, ignoring case; two unlabeled renders of the
same kind also collide.

`source` and `poster` are absolute HTTP(S) URLs or paths relative to the
**episode folder**, never the render folder. YouTube and Vimeo URLs become
privacy-friendly embeds; other remote files play in a native media element.
Repo files are copied to `site/public/episodes/<course>/<id>/` at build time,
which is also where generated captions are written. Only files a render
references are copied; authoring YAML stays out of the public output.

`transcript.yaml` is the single authored cue source:

```yaml
lang: en
label: English
cues:
  - start: 0
    end: 12
    text: A commit records a snapshot of the project.
  - start: 12
    end: 31
    text: The working tree is what you edit; the index is what you stage.
```

Cues use seconds, must be in time order, must not end before they start, and
must not run past the render's `duration`. The player highlights the active cue
and, for native media, seeks when a cue is selected.

Captions are not authored files. A video render gets a WebVTT track generated
from its transcript at build time; audio renders get no caption track because
the transcript is the readable text. A video with a different cut points at its
own transcript, for example `video-intro/transcript.yaml`, and its captions are
generated from that timing. Remote embeds have no local transcript file, so they
may declare `captions` explicitly and keep cues inline.

| Route | Content |
| --- | --- |
| `/media/` | Public index of video and audio renders; no account required |
| `/media/<course>/<id>/<render>/` | Public player and transcript for one render; no account required |
| `/media/editor/` | Authenticated media editor for episode source |

Audio and video files are authored artifacts committed under `media/`. The
offline scripts that generated them live in `tools/media/` with their own
dependencies and are documented in `tools/media/README.md`; the site build
never runs them.

### Media editor

Viewing media is public. `/media/` and every
`/media/<course>/<id>/<render>/` page are static and require no account or
dynamic API. The same goes for players, posters, audio and video files, and
transcripts.

The media editor edits the authored source files behind an episode: its
metadata, each render manifest, and the transcript files and cues. Editing
requires the dynamic Worker and a GitHub session. Opening `/media/editor/`
checks `/api/media/session` before reading or showing editor state. Signed-out
visitors see only a sign-in prompt and a link to public media. The metadata
form, render and transcript editors, preview, local drafts, JSON import and
export, and repository save controls are not rendered until authentication
succeeds. Signing out or receiving a `401` immediately hides the editor and
returns to the sign-in state.

On the dynamic Worker, signing in with GitHub uses the existing OAuth proxy
popup and exchanges the token for an encrypted `HttpOnly` session cookie.
Within the authenticated editor, local drafts are stored in `localStorage`
and can be imported or exported as JSON. The selected render previews with the
same player used on the published page, and the document validates before
saving. Saving writes `episode.yaml`, referenced transcript YAML files, and each
`<render>/manifest.yaml` to a draft branch `cms/media/<course>/<id>`, then opens
or updates a pull request targeting `development`. Transcript or manifest YAML
files removed from the episode are deleted on that draft branch. The editor
does not upload binary media or run `ffmpeg`; render changed audio or video with
`tools/media` before merging.

On static hosting, or when the dynamic API is unavailable, `/media/` pages
still render normally. `/media/editor/` explains that editing needs the dynamic
deployment and GitHub sign-in, with no editing controls or local-draft fallback.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/media/session` | Report whether saves are configured and whether the browser is signed in |
| `POST /api/media/session` | Verify a GitHub token, check repository write access, and set the session cookie |
| `POST /api/media/logout` | Clear the session cookie |
| `POST /api/media/save` | Validate the edited document and update the draft branch and pull request |

Editing and repository saves need `SESSION_SECRET` on the Worker. Optional
Worker variables are `GITHUB_REPO` (`owner/name`) and `GITHUB_BASE_BRANCH`
(default `development`); `PUBLIC_OAUTH_PROXY_URL` overrides the OAuth popup URL
at build time. Public media viewing does not need `SESSION_SECRET` or the API.

## Decks

A deck is a flat sequence of slides built from a visual. Every base visual,
authored visual, and story already resolves into slides, so the same content can
be read as a visual or presented as a deck. The deck model adds speaker notes
and a print layout but no new teaching content.

Decks are data, not files. The renderer turns a visual into a `ResolvedDeck`,
and the viewer adds presentation only. The same document shape is used by the
local editor, and later by repo-authored decks:

```json
{
  "version": 1,
  "id": "version-control-basics",
  "course": "git-github",
  "kind": "deck",
  "title": "Version Control Basics",
  "slides": [
    {
      "id": "monday",
      "chapter": "A project without history",
      "caption": "Monday. You save report.docx with the first draft.",
      "notes": "Speaker notes are hidden on the printed slide.",
      "stage": [{ "type": "image", "asset": "document", "label": "report.docx" }]
    }
  ]
}
```

The editor stores drafts in this browser with `localStorage`. The store is a
`DesignStore` interface, so a repo-backed or database-backed adapter can replace
it later without changing the editor. Drafts can be exported and imported as
JSON. A malformed deck renders a readable message instead of breaking the page.

| Route | Content |
| --- | --- |
| `/deck/` | Index of generated decks, story decks, and local drafts |
| `/deck/<course>/<lesson>/` | Deck generated from a lesson |
| `/deck/<course>/<lesson>/<visual-id>/` | Deck generated from an authored visual |
| `/deck/<course>/story/<story-id>/` | Deck generated from a story |
| `/deck/editor/` | Local deck editor |

The viewer supports arrow keys, Page Up, Page Down, Home, End, `N` for speaker
notes, and `O` for the slide overview. Printing saves one slide per page, so the
browser print dialog produces a PDF without a separate export format.

### Progress backup

Quiz attempts and flashcard reviews are stored in `localStorage` under
`gittutorial:progress:v1`. The `/progress/` page shows what is saved and offers
three actions:

| Action | Behavior |
| --- | --- |
| Export JSON | Downloads a `version: 1` document with every saved quiz attempt and flashcard deck |
| Import JSON | Validates the document, then merges it into local progress; imported entries win on a matching key |
| Delete progress | Removes the saved store from this browser after confirmation |

Import rejects malformed JSON, an unsupported version, and entries that are
missing required fields. Unknown top-level keys and unknown entry fields are
ignored so an older export stays readable.

### Repo-authored decks

Decks can also be authored as source files in `designs/`:

```text
designs/
├── assets/
│   └── deck-mark/
│       ├── asset.yaml
│       └── deck-mark.svg
└── git-github/
    └── version-control-basics.json
```

Repo decks use the same document shape as local drafts. They can reference
built-in assets such as `document` or `box`, shared visual assets in
`visuals/assets/`, and design-owned assets in `designs/assets/`. Design assets
are copied to `site/public/designs/assets/` at build time.

The admin UI is Decap CMS at `/admin/`. Its config lives in
`site/public/admin/config.yml` and edits the `decks` collection in `designs/`.
Saves use Decap's editorial workflow:

1. Decap creates a draft branch named `cms/decks/<slug>`.
2. It opens a pull request that targets `development`.
3. A maintainer reviews and publishes the draft.
4. Only then does the deck file reach `development`.

Decap never commits directly to `development`, and the OAuth proxy holds the
GitHub client secret. For local development, run `npx decap-server` beside
`npm run dev`; `local_backend: true` is enabled in the config.

Validation checks deck IDs, file names, courses, slide and state IDs, graph
refs, asset references, and route collisions with lesson folders. A malformed
deck is reported by `npm run validate` and renders a readable fallback instead
of breaking the page.

| Route | Content |
| --- | --- |
| `/deck/` | Index of generated decks, story decks, authored decks, and local drafts |
| `/deck/<course>/<lesson>/` | Deck generated from a lesson |
| `/deck/<course>/<lesson>/<visual-id>/` | Deck generated from an authored visual |
| `/deck/<course>/story/<story-id>/` | Deck generated from a story |
| `/deck/<course>/<deck-id>/` | Repo-authored deck from `designs/` |
| `/deck/editor/` | Local deck editor |

### OAuth proxy

Decap's GitHub backend exchanges an authorization code for a token on a server,
because the OAuth client secret cannot live in the browser. The proxy for that
exchange is a Cloudflare Worker in `workers/oauth/`.

The login round trip is:

1. `/admin/` loads `oauth-bootstrap.js` before Decap.
2. When Decap opens `/auth?provider=github&site_id=...`, the bootstrap replaces
   the popup with a full-tab redirect and adds a `return` address.
3. The worker validates the return address against `ALLOWED_ORIGINS`, signs it
   into the short-lived `state`, and redirects to GitHub.
4. GitHub returns to `/callback`, and the worker exchanges the code for a token.
5. The worker redirects to the signed return address with the token in the URL
   fragment.
6. The bootstrap stores the token under Decap's `decap-cms-user` key, removes
   the fragment, and Decap restores the session.

The fragment is never sent to a server, so the token does not appear in
Cloudflare or GitHub Pages logs. The worker only redirects to an origin in
`ALLOWED_ORIGINS`, and only to a path under `/admin/`. Requests without a
`return` address keep Decap's original popup handshake, so an older cached
admin page still works.

The state is signed with `OAUTH_STATE_SECRET`, or the client secret when that is
not set, so the worker needs no database or KV namespace.

To deploy it:

1. Create a GitHub OAuth App. Use the site URL as the homepage and
   `https://gittutorial-oauth.promised-land.workers.dev/callback` as the
   authorization callback URL. The homepage URL is only a link on GitHub's
   consent screen; the same app and worker serve the development, production,
   Pages, and localhost origins, so production does not need a second app.
2. Store the credentials as worker secrets:

   ```bash
   npx wrangler secret put GITHUB_CLIENT_ID --config workers/oauth/wrangler.toml
   npx wrangler secret put GITHUB_CLIENT_SECRET --config workers/oauth/wrangler.toml
   npx wrangler secret put OAUTH_STATE_SECRET --config workers/oauth/wrangler.toml
   ```

3. Check `ALLOWED_ORIGINS` and `GITHUB_SCOPE` in
   `workers/oauth/wrangler.toml`. The default scope is `repo`; use
   `public_repo` when every edited repository is public.
4. Deploy with `npx wrangler deploy --config workers/oauth/wrangler.toml` and
   open `/admin/` on the deployed site.

The worker is covered by tests with mocked GitHub responses. After changing the
worker, redeploy it with
`npx wrangler deploy --config workers/oauth/wrangler.toml`; the site deploy only
ships the admin bootstrap. For local work, `npx decap-server` bypasses OAuth
through `local_backend: true`.

## Architecture

Content is the source of truth, and renderers turn it into output.

```
courses/   content: lessons composed of typed blocks, briefs, objectives, quizzes, scenarios
visuals/   authored visual sequences and shared visual assets
designs/   repo-authored slide decks and design-owned assets
media/     authored video and audio episodes and their repo media
workers/   OAuth proxy for the Decap content manager
shared/    code: renderers and reusable UI components (consume resolved block data)
site/      Astro project: layout, navigation, pages, theme, build config
dist/      generated static site (not committed)
```

- **Blocks** are the smallest reusable teaching unit. Lessons render all of them; briefs compose a subset.
- **Briefs** are compositions of blocks, not courses. They contain no new objectives, quizzes, or scenarios.
- **Renderers** answer "how do I show this kind of content?" They have no knowledge of the site layout.
- **Site** answers "how is everything assembled and served?" It loads courses and renderers into pages.
- **Sandbox engine** is a custom simulated Git implementation in `shared/`. It supports only the commands the courses teach, and it grades by comparing repository state to a goal, not by matching command sequences.

### Scenario example

Each game challenge is a YAML file with a starting state, a goal state, allowed commands, and hints:

```yaml
id: git-02-fix-detached-head
title: "Oops, I'm in detached HEAD"
objective: git.branching.recover-detached
start:
  commits:
    - { id: a1, parent: null, message: "init" }
    - { id: b2, parent: a1, message: "add login" }
  branches: { main: b2 }
  head: { detached: b2 }
goal:
  branches: { main: b2, feature: b2 }
  head: { branch: feature }
allowed_commands: [git switch, git checkout, git branch, git log]
hints:
  - "You're not on any branch. Create one here."
  - "Try `git switch -c <name>`."
xp: 20
```

A quiz may point to a lesson and use that lesson's `objective` IDs, or stand alone with its own. Scenarios and flashcards also reference objectives, so one concept can be practiced in several formats without making the lesson depend on an assessment.

## Tech stack

- **Astro** for the static site, with interactive components (React or Svelte) as islands. Most pages ship no JavaScript.
- **xterm.js** for the sandbox terminal.
- **Node.js** for the build toolchain, pinned in `.nvmrc`.
- **Vitest** for engine and content tests.
- **GitHub Actions** for CI, deployment, and wiki export.

## Getting started

Requirements: Node.js (version in `.nvmrc`) and npm.

```bash
git clone https://github.com/<your-username>/GitTutorial.git
cd GitTutorial
npm install
npm run dev       # local dev server
npm test          # engine and content tests
npm run build     # produces dist/
```

## Deployment

The build (`npm run build`) is the same everywhere. Deploy targets are thin layers on top of it:

- **GitHub Pages (static):** `deploy-pages.yml` builds `dist/` and deploys the production site on every push to `main`. Production URL: <https://ukrida-developer-team.github.io/GitTutorial/>.
- **Cloudflare Workers (dynamic):** `deploy-cloudflare.yml` builds the on-demand routes and deploys two Workers:
  - `gittutorial` from `main` (production) at <https://gittutorial.promised-land.workers.dev>
  - `gittutorial-dev` from `development` (test) at <https://gittutorial-dev.promised-land.workers.dev>

  It requires the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.
  Set the Worker's `SESSION_SECRET` to enable media editor sign-in and repository saves.
- **Vercel:** optional. Connected to the same repo, it provides preview URLs for each PR and can set custom headers via `vercel.json`.

## Wiki

Text content is exported to the repository's GitHub Wiki by `wiki.yml`. The wiki is a separate repository (`<repo>.wiki.git`). Its pages are generated, so edit the source in `courses/`, not the wiki directly.

`npm run wiki:build` writes the pages to `wiki-export/courses/` (git-ignored):

```
courses/
├── Index.md          # course and lesson index
├── _Sidebar.md       # navigation
└── git-github/
    └── Git-Github-00-Version-Control-and-the-Git-Model.md
```

The workflow runs on every push to `main`, clones the wiki repository, replaces only its `courses/` folder, and pushes. Wiki root pages such as `Home.md` stay manual and are never overwritten. GitHub serves the generated pages at flat URLs (`/wiki/Git-Github-00-...`); the folders are for repository organization.

Media links use absolute URLs into `courses/`, so the wiki has no copied assets to maintain.

The wiki repository must be initialized once (enable Wikis and create a first page) before the workflow can push. If `GITHUB_TOKEN` is rejected by the wiki remote, add a personal-access-token secret and pass it in place of `GITHUB_TOKEN`.

## Contributing

1. Create a branch: `content/<topic>` for lessons, `feature/<name>` for code.
2. Make changes and run `npm test` and `npm run build` locally.
3. Open a pull request to `development`. CI runs tests and content validation.
4. Merge after review. Pushes to `development` deploy the test Worker.
5. When `development` is ready for release, open a PR `development` → `main`. Merging it deploys production: GitHub Pages and the `gittutorial` Worker. Feature, content, and side branches never merge directly into `main`.

Keep content and rendering changes in separate PRs. Content follows the block rules in `AGENTS.md`; a brief is composed from blocks, not copied from lessons.

Tags such as `v0.1.0` mark course releases.

## Project layout

```
GitTutorial/
├── courses/
│   ├── git-github/
│   │   ├── 00-version-control-basics/
│   │   │   ├── lesson.yaml        # title and block order
│   │   │   ├── objectives.yaml
│   │   │   ├── intro.md
│   │   │   ├── blocks/
│   │   │   │   ├── 01-version-control-is-recorded-history.md
│   │   │   │   └── 09-delta-vs-snapshot.md
│   │   │   └── media/
│   │   │       └── blocks/
│   │   │           └── delta-vs-snapshot/
│   │   ├── 01-git-basics-commits/
│   │   ├── 02-git-basics-map/
│   │   ├── 03-first-commit/
│   │   ├── 04-branches-and-head/
│   │   ├── 05-merging-and-conflicts/
│   │   ├── 06-undo-and-recovery/
│   │   ├── 07-remotes-are-copies/
│   │   ├── 08-pull-requests/
│   │   ├── 09-rebase-for-clean-history/
│   │   ├── 10-git-objects/
│   │   ├── 11-references-and-head/
│   │   ├── 12-the-index-on-disk/
│   │   ├── 13-packfiles-and-compression/
│   │   ├── 14-reachability-and-gc/
│   │   ├── 15-auth-and-identity/
│   │   ├── 16-forks-and-upstream/
│   │   ├── 17-issues-and-planning/
│   │   ├── 18-review-and-merge-at-scale/
│   │   ├── 19-actions-and-ci/
│   │   ├── 20-releases-tags-and-security/
│   │   ├── 21-capstone/
│   │   └── briefs/                  # one folder per brief; more may be added
│   │       └── nutshell/
│   │           ├── brief.yaml
│   │           ├── intro.md
│   │           └── outro.md
│   ├── unix-shell/
│   └── windows-shell/
├── shared/
│   ├── renderers/
│   └── components/
├── site/
├── scripts/
├── tests/
├── .github/workflows/
│   ├── ci.yml
│   ├── deploy-cloudflare.yml
│   └── deploy-pages.yml
├── .nvmrc
├── package.json
├── package-lock.json
├── vercel.json
└── README.md
```

## License

TBD.
