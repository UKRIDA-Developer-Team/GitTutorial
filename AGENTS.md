# AGENTS.md

Guidance for AI coding agents working in this repository. Read this before making changes.

## Project summary

GitTutorial is an interactive learning platform for Git, GitHub, and shell usage. Content is written once in `courses/` and rendered into multiple formats (text, visual, quiz, flashcards, game, video/audio, wiki) by renderers in `shared/`. The site is an Astro project in `site/`.

Lessons are composed of typed, self-contained blocks. Blocks are the reusable unit: a lesson renders all of them, and a brief (such as the Nutshell) composes a subset. Briefs are not courses and contain no new objectives, quizzes, or scenarios.

## Key principles

1. **Content is the source of truth.** Never hand-edit generated output (`dist/`, the wiki, or rendered pages). Change the source in `courses/` or the renderer in `shared/`.
2. **One concept, one objective.** Lessons define objectives in `objectives.yaml`; quizzes, flashcards, and scenarios reference those IDs. A quiz may point to a lesson and use its objectives, or stand alone with its own. Don't create a second definition of a concept.
3. **Renderers don't know about the site layout.** Keep site-specific logic (navigation, theme, routing) in `site/`, not in `shared/renderers/`.
4. **The sandbox grades state, not commands.** A scenario passes when the repository state matches `goal`, regardless of which commands produced it. Don't add grading based on exact command sequences.
5. **Keep the sandbox to taught commands.** The engine implements only the commands listed in a scenario's `allowed_commands` and the course's command set. Don't wire it to the real Git binary or the GitHub API.
6. **Static by default.** Lesson pages are prerendered and progress is saved in `localStorage` with JSON export and import. On-demand routes live in `site/dynamic/` and are injected only when `DEPLOY_TARGET=dynamic`, so the static build never loads an adapter. Add a backend feature only when the maintainer asks for it, and keep it behind that flag.
7. **Platform differences go inline.** Shell courses are separate from the Git course. Use `unix:` and `windows:` variants within a lesson only for commands that differ. Don't duplicate whole lessons.
8. **Blocks are the reusable unit.** Lessons and briefs compose typed blocks. A brief is not a second course. Compose, don't copy: each block has one canonical definition.
9. **Content first.** Define and validate content before building renderers. Rendering is a separate workstream.

## Repository layout

```
courses/      content: lessons composed of typed blocks, briefs, objectives, quizzes, scenarios
visuals/      authored visual sequences and shared visual assets
media/        authored video and audio episodes and their repo media
shared/       renderers/ and components/ (framework islands)
site/         Astro project: pages, layouts, config
scripts/      build helpers, content validation, wiki export
tests/        engine and content tests
.github/      workflows: ci.yml, deploy-pages.yml, deploy-cloudflare.yml, wiki.yml
dist/         generated output, git-ignored, never edit
```

## Commands

Run these before proposing changes as complete:

```bash
npm install           # install dependencies
npm run dev           # static dev server
npm run dev:dynamic   # dynamic dev server (Cloudflare adapter)
npm run content:build # regenerate the manifest and copy media
npm test              # engine, content, and renderer tests (required to pass)
npm run validate      # content validation (required after editing courses/)
npm run build         # static build into dist/ (required to pass)
npm run build:dynamic # static pages plus on-demand routes
```

`npm run build` and `npm run build:dynamic` read `courses/` and write
`site/src/generated/content.json`, which the pages import. Content is optional
input: with no `courses/` the build still succeeds and renders an empty state.
Point `CONTENT_DIR` at another directory to build different content.

Run `npm run validate` after editing anything in `courses/`.

npm 12 blocks dependency install scripts by default. `allowScripts` in
`package.json` approves the ones this project needs (`esbuild`, `sharp`,
`workerd`); approve new ones only when the dependency is trusted.

## Content rules

