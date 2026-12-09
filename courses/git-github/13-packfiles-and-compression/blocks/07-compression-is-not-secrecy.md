---
type: Explain
title: Compression is not secrecy
---

zlib shrinks bytes; it does not hide them. Anyone who can clone the repository can run `git cat-file -p <hash>` and read any object, and a pack is just a container that Git will happily decode on request.

Deleting a file and committing the deletion leaves the old blob in history. Amending a commit, rewriting it, or dropping a branch does not remove the object either. The object becomes unreachable, and it stays readable until garbage collection deletes it.

The practical rule is that a secret which reached a commit must be treated as leaked and rotated. Removing it from the current tree is not enough, and neither is a force push. Use `.gitignore` before the first commit, and a secret scanner in CI for the mistakes that get through.

Compression does not make history small forever either. A pack grows with every new object, and a clone downloads the whole pack, including objects that the clone will never check out.
