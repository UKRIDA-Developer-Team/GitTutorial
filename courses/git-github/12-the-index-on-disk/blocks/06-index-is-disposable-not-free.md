---
type: Warning
title: The index is disposable, but not free
---

The index looks like a cache, and Git can rebuild it, so deleting `.git/index` seems like a harmless reset. It is not.

With the index gone, Git has no record of which paths it tracks. Every file named in HEAD appears deleted and every file on disk appears untracked. A plain `git reset` rebuilds the index from HEAD and restores the tracked paths, but anything that existed only in the index is lost with it: staged content, staged deletions, and the three stages of a conflict in progress.

- Use `git restore --staged <path>` to unstage one path.
- Use `git reset` to rebuild the index from HEAD on purpose.
- Do not copy an index between clones. Entry paths, stat data, and object hashes only line up with the same object database.

Deleting the file is a last resort for a corrupted index, and it should follow a backup of the working tree, not replace one.
