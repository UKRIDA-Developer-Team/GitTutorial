---
type: Warning
title: Do not delete objects to save space
---

Deleting files from `.git/objects`, or moving a `.pack` without its `.idx`, breaks the repository. Git expects every object to be present and every pack to have an index. Missing pieces show up as `fatal: bad object` or as errors from `git fsck`, and the missing content cannot be rebuilt from what remains.

- A `.pack` file alone is not usable. `git index-pack` can rebuild the index, but the pack itself must still be complete.
- Copying a loose object between repositories does not work unless its content hashes to the path it occupies.
- `git gc --prune=now` deletes unreachable objects without waiting for their age, which removes the delay that normally protects a recent mistake.

When disk space is the real problem, use the tools meant for it: `git gc`, a shallow clone, or a fresh clone. Deleting pieces of the object database trades a little space for a repository that no longer works.
