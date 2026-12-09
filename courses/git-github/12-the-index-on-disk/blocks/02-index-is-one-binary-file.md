---
type: Explain
title: One binary file
---

`.git/index` is a single binary file, not a directory of staged copies. It begins with the signature `DIRC` and a version number, then a list of entries sorted by path, then optional extensions and a checksum.

Each entry names a path and points at a blob that already exists in the object database. Staging a file writes the blob, then updates the entry with its hash. File content is never copied into the index a second time.

Alongside the hash, every entry caches the file's stat data: size, modification time, device, inode, owner, and a few flags. `git status` and `git diff` compare that cached data with the working tree and skip files whose timestamps and sizes are unchanged. That cache is why status stays fast in a large repository, and why a file whose timestamp changed but whose content did not can make Git re-read it.

The index belongs to one clone. It is not committed, not pushed, and not cloned; `git reset` rebuilds it from a commit. Git writes it through `.git/index.lock` and renames the lock over the file. A leftover lock from a crashed command blocks the next write, so remove it only after checking that no Git process is running.
