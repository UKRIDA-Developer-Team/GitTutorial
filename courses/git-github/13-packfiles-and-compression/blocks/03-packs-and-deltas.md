---
type: Explain
title: Packs store similar objects as deltas
---

`git gc` and `git repack` move objects into a pack: a `.pack` file holding many objects back to back, and an `.idx` file that maps each hash to its offset in the pack. Reading an object becomes one lookup plus one seek instead of a directory walk.

Inside a pack, similar objects are stored as deltas. One object is the base and is stored in full; another object is stored as a short program of "copy this range of bytes from the base" and "insert these new bytes". The base is either earlier in the same pack, recorded as a backwards offset, or named by hash. Git caps chain depth at 50 by default, so reading any object needs at most a short walk back to a full copy.

Delta chains work because revisions of a text file share most of their bytes. When choosing bases, Git sorts candidates by type, name, and size, so a blob is usually compared with a similar version of the same file rather than with an unrelated file of the same length.

The result is one file for many objects and fewer bytes on disk. The price is CPU: packing costs time, and reading a deeply deltified object costs more than reading a loose one.
