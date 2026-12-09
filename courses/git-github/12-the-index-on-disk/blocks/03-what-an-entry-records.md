---
type: Explain
title: What one entry records
---

An index entry carries four things that matter for reading the history model:

| Field | Meaning |
| --- | --- |
| Path | Where the entry sits in the tree |
| Mode | What kind of entry it is: regular file, executable, symlink, or submodule |
| Hash | The blob that holds the content |
| Stage | `0` for a normal entry, `1` to `3` while a path is unmerged |

The hash points at a blob in the object database, not at a file on disk. Two paths share a hash whenever their content is identical, and the index stores that hash twice rather than the bytes twice.

A stage-0 entry means the path has one version. A conflict replaces it with up to three entries for the same path: stage 1 for the merge base, stage 2 for the current branch, and stage 3 for the incoming branch. `git add` collapses whatever the working file now contains into a single stage-0 entry, which is what resolving a conflict comes down to at this level. `git rm --cached` removes the entry and leaves the file alone.
