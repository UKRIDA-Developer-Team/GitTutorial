---
type: Warning
title: Ref files look editable; they are not
---

Refs are small text files, so rewriting one with an editor or `echo` looks harmless. It is not.

- A hand-written ref gets no reflog entry, so the previous value is not recorded for recovery.
- Nothing takes the lock, so a Git command running at the same time can overwrite the value or read a partial write.
- A hash that does not exist produces a broken ref: `git log` fails and `git fsck` reports a bad object.
- On a case-insensitive filesystem, `Feature` and `feature` are the same file, and the second branch silently shares the first.
- `git symbolic-ref HEAD refs/heads/other` changes the current branch without touching the index or the working tree, so `git status` reports a large diff until the next real switch.

Use `git update-ref refs/heads/<name> <hash>` for a single ref, `git branch -f` and `git tag -f` for names, and `git switch` to move HEAD. Those commands take the lock, keep the reflog, and check the hash before writing.
