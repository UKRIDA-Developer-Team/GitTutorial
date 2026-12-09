---
type: Commands
title: Resolve names to hashes
---

| Command | What it does |
| --- | --- |
| `git rev-parse HEAD` | Print the full hash that a name resolves to |
| `git rev-parse --abbrev-ref HEAD` | Print the current branch name, or `HEAD` when detached |
| `git symbolic-ref HEAD` | Print the ref that HEAD points at |
| `git symbolic-ref --short HEAD` | Print that ref without the `refs/heads/` prefix |
| `git show-ref` | List every ref with its hash |
| `git for-each-ref --format='%(refname:short) %(objectname:short)'` | List refs with chosen fields |

`git rev-parse` answers "which hash?" and `git symbolic-ref` answers "which ref?". The difference matters on a detached HEAD, where the first still works and the second fails. `git show-ref` reads loose and packed refs together, so it shows what Git actually sees even when the file you expect is missing.
