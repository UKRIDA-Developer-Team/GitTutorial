---
type: Warning
title: Writing an object is not committing it
---

`git hash-object -w` stores content and prints a name, but nothing points at the new object. `git log` will not show it, `git status` will not mention it, and `git gc` will delete it once it is old enough. `git commit-tree` behaves the same way: a commit joins history only when a ref moves to it.

- To keep a blob, stage it and commit, or reference it from a tree that a commit uses.
- To keep a hand-made commit, move a ref with `git update-ref refs/heads/<name> <hash>` or create a branch at the hash.
- Editing a file and hashing it again creates a second blob. The first one stays, unchanged, until nothing reaches it.

Object files are not meant to be copied in by hand either. The path is derived from the hash and the contents carry a compressed header, so a file written into `.git/objects` by hand is usually unreadable to Git and makes `git fsck` complain.