- Each lesson folder contains `lesson.yaml`, `objectives.yaml`, optional `intro.md`, and a `blocks/` directory. Each block is one Markdown file in `blocks/`. Quizzes, scenarios, and scripts are separate artifacts; they are not required for a lesson and a lesson never links to them.
- Every core lesson must include one `Idea` and one `Explain`. Add `Commands` when the lesson teaches commands, and `Diagram` when a visual model helps. `Warning` and `Question` are optional. The capstone is exempt until its format is defined.
- `lesson.yaml` owns the lesson title and the ordered list of block IDs. Block files use a two-digit order prefix in the filename, but `lesson.yaml` is the authoritative order.
- A brief lives in `courses/<course>/briefs/<name>/` and contains `brief.yaml` plus optional `intro.md` and `outro.md`. It has no `objectives.yaml`, `quiz.yaml`, or `scenario.yaml`.
- Briefs add no new teaching content. If a brief needs a concept that no core lesson covers, add it to a core lesson first.
- Every objective referenced by a quiz, scenario, or flashcard must exist in that artifact's source `objectives.yaml`. A quiz that points to a lesson uses that lesson's objectives; a standalone quiz defines its own. Validation should fail otherwise.
- Visuals are separate artifacts. A visual may point at one or more lessons and use their objective IDs, but it must not define lessons, objectives, quizzes, or scenarios.
- Video and audio episodes are separate artifacts in `media/<course>/<id>.yaml`. They point at a lesson and reuse its teaching; they add no objectives, quizzes, or scenarios. Their manifest, source rules, and transcript cues are documented in `README.md`.
- Object IDs use lowercase dot notation (for example, `git.branching.recover-detached`).
- Scenario `start` and `goal` states must be valid: every branch and HEAD must point to a commit that exists, and commit parents must exist.
- Scenario `allowed_commands` must only list commands the sandbox engine implements.
- Each scenario needs at least one hint, ordered from least to most revealing.
- Lesson folders are numbered (`00-`, `01-`) to set order. Don't rename existing folders without updating links.
- Write in plain English. Don't add a lesson's content to the wiki manually.

## Content blocks

A block is a typed, self-contained Markdown file. It is the smallest reusable teaching unit. Lessons render all of their blocks; briefs compose a subset.

### Block files

A lesson contains `lesson.yaml`, `objectives.yaml`, an optional `intro.md`, a `blocks/` directory, and optional media:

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

`lesson.yaml` lists the block IDs in reading order:

```yaml
title: Version Control and the Git Model
blocks:
  - version-control-is-recorded-history
  - a-project-without-history
  - history-of-version-control
```

Each block file has YAML frontmatter and a Markdown body:

```md
---
type: Explain
title: Snapshots, not deltas
---

Older version control systems often stored a file's first version and then a
chain of changes, called deltas. A Git commit records a snapshot of the whole
project.
```

- The filename format is `<two-digit-prefix>-<block-id>.md`, for example `09-delta-vs-snapshot.md`.
- The block ID is the filename without the prefix: `delta-vs-snapshot`.
- `lesson.yaml` is the authoritative order. The prefix keeps the directory readable at a glance.
- `type` must be one of the approved block types.
- `title` is the readable heading. It must not contain a type prefix or block ID. It may be omitted when the body is a single statement, as with `Idea` and `Recap`; the renderer then shows the body without a heading.
- The body is ordinary Markdown. Do not repeat the title as a heading.
- `intro.md` holds non-block lesson prose, such as setup notes.

### Approved block types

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

Do not add, remove, or rename a block type without maintainer approval. A command table may list several commands, but it must serve one teaching idea. If a block teaches two ideas, split it.

A `Question` block is teaching content. It poses a concrete situation and answers it in the same block. It is not a quiz: it has no hidden answer, scoring, or objective.

### Block IDs and references

- Block IDs use lowercase kebab-case and are unique within the lesson.
- Keep the descriptive part stable. Changing the numeric prefix is not an ID change; renaming the descriptive part is.
- Reference a block as `<lesson-folder>#<block-id>`, for example `04-branches-and-head#branch-is-a-label`.
- Never rename a block ID without updating every brief and reference.
- Non-block prose belongs in `intro.md`, not in a fake block.

### Briefs

A brief is a composition of blocks, not a course. The Nutshell is the first brief; a course may have more. Briefs:

- contain no objectives, quizzes, or scenarios;
- add no new teaching concepts;
- draw only from lessons in the same course;
- select any subset of the course's lessons, including the whole course;
- select blocks by lesson and type, or by explicit block ID;
- keep `intro.md` and `outro.md` to orientation and summary only.

A course may have one brief, several focused briefs, or a combined brief plus split parts. Splitting or combining briefs is a composition change, not a schema change. Do not assume a course has exactly one brief or that a brief covers a fixed lesson range. The site decides whether to present one brief, several, or a chooser; the manifest does not name a layout or navigation path.

A brief manifest looks like this:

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

