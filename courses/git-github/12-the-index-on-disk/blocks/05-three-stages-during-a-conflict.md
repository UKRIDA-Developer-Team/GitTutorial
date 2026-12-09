---
type: Example
title: Three stages during a conflict
---

A merge stops on a conflicting file. The working tree contains conflict markers, and the index holds three versions of the same path:

```text
$ git merge feature
Auto-merging config.ini
CONFLICT (content): Merge conflict in config.ini
Automatic merge failed; fix conflicts and then commit the result.

$ git ls-files --stage
100644 1c8b0e4f2a9d7c3e5b1f8a6d4c2e0b9a7f5d3c11 1	config.ini
100644 8a1c0f2b6d4e8a0c2f6b9d1e3a5c7f0b2d4e6a88 2	config.ini
100644 c72e5d9a1b3f7c0e4d8a2b6f9c1e5d3a7b0f2c44 3	config.ini
```

Stage 1 is the merge base, stage 2 is the current branch, and stage 3 is the incoming branch. `git ls-files -u` prints the same three lines and nothing else.

Resolving means choosing or combining the content, saving it, and staging it:

```text
$ git add config.ini
$ git ls-files --stage config.ini
100644 5d0b3e7a9c1f4b6d8e0a2c4f6b8d0e2a4c6f8b00 0	config.ini
```

The three stages are gone and a single stage-0 entry remains. Until that happens, `git commit` refuses, because the index has no single version to write into the tree.
