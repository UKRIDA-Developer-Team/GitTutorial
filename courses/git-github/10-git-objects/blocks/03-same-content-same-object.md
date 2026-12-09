---
type: Explain
title: Same content, same object
---

An object's name is a hash of the bytes Git stores for it. Those bytes begin with a header holding the type and the length, so a blob and a commit with the same payload still get different names. Nothing else goes into the name: not the file name, not the path, not the commit that uses it, not the time.

The consequences follow directly:

- Renaming or moving a file changes the tree entries that name it, but not the blob.
- Adding the same file to two directories stores one blob.
- Checking out an old commit reuses objects that are already on disk.
- Editing a file writes a new blob, and the previous blob keeps its name and its content.
- A commit's hash covers its tree, parents, author, committer, and message, timestamp included, so committing the same change twice produces two different commits.

A hash is a name, not a sequence number. Sorting hashes tells you nothing about which commit came first, and two neighbouring commits usually look unrelated in the first few characters. The seven-character form printed by `git log --oneline` is only a prefix. Git expands it until it is unique and reports an error when the prefix is ambiguous.