Block order follows lesson order; the type list is a filter. A lesson entry may be a folder name or an object that narrows the block types for that lesson:

```yaml
include:
  lessons:
    - 01-git-basics-commits
    - lesson: 16-forks-and-upstream
      blocks: [idea, explain, warning]
  blocks: [idea, explain, diagram, commands, warning, question]
```

An entry without its own `blocks` inherits the brief-level filter. `include.briefs`, `exclude`, and ordering metadata are possible later extensions, not part of the schema yet.

### Media

- Put block-specific media in `media/blocks/<block-id>/`.
- Put shared diagrams in `media/diagrams/<id>/`.
- Every diagram needs alt text.
- A block's media belongs to the block; don't swap it per output.

### Block guardrails

1. **Content before rendering.** Author and validate blocks, lessons, and briefs before any brief renderer exists. A content PR must not depend on a rendering change.
2. **One canonical block.** Each block is defined once, in its lesson. Lessons and briefs reference it. Never copy block text into a brief or another lesson.
3. **A block is not a lesson.** Blocks have no completion state, prerequisites, objectives, quizzes, or scenarios. They are teaching content only.
4. **Self-contained.** A block must make sense on its own. No "as we saw above," "the previous section," or unexplained pronouns. Define terms in the block.
5. **One idea per block.** If a block teaches two ideas, split it. Do not split a single explanation into sentence-level fragments.
6. **Stable IDs.** Use lowercase kebab-case filenames after the prefix, descriptive, and unique within the lesson. Never rename the descriptive part without updating every brief and reference.
7. **Fixed vocabulary.** Only the approved block types and frontmatter fields. Adding, removing, or renaming a type is a schema change and needs maintainer approval.
8. **Core lessons stand alone from the brief, not from the course sequence.** A learner must never need the brief to understand a lesson. A lesson may assume earlier lessons in the same course.
9. **Briefs add no teaching content.** Intro and outro may orient or summarize. They must not introduce a new concept, command, or objective.
10. **Briefs have no assessments.** No `objectives.yaml`, `quiz.yaml`, or `scenario.yaml` in a brief.
11. **No layout language.** Don't write "left," "right," "slide," "video," "click," or "on the next page." Content describes the concept, not the presentation.
12. **Media is part of the block.** Put per-block assets in `media/blocks/<block-id>/`; link them from the block file with paths relative to that file.
13. **Don't block-ify everything.** Prose that only works in one lesson stays in `intro.md` or ordinary lesson prose. Blocks are for reusable teaching units, not every paragraph.
14. **Concept first, application later.** The lesson that introduces a concept owns its canonical explanation. Later lessons may restate it in a one-line `Recap`, then apply it with commands or examples. Do not copy the full block or create a second definition. If the same block is genuinely needed in two lessons, promote it to a shared block instead of copying it; that is a schema change.
15. **Platform variants stay inline.** Use `unix:`/`windows:` variants inside a block. Don't create platform-specific blocks.
16. **Never hand-edit generated output.** Briefs and pages are composed. Edit the block or manifest, then regenerate.
17. **Validate before merging.** Block frontmatter, filename prefixes, ID uniqueness, required blocks, lesson order, brief references, media alt text, and lesson objectives must pass validation.
18. **Briefs are not mutually exclusive.** The same block may appear in several briefs. Splitting or combining briefs changes manifests, not blocks.
19. **Presentation is not composition.** A brief manifest does not name a layout, route, or navigation path. The site decides whether to show one brief, several, or a chooser.
20. **Assessments are separate artifacts.** A lesson exists without a quiz. A quiz may point to a lesson and use its objectives, or stand alone and define its own. A lesson never links to a quiz.

### Visuals

A visual is an authored sequence of chapters and scenes, or a base visual
generated from a lesson's blocks. It is an output artifact, not a lesson or a
block.

- **Base visuals** are generated from lesson blocks in reading order. They need
  no YAML and exist for every lesson.
- **Authored visuals** live in `visuals/<course>/<id>.yaml`. `kind: lesson`
  visuals have exactly one chapter; `kind: story` visuals may have several and
  must declare a `metaphor`.
- Every chapter names a real lesson. A story may span lessons, but it must not
  introduce a new concept. If the metaphor needs a concept, add it to a core
  lesson first.
- Visual `objectives` reference existing objective IDs from the chapter
  lessons. A visual never defines objectives.
