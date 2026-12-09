---
type: Explain
title: Refs are files of hashes
---

A ref is a name that Git resolves to a hash by reading a file. `git switch -c experiment` writes `.git/refs/heads/experiment` with the current commit hash and a newline, and nothing else. `git commit` rewrites that same file with the new hash. `git branch -d experiment` deletes it. Creating a branch copies no files and no commits, which is why it is instant in a repository of any size.

The update is atomic. Git writes `.git/refs/heads/experiment.lock`, fills it, and renames it over the ref, so a crash cannot leave half a hash in place or two writers interleaved.

Refs are not always loose files. `git pack-refs` and `git gc` copy them into `.git/packed-refs`, a text file with one `<hash> <refname>` line per ref plus a header. A loose file takes precedence over the packed line, and Git removes the loose file once the packed line exists. Both forms mean the same thing: a name that resolves to a commit.

Each ref also has a log of its previous values under `.git/logs/`. That log is what makes a moved or deleted branch recoverable, and it belongs to one clone.
