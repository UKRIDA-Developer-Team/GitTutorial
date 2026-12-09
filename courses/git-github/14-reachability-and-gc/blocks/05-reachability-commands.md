---
type: Commands
title: Find and remove unreachable objects
---

| Command | What it does |
| --- | --- |
| `git fsck --unreachable` | List objects that no ref, HEAD, index, or reflog reaches |
| `git fsck --dangling` | List unreachable objects that nothing else points at either |
| `git fsck --lost-found` | Write dangling commits and blobs into `.git/lost-found/` |
| `git rev-list --objects --all` | List every object reachable from all refs, with paths |
| `git reflog expire --expire=now --all` | Drop every reflog entry now |
| `git gc --prune=<date>` | Repack and delete unreachable objects older than the date |

`fsck` answers "what is unreachable?", while `rev-list --objects --all` answers the opposite question and is the quickest way to see how a commit reaches a blob. Dangling blobs are routine: staging a file writes the blob before the commit, and abandoning the change leaves the blob with nothing pointing at it.

`git fsck` is a report, not a cleanup. Reading the list is safe; deleting the files it names is not.