- Assets live in `visuals/assets/<id>/` with an `asset.yaml` and optional image
  file. Built-in primitives are code-defined. Image assets need alt text and
  `storage: repo`; database-backed assets are a later extension.
- A visual may add narration or an interpretation. It must not modify
  `lesson.yaml`, `objectives.yaml`, `intro.md`, or any block.
- Never hand-edit `site/src/generated/content.json`, `site/public/visuals/`,
  `dist/`, or the wiki export.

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

Run `npm run validate` after editing anything in `visuals/` or `courses/`.

## Code rules

- Use TypeScript for `shared/` and `scripts/`.
- Content first. Don't build a brief renderer or other presentation layer until the block model is validated on at least two lessons.
- Keep content and rendering changes in separate PRs.
- Write tests for every engine command and every renderer's core logic in `tests/`.
- Renderers accept data and return output. They shouldn't read files from `courses/` directly; the build passes data in.
- Block extraction and brief composition are build concerns. They get tests when implemented; renderers still receive resolved data.
- Brief composition is data. Read every `briefs/*/brief.yaml`; never hard-code a lesson range, a single brief, or the Nutshell's scope. A validator that only knows part of the course is wrong. Accept lesson entries as either a folder name or `{lesson, blocks}` and normalize before resolving.
- Don't add block types or change block IDs in a rendering PR; that's a content schema change.
- Components in `shared/components/` must be framework islands, not full pages.
- Don't add dependencies without a reason. Prefer what's already in `package.json`.
- Keep the Node version consistent with `.nvmrc`. Don't add syntax that requires a newer version.

## Git and branch rules

- Work on `content/<topic>` or `feature/<name>` branches and open a PR to `development`.
- Never commit directly to `main` or `development`. `main` only advances by merging `development`; feature, content, and side branches always merge into `development`, never into `main`.
- Never commit `dist/`, `node_modules/`, `.env` files, or the wiki export.
- Keep `package-lock.json` in sync with `package.json`. Commit both together.
- Commit messages: short imperative subject line, for example `Add quiz for detached HEAD`.
- Don't rewrite history on `main` or `development`. Force-pushing is only for your own feature branches.

## Wiki

The wiki is generated by `wiki.yml` from text content and pushed to `<repo>.wiki.git`. Generated pages live in the wiki's `courses/` folder (`Index.md`, `_Sidebar.md`, and one page per lesson), which the workflow replaces in full. Root pages such as `Home.md` are manual and must not be generated. Never hand-edit the generated `courses/` folder; edit the source in `courses/` instead, and don't add wiki-only content.

## Deployment

- GitHub Pages deploys the production static build from `deploy-pages.yml` on every push to `main`.
- Cloudflare Workers deploys two Workers from `deploy-cloudflare.yml`: `gittutorial` from `main` (production) and `gittutorial-dev` from `development` (test). It requires the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.
- The test preview is <https://gittutorial-dev.promised-land.workers.dev>; the production sites are <https://ukrida-developer-team.github.io/GitTutorial/> and <https://gittutorial.promised-land.workers.dev>.
- Vercel may also deploy preview URLs for PRs. Keep `npm run build` working on all platforms.
- Only add `vercel.json` for headers or rewrites that are needed. Don't add other platform-specific config without asking.

## Before finishing a task

1. Tests pass (`npm test`).
2. Build passes (`npm run build`).
3. Content validation passes if `courses/` or `visuals/` changed, including block syntax, IDs, required blocks, brief references (including per-lesson `blocks` overrides), visual states, asset alt text, and media alt text.
4. New engine commands or renderers have tests.
5. The change is on a branch, not `main` or `development`, and the PR targets `development`.
6. Briefs are compositions only: no copied block text, new objectives, quizzes, or scenarios. Splitting a brief does not duplicate lesson text.
7. Content and rendering changes are in separate PRs.
8. Summarize what changed and what you didn't verify.

## When to ask the maintainer

- Adding a new course, renderer, or output type
- Adding, removing, or renaming a block type
- Changing block syntax, block ID rules, or the brief composition schema
- Promoting a block to a shared, cross-lesson block
- Adding a new brief or changing what the Nutshell includes
- Changing the scenario schema or objective IDs used by existing content
- Adding a backend, accounts, authentication, or any external API
- Changing the deployment setup or branch strategy
- Adding a new runtime dependency that affects the bundle size significantly

Splitting the Nutshell into parts is a composition change, not a schema change. Propose it in a content PR; it needs review, not a new schema decision.
